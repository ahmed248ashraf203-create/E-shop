export type Localized = { en: string; ar: string };
export type Product = {
  id: string;
  slug: string;
  localizedSlugs?: Partial<Record<"en" | "ar", string>>;
  sku?: string;
  localizedIds?: Partial<Record<"en" | "ar", string>>;
  localizedPrices?: Partial<Record<"en" | "ar", number>>;
  name: Localized;
  languageAvailability?: { en: boolean; ar: boolean };
  requiresOptions?: boolean;
  available?: boolean;
  stockQuantity?: number;
  subtitle: Localized;
  description: Localized;
  price: number;
  oldPrice?: number;
  image: string;
  galleryImages?: string[];
  galleryImageDetails?: { src: string; thumbnail?: string }[];
  category: string;
  categorySlugs?: string[];
  color: Localized;
  material: Localized;
  size: Localized;
  rating: number;
  reviewCount?: number;
  tag?: Localized;
  bundle?: boolean;
};
export type Category = {
  slug: string;
  name: Localized;
  languageAvailability?: { en: boolean; ar: boolean };
  image: string;
  count: number;
  parent?: number;
  id?: number;
};

export function findCatalogProductById(products: Product[], id: string) {
  return products.find(
    (product) =>
      product.id === id ||
      Object.values(product.localizedIds ?? {}).includes(id),
  );
}
export function getProductSlug(product: Product, language: "en" | "ar") {
  return product.localizedSlugs?.[language] || product.slug;
}

const categoryKey = (value: string) =>
  value
    .toLocaleLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-");

export function isBuildSetCategory(category: Category) {
  return (
    ["build-your-set", "build-your-rug-set"].includes(
      categoryKey(category.slug),
    ) ||
    ["build-your-set", "build-your-rug-set"].includes(
      categoryKey(category.name.en),
    )
  );
}

export function getBuildSetCategory(categories: Category[]) {
  return categories
    .filter(isBuildSetCategory)
    .sort(
      (a, b) =>
        Number(Boolean(b.image?.trim())) - Number(Boolean(a.image?.trim())),
    )[0];
}

export function belongsToBuildSetCategory(
  category: Category,
  categories: Category[],
) {
  let current: Category | undefined = category;
  const visited = new Set<number>();
  while (current) {
    if (isBuildSetCategory(current)) return true;
    if (
      current.id === undefined ||
      current.parent === undefined ||
      visited.has(current.id)
    )
      return false;
    visited.add(current.id);
    current = categories.find((candidate) => candidate.id === current?.parent);
  }
  return false;
}

export function isBuildSetProduct(product: Product, categories: Category[]) {
  const buildSetCategory = getBuildSetCategory(categories);
  if (!buildSetCategory) return false;
  const buildCategorySlugs = new Set([buildSetCategory.slug]);
  const buildCategoryIds = new Set(
    buildSetCategory.id === undefined ? [] : [buildSetCategory.id],
  );
  let changed = true;
  while (changed) {
    changed = false;
    for (const category of categories) {
      if (
        category.parent !== undefined &&
        buildCategoryIds.has(category.parent) &&
        category.id !== undefined &&
        !buildCategoryIds.has(category.id)
      ) {
        buildCategoryIds.add(category.id);
        buildCategorySlugs.add(category.slug);
        changed = true;
      }
    }
  }
  return [product.category, ...(product.categorySlugs ?? [])].some((slug) =>
    buildCategorySlugs.has(slug),
  );
}

export function getBuildSetProducts(
  products: Product[],
  categories: Category[],
  language?: "en" | "ar",
) {
  return products.filter(
    (product) =>
      isBuildSetProduct(product, categories) &&
      (language !== "ar" || product.languageAvailability?.ar !== false),
  );
}

export function getRegularStorefrontProducts(
  products: Product[],
  categories: Category[],
  language?: "en" | "ar",
) {
  return products.filter(
    (product) =>
      !isBuildSetProduct(product, categories) &&
      (language !== "ar" || product.languageAvailability?.ar !== false),
  );
}

export function getRegularStorefrontCategories(
  categories: Category[],
  language?: "en" | "ar",
) {
  return categories.filter(
    (category) =>
      !/^uncategori[sz]ed(-[a-z0-9]+)*$/i.test(category.slug) &&
      !belongsToBuildSetCategory(category, categories) &&
      (language !== "ar" || category.languageAvailability?.ar !== false),
  );
}
