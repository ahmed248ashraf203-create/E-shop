import { StoreProvider } from "./context/StoreContext";
import { AuthProvider } from "./context/AuthProvider";
import { useStore } from "./context/store-state";
import { useEffect } from "react";
import { RouterProvider, Link } from "./context/RouterContext";
import { useRouter } from "./context/router-state";
import { SiteLayout } from "./components/SiteLayout";
import { Home } from "./pages/Home";
import { Collections } from "./pages/Collections";
import { ProductDetails } from "./pages/ProductDetails";
import { BuildSet } from "./pages/BuildSet";
import { Cart } from "./pages/Cart";
import { Checkout } from "./pages/Checkout";
import { Account } from "./pages/Account";
import { Wishlist } from "./pages/Wishlist";
import { CatalogProvider } from "./context/CatalogContext";
import { useCatalog } from "./context/catalog-state";
import { useCopy } from "./i18n";
import { InfoPage } from "./pages/InfoPage";
import "./App.css";
import "./components/CartDrawer.css";
import "./pages/BuildSet.css";
import "./pages/Home.css";
import "./polish.css";
import "./features.css";
import "./catalog-ui.css";
import "./product-gallery.css";
import "./product-actions.css";
import "./image-fallbacks.css";
import "./shop.css";
import "./shop-refinement.css";
import "./shop-category-cards.css";
import "./purchase-buttons.css";
import "./visual-polish.css";
import "./product-image-quality.css";

