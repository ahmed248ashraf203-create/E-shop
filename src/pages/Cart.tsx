import { useEffect, useState } from 'react'
import { useCatalog } from '../context/catalog-state'
import { Link } from '../context/RouterContext'
import { useStore } from '../context/store-state'
import { useCopy } from '../i18n'
import { money } from '../utils'
import { applyStoreCoupon, summarizeStoreCoupon } from '../data/wordpressCommerce'
import { findCatalogProductById, getProductSlug } from '../data/catalog'

export function Cart() {
  const { products } = useCatalog()
  const store = useStore()
  const t = useCopy(store.language)
  const [code, setCode] = useState(() => new URLSearchParams(window.location.search).get('coupon') ?? sessionStorage.getItem('rovanda-applied-coupon') ?? '')
  const [couponCode, setCouponCode] = useState(() => new URLSearchParams(window.location.search).get('coupon') ?? sessionStorage.getItem('rovanda-applied-coupon') ?? '')
  const [couponDiscount, setCouponDiscount] = useState(0)
  const [couponPercent, setCouponPercent] = useState(0)
  const [serverSubtotal, setServerSubtotal] = useState<number | null>(null)
  const [couponMessage, setCouponMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [couponRevision, setCouponRevision] = useState(0)
  useEffect(() => {
    if (!couponCode) return
    let active = true
    applyStoreCoupon(store.cart, couponCode).then((cart) => {
      if (!active) return
      const summary = summarizeStoreCoupon(cart)
      const discount = summary.discount
      setCouponDiscount(discount)
      setCouponPercent(summary.percent)
      setServerSubtotal(summary.subtotal || null)
      setCouponMessage(summary.percent
        ? (store.language === 'en' ? `Coupon applied · ${summary.percent}% off` : `تم تطبيق الكوبون · خصم ${summary.percent}٪`)
        : (store.language === 'en' ? `Coupon applied · ${money(discount, store.language)} off` : `تم تطبيق الكوبون · خصم ${money(discount, store.language)}`))
      sessionStorage.setItem('rovanda-applied-coupon', couponCode)
      sessionStorage.setItem('rovanda-applied-coupon-discount', String(discount))
      sessionStorage.setItem('rovanda-applied-coupon-percent', String(summary.percent))
      sessionStorage.setItem('rovanda-applied-coupon-subtotal', String(summary.subtotal))
    }).catch((reason: unknown) => {
      if (!active) return
      setCouponCode('')
      setCouponDiscount(0)
      setCouponPercent(0)
      setServerSubtotal(null)
      sessionStorage.removeItem('rovanda-applied-coupon')
      sessionStorage.removeItem('rovanda-applied-coupon-discount')
      sessionStorage.removeItem('rovanda-applied-coupon-percent')
      sessionStorage.removeItem('rovanda-applied-coupon-subtotal')
      setCouponMessage(reason instanceof Error ? reason.message : store.language === 'en' ? 'This coupon is not valid.' : 'كود الخصم غير صالح.')
    }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [couponCode, couponRevision, store.cart, store.language])
  const syncCouponAfterEdit = () => {
    if (!couponCode) return
    setCouponDiscount(0)
    setCouponPercent(0)
    setServerSubtotal(null)
    sessionStorage.removeItem('rovanda-applied-coupon-discount')
    sessionStorage.removeItem('rovanda-applied-coupon-percent')
    sessionStorage.removeItem('rovanda-applied-coupon-subtotal')
    setCouponMessage('')
    setBusy(true)
  }
  const changeQuantity = (item: (typeof store.cart)[number], quantity: number) => {
    syncCouponAfterEdit()
    store.changeQuantity(item.productId, quantity, item.variant, item.variantId)
  }
  const removeItem = (item: (typeof store.cart)[number], productName: string) => {
    syncCouponAfterEdit()
    store.removeFromCart(item.productId, item.variant, item.variantId)
    store.notify(t('removed') + '::' + productName)
  }
  const apply = () => {
    if (!code.trim()) {
      setCouponCode('')
      setCouponDiscount(0)
      setCouponPercent(0)
      setServerSubtotal(null)
      setCouponMessage('')
      setBusy(false)
      sessionStorage.removeItem('rovanda-applied-coupon')
      sessionStorage.removeItem('rovanda-applied-coupon-discount')
      sessionStorage.removeItem('rovanda-applied-coupon-percent')
      sessionStorage.removeItem('rovanda-applied-coupon-subtotal')
      return
    }
    setBusy(true)
    setCouponCode(code.trim())
    setCouponDiscount(0)
    setCouponMessage('')
    setCouponRevision((revision) => revision + 1)
  }
  const shownDiscount = busy ? 0 : couponDiscount
  const shownSubtotal = serverSubtotal ?? store.subtotal
  const total = Math.max(0, shownSubtotal - shownDiscount)

  return <main className="cart-page section-wrap">
    <div className="breadcrumbs"><Link to="/">{t('home')}</Link><span>/</span><b>{t('cart')}</b></div><h1>{t('cart')}</h1>
    {!store.cart.length ? <div className="empty-state cart-empty"><span>□</span><h2>{t('emptyCart')}</h2><p>{t('emptyCartText')}</p><Link className="dark-button" to="/collections">{t('continueShopping')} →</Link></div> : <div className="cart-layout">
      <section className="cart-lines"><div className="cart-table-head"><span>{t('shopAll')}</span><span>{t('quantity')}</span><span>{t('total')}</span></div>
        {store.cart.map((item, index) => {
          const product = findCatalogProductById(products, item.productId)
          if (!product) return <article className="cart-line cart-line-unavailable" key={`${item.productId}-unavailable-${index}`}><div className="cart-image cart-image-placeholder" aria-hidden="true">□</div><div className="cart-product"><b>{store.language === 'en' ? 'Product unavailable' : 'المنتج غير متاح'}</b><small>{item.variant || item.productId}</small><button type="button" onClick={() => removeItem(item, store.language === 'en' ? 'Product unavailable' : 'المنتج غير متاح')}>{t('remove')}</button></div><div className="quantity-control"><button aria-label={t('decrease')} onClick={() => changeQuantity(item, item.quantity - 1)}>−</button><span>{item.quantity}</span><button aria-label={t('increase')} onClick={() => changeQuantity(item, item.quantity + 1)}>+</button></div><strong className="line-total">—</strong></article>
          const unitPrice = item.variantPrice ?? product.localizedPrices?.[store.language] ?? product.price
          const lineTotal = unitPrice * item.quantity * (1 - item.discountPercent / 100)
          const itemKey = item.productId + '-' + (item.variantId ?? item.variant ?? '') + '-' + index
          return <article className="cart-line" key={itemKey}>
            <Link to={'/products/' + getProductSlug(product, store.language)} className="cart-image">{product.image ? <img src={product.image} alt={product.name[store.language]} loading="lazy" decoding="async"/> : <span className="cart-image-placeholder" aria-hidden="true"/>}</Link>
            <div className="cart-product"><Link to={'/products/' + getProductSlug(product, store.language)}>{product.name[store.language]}</Link><small>{item.variant || product.subtitle[store.language]}</small>{item.discountPercent > 0 && <small className="set-badge">{t('setSaving')} · {item.discountPercent}%</small>}<button type="button" onClick={() => removeItem(item, product.name[store.language])}>{t('remove')}</button></div>
            <div className="quantity-control"><button aria-label={t('decrease')} onClick={() => { changeQuantity(item, item.quantity - 1); store.notify(t('cartUpdated')) }}>−</button><span>{item.quantity}</span><button aria-label={t('increase')} onClick={() => { changeQuantity(item, item.quantity + 1); store.notify(t('cartUpdated')) }}>+</button></div>
            <strong className="line-total">{money(lineTotal, store.language)}</strong>
          </article>
        })}
        <Link className="continue-link" to="/collections">← {t('continueShopping')}</Link>
      </section>
      <aside className="summary-card"><h2>{t('cart')}</h2><div className="shipping-progress"><span>↗</span><p>{store.language === 'en' ? 'Delivery is calculated for your governorate at checkout.' : 'هنحسب التوصيل حسب محافظتك في صفحة إتمام الطلب.'}</p></div>
        <div className="coupon-box"><label>{t('promoCode')}</label><div><input value={code} onChange={(event) => setCode(event.target.value)} placeholder={t('codeHint')}/><button type="button" onClick={() => void apply()} disabled={busy}>{busy ? '…' : t('apply')}</button></div>{couponMessage && <small role="status">{couponMessage}</small>}</div>
        <div className="summary-rows"><div><span>{t('subtotal')}</span><b>{money(shownSubtotal, store.language)}</b></div>{shownDiscount > 0 && <div className="saving-row"><span>{t('discount')}{couponPercent ? ` (${couponPercent}%)` : ''}</span><b>− {money(shownDiscount, store.language)}</b></div>}<div><span>{t('deliveryFee')}</span><b>{store.language === 'en' ? 'Calculated at checkout' : 'يُحسب عند إتمام الطلب'}</b></div><div className="summary-total"><span>{t('total')}</span><b>{money(total, store.language)}</b></div></div>
        <p className="tax-note">{store.language === 'en' ? 'Delivery is calculated by governorate at checkout.' : 'التوصيل يُحسب حسب المحافظة في صفحة إتمام الطلب.'}</p>
        <Link to={couponCode ? '/checkout?coupon=' + encodeURIComponent(couponCode) : '/checkout'} className="dark-button full-button">{t('proceed')} →</Link>
      </aside>
    </div>}
  </main>
}
