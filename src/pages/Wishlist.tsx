import { useCatalog } from '../context/catalog-state'
import { Link } from '../context/RouterContext'
import { useStore } from '../context/store-state'
import { useCopy } from '../i18n'
import { ProductCard } from '../components/ProductCard'

export function Wishlist() {
  const { products } = useCatalog()
  const store = useStore(); const t = useCopy(store.language)
  const saved = products.filter((product) => store.wishlistIds.includes(product.id) && (store.language !== 'ar' || product.languageAvailability?.ar !== false))
  return <main className="wishlist-page section-wrap"><div className="breadcrumbs"><Link to="/">{t('home')}</Link><span>/</span><b>{t('wishlist')}</b></div><div className="section-title-row wishlist-heading"><div><p className="eyebrow">ROVANDA</p><h1>{t('wishlist')}</h1></div><span>{saved.length} {t('savedItems')}</span></div>{saved.length ? <div className="product-grid wishlist-grid">{saved.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <div className="empty-state wishlist-empty"><span>♡</span><h2>{t('wishlistEmpty')}</h2><p>{t('wishlistEmptyText')}</p><Link className="dark-button" to="/collections">{t('continueShopping')} →</Link></div>}</main>
}
