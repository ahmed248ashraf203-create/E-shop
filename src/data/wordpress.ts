import {
  isBuildSetCategory,
  type Category,
  type Product,
  type Localized,
} from "./catalog";

export type HeroSlide = {
  image: string;
  title: Localized;
  copy: Localized;
  eyebrow: Localized;
  href: string;
  buttonText?: Localized;
};
type WpCategoryImage =
  | string
  | { src?: string; source_url?: string; thumbnail?: string; url?: string }
  | null;
type WpCategory = {
  id: number;
  name: string;
  slug: string;
  parent: number;
  count: number;
  image?: WpCategoryImage;
  lang?: string;
  translations?: Record<string, number>;
};
type WpProduct = {
  id: number;
  name: string;
  slug: string;
  sku?: string;
  type?: string;
  has_options?: boolean;
  description: string;
  short_description: string;
  prices?: {
    price: string;
    regular_price: string;
    currency_minor_unit: number;
  };
  price: string;
  regular_price: string;
  images?: { src: string; thumbnail?: string; srcset?: string; alt?: string; id?: number }[];
  categories?: { id: number; name: string; slug: string }[];
  average_rating?: string;
  review_count?: number;
  on_sale?: boolean;
  is_in_stock?: boolean;
  stock_status?: string;
  stock_quantity?: number | null;
  attributes?: {
    name: string;
    options?: string[];
    terms?: { name: string; slug: string }[];
  }[];
  permalink?: string;
};
type WpProductTerms = {
  id: number;
  product_cat?: number[];
  lang?: string;
  translations?: Record<string, number>;
};
const base = (import.meta.env.VITE_WP_URL as string | undefined)?.replace(
  /\/$/,
  "",
);
const api = base ? `${base}/wc/store/v1` : "";
const english = (value: string): Localized => ({ en: value, ar: value });
const matchesLanguage = (
  marker: string | undefined,
  value: string,
  language: "en" | "ar",
) =>
  marker
    ? marker.split("-")[0].toLowerCase() === language
    : language === "ar"
      ? /[\u0600-\u06FF]/.test(value)
      : !/[\u0600-\u06FF]/.test(value);
const categoryImageUrl = (image?: WpCategoryImage) =>
  (typeof image === "string"
    ? image
    : image?.src || image?.source_url || image?.thumbnail || image?.url || ""
  ).trim();
const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number(code)),
    )
    .replace(/&#x([\da-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .trim();
const money = (value: string) => Number.parseFloat(value) || 0;
const categoryNameKey = (value: string) =>
  text(value).toLocaleLowerCase().replace(/\s+/g, " ").trim();
const isUncategorizedCategory = (category: Pick<WpCategory, "slug" | "name">) =>
  /^uncategori[sz]ed(-[a-z0-9]+)*$/i.test(category.slug) ||
  ["uncategorized", "uncategorised", "غير مصنف"].includes(
    categoryNameKey(category.name),
  );
// Multilingual / duplicated WordPress terms ("Bath Mats", "bath mats", "BATH MATS"...) collapse into one category.
// Returns a map of every category id -> the id of the category that represents its group.
function canonicalCategoryIds(
  categories: WpCategory[],
  hasImage: (category: WpCategory) => boolean,
) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const groupKey = (category: WpCategory, seen = new Set<number>()): string => {
    const parent = category.parent ? byId.get(category.parent) : undefined;
    const parentKey = !category.parent
      ? ""
      : parent && !seen.has(parent.id)
        ? groupKey(parent, new Set(seen).add(category.id))
        : `#${category.parent}`;
    return `${parentKey}/${categoryNameKey(category.name)}`;
  };
  const groups = new Map<string, WpCategory[]>();
  for (const category of categories) {
    const key = groupKey(category);
    groups.set(key, [...(groups.get(key) ?? []), category]);
  }
  const score = (category: WpCategory) => [
    Number(hasImage(category)),
    Number(!/-(\d+|ar|en)$/i.test(category.slug)),
    category.count,
  ];
  const canonical = new Map<number, number>();
  for (const group of groups.values()) {
    const best = [...group].sort((a, b) => {
      const [sa, sb] = [score(a), score(b)];
      for (let index = 0; index < sa.length; index += 1)
        if (sa[index] !== sb[index]) return sb[index] - sa[index];
      return a.id - b.id;
    })[0];
    for (const category of group) canonical.set(category.id, best.id);
  }
  return canonical;
}
async function getAll<T>(url: string): Promise<T[]> {
  const collected: T[] = [];
  for (let page = 1; ; page += 1) {
    const response = await fetch(
      `${url}${url.includes("?") ? "&" : "?"}page=${page}`,
    );
    if (!response.ok) {
      const error = (await response.json().catch(() => null)) as {
        code?: string;
      } | null;
      if (error?.code === "rest_post_invalid_page_number") return collected;
      throw new Error(
        `WooCommerce Store API request failed (${response.status})`,
      );
    }
    const items = (await response.json()) as T[];
    collected.push(...items);
    const totalPages = Number(response.headers.get("X-WP-TotalPages"));
    if (Number.isInteger(totalPages) && totalPages > 0) {
      if (page >= totalPages) return collected;
      continue;
    }
    if (items.length < 100) return collected;
  }
}

