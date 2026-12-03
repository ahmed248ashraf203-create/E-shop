import { useEffect, useState } from 'react'
import type { Product } from '../data/catalog'
import { Link } from '../context/RouterContext'
import { useRouter } from '../context/router-state'
import { useStore } from '../context/store-state'
import { useCopy } from '../i18n'
import { money } from '../utils'
import { fetchProductVariations, fetchVariationPrices, type StoreVariation } from '../data/wordpressCommerce'

export function ProductCard({ product }: { product: Product }) {
  const { language, addToCart, notify, wishlistIds, toggleWishlist } = useStore()
  const store = useStore()
  const { navigate } = useRouter()
  const [imageLoaded, setImageLoaded] = useState(false)
  const [lowResolutionImage, setLowResolutionImage] = useState(false)
  const [selectedSize, setSelectedSize] = useState('')
  const [variationPrice, setVariationPrice] = useState<{ label: string; price: number } | null>(null)
  const [variationResult, setVariationResult] = useState<{ key: string; options: StoreVariation[]; failed: boolean } | null>(null)
  const t = useCopy(language)
  const variationKey = `${product.id}:${language}`
  const storeProductId = product.localizedIds?.[language] ?? product.id
  useEffect(() => {
    if (!product.requiresOptions) return
    let active = true
    fetchProductVariations(storeProductId, language).then(
      (options) => { if (active) setVariationResult({ key: variationKey, options, failed: false }) },
      () => { if (active) setVariationResult({ key: variationKey, options: [], failed: true }) },
    )
    return () => { active = false }
  }, [product.id, storeProductId, product.requiresOptions, language, variationKey])
  const currentVariationResult = variationResult?.key === variationKey ? variationResult : null
  const sizes = product.requiresOptions ? currentVariationResult?.options ?? [] : product.sizes ?? []
  const selectedOption = sizes.find((option) => option.label === selectedSize)
  const needsOption = Boolean(product.requiresOptions || sizes.length > 0)
  useEffect(() => {
    if (!selectedOption?.variationId) return
    let active = true
    fetchVariationPrices([selectedOption]).then((options) => {
      if (active) setVariationPrice({ label: selectedOption.label, price: options[0]?.price ?? selectedOption.price })
    })
    return () => { active = false }
  }, [selectedOption])
  const unitPrice = selectedOption
    ? variationPrice?.label === selectedOption.label ? variationPrice.price : selectedOption.price
    : needsOption ? undefined : (product.localizedPrices?.[language] ?? product.price)
  const displayPrice = unitPrice ?? (needsOption ? sizes.filter((option) => option.available !== false).reduce<number | undefined>((lowest, option) => lowest === undefined || option.price < lowest ? option.price : lowest, undefined) : undefined)
  const available = selectedOption?.available ?? product.available !== false
  const add = () => { if (needsOption && !selectedOption) return; if (!available || unitPrice === undefined) return; addToCart(storeProductId, 1, 0, selectedOption?.label, unitPrice, selectedOption?.variation, selectedOption?.variationId); notify(`${t('added')}::${product.name[language]}`) }
  const saved = wishlistIds.includes(product.id)
  const buyNow = () => { if (needsOption && !selectedOption) return; if (!available || unitPrice === undefined) return; addToCart(storeProductId, 1, 0, selectedOption?.label, unitPrice, selectedOption?.variation, selectedOption?.variationId); store.setCartOpen(false); navigate('/checkout') }
  const toggleSaved = () => { toggleWishlist(product.id); notify(saved ? t('removedFromWishlist') : t('savedToWishlist')) }
  return <article className="product-card">
    <div className="product-image-frame"><Link className="product-image" to={`/products/${product.slug}`}>{product.image ? <img className={`${imageLoaded ? 'image-loaded' : 'image-loading'}${lowResolutionImage ? ' low-resolution-photo' : ''}`} src={product.image} alt={product.name[language]} loading="lazy" decoding="async" onLoad={(event) => { setImageLoaded(true); setLowResolutionImage(event.currentTarget.naturalWidth < 2500 || event.currentTarget.naturalHeight < 2500) }} onError={() => setImageLoaded(true)}/> : <span className="product-image-fallback" aria-hidden="true"/>}{product.tag && <span className="product-tag">{product.tag[language]}</span>}<span className="quick-view">↗</span></Link><button type="button" className={`wishlist-toggle ${saved ? 'is-saved' : ''}`} aria-label={saved ? t('removeFromWishlist') : t('saveToWishlist')} aria-pressed={saved} onClick={toggleSaved}><svg viewBox="0 0 24 24"><path d="M20.5 8.8c0 5.1-8.5 10.2-8.5 10.2S3.5 13.9 3.5 8.8A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8.5 1.8Z"/></svg></button></div>
    <div className="product-meta"><Link to={`/products/${product.slug}`} className="product-name">{product.name[language]}</Link>{product.rating > 0 && <span className="rating">★★★★★ <small>{product.rating.toFixed(1)}</small></span>}</div>
    {language === 'ar' && product.languageAvailability?.ar === false && <small className="translation-note" dir="rtl">الترجمة العربية غير متاحة لهذا المنتج.</small>}
    <p className="product-subtitle">{product.subtitle[language]}</p>
    {!product.requiresOptions && product.size[language] && <p className="product-size-note">{language === 'en' ? 'Size' : 'المقاس'}: {product.size[language]}</p>}
    {needsOption && sizes.length > 0 && <label className="product-size-picker"><span>{language === 'en' ? 'Size and price' : 'المقاس والسعر'}</span><select value={selectedSize} onChange={(event) => setSelectedSize(event.target.value)}><option value="">{language === 'en' ? 'Select a size' : 'اختاري المقاس'}</option>{sizes.map((option) => <option key={option.variationId ?? option.label} value={option.label} disabled={option.available === false}>{option.label} · {money(option.price, language)}{option.available === false ? (language === 'en' ? ' · Out of stock' : ' · غير متوفر') : ''}</option>)}</select></label>}
    {product.requiresOptions && currentVariationResult?.failed && <small className="product-size-note">{language === 'en' ? 'Sizes unavailable' : 'المقاسات غير متاحة الآن'}</small>}
    {product.requiresOptions && !currentVariationResult && <small className="product-size-note">{language === 'en' ? 'Loading sizes and prices…' : 'جاري تحميل المقاسات والأسعار…'}</small>}
    <div className="product-prices"><strong>{displayPrice === undefined ? (language === 'en' ? 'Price unavailable' : 'السعر غير متاح') : money(displayPrice, language)}</strong>{product.oldPrice && !needsOption && <del>{money(product.oldPrice, language)}</del>}</div>
    {!available && <small className="product-size-note" role="status">{t('outOfStock')}</small>}
    <div className="product-card-actions"><button type="button" className="outline-add" onClick={add} disabled={!available || needsOption && !selectedOption}>{t('add')} <span>＋</span></button><button type="button" className="dark-button product-card-buy-now" onClick={buyNow} disabled={!available || needsOption && !selectedOption}>{t('buyNow')}</button></div>
  </article>
}
