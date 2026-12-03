import { useEffect, useRef, useState } from 'react'
import { useCatalog } from '../context/catalog-state'
import { useRouter } from '../context/router-state'
import { useStore } from '../context/store-state'
import { useCopy } from '../i18n'
import { ProductCard } from '../components/ProductCard'
import { ProductGridSkeleton } from '../components/ProductGridSkeleton'
import { Link } from '../context/RouterContext'
import { belongsToBuildSetCategory, getRegularStorefrontCategories, getRegularStorefrontProducts } from '../data/catalog'
import { fetchPopularProductIds } from '../data/wordpress'

export function Collections() {
  const catalog = useCatalog(); const { categories, products } = catalog
  const { path, navigate } = useRouter(); const { language } = useStore(); const t = useCopy(language)
  const shopCategoryTrack = useRef<HTMLDivElement>(null)
  const categorySlug = path.split('?')[0].split('/')[2]
  const params = new URLSearchParams(path.split('?')[1] ?? '')
  const requestedSort = params.get('sort')
  const sort = ['best', 'new', 'price-low', 'price-high'].includes(requestedSort ?? '') ? requestedSort! : 'featured'
  const [popularResult, setPopularResult] = useState<{ sort: string; ids: string[] } | null>(null)
  const popularIds = popularResult?.sort === sort ? popularResult.ids : null
  const setSort = (value: string) => {
    const next = new URLSearchParams(params)
    if (value === 'featured') next.delete('sort')
    else next.set('sort', value)
    navigate(`${path.split('?')[0]}${next.size ? `?${next.toString()}` : ''}`)
  }
  useEffect(() => {
    if (sort !== 'best') return
    let active = true
    fetchPopularProductIds().then((ids) => { if (active) setPopularResult({ sort, ids }) }).catch(() => { if (active) setPopularResult({ sort, ids: [] }) })
    return () => { active = false }
  }, [sort])
  useEffect(() => {
    if (sessionStorage.getItem('rovanda-scroll-to-subcategories') !== '1') return
    sessionStorage.removeItem('rovanda-scroll-to-subcategories')
    requestAnimationFrame(() => document.getElementById('shop-subcategories')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
  }, [path])
  if (catalog.loading) return <main className="collection-page section-wrap" aria-busy="true"><div className="collection-title"><div className="collection-title-skeleton"><i/><i/><i/></div></div><ProductGridSkeleton count={8}/></main>
  const regularCategories = getRegularStorefrontCategories(categories, language)
  const regularProducts = getRegularStorefrontProducts(products, categories, language)
  const requestedCategory = categories.find((item) => item.slug === categorySlug)
  if (requestedCategory && belongsToBuildSetCategory(requestedCategory, categories)) return <main className="collection-page section-wrap"><div className="breadcrumbs"><Link to="/">{t('home')}</Link><span>/</span><b>{requestedCategory.name[language]}</b></div><div className="empty-state"><h1>{requestedCategory.name[language]}</h1><p>{language === 'en' ? 'This collection has its own dedicated page.' : 'هذه المجموعة لها صفحة مخصصة.'}</p><Link className="dark-button" to="/build-your-set">{language === 'en' ? 'Explore Build your set' : 'استكشفي مجموعة بناء طقمك'} →</Link></div></main>
  const category = regularCategories.find((item) => item.slug === categorySlug)
  const rootCategories = regularCategories.filter((item) => !item.parent)
  const activeCategory = regularCategories.find((item) => item.slug === categorySlug)
  const activeRoot = activeCategory && activeCategory.parent
    ? regularCategories.find((item) => item.id === activeCategory.parent)
    : activeCategory
  const subcategories = activeRoot
    ? regularCategories.filter((item) => {
      if (!item.parent || item.slug === 'uncategorized') return false
      let parentId = item.parent
      while (parentId) {
        if (parentId === activeRoot.id) return true
        parentId = regularCategories.find((candidate) => candidate.id === parentId)?.parent ?? 0
      }
      return false
    })
    : []
  const collectionHref = (slug?: string) => `/collections${slug ? `/${slug}` : ''}${params.size ? `?${params.toString()}` : ''}`
  const categoryTree = new Set(category ? [category.id, ...regularCategories.filter((item) => {
    let parent = item.parent
    while (parent) {
      if (parent === category.id) return true
      parent = regularCategories.find((candidate) => candidate.id === parent)?.parent ?? 0
    }
    return false
  }).map((item) => item.id)] : [])
  const query = (params.get('q') ?? '').toLocaleLowerCase()
  const baseProducts = regularProducts.filter((product) => (!categorySlug || (category ? (product.categorySlugs?.some((slug) => categoryTree.has(regularCategories.find((item) => item.slug === slug)?.id) ?? false) || product.category === categorySlug) : product.category === categorySlug)) && (!query || `${product.name.en} ${product.name.ar} ${product.subtitle.en} ${product.subtitle.ar} ${product.material} ${regularCategories.find((item) => item.slug === product.category)?.name[language] ?? ''}`.toLocaleLowerCase().includes(query)))
  const popularRank = new Map((popularIds ?? []).map((id, index) => [id, index]))
  const isBestSellerPage = sort === 'best'
  const bestSellerProducts = sort === 'best' && popularIds
    ? baseProducts.filter((product) => popularRank.has(product.id)).sort((a, b) => (popularRank.get(a.id) ?? Infinity) - (popularRank.get(b.id) ?? Infinity)).slice(0, 20)
    : []
  const results = sort === 'best' ? bestSellerProducts : [...baseProducts].sort((a, b) => sort === 'price-low' ? a.price - b.price : sort === 'price-high' ? b.price - a.price : sort === 'new' ? Number(b.tag?.en === 'New') - Number(a.tag?.en === 'New') : 0)
  const scrollCategoryTrack = (step: -1 | 1) => {
    const track = shopCategoryTrack.current
    if (!track) return
    const direction = getComputedStyle(track).direction === 'rtl' ? -1 : 1
    track.scrollBy({ left: direction * step * track.clientWidth * 0.72, behavior: 'smooth' })
  }
  return <main className={`collection-page section-wrap ${sort === 'best' ? 'is-bestsellers-page' : ''}`}>
    <div className="breadcrumbs"><Link to="/">{t('home')}</Link><span>/</span><b>{category?.name[language] ?? t('shopAll')}</b></div>
    <div className="collection-title"><div><p className="eyebrow">{category ? `ROVANDA / ${category.slug.replace('-', ' ')}` : isBestSellerPage ? t('bestsellers') : t('collections')}</p><h1>{category?.name[language] ?? (isBestSellerPage ? t('bestsellers') : t('shopAll'))}</h1><p>{results.length} {language === 'en' ? (results.length === 1 ? 'piece to make room for' : 'pieces to make room for') : 'قطعة لتكملي حكاية بيتك'}</p></div>{!isBestSellerPage && <div className="collection-sort"><label>{t('sort')}<select value={sort} onChange={(event) => setSort(event.target.value)}><option value="featured">{t('featured')}</option><option value="best">{t('bestsellers')}</option><option value="price-low">{t('priceLow')}</option><option value="price-high">{t('priceHigh')}</option><option value="new">{t('newest')}</option></select></label></div>}</div>
    <nav className="shop-category-explorer" aria-label={t('collections')}>
      <div className="shop-category-heading"><div><span className="eyebrow">{language === 'en' ? 'EXPLORE THE COLLECTION' : 'اكتشفي المجموعات'}</span><h2>{language === 'en' ? 'Find your perfect piece' : 'اختاري مجموعتك المفضلة'}</h2></div><div className="shop-category-tools"><button type="button" className="shop-category-scroll" aria-label={language === 'en' ? 'Scroll categories left' : 'حرّكي التصنيفات لليسار'} onClick={() => scrollCategoryTrack(-1)}>‹</button><button type="button" className="shop-category-scroll" aria-label={language === 'en' ? 'Scroll categories right' : 'حرّكي التصنيفات لليمين'} onClick={() => scrollCategoryTrack(1)}>›</button><Link to={collectionHref()} className={`shop-view-all ${!categorySlug ? 'is-active' : ''}`}>{t('allProducts')} <span>↗</span></Link></div></div>
      <div className="shop-category-grid" ref={shopCategoryTrack}>
        {rootCategories.map((item) => <Link to={collectionHref(item.slug)} key={item.slug} onClick={() => { if (sort === 'best') sessionStorage.setItem('rovanda-scroll-to-subcategories', '1') }} className={`shop-category-card ${activeRoot?.slug === item.slug ? 'is-active' : ''}`} aria-current={activeRoot?.slug === item.slug ? 'page' : undefined}>
          {item.image ? <img src={item.image} alt="" loading="lazy" decoding="async"/> : <span className="shop-category-placeholder" aria-hidden="true"/>}
          <span className="shop-category-card-copy"><small>{item.count} {language === 'en' ? 'pieces' : 'منتج'}</small><b>{item.name[language]}</b><span className="shop-category-card-cta">{language === 'en' ? 'LEARN MORE' : 'اكتشفي المجموعة'}</span></span>
        </Link>)}
      </div>
      {activeRoot && subcategories.length > 0 && <div className="shop-subcategory-bar" id="shop-subcategories"><span>{language === 'en' ? 'SHOP BY STYLE' : 'تصفحي حسب النوع'}</span><div><Link to={collectionHref(activeRoot.slug)} className={categorySlug === activeRoot.slug ? 'is-active' : ''}>{language === 'en' ? 'All' : 'الكل'}</Link>{subcategories.map((item) => <Link key={item.slug} to={collectionHref(item.slug)} className={categorySlug === item.slug ? 'is-active' : ''}>{item.name[language]}<small>{item.count}</small></Link>)}</div></div>}
    </nav>
    <div className="collection-layout">
      <div className="collection-results"><div className="collection-results-heading"><span>{results.length} {language === 'en' ? 'results' : 'نتيجة'}</span></div>{sort === 'best' && popularIds === null ? <ProductGridSkeleton count={8}/> : results.length ? <div className="product-grid collection-products">{results.map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <div className="empty-state"><span>⌕</span><h2>{t('noResults')}</h2></div>}</div>
    </div>
  </main>
}