type CatalogSource = [
  WpCategory[],
  WpProduct[],
  WpCategory[],
  WpProductTerms[],
];
async function loadCatalog(
  language: "en" | "ar" = "en",
  source?: CatalogSource,
) {
  if (!api) return { products: [], categories: [] };
  const data =
    source ??
    ((await Promise.all([
      getAll<WpCategory>(
        `${api}/products/categories?per_page=100&hide_empty=false`,
      ),
      getAll<WpProduct>(`${api}/products?per_page=100`),
      getAll<WpCategory>(`${base}/wp/v2/product_cat?per_page=100`),
      getAll<WpProductTerms>(
        `${base}/wp/v2/product?per_page=100&_fields=id,product_cat,lang,translations`,
      ),
    ])) as CatalogSource);
  const [rawCategories, rawProducts, taxonomyCategories, productsWithTerms] =
    data;
  const productTermsById = new Map(
    productsWithTerms.map((product) => [product.id, product]),
  );
  const selectedTaxonomyCategories = taxonomyCategories.filter((category) =>
    matchesLanguage(category.lang, category.name, language),
  );
  const selectedProducts = rawProducts.filter((product) =>
    matchesLanguage(
      productTermsById.get(product.id)?.lang,
      `${product.name} ${product.short_description} ${product.description}`,
      language,
    ),
  );
  const storeCategoryById = new Map(
    rawCategories.map((category) => [category.id, category]),
  );
  const storeCategoryBySlug = new Map(
    rawCategories.map((category) => [category.slug, category]),
  );
  const taxonomyById = new Map(
    selectedTaxonomyCategories.map((category) => [category.id, category]),
  );
  const imageOf = (category: WpCategory) =>
    categoryImageUrl(storeCategoryById.get(category.id)?.image) ||
    categoryImageUrl(storeCategoryBySlug.get(category.slug)?.image);
  const canonicalIds = canonicalCategoryIds(
    selectedTaxonomyCategories,
    (category) => Boolean(imageOf(category)),
  );
  const mappedCategories: Category[] = selectedTaxonomyCategories
    .filter(
      (category) =>
        !isUncategorizedCategory(category) &&
        canonicalIds.get(category.id) === category.id,
    )
    .map((category) => {
      const duplicates = selectedTaxonomyCategories.filter(
        (candidate) => canonicalIds.get(candidate.id) === category.id,
      );
      return {
        slug: category.slug,
        name: english(text(category.name)),
        image: duplicates.map(imageOf).find(Boolean) ?? "",
        count: Math.max(...duplicates.map((candidate) => candidate.count)),
        parent: category.parent
          ? (canonicalIds.get(category.parent) ?? category.parent)
          : 0,
        id: category.id,
      };
    });
  const mappedProducts: Product[] = selectedProducts.map((product) => {
    const gallery = [...new Map((product.images ?? []).map((image) => [image.src, { src: image.src, thumbnail: image.thumbnail }])).values()];
    const translationIds = productTermsById.get(product.id)?.translations;
    const assignedTermIds = productTermsById.get(product.id)?.product_cat;
    const productCategories = assignedTermIds?.length
      ? [...new Set(assignedTermIds.map((id) => canonicalIds.get(id) ?? id))]
          .map((id) => taxonomyById.get(id))
          .filter((item): item is WpCategory => Boolean(item))
      : (product.categories ?? []);
    const category = productCategories[0];
    const attributes = product.attributes ?? [];
    const attributeValue = (pattern: RegExp) => {
      const attribute = attributes.find((item) => pattern.test(item.name));
      return attribute?.options?.[0] || attribute?.terms?.[0]?.name || "";
    };
    const divisor = 10 ** (product.prices?.currency_minor_unit ?? 2);
    const currentPrice = product.prices
      ? money(product.prices.price) / divisor
      : money(product.price);
    const regularPrice = product.prices
      ? money(product.prices.regular_price) / divisor
      : money(product.regular_price);
    const description = text(
      product.description || product.short_description || product.name,
    );
    return {
      id: String(product.id),
      localizedIds: {
        en: String(translationIds?.en ?? product.id),
        ...(translationIds?.ar ? { ar: String(translationIds.ar) } : {}),
      },
      localizedPrices: { en: currentPrice },
      slug: product.slug,
      ...(product.sku ? { sku: product.sku } : {}),
      name: english(text(product.name)),
      subtitle: english(
        text(product.short_description) || text(category?.name || ""),
      ),
      description: english(description),
      price: currentPrice,
      ...(regularPrice > currentPrice ? { oldPrice: regularPrice } : {}),
      image: gallery[0]?.src || "",
      category: category?.slug || "",
      color: english(text(attributeValue(/color|colour|اللون/i))),
      galleryImages: [
        ...new Set(
          gallery.map((image) => image.src).filter(Boolean),
        ),
      ],
      galleryImageDetails: gallery.map((image) => ({ src: image.src, ...(image.thumbnail ? { thumbnail: image.thumbnail } : {}) })),
      categorySlugs: productCategories.map((item) => item.slug),
      material: english(text(attributeValue(/material|fabric|الخامة|المادة/i))),
      size: english(text(attributeValue(/size|المقاس/i))),
      ...(product.has_options || product.type === "variable"
        ? { requiresOptions: true }
        : {}),
      available: product.is_in_stock ?? product.stock_status !== "outofstock",
      ...(typeof product.stock_quantity === "number"
        ? { stockQuantity: product.stock_quantity }
        : {}),
      rating: money(product.average_rating || "0"),
      reviewCount: product.review_count ?? 0,
      ...(product.on_sale ? { tag: { en: "Sale", ar: "خصم" } } : {}),
    };
  });
  const categoriesWithImages = mappedCategories.map((category) => {
    const descendantIds = new Set([
      category.id,
      ...mappedCategories
        .filter((candidate) => {
          let parent = candidate.parent;
          while (parent) {
            if (parent === category.id) return true;
            parent =
              mappedCategories.find((item) => item.id === parent)?.parent ?? 0;
          }
          return false;
        })
        .map((candidate) => candidate.id),
    ]);
    const categoryProducts = mappedProducts.filter((product) =>
      product.categorySlugs?.some((slug) =>
        descendantIds.has(
          mappedCategories.find((item) => item.slug === slug)?.id ?? -1,
        ),
      ),
    );
    const fallbackProductImage = isBuildSetCategory(category)
      ? ""
      : categoryProducts.find((product) => product.image)?.image || "";
    return {
      ...category,
      count: Math.max(category.count, categoryProducts.length),
      image: category.image || fallbackProductImage,
    };
  });
  return { products: mappedProducts, categories: categoriesWithImages };
}

