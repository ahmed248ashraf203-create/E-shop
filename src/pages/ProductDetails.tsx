import { useEffect, useRef, useState } from 'react'
import { useCatalog } from '../context/catalog-state'
import { Link } from '../context/RouterContext'
import { useRouter } from '../context/router-state'
import { useStore } from '../context/store-state'
import { useCopy } from '../i18n'
import { money } from '../utils'
import { ProductCard } from '../components/ProductCard'
import { ProductGridSkeleton } from '../components/ProductGridSkeleton'
import { ProductReviews } from '../components/ProductReviews'
import { fetchProductVariations, type StoreVariation } from '../data/wordpressCommerce'
import { getBuildSetCategory, isBuildSetProduct } from '../data/catalog'
import { fetchProductGallery } from '../data/wordpress'

const localizedText = (value: { en: string; ar: string }, language: 'en' | 'ar') => value[language]?.trim() || value.en

export function ProductDetails() {
  const catalog = useCatalog(); const { products, categories } = catalog
  const { path, navigate } = useRouter(); const store = useStore(); const t = useCopy(store.language)
  const slug = path.split('?')[0].split('/')[2] ?? ''
  const product = products.find((item) => item.slug === slug || Object.values(item.localizedSlugs ?? {}).includes(slug))
  const [quantity, setQuantity] = useState(1)
  const [size, setSize] = useState('')
  const [variationResult, setVariationResult] = useState<{ key: string; options: StoreVariation[]; failed: boolean } | null>(null)
  const [selectedImage, setSelectedImage] = useState('')
  const [mainImageLoaded, setMainImageLoaded] = useState(false)
  const [lowResolutionImage, setLowResolutionImage] = useState(false)
  const [zoomPoint, setZoomPoint] = useState<{ x: number; y: number } | null>(null)
  const [imageOverlayOpen, setImageOverlayOpen] = useState(false)
  const [attachedImagesState, setAttachedImagesState] = useState<{ key: string; images: { src: string; thumbnail?: string }[] }>({ key: '', images: [] })
  const mainImageRef = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!imageOverlayOpen) return
    const handleKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setImageOverlayOpen(false); mainImageRef.current?.focus() } }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [imageOverlayOpen])
  useEffect(() => {
    let active = true
    if (!product?.requiresOptions) return () => { active = false }
    const key = `${product.id}:${store.language}`
    fetchProductVariations(product.localizedIds?.[store.language] ?? product.id, store.language).then(
      (options) => { if (active) setVariationResult({ key, options, failed: false }) },
      () => { if (active) setVariationResult({ key, options: [], failed: true }) },
    )
    return () => { active = false }
  }, [product?.id, product?.localizedIds, product?.requiresOptions, store.language])
  const galleryRequestKey = product && (product.galleryImages?.length ?? 0) < 2 ? `${product.localizedIds?.[store.language] ?? product.id}:${store.language}` : ''
  useEffect(() => {
    let active = true
    if (galleryRequestKey) fetchProductGallery(galleryRequestKey.split(':')[0]).then((images) => { if (active) setAttachedImagesState({ key: galleryRequestKey, images }) }).catch(() => undefined)
    return () => { active = false }
  }, [galleryRequestKey])
  if (!product && catalog.loading) return <main className="product-page section-wrap" aria-busy="true"><div className="product-detail-skeleton"><div className="skeleton-block product-detail-skeleton-image"/><div className="product-skeleton"><i/><i/><i/><i/></div></div><ProductGridSkeleton count={4}/></main>
  if (!product) return <main className="section-wrap"><div className="empty-state"><h1>{t('notFound')}</h1><Link className="dark-button" to="/collections">{t('shopAll')}</Link></div></main>
  const attachedImages = attachedImagesState.key === galleryRequestKey ? attachedImagesState.images : []
  const baseGalleryImages = [...new Map([...(product.galleryImages?.length ? product.galleryImages : product.image ? [product.image] : []).map((src) => ({ src, thumbnail: product.galleryImageDetails?.find((image) => image.src === src)?.thumbnail })), ...attachedImages].filter((image) => image.src?.trim()).map((image) => [image.src, image])).values()]
  const category = categories.find((item) => item.slug === product.category)
  const belongsToSet = isBuildSetProduct(product, categories)
  const categoryHref = belongsToSet ? '/build-your-set' : `/collections/${product.category}`
  const saved = store.wishlistIds.includes(product.id)
  const toggleSaved = () => { store.toggleWishlist(product.id); store.notify(saved ? t('removedFromWishlist') : t('savedToWishlist')) }
  const related = products.filter((item) => item.id !== product.id && (store.language !== 'ar' || item.languageAvailability?.ar !== false) && isBuildSetProduct(item, categories) === belongsToSet && item.category === product.category).slice(0, 3)
  const variationKey = `${product.id}:${store.language}`
  const storeProductId = product.localizedIds?.[store.language] ?? product.id
  const isVariable = Boolean(product.requiresOptions)
  const variationState = variationResult?.key === variationKey ? variationResult : null
  const sizes = isVariable ? variationState?.options ?? [] : []
  const selectedOption = sizes.find((option) => String(option.variationId) === size) ?? (isVariable ? undefined : { label: product.size[store.language], price: product.localizedPrices?.[store.language] ?? product.price, variationId: undefined, variation: undefined, image: undefined, available: product.available !== false, stockQuantity: product.stockQuantity, regularPrice: product.oldPrice })
  const galleryImages: { src: string; thumbnail?: string }[] = selectedOption?.image && !baseGalleryImages.some((image) => image.src === selectedOption.image) ? [...baseGalleryImages, { src: selectedOption.image }] : baseGalleryImages
  const activeImage = galleryImages.some((image) => image.src === selectedImage) ? selectedImage : galleryImages[0]?.src ?? ''
  const canPurchase = Boolean(selectedOption?.available) && (store.language !== 'ar' || product.languageAvailability?.ar !== false)
  const stockLimit = selectedOption?.stockQuantity
  const displayPrice = selectedOption?.price ?? sizes.filter((option) => option.available).reduce<number | undefined>((lowest, option) => lowest === undefined || option.price < lowest ? option.price : lowest, undefined) ?? product.price
  const productName = localizedText(product.name, store.language)
  const productSubtitle = localizedText(product.subtitle, store.language)
  const productDescription = localizedText(product.description, store.language)
  const add = () => { if (!canPurchase || !selectedOption) return; store.addToCart(storeProductId, quantity, 0, selectedOption.label || undefined, selectedOption.price, selectedOption.variation, selectedOption.variationId); store.notify(`${t('added')}::${productName}`) }
  const buyNow = () => { if (!canPurchase || !selectedOption) return; store.addToCart(storeProductId, quantity, 0, selectedOption.label || undefined, selectedOption.price, selectedOption.variation, selectedOption.variationId); store.setCartOpen(false); navigate('/checkout') }
  return <main className="product-page section-wrap">
    <div className="breadcrumbs"><Link to="/">{t('home')}</Link><span>/</span><Link to={categoryHref}>{belongsToSet ? (getBuildSetCategory(categories)?.name[store.language] ?? t('build')) : category?.name[store.language]}</Link><span>/</span><b>{productName}</b></div>
    <div className="product-detail-grid"><div className="detail-gallery">{activeImage ? <figure className={`detail-main-image-frame${lowResolutionImage ? ' is-low-resolution' : ''}${zoomPoint ? ' is-zoomed' : ''}`} onPointerMove={(event) => { if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) { const rect = event.currentTarget.getBoundingClientRect(); setZoomPoint({ x: ((event.clientX - rect.left) / rect.width) * 100, y: ((event.clientY - rect.top) / rect.height) * 100 }) } }} onPointerLeave={() => setZoomPoint(null)}><img ref={mainImageRef} className={`detail-main-image ${mainImageLoaded ? 'image-loaded' : 'image-loading'}${lowResolutionImage ? ' low-resolution-photo' : ''}`} style={{ transformOrigin: zoomPoint ? `${zoomPoint.x}% ${zoomPoint.y}%` : 'center' }} src={activeImage} alt={productName} fetchPriority="high" decoding="async" tabIndex={0} role="button" aria-label={store.language === 'ar' ? 'تكبير صورة المنتج' : 'Enlarge product image'} onClick={() => { if (window.matchMedia('(hover: none)').matches) setImageOverlayOpen(true) }} onKeyDown={(event) => { if ((event.key === 'Enter' || event.key === ' ') && window.matchMedia('(hover: none)').matches) { event.preventDefault(); setImageOverlayOpen(true) } }} onLoad={(event) => { const image = event.currentTarget; setMainImageLoaded(true); setLowResolutionImage(image.naturalWidth < 2500 || image.naturalHeight < 2500) }} onError={() => setMainImageLoaded(true)}/></figure> : <div className="detail-main-image detail-image-placeholder" aria-hidden="true"/>}{galleryImages.length > 1 && <div className="detail-thumbnails" aria-label={t('inlineText122')}>{galleryImages.map((image, index) => <button type="button" className={activeImage === image.src ? 'is-active' : ''} key={image.src} aria-label={`${t('inlineText123')} ${index + 1}`} aria-pressed={activeImage === image.src} onClick={() => { setSelectedImage(image.src); setMainImageLoaded(false); setLowResolutionImage(false) }}><img src={image.thumbnail || image.src} alt="" loading="lazy" decoding="async"/></button>)}</div>}{imageOverlayOpen && <div className="product-image-overlay" role="dialog" aria-modal="true" aria-label={productName} onClick={(event) => { if (event.target === event.currentTarget) { setImageOverlayOpen(false); mainImageRef.current?.focus() } }}><button type="button" aria-label={store.language === 'ar' ? 'إغلاق الصورة' : 'Close image'} onClick={() => { setImageOverlayOpen(false); mainImageRef.current?.focus() }}>×</button><img src={activeImage} alt={productName}/></div>}</div>
      <section className="detail-copy"><p className="eyebrow">{t('collections')} / ROVANDA</p><div className="detail-title-row"><h1>{productName}</h1><button type="button" className={`detail-wishlist ${saved ? 'is-saved' : ''}`} aria-label={saved ? t('removeFromWishlist') : t('saveToWishlist')} aria-pressed={saved} onClick={toggleSaved}><svg viewBox="0 0 24 24"><path d="M20.5 8.8c0 5.1-8.5 10.2-8.5 10.2S3.5 13.9 3.5 8.8A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8.5 1.8Z"/></svg></button></div>{product.rating > 0 && <p className="detail-rating" aria-label={`${product.rating.toFixed(1)} ${t('ratingOutOfFive')}`}>{Array.from({ length: 5 }, (_, index) => product.rating - index >= 0.75 ? '★' : product.rating - index >= 0.25 ? '⯪' : '☆').join('')} <small>{product.rating.toFixed(1)} · {product.reviewCount ?? 0} {t('reviewCount')}</small></p>}{store.language === 'ar' && product.languageAvailability?.ar === false && <p className="translation-note" dir="rtl">لا توجد ترجمة عربية مسجلة لهذا المنتج في ووردبريس.</p>}<p className="detail-subtitle">{productSubtitle}</p><div className="detail-price">{isVariable && !selectedOption ? sizes.length ? `${t('from')} ${money(displayPrice, store.language)}` : (t('inlineText124')) : money(displayPrice, store.language)} {selectedOption?.regularPrice && selectedOption.regularPrice > selectedOption.price ? <del>{money(selectedOption.regularPrice, store.language)}</del> : product.oldPrice && !isVariable && <del>{money(product.oldPrice, store.language)}</del>}</div><p className="detail-description">{productDescription}</p>
        {isVariable && sizes.length > 0 && <label className="size-select"><span>{t('size')}</span><select value={size} onChange={(event) => setSize(event.target.value)} aria-label={t('size')}><option value="" disabled>{t('inlineText125')}</option>{sizes.map((option) => <option value={String(option.variationId)} key={option.variationId} disabled={!option.available}>{option.label} · {money(option.price, store.language)}{option.regularPrice && option.regularPrice > option.price ? ` (${money(option.regularPrice, store.language)})` : ''}{!option.available ? (t('inlineText126')) : ''}</option>)}</select></label>}
        {!isVariable && product.size[store.language] && <p className="detail-size-note"><b>{t('size')}:</b> {product.size[store.language]}</p>}
        {isVariable && variationState?.failed && <p role="status">{t('inlineText127')}</p>}
        {isVariable && variationState && !variationState.failed && sizes.length === 0 && <p role="status">{t('inlineText128')}</p>}
        {selectedOption?.available === false && <p className="stock-status" role="status">{t('outOfStock')}</p>}
        <div className="detail-buy"><div className="quantity-control"><button type="button" aria-label={t('decrease')} onClick={() => setQuantity((n) => Math.max(1, n - 1))}>−</button><span>{quantity}</span><button type="button" aria-label={t('increase')} onClick={() => setQuantity((n) => Math.min(stockLimit ?? Number.MAX_SAFE_INTEGER, n + 1))} disabled={stockLimit !== undefined && quantity >= stockLimit}>+</button></div><div className="detail-actions"><button type="button" className="detail-add-button" onClick={add} disabled={!canPurchase}>{t('add')} · {selectedOption ? money(selectedOption.price * quantity, store.language) : money(0, store.language)}</button><button type="button" className="dark-button" onClick={buyNow} disabled={!canPurchase}>{t('buyNow')}</button></div></div>
        <div className="detail-accordions"><details open><summary>{t('productDetails')}</summary><p>{productDescription}</p></details><details><summary>{t('delivery')}</summary><p>{t('deliveryText')}</p></details></div>
      </section>
    </div><ProductReviews product={product}/>{related.length > 0 && <section className="related-products"><div className="section-title-row"><h2>{t('youMayLike')}</h2></div><div className="product-grid">{related.map((item) => <ProductCard key={item.id} product={item}/>)}</div></section>}
  </main>
}
