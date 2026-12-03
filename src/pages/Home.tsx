import { useCatalog } from "../context/catalog-state";
import { Link } from "../context/RouterContext";
import { useStore } from "../context/store-state";
import { useCopy } from "../i18n";
import { ProductCard } from "../components/ProductCard";
import { HeroCarousel } from "../components/HeroCarousel";
import { ProductGridSkeleton } from "../components/ProductGridSkeleton";
import { getRegularStorefrontCategories, getRegularStorefrontProducts } from "../data/catalog";
import "./Home.css";

export function Home() {
  const catalog = useCatalog();
  const { language } = useStore();
  const products = getRegularStorefrontProducts(catalog.products, catalog.categories, language);
  const categories = getRegularStorefrontCategories(catalog.categories, language)
    .filter((category) => !category.parent);
  const t = useCopy(language);
  if (catalog.loading) return <main className="home-page" aria-busy="true"><section className="section-wrap home-loading" role="status" aria-label={language === 'ar' ? 'جارٍ تحميل المنتجات' : 'Loading products'}><div className="category-intro-skeleton"><i/><i/><i/></div><div className="category-skeleton-grid">{Array.from({ length: 4 }, (_, index) => <div className="skeleton-block category-skeleton" key={index}/>)}</div><div className="product-skeleton-heading"><i/><i/></div><ProductGridSkeleton/></section></main>;
  if (!catalog.products.length && !catalog.categories.length) return <main className="home-page"><section className="section-wrap home-empty-catalog"><div className="empty-state"><span>✳</span><h1>{t('inlineText112')}</h1><p>{t('inlineText113')}</p><button className="dark-button" type="button" onClick={() => window.location.reload()}>{t('inlineText114')} ↻</button></div></section></main>;
  return (
    <main className="home-page">
      <HeroCarousel />
      <section className="home-categories section-wrap">
        <div className="section-intro category-intro">
          <p className="eyebrow">{t("homeCategoryEyebrow")}</p>
          <h1>{t("homeCategoryTitle")}</h1>
          <p>{t("homeCategorySub")}</p>
        </div>
        <div className="category-grid">
          {categories.map((category, index) => {
            const span = index < 4 ? [3, 3, 4, 2][index] : 2;
            return (
              <Link
                to={`/collections/${category.slug}`}
                className={`category-tile category-${index + 1} category-span-${span}`}
                key={category.slug}
              >
                {category.image ? <img src={category.image} alt={category.name[language]} loading="lazy" decoding="async" /> : <div className="category-tile-placeholder" aria-hidden="true"><span>{category.name[language].slice(0, 1)}</span></div>}
                <span className="category-shade" aria-hidden="true" />
                <div className="category-caption">
                  <h2>{category.name[language]}</h2>
                  <span className="category-explore">{t("discover")}</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
      <section className="bestsellers section-wrap">
        <div className="section-title-row">
          <div>
            <p className="eyebrow">{t("bestEyebrow")}</p>
            <h2>{t("bestTitle")}</h2>
          </div>
          <Link to="/collections?sort=best">
            {t("viewAll")} <span>↗</span>
          </Link>
        </div>
        <div className="product-grid">
          {products.slice(0, 4).map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>
      <section className="home-campaign section-wrap" aria-labelledby="campaign-title">
        <div className="campaign-video">
          <div className="campaign-video-placeholder" role="img" aria-label={t('inlineText115')}>
            <span aria-hidden="true">▶</span>
            <small>ROVANDA · HOME STORIES</small>
          </div>
          <div className="campaign-copy">
            <p className="eyebrow">{t('inlineText116')}</p>
            <h2 id="campaign-title">{t('inlineText117')}</h2>
            <p>{t('inlineText118')}</p>
          </div>
        </div>
        <Link to="/build-your-set" className="build-campaign" style={products.find((item) => item.image)?.image ? { backgroundImage: `linear-gradient(90deg, #20211fc9, #20211f20), url("${products.find((item) => item.image)?.image}")` } : undefined}>
          <span className="eyebrow">{t('inlineText119')}</span>
          <strong>{t('inlineText120')}</strong>
          <span className="build-campaign-cta">{t('inlineText121')} ↗</span>
        </Link>
      </section>
    </main>
  );
}