const CATALOG_CACHE_TTL = 5 * 60 * 1000;
let catalogRequest:
  | Promise<{ products: Product[]; categories: Category[] }>
  | undefined;
let catalogRequestAt = 0;
export function fetchCatalog() {
  if (!catalogRequest || Date.now() - catalogRequestAt >= CATALOG_CACHE_TTL) {
    catalogRequestAt = Date.now();
    catalogRequest = Promise.all([
      Promise.all([
        getAll<WpCategory>(
          `${api}/products/categories?per_page=100&hide_empty=false`,
        ),
        getAll<WpProduct>(`${api}/products?per_page=100`),
        getAll<WpCategory>(`${base}/wp/v2/product_cat?per_page=100`),
        getAll<WpProductTerms>(
          `${base}/wp/v2/product?per_page=100&_fields=id,product_cat,lang,translations`,
        ),
      ]) as Promise<CatalogSource>,
    ])
      .then(async ([source]) =>
        Promise.all([
          loadCatalog("en", source),
          loadCatalog("ar", source).catch((error: unknown) => {
            console.warn(
              "Could not load Arabic WordPress translations; showing available product copy.",
              error,
            );
            return { products: [], categories: [] };
          }),
        ]),
      )
      .then(([englishCatalog, arabicCatalog]) => {
        if (!api) return englishCatalog;
        const arabicProductsBySku = new Map(
          arabicCatalog.products
            .filter((product) => product.sku)
            .map((product) => [product.sku!, product]),
        );
        const arabicProductsById = new Map(
          arabicCatalog.products.map((product) => [product.id, product]),
        );
        const arabicProductsBySlug = new Map(
          arabicCatalog.products.map((product) => [product.slug, product]),
        );
        const arabicCategoriesById = new Map(
          arabicCatalog.categories
            .filter((category) => category.id !== undefined)
            .map((category) => [category.id!, category]),
        );
        const arabicCategoriesBySlug = new Map(
          arabicCatalog.categories.map((category) => [category.slug, category]),
        );
        const translatedCategorySlugs = new Map<string, string>();
        const translatedProductFor = (product: Product) => {
          const translatedId = product.localizedIds?.ar;
          const candidates = [
            translatedId ? arabicProductsById.get(translatedId) : undefined,
            product.sku ? arabicProductsBySku.get(product.sku) : undefined,
            arabicProductsById.get(product.id),
            arabicProductsBySlug.get(product.slug),
          ];
          return candidates.find(
            (candidate) =>
              candidate &&
              candidate.id !== product.id &&
              /[\u0600-\u06FF]/.test(
                `${candidate.name.en} ${candidate.subtitle.en} ${candidate.description.en}`,
              ),
          );
        };
        for (const product of englishCatalog.products) {
          const translated = translatedProductFor(product);
          if (!translated) continue;
          const englishSlugs = product.categorySlugs?.length
            ? product.categorySlugs
            : [product.category];
          const arabicSlugs = translated.categorySlugs?.length
            ? translated.categorySlugs
            : [translated.category];
          englishSlugs.forEach((slug, index) => {
            if (slug && arabicSlugs[index])
              translatedCategorySlugs.set(slug, arabicSlugs[index]);
          });
          if (product.category && translated.category)
            translatedCategorySlugs.set(product.category, translated.category);
        }
        return {
          categories: englishCatalog.categories.map((category) => {
            const translatedSlug = translatedCategorySlugs.get(category.slug);
            const translated =
              (category.id !== undefined
                ? arabicCategoriesById.get(category.id)
                : undefined) ??
              arabicCategoriesBySlug.get(translatedSlug ?? category.slug);
            return {
              ...category,
              languageAvailability: { en: true, ar: Boolean(translated) },
              name: { en: category.name.en, ar: translated?.name.en ?? "" },
            };
          }),
          products: englishCatalog.products.map((product) => {
            const translated = translatedProductFor(product);
            return {
              ...product,
              localizedIds: {
                ...product.localizedIds,
                en: product.id,
                ...(translated ? { ar: translated.id } : {}),
              },
              localizedSlugs: {
                en: product.slug,
                ...(translated ? { ar: translated.slug } : {}),
              },
              localizedPrices: {
                ...product.localizedPrices,
                ...(translated ? { ar: translated.price } : {}),
              },
              galleryImages: [...new Set([...(product.galleryImages ?? []), ...(translated?.galleryImages ?? [])])],
              galleryImageDetails: [...new Map([...(product.galleryImageDetails ?? []), ...(translated?.galleryImageDetails ?? [])].map((image) => [image.src, image])).values()],
              languageAvailability: {
                en: true,
                ar: Boolean(
                  translated && /[\u0600-\u06FF]/.test(translated.name.en),
                ),
              },
              name: {
                en: product.name.en,
                ar:
                  translated && /[\u0600-\u06FF]/.test(translated.name.en)
                    ? translated.name.en
                    : "",
              },
              subtitle: {
                en: product.subtitle.en,
                ar:
                  translated && /[\u0600-\u06FF]/.test(translated.subtitle.en)
                    ? translated.subtitle.en
                    : "",
              },
              description: {
                en: product.description.en,
                ar:
                  translated &&
                  /[\u0600-\u06FF]/.test(translated.description.en)
                    ? translated.description.en
                    : "",
              },
              size: { en: product.size.en, ar: translated?.size.en ?? "" },
              color: { en: product.color.en, ar: translated?.color.en ?? "" },
              material: {
                en: product.material.en,
                ar: translated?.material.en ?? "",
              },
            };
          }),
        };
      })
      .catch((error: unknown) => {
        catalogRequest = undefined;
        throw error;
      });
  }
  return catalogRequest;
}

