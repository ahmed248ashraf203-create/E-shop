import { useState, type FormEvent, type ReactNode } from 'react'
import { useCatalog } from '../context/catalog-state'
import { Link } from '../context/RouterContext'
import { useRouter } from '../context/router-state'
import { useStore } from '../context/store-state'
import { useCopy } from '../i18n'
import { CartDrawer } from './CartDrawer'
import { getProductSlug, getRegularStorefrontCategories, getRegularStorefrontProducts } from '../data/catalog'

function Header() {
  const { categories, products } = useCatalog()
  const store = useStore(); const t = useCopy(store.language); const { navigate, path } = useRouter()
  const regularCategories = getRegularStorefrontCategories(categories, store.language)
  const regularProducts = getRegularStorefrontProducts(products, categories, store.language)
  const currentPath = path.split('?')[0]
  const [shopOpen, setShopOpen] = useState(false); const [mobileOpen, setMobileOpen] = useState(false); const [searchOpen, setSearchOpen] = useState(false); const [search, setSearch] = useState(''); const [expandedCategory, setExpandedCategory] = useState<string | null>(null)
  const matchingProducts = regularProducts.filter((product) => {
    const query = search.trim().toLocaleLowerCase()
    return query && `${product.name[store.language]} ${product.subtitle[store.language]} ${product.material} ${categories.find((category) => category.slug === product.category)?.name[store.language] ?? ''}`.toLocaleLowerCase().includes(query)
  }).slice(0, 5)
  const suggestions = search.trim() ? matchingProducts : regularProducts.slice(0, 3)
  const featuredProduct = regularProducts.find((product) => product.image)
  const featuredCategory = regularCategories.find((category) => category.image)
  const shopCategories = regularCategories.filter((category) => !category.parent)
  const submitSearch = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); navigate(`/collections?q=${encodeURIComponent(search.trim())}`); setSearchOpen(false); setMobileOpen(false) }
  return <>
    <div className="announcement"><div className="announcement-track"><span>{t('promo')}</span><i>✳</i><span>{t('inlineText018')}</span><i>✳</i><span>{t('promo2')}</span><i>✳</i><span>{t('promo')}</span><i>✳</i><span>{t('inlineText019')}</span><i>✳</i><span>{t('promo2')}</span></div></div>
    <header className="site-header">
      <button className="mobile-menu-toggle" aria-label={t('menu')} aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}><span>{mobileOpen ? '×' : '☰'}</span></button>
      <Link to="/" className="wordmark" onClick={() => { setShopOpen(false); setMobileOpen(false); setSearchOpen(false) }}><span>Rovanda</span><small>{t('brandLine')}</small></Link>
      <nav className={`main-nav ${mobileOpen ? 'mobile-open' : ''}`}>
        <Link to="/" className="nav-home">⌂</Link>
        <div className={`shop-nav ${shopOpen ? 'expanded' : ''}`}>
          <Link to="/collections" className={currentPath.startsWith('/collections') ? 'nav-active' : ''} onClick={() => { setShopOpen(false); setMobileOpen(false) }}>{t('shop')}</Link><button className={`nav-caret ${shopOpen ? 'open' : ''}`} aria-label={t('shop')} aria-expanded={shopOpen} onClick={() => setShopOpen(!shopOpen)}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 6 4.5 4 4.5-4"/></svg></button>
          <div className="mega-menu"><div className="mega-links"><Link to="/collections" className="mega-strong" onClick={() => setShopOpen(false)}>{t('allProducts')} <span>↗</span></Link><h4>{t('collections')}</h4>{shopCategories.map((category) => { const children = regularCategories.filter((child) => child.parent === category.id); const open = expandedCategory === category.slug; return <div className="mega-category-group" key={category.slug}><div className="mega-category-row"><Link to={`/collections/${category.slug}`} onClick={() => setShopOpen(false)}>{category.name[store.language]}</Link>{children.length > 0 && <button type="button" className="mega-category-toggle" aria-label={`${t('inlineText020')} ${category.name[store.language]}`} aria-expanded={open} onClick={() => setExpandedCategory(open ? null : category.slug)}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 6 4.5 4 4.5-4"/></svg></button>}</div>{open && <div className="mega-subcategories">{children.map((child) => <Link to={`/collections/${child.slug}`} key={child.slug} onClick={() => setShopOpen(false)}>{child.name[store.language]} <small>{child.count}</small></Link>)}</div>}</div>})}</div>{featuredProduct && <Link to={`/products/${getProductSlug(featuredProduct, store.language)}`} className="mega-promo">{featuredProduct.image ? <img src={featuredProduct.image} alt={featuredProduct.name[store.language]}/> : <span className="image-placeholder" aria-hidden="true"/>}<span>{t('inlineText021')}</span><b>{featuredProduct.name[store.language]} ↗</b></Link>}{featuredCategory && <Link to={`/collections/${featuredCategory.slug}`} className="mega-promo">{featuredCategory.image ? <img src={featuredCategory.image} alt={featuredCategory.name[store.language]}/> : <span className="image-placeholder" aria-hidden="true"/>}<span>{t('inlineText022')}</span><b>{featuredCategory.name[store.language]} ↗</b></Link>}</div>
        </div>
        <Link to="/collections?sort=best" className={currentPath === '/collections' ? 'nav-active' : ''} onClick={() => setMobileOpen(false)}>{t('bestsellers')}</Link><Link to="/build-your-set" className={currentPath === '/build-your-set' ? 'nav-active' : ''} onClick={() => setMobileOpen(false)}>{t('build')}</Link>
      </nav>
      <div className="header-tools"><button className="language-toggle" onClick={() => store.setLanguage(store.language === 'en' ? 'ar' : 'en')} aria-label="Switch language">{t('inlineText024')}</button><button className="tool-button search-tool" onClick={() => setSearchOpen(!searchOpen)} aria-label={t('search')} aria-expanded={searchOpen}><svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg></button><Link className="tool-button account-tool" to="/account" aria-label={t('account')}><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg></Link><Link className="tool-button wishlist-tool" to="/wishlist" aria-label={`${t('wishlist')} ${store.wishlistIds.length}`}><svg viewBox="0 0 24 24"><path d="M20.5 8.8c0 5.1-8.5 10.2-8.5 10.2S3.5 13.9 3.5 8.8A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8.5 1.8Z"/></svg>{store.wishlistIds.length > 0 && <i>{store.wishlistIds.length}</i>}</Link><button type="button" className="tool-button bag-tool" onClick={() => store.setCartOpen(true)} aria-label={`${t('cart')} ${store.cartCount}`}><svg viewBox="0 0 24 24"><path d="M5 8h14l1 13H4L5 8Zm4 0V6a3 3 0 0 1 6 0v2"/></svg><i>{store.cartCount}</i></button></div>
      {searchOpen && <div className="search-wrap"><form className="search-panel" onSubmit={submitSearch}><input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('searchPlaceholder')} aria-label={t('search')} role="combobox" aria-expanded="true" aria-controls="search-suggestions"/><button type="submit">{t('search')} ↗</button><button type="button" className="search-close" onClick={() => { setSearchOpen(false); setSearch('') }} aria-label={t('close')}>×</button></form><div className="search-suggestions" id="search-suggestions" role="listbox"><p>{search.trim() ? t('suggestions') : t('bestsellers')}</p>{suggestions.length ? suggestions.map((product) => <Link role="option" aria-selected="false" to={`/products/${getProductSlug(product, store.language)}`} key={product.id} onClick={() => { setSearchOpen(false); setSearch('') }}>{product.image ? <img src={product.image} alt="" loading="lazy"/> : <span className="search-image-placeholder" aria-hidden="true"/>}<span><b>{product.name[store.language]}</b><small>{product.subtitle[store.language]}</small></span><strong>{new Intl.NumberFormat(store.language === 'en' ? 'en-EG' : 'ar-EG').format(product.price)} EGP</strong></Link>) : <div className="search-no-results">{t('noSearchMatches')}</div>}<Link className="search-all-results" to={`/collections${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''}`} onClick={() => { setSearchOpen(false); setSearch('') }}>{t('showAllResults')} →</Link></div></div>}
    </header>
  </>
}

function Footer() {
  const { language } = useStore(); const t = useCopy(language)
  return <footer className="site-footer"><div className="footer-main"><div className="footer-brand"><Link to="/" className="wordmark"><span>Rovanda</span><small>{t('brandLine')}</small></Link><p>{t('footerAbout')}</p></div><div className="footer-column"><h3>{t('quickLinks')}</h3><Link to="/collections">{t('allProducts')}</Link><Link to="/build-your-set">{t('bundles')}</Link><Link to="/collections?sort=best">{t('bestsellers')}</Link><Link to="/my-orders">{t('inlineText026')}</Link><Link to="/account">{t('account')}</Link></div><div className="footer-column"><h3>{t('inlineText027')}</h3><Link to="/about">{t('inlineText028')}</Link><Link to="/contact">{t('inlineText029')}</Link><Link to="/shipping">{t('inlineText030')}</Link><Link to="/returns">{t('inlineText031')}</Link><Link to="/faq">{language === 'ar' ? 'الأسئلة الشائعة' : 'FAQ'}</Link><Link to="/privacy">{t('inlineText032')}</Link><Link to="/terms">{t('inlineText033')}</Link></div><div className="footer-newsletter"><h3>{t('newsletter')}</h3><p>{t('inlineText034')}</p></div></div><div className="footer-bottom"><span>{t('rights')}</span><div><span>EGP · {t('inlineText035')}</span></div></div></footer>
}

export function SiteLayout({ children }: { children: ReactNode }) {
  const store = useStore()
  const t = useCopy(store.language)
  const [toastTitle, toastDetail] = store.toast.split('::', 2)
  return <div className="storefront" dir={store.language === 'ar' ? 'rtl' : 'ltr'}><Header/>{children}<Footer/>{store.toast && <div className="toast" role="status" aria-live="polite"><span className="toast-mark">✓</span><div className="toast-copy"><strong>{toastTitle}</strong>{toastDetail && <small>{toastDetail}</small>}</div><button aria-label={t('inlineText036')} onClick={() => store.notify('')}>×</button><i className="toast-progress"/></div>}<CartDrawer/></div>
}