function RouteView() {
  const { products, categories } = useCatalog();
  const { path, navigate } = useRouter();
  const language = useStore().language;
  const t = useCopy(language);
  const pathname = path.split("?")[0];
  const reviewData = useStore().reviews;
  useEffect(() => {
    const product = pathname.startsWith("/products/")
      ? products.find((item) => item.slug === pathname.split("/")[2])
      : undefined;
    const category = pathname.startsWith("/collections/")
      ? categories.find((item) => item.slug === pathname.split("/")[2])
      : undefined;
    const pageTitle = product
      ? `${product.name[language]} | Rovanda`
      : category
        ? `${category.name[language]} | Rovanda`
        : pathname === "/"
          ? "Rovanda | Rugs, Cushions & Curtains"
          : `${pathname === "/wishlist" ? t("wishlist") : pathname === "/collections" ? t("allProducts") : "Rovanda"} | Rovanda`;
    const description =
      product?.description[language] ??
      (category
        ? language === "en"
          ? `Shop ${category.name.en.toLowerCase()} at Rovanda. Thoughtful textures and colors for a warm, balanced home.`
          : `تسوّقي ${category.name.ar} من روفاندا، بخامات وألوان متناسقة لبيت دافي ومريح.`
        : language === "en"
          ? "Rovanda brings together rugs, cushions, and curtains in thoughtful textures and colors, making it easy to create a warm, balanced home that feels unmistakably yours."
          : "روفاندا بتجمع لك سجاد وخدديات وستاير بخامات وألوان متناسقة، عشان تعملي بيت دافي ومريح يشبه ذوقك.");
    document.title = pageTitle;
    const setMeta = (
      selector: string,
      attribute: string,
      value: string,
      create: () => HTMLElement,
    ) => {
      let tag = document.head.querySelector<HTMLElement>(selector);
      if (!tag) {
        tag = create();
        document.head.appendChild(tag);
      }
      tag.setAttribute(attribute, value);
    };
    setMeta('meta[name="description"]', "content", description, () => {
      const element = document.createElement("meta");
      element.name = "description";
      return element;
    });
    setMeta('meta[property="og:title"]', "content", pageTitle, () => {
      const element = document.createElement("meta");
      element.setAttribute("property", "og:title");
      return element;
    });
    setMeta('meta[property="og:description"]', "content", description, () => {
      const element = document.createElement("meta");
      element.setAttribute("property", "og:description");
      return element;
    });
    setMeta(
      'meta[property="og:image"]',
      "content",
      product?.image ??
        categories.find((category) => category.image)?.image ??
        products.find((item) => item.image)?.image ??
        "",
      () => {
        const element = document.createElement("meta");
        element.setAttribute("property", "og:image");
        return element;
      },
    );
    setMeta('meta[name="twitter:title"]', "content", pageTitle, () => {
      const element = document.createElement("meta");
      element.name = "twitter:title";
      return element;
    });
    setMeta('meta[name="twitter:description"]', "content", description, () => {
      const element = document.createElement("meta");
      element.name = "twitter:description";
      return element;
    });
    setMeta(
      'meta[property="og:url"]',
      "content",
      `${window.location.origin}${pathname}`,
      () => {
        const element = document.createElement("meta");
        element.setAttribute("property", "og:url");
        return element;
      },
    );
    setMeta(
      'meta[name="robots"]',
      "content",
      ["/cart", "/checkout", "/account", "/my-orders"].includes(pathname)
        ? "noindex,nofollow"
        : "index,follow",
      () => {
        const element = document.createElement("meta");
        element.name = "robots";
        return element;
      },
    );
    let canonical = document.head.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]',
    );
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = `${window.location.origin}${pathname}`;
    document.getElementById("product-jsonld")?.remove();
    if (product) {
      const productReviews = reviewData.filter(
        (review) => review.productId === product.id,
      );
      const schema = {
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.name[language],
        description: product.description[language],
        image: product.image,
        sku: product.id,
        brand: { "@type": "Brand", name: "Rovanda" },
        offers: {
          "@type": "Offer",
          url: `${window.location.origin}${pathname}`,
          priceCurrency: "EGP",
          price: product.price,
          availability: "https://schema.org/InStock",
        },
        ...(productReviews.length
          ? {
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: (
                  productReviews.reduce(
                    (sum, review) => sum + review.rating,
                    0,
                  ) / productReviews.length
                ).toFixed(1),
                reviewCount: productReviews.length,
              },
            }
          : {}),
      };
      const jsonLd = document.createElement("script");
      jsonLd.id = "product-jsonld";
      jsonLd.type = "application/ld+json";
      jsonLd.textContent = JSON.stringify(schema);
      document.head.appendChild(jsonLd);
    }
  }, [pathname, language, reviewData, t, categories, products]);
  let page;
  if (pathname === "/") page = <Home />;
  else if (pathname === "/collections" || pathname.startsWith("/collections/"))
    page = <Collections key={path} />;
  else if (pathname.startsWith("/products/"))
    page = <ProductDetails key={pathname} />;
  else if (pathname === "/build-your-set") page = <BuildSet />;
  else if (pathname === "/cart") page = <Cart />;
  else if (pathname === "/checkout") page = <Checkout />;
  else if (pathname === "/account" || pathname === "/my-orders") page = <Account />;
  else if (pathname === "/wishlist") page = <Wishlist />;
  else if (["/about", "/contact", "/shipping", "/returns", "/privacy", "/terms", "/faq"].includes(pathname)) page = <InfoPage path={pathname} />;
  else
    page = (
      <main className="notfound-page section-wrap">
        <div className="notfound-visual">
          <div className="notfound-cart" aria-hidden="true">
            <svg viewBox="0 0 48 48">
              <path d="M5 9h5l4.5 22h22l5-16H13" />
              <path d="M16 36h19" />
              <circle cx="18" cy="40" r="2" />
              <circle cx="34" cy="40" r="2" />
            </svg>
          </div>
          <span>404</span>
        </div>
        <p className="eyebrow">ROVANDA</p>
        <h1>{t("notFound")}</h1>
        <p>{t("notFoundText")}</p>
        <div className="notfound-actions">
          <Link to="/" className="dark-button">
            ⌂ {t("backHome")}
          </Link>
          <button
            className="light-button"
            onClick={() =>
              window.history.length > 1 ? window.history.back() : navigate("/")
            }
          >
            ← {t("goBack")}
          </button>
        </div>
        <section className="notfound-destinations">
          <small>{t("popularDestinations")}</small>
          <div>
            <Link to="/collections">{t("allProducts")}</Link>
            {categories[0] && <Link to={`/collections/${categories[0].slug}`}>
              {t("categoriesTitle")}
            </Link>}
            <Link to="/account">{t("account")}</Link>
          </div>
        </section>
      </main>
    );
  return <SiteLayout>{page}</SiteLayout>;
}

export default function App() {
  return <CatalogProvider><CatalogStore /></CatalogProvider>;
}

function CatalogStore() {
  const { products } = useCatalog();
  return (
    <StoreProvider products={products}>
      <RouterProvider>
        <AuthProvider>
          <RouteView />
        </AuthProvider>
      </RouterProvider>
    </StoreProvider>
  );
}