export async function fetchPopularProductIds(): Promise<string[]> {
  if (!api) return [];
  const popular = await getAll<Pick<WpProduct, "id">>(
    `${api}/products?per_page=100&orderby=popularity&order=desc`,
  );
  return popular.map((product) => String(product.id));
}

export const wordpressConfigured = Boolean(base);

export async function fetchProductGallery(productId: string) {
  if (!base || !/^\d+$/.test(productId)) return [] as { src: string; thumbnail?: string }[];
  const response = await fetch(`${base}/wp/v2/media?parent=${encodeURIComponent(productId)}&per_page=20&_fields=source_url,media_type,mime_type,media_details`);
  if (!response.ok) throw new Error(`WordPress media request failed (${response.status})`);
  const media = (await response.json()) as { source_url?: string; media_type?: string; mime_type?: string; media_details?: { sizes?: { thumbnail?: { source_url?: string } } } }[];
  return [...new Map(media.filter((item) => item.media_type === "image" || item.mime_type?.startsWith("image/")).map((item) => ({ src: item.source_url ?? "", thumbnail: item.media_details?.sizes?.thumbnail?.source_url })).filter((item) => item.src).map((item) => [item.src, item])).values()];
}

async function loadHeroSlides(
  categories: Category[] = [],
): Promise<HeroSlide[]> {
  if (!base) return [];
  const endpoint =
    (import.meta.env.VITE_WP_HERO_ENDPOINT as string | undefined) ||
    `${base}/wp/v2/banners?per_page=100`;
  const response = await fetch(endpoint);
  if (!response.ok) throw new Error("WordPress hero endpoint request failed");
  const items = (await response.json()) as (Partial<HeroSlide> & {
    status?: string;
    title?: string | { rendered: string };
    title_ar?: string;
    acf?: {
      title_ar?: string;
      subtitle?: string;
      subtitle_ar?: string;
      banner_image?: number | { url?: string };
      button_text?: string;
      button_text_ar?: string;
      button_link?: string;
      sort_order?: number;
    };
  })[];
  if (
    items.every(
      (item) =>
        item.image && item.href && item.title && item.copy && item.eyebrow,
    )
  )
    return items as HeroSlide[];
  const banners = items
    .filter((item) => item.status === "publish" && item.acf?.banner_image)
    .sort((a, b) => (a.acf?.sort_order ?? 0) - (b.acf?.sort_order ?? 0));
  const imageIds = [
    ...new Set(
      banners
        .map((item) =>
          typeof item.acf?.banner_image === "number"
            ? item.acf.banner_image
            : 0,
        )
        .filter(Boolean),
    ),
  ];
  const mediaResponse = imageIds.length
    ? await fetch(
        `${base}/wp/v2/media?include=${imageIds.join(",")}&per_page=100`,
      )
    : null;
  const mediaItems = mediaResponse?.ok
    ? ((await mediaResponse.json()) as { id: number; source_url?: string }[])
    : [];
  const imageById = new Map(
    mediaItems.map((item) => [item.id, item.source_url ?? ""]),
  );
  return banners.flatMap((item) => {
    const imageField = item.acf?.banner_image;
    const image =
      typeof imageField === "number"
        ? imageById.get(imageField)
        : imageField?.url;
    const title =
      typeof item.title === "string"
        ? item.title
        : (item.title?.rendered ?? "");
    const copy = item.acf?.subtitle ?? "";
    const titleAr = item.acf?.title_ar ?? item.title_ar ?? title;
    const copyAr = item.acf?.subtitle_ar ?? copy;
    const buttonText = item.acf?.button_text ?? "Shop now";
    const buttonTextAr = item.acf?.button_text_ar ?? buttonText;
    const rawLink = item.acf?.button_link ?? "";
    if (!image || !title || !rawLink) return [];
    const parsed = new URL(rawLink, window.location.origin);
    const parts = parsed.pathname.split("/").filter(Boolean);
    const categorySlug = parts.at(-1) ?? "";
    let href = "/collections";
    if (parsed.pathname.includes("/product/"))
      href = `/products/${categorySlug}`;
    else if (
      categorySlug &&
      categorySlug !== "shop" &&
      categories.some((category) => category.slug === categorySlug)
    )
      href = `/collections/${categorySlug}`;
    return [
      {
        image,
        title: { en: text(title), ar: text(titleAr) || text(title) },
        copy: { en: text(copy), ar: text(copyAr) || text(copy) },
        eyebrow: { en: "ROVANDA", ar: "روفاندا" },
        buttonText: { en: buttonText, ar: buttonTextAr },
        href,
      },
    ];
  });
}

let heroRequest: Promise<HeroSlide[]> | undefined;
let heroRequestAt = 0;
export function fetchHeroSlides(categories: Category[] = []) {
  if (!heroRequest || Date.now() - heroRequestAt >= CATALOG_CACHE_TTL) {
    heroRequestAt = Date.now();
    heroRequest = loadHeroSlides(categories).catch((error: unknown) => {
      heroRequest = undefined;
      throw error;
    });
  }
  return heroRequest;
}
