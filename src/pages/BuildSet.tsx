import { useCatalog } from '../context/catalog-state'
import { useStore } from '../context/store-state'
import { useCopy } from '../i18n'
import { ProductCard } from '../components/ProductCard'
import { ProductGridSkeleton } from '../components/ProductGridSkeleton'
import { Link } from '../context/RouterContext'
import { getBuildSetCategory, getBuildSetProducts } from '../data/catalog'
import './BuildSet.css'

export function BuildSet() {
  const { products, categories, loading } = useCatalog()
  const { language } = useStore()
  const t = useCopy(language)
  const category = getBuildSetCategory(categories)
  const bannerImage = category?.image?.trim() ?? ''
  const buildSetProducts = getBuildSetProducts(products, categories, language)

  if (loading) return <main className="builder-page section-wrap" aria-busy="true"><div className="build-catalog-hero build-catalog-hero-skeleton"/><ProductGridSkeleton count={8}/></main>

  return <main className="builder-page section-wrap">
    <header className={`build-catalog-hero ${bannerImage ? 'has-category-image' : ''}`}>
      {bannerImage && <img className="build-catalog-hero-image" src={bannerImage} alt="" fetchPriority="high"/>}
      <div><p className="eyebrow">{t('builderEyebrow')}</p><h1>{category?.name[language] ?? t('builderTitle')}</h1><p>{language === 'en' ? 'Explore the pieces selected for your set and choose the right size for your space.' : 'اكتشفي القطع المخصصة لطقمك واختاري المقاس المناسب لمساحتك.'}</p></div>
      {!bannerImage && <span className="build-catalog-hero-mark" aria-hidden="true">R</span>}
    </header>
    <div className="build-catalog-heading"><div><p className="eyebrow">{language === 'en' ? 'ROVANDA COLLECTION' : 'مجموعة روفاندا'}</p><h2>{language === 'en' ? 'Pieces in this set' : 'قطع المجموعة'}</h2><p>{buildSetProducts.length} {language === 'en' ? 'pieces available' : 'منتج متاح'}</p></div><Link to="/collections" className="build-catalog-view-all">{language === 'en' ? 'Browse all products' : 'تصفحي كل المنتجات'} <span>↗</span></Link></div>
    {buildSetProducts.length ? <div className="product-grid build-catalog-grid">{buildSetProducts.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <div className="empty-state"><h2>{language === 'en' ? 'No set products are available yet.' : 'لا توجد منتجات في هذه المجموعة حاليًا.'}</h2><p>{language === 'en' ? 'Assign products to the Build your set category in WordPress and they will appear here.' : 'أضيفي المنتجات إلى تصنيف Build your set في ووردبريس لتظهر هنا.'}</p><Link className="dark-button" to="/collections">{t('shopAll')}</Link></div>}
  </main>
}
