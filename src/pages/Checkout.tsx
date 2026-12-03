import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from '../context/RouterContext'
import { useCatalog } from '../context/catalog-state'
import { useStore } from '../context/store-state'
import { useCopy } from '../i18n'
import { money } from '../utils'
import { fetchGovernorates, getCustomerToken, placeStoreOrder, quoteStoreShipping, selectStoreShipping, summarizeStoreCoupon, type Governorate, type ShippingRate, type StoreAddress } from '../data/wordpressCommerce'
import { findCatalogProductById } from '../data/catalog'

type Fields = StoreAddress & { phone_secondary: string; note: string }
const emptyFields: Fields = { first_name: '', last_name: '', company: '', address_1: '', address_2: '', city: '', state: '', postcode: '', country: 'EG', phone: '', phone_secondary: '', email: '', note: '' }
const fromMinor = (value?: string, unit = 2) => Number(value ?? 0) / (10 ** unit)

export function Checkout() {
  const { products } = useCatalog()
  const store = useStore()
  const t = useCopy(store.language)
  const couponCode = new URLSearchParams(window.location.search).get('coupon') ?? sessionStorage.getItem('rovanda-applied-coupon') ?? ''
  const [fields, setFields] = useState<Fields>(emptyFields)
  const [governorates, setGovernorates] = useState<Governorate[]>([])
  const [governorateQuery, setGovernorateQuery] = useState('')
  const [accountApiReady, setAccountApiReady] = useState(false)
  const [governoratesError, setGovernoratesError] = useState('')
  const [rates, setRates] = useState<ShippingRate[]>([])
  const [selectedRate, setSelectedRate] = useState<ShippingRate | null>(null)
  const [serverTotal, setServerTotal] = useState<number | null>(null)
  const [serverSubtotal, setServerSubtotal] = useState<number | null>(() => {
    const cached = Number(sessionStorage.getItem('rovanda-applied-coupon-subtotal') ?? 0)
    return couponCode && cached > 0 ? cached : null
  })
  const [serverDiscount, setServerDiscount] = useState(() => couponCode ? Number(sessionStorage.getItem('rovanda-applied-coupon-discount') ?? 0) : 0)
  const [serverDiscountPercent, setServerDiscountPercent] = useState(() => couponCode ? Number(sessionStorage.getItem('rovanda-applied-coupon-percent') ?? 0) : 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [placed, setPlaced] = useState<{ number: string; guest: boolean } | null>(null)
  const quoteSequence = useRef(0)

  useEffect(() => {
    let active = true
    fetchGovernorates().then((items) => { if (active) { setGovernorates(items); setAccountApiReady(true) } }).catch((reason: unknown) => {
      if (active) setGovernoratesError(reason instanceof Error ? reason.message : 'Could not load governorates from WordPress.')
    })
    return () => { active = false }
  }, [])

  const update = (key: keyof Fields, value: string) => setFields((current) => ({ ...current, [key]: value }))
  const address = (state = fields.state): StoreAddress => ({
    first_name: fields.first_name.trim(), last_name: fields.last_name.trim(), company: fields.company.trim(),
    address_1: fields.address_1.trim(), address_2: fields.address_2.trim(), city: fields.city.trim(),
    state: state.trim(), postcode: fields.postcode.trim() || '00000', country: 'EG',
    phone: fields.phone.trim(), phone_secondary: fields.phone_secondary.trim(), email: fields.email.trim(),
  })

  const onGovernorate = async (state: string) => {
    const sequence = ++quoteSequence.current
    setFields((current) => ({ ...current, state }))
    setRates([])
    setSelectedRate(null)
    setServerTotal(null)
    setServerSubtotal(null)
    setServerDiscount(0)
    setServerDiscountPercent(0)
    setError('')
    if (!state || !store.cart.length) return
    setBusy(true)
    try {
      const quote = await quoteStoreShipping(store.cart, address(state), couponCode)
      if (sequence !== quoteSequence.current) return
      setRates(quote.rates)
      setServerDiscount(quote.discount)
      setServerDiscountPercent(quote.discountPercent)
      setServerSubtotal(quote.subtotal || null)
      setServerTotal(quote.total)
      if (couponCode) {
        sessionStorage.setItem('rovanda-applied-coupon-discount', String(quote.discount))
        sessionStorage.setItem('rovanda-applied-coupon-percent', String(quote.discountPercent))
        sessionStorage.setItem('rovanda-applied-coupon-subtotal', String(quote.subtotal))
      }
      const initial = quote.rates.find((rate) => rate.selected)
      if (initial) {
        const cart = await selectStoreShipping(initial)
        if (sequence !== quoteSequence.current) return
        setSelectedRate(initial)
        setServerTotal(fromMinor(cart.totals?.total_price, cart.totals?.currency_minor_unit ?? 2))
        const summary = summarizeStoreCoupon(cart)
        setServerSubtotal(summary.subtotal || null)
        setServerDiscount(summary.discount)
        setServerDiscountPercent(summary.percent)
      }
    } catch (reason) {
      if (sequence === quoteSequence.current) setError(reason instanceof Error ? reason.message : 'Could not retrieve delivery rates for this governorate.')
    } finally {
      if (sequence === quoteSequence.current) setBusy(false)
    }
  }

  const typeGovernorate = (value: string) => {
    setGovernorateQuery(value)
    if (governorates.length) {
      const match = governorates.find((item) => item.name.toLocaleLowerCase() === value.trim().toLocaleLowerCase() || item.name_ar?.toLocaleLowerCase() === value.trim().toLocaleLowerCase() || item.code.toLocaleLowerCase() === value.trim().toLocaleLowerCase())
      if (!match) {
        quoteSequence.current += 1
        setFields((current) => ({ ...current, state: '' }))
        setRates([])
        setSelectedRate(null)
        setServerTotal(null)
        setServerSubtotal(null)
        setServerDiscount(0)
        setServerDiscountPercent(0)
        setBusy(false)
        setError('')
        return
      }
      void onGovernorate(match.code)
      return
    }
    update('state', value)
  }

  const chooseRate = async (rate: ShippingRate) => {
    setBusy(true)
    setError('')
    try {
      const cart = await selectStoreShipping(rate)
      setSelectedRate(rate)
      setServerTotal(fromMinor(cart.totals?.total_price, cart.totals?.currency_minor_unit ?? 2))
      const summary = summarizeStoreCoupon(cart)
      setServerSubtotal(summary.subtotal || null)
      setServerDiscount(summary.discount)
      setServerDiscountPercent(summary.percent)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not select this delivery option.')
    } finally {
      setBusy(false)
    }
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (governorates.length && !fields.state) {
      setError(store.language === 'en' ? 'Choose a governorate from the suggestions.' : 'اختاري المحافظة من الاقتراحات.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const order = await placeStoreOrder(store.cart, address(), fields.note.trim(), selectedRate ?? undefined, couponCode)
      setPlaced({ number: String(order.order_id), guest: !getCustomerToken() })
      store.clearCart()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not place the order. Please check your details and try again.')
    } finally {
      setBusy(false)
    }
  }

  if (placed) return <main className="checkout-success section-wrap">
    <span>✓</span><p className="eyebrow">ROVANDA · #{placed.number}</p><h1>{t('orderSuccess')}</h1>
    {placed.guest && <div className="guest-order-next"><p>{store.language === 'ar' ? 'تم استلام طلبك كضيف. سجّلي حسابًا أو ادخلي لحسابك عشان تتابعي طلباتك وتشوفي تفاصيل الطلب.' : 'Your order was placed as a guest. Create an account or sign in to see and track your orders.'}</p><div><Link to="/account?mode=register" className="dark-button">{store.language === 'ar' ? 'إنشاء حساب' : 'Create an account'}</Link><Link to="/account?mode=login" className="light-button">{store.language === 'ar' ? 'تسجيل الدخول' : 'Sign in'}</Link></div></div>}
    <Link to="/collections" className="continue-link">{t('continueShopping')} →</Link>
  </main>

  if (!store.cart.length) return <main className="checkout-page section-wrap"><div className="breadcrumbs"><Link to="/">{t('home')}</Link><span>/</span><b>{t('checkout')}</b></div><div className="empty-state"><h1>{t('emptyCart')}</h1><Link to="/collections" className="dark-button">{t('continueShopping')}</Link></div></main>

  return <main className="checkout-page section-wrap">
    <div className="breadcrumbs"><Link to="/cart">{t('cart')}</Link><span>/</span><b>{t('checkout')}</b></div>
    <div className="checkout-heading"><div><p className="eyebrow">{store.language === 'en' ? 'Guest checkout is welcome' : 'يمكنك إتمام الطلب كضيف'}</p><h1>{t('checkout')}</h1></div><div className="checkout-steps"><span>01 · {t('cart')}</span><b>02 · {t('shippingAddress')}</b><span>03 · {store.language === 'en' ? 'Complete' : 'التأكيد'}</span></div></div>
    <div className="checkout-layout">
      <form className="checkout-form" onSubmit={submit}>
        <section className="checkout-section"><h2><i>01</i>{t('contactInfo')}</h2><div className="form-grid">
          <label>{t('firstName')} *<input required autoComplete="given-name" value={fields.first_name} onChange={(event) => update('first_name', event.target.value)}/></label>
          <label>{t('lastName')} *<input required autoComplete="family-name" value={fields.last_name} onChange={(event) => update('last_name', event.target.value)}/></label>
          <label>{t('email')} <span className="optional-label">({accountApiReady ? (store.language === 'en' ? 'optional' : 'اختياري') : (store.language === 'en' ? 'required until the WordPress extension is active' : 'مطلوب لحين تفعيل إضافة ووردبريس')})</span><input type="email" required={!accountApiReady} autoComplete="email" value={fields.email} onChange={(event) => update('email', event.target.value)}/></label>
          <label>{t('phone')} *<input type="tel" required autoComplete="tel" value={fields.phone} onChange={(event) => update('phone', event.target.value)}/></label>
          <label>{store.language === 'en' ? 'Backup phone (optional)' : 'رقم هاتف احتياطي (اختياري)'}<input type="tel" autoComplete="tel-national" value={fields.phone_secondary} onChange={(event) => update('phone_secondary', event.target.value)}/></label>
        </div></section>
        <section className="checkout-section"><h2><i>02</i>{t('shippingAddress')}</h2><div className="form-grid">
          <label className="span-two">{t('address')} *<input required autoComplete="street-address" value={fields.address_1} onChange={(event) => update('address_1', event.target.value)}/></label>
          <label className="span-two">{t('apartment')}<input value={fields.address_2} onChange={(event) => update('address_2', event.target.value)}/></label>
          <label>{t('governorate')} *{governorates.length ? <input list="wp-governorates" required autoComplete="address-level1" value={governorateQuery} onChange={(event) => typeGovernorate(event.target.value)} placeholder={store.language === 'en' ? 'Start typing a governorate' : 'اكتبي اسم المحافظة'}/> : <input required autoComplete="address-level1" value={fields.state} onChange={(event) => update('state', event.target.value)} onBlur={(event) => void onGovernorate(event.target.value)} placeholder={store.language === 'en' ? 'Governorate' : 'المحافظة'}/ >}{governorates.length > 0 && <datalist id="wp-governorates">{governorates.map((item) => <option key={item.code} value={store.language === 'ar' ? item.name_ar ?? item.name : item.name} label={item.code}/>)}</datalist>}</label>
          <label>{t('city')} *<input required autoComplete="address-level2" value={fields.city} onChange={(event) => update('city', event.target.value)}/></label>
          <label>{store.language === 'en' ? 'Postal code (optional)' : 'الرمز البريدي (اختياري)'}<input autoComplete="postal-code" value={fields.postcode} onChange={(event) => update('postcode', event.target.value)}/></label>
          <label className="span-two">{t('notes')}<textarea rows={3} value={fields.note} onChange={(event) => update('note', event.target.value)}/></label>
        </div>
        {governoratesError && <p className="form-message form-message-warning">{store.language === 'en' ? 'Governorate suggestions need the Rovanda WordPress API extension. You can still enter the governorate manually.' : 'اقتراحات المحافظات تحتاج تفعيل إضافة API روفاندا على ووردبريس. يمكنك كتابة المحافظة يدويًا.'}</p>}
        {fields.state && <div className="shipping-options"><h3>{store.language === 'en' ? 'Delivery options for this governorate' : 'خيارات التوصيل للمحافظة'}</h3>{busy && !rates.length && <p>{store.language === 'en' ? 'Checking available delivery rates…' : 'جارٍ التحقق من أسعار التوصيل…'}</p>}{rates.length > 0 ? rates.map((rate) => <label className={'payment-choice ' + (selectedRate?.rate_id === rate.rate_id ? 'chosen' : '')} key={rate.package_id + ':' + rate.rate_id}><input type="radio" checked={selectedRate?.rate_id === rate.rate_id} onChange={() => void chooseRate(rate)}/><span><b>{rate.name}</b><small>{money(fromMinor(rate.price, rate.currency_minor_unit), store.language)}</small></span><i/></label>) : !busy && !governoratesError && <p>{store.language === 'en' ? 'WooCommerce has no delivery method for this governorate yet.' : 'لا توجد طريقة توصيل مفعلة لهذه المحافظة في إعدادات WooCommerce.'}</p>}</div>}
        </section>
        {error && <p className="form-message form-message-error" role="alert">{error}</p>}
        <button className="dark-button full-button" disabled={busy || !selectedRate}>{busy ? (store.language === 'en' ? 'Working…' : 'جارٍ التنفيذ…') : t('placeOrder')} →</button>
        <p className="privacy-note">{store.language === 'en' ? 'You can order without an account. Sign in or register afterward to view your order history.' : 'يمكنك الطلب من غير حساب. سجّلي الدخول أو أنشئي حسابًا بعد الطلب لمتابعة سجل طلباتك.'}</p>
      </form>
      <aside className="checkout-summary"><h2>{t('cart')}</h2>{store.cart.map((item, index) => { const product = findCatalogProductById(products, item.productId); if (!product) return <div className="checkout-item checkout-item-unavailable" key={item.productId + '-missing-' + index}><span>{store.language === 'en' ? 'Product unavailable' : 'المنتج غير متاح'}<small>{t('quantity')}: {item.quantity}</small></span></div>; return <div className="checkout-item" key={item.productId + '-' + (item.variant ?? '') + '-' + index}>{product.image ? <img src={product.image} alt="" loading="lazy" decoding="async"/> : <span className="checkout-item-image-placeholder" aria-hidden="true"/>}<span>{product.name[store.language]}{item.variant && <small> · {item.variant}</small>}<small>{t('quantity')}: {item.quantity}</small></span><b>{money((item.variantPrice ?? product.localizedPrices?.[store.language] ?? product.price) * item.quantity, store.language)}</b></div>})}<div className="summary-rows"><div><span>{t('subtotal')}</span><b>{money(serverSubtotal ?? store.subtotal, store.language)}</b></div>{serverDiscount > 0 && <div className="saving-row"><span>{serverDiscountPercent ? `${t('discount')} (${serverDiscountPercent}%)` : t('discount')}</span><b>− {money(serverDiscount, store.language)}</b></div>}<div><span>{t('deliveryFee')}</span><b>{selectedRate ? money(fromMinor(selectedRate.price, selectedRate.currency_minor_unit), store.language) : (store.language === 'en' ? 'Choose a governorate' : 'اختاري المحافظة')}</b></div><div className="summary-total"><span>{t('total')}</span><b>{serverTotal !== null ? money(serverTotal, store.language) : money(Math.max(0, (serverSubtotal ?? store.subtotal) + (selectedRate ? fromMinor(selectedRate.price, selectedRate.currency_minor_unit) : 0) - serverDiscount), store.language)}</b></div></div></aside>
    </div>
  </main>
}
