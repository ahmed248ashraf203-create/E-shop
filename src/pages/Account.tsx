import { useEffect, useState, type FormEvent } from 'react'
import { Link } from '../context/RouterContext'
import { useRouter } from '../context/router-state'
import { useStore } from '../context/store-state'
import { useCopy } from '../i18n'
import { accountRequest, claimGuestOrder, getGuestOrder, type AuthResult, type Customer, type CustomerOrder, WordPressApiError } from '../data/wordpressCommerce'
import { useAuth } from '../context/auth-context'
import './Account.css'

type Mode = 'login' | 'register' | 'reset'
type ProfileAddress = { phone?: string; address_1?: string; address_2?: string; city?: string; state?: string; postcode?: string; country?: string }
type ProfileResponse = { customer: Customer; addresses?: { billing?: ProfileAddress; shipping?: ProfileAddress } }

export function Account() {
  const store = useStore()
  const { language } = store
  const { status: authStatus, customer, refreshSession, setCustomer, signOut } = useAuth()
  const authenticated = authStatus === 'authenticated'
  const t = useCopy(language)
  const { path } = useRouter()
  const requestedMode = new URLSearchParams(path.split('?')[1] ?? '').get('mode')
  const [mode, setMode] = useState<Mode>(requestedMode === 'register' ? 'register' : 'login')
  const [addresses, setAddresses] = useState<ProfileResponse['addresses']>()
  const [orders, setOrders] = useState<CustomerOrder[]>([])
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [emailAlreadyRegistered, setEmailAlreadyRegistered] = useState(false)

  useEffect(() => {
    if (authStatus !== 'authenticated') return
    let active = true
    Promise.all([accountRequest<ProfileResponse>('me'), accountRequest<CustomerOrder[]>('orders')]).then(([profile, history]) => {
      if (!active) return
      setCustomer(profile.customer)
      setAddresses(profile.addresses)
      setOrders(history)
    }).catch((reason: unknown) => {
      if (!active) return
      setError(t('networkError'))
      if (reason instanceof WordPressApiError && [401, 403].includes(reason.status)) {
        void refreshSession().catch(() => undefined)
      }
    })
    return () => { active = false }
  }, [authStatus, refreshSession, setCustomer, t])

  const authenticate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const registering = mode === 'register'
    setBusy(true); setError(''); setMessage(''); setEmailAlreadyRegistered(false)
    try {
      const result = await accountRequest<AuthResult>(registering ? 'register' : 'login', registering
        ? { first_name: firstName, last_name: lastName, email, password }
        : { email, password })
      if (!result.customer) throw new Error('The account service did not return a customer profile.')
      const session = await refreshSession()
      if (!session.authenticated || !session.nonce || !session.customer) throw new Error('WordPress accepted the sign-in, but the session cookie could not be confirmed. Check the configured API origin and credentialed CORS settings.')
      if (getGuestOrder()) {
        try {
          await claimGuestOrder(session.customer)
        } catch {
          setError(t('networkError'))
        }
      }
      setCustomer(session.customer)
      setPassword('')
      setMessage(registering
        ? (t('inlineText037'))
        : (t('inlineText038')))
      store.notify(registering
        ? (t('inlineText039'))
        : (t('inlineText040')))
    } catch (reason) {
      const detail = reason instanceof Error ? reason.message : ''
      const apiError = reason instanceof WordPressApiError ? reason : null
      const isDuplicateEmail = apiError?.status === 409 || ['rovanda_email_exists', 'registration-error-email-exists', 'email_exists'].includes(apiError?.code ?? '')
      setEmailAlreadyRegistered(isDuplicateEmail)
      if (isDuplicateEmail) {
        setError(t('inlineText041'))
        return
      }
      setError(/rest_no_route|no route|404|not configured/i.test(detail) ? t('accountApiUnavailable') : t('networkError'))
    } finally {
      setBusy(false)
    }
  }

  const resetPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true); setError(''); setMessage('')
    try {
      const result = await accountRequest<{ message: string }>('password-reset', { email })
      setMessage(result.message)
    } catch {
      setError(t('networkError'))
    } finally {
      setBusy(false)
    }
  }

  const logout = async () => {
    try { await accountRequest('logout', {}) } catch { /* Clear this browser session even if WordPress is offline. */ }
    signOut()
    setCustomer(null)
    setAddresses(undefined)
    setOrders([])
    setMessage('')
  }

  const formatDate = (value: string) => value ? new Intl.DateTimeFormat(t('inlineText042'), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value)) : ''
  const formatPrice = (value: string, currency: string) => new Intl.NumberFormat(t('inlineText043'), { style: 'currency', currency: currency || 'EGP', maximumFractionDigits: 2 }).format(Number(value) || 0)

  if (authStatus === 'initializing') return <main className="account-page section-wrap" aria-busy="true"><div className="account-auth"><div className="skeleton-block"/><div className="skeleton-block"/></div></main>

  return <main className="account-page section-wrap">
    <div className="breadcrumbs"><Link to="/">{t('home')}</Link><span>/</span><b>{t('account')}</b></div>
    {authenticated ? <div className="account-profile">
      <div className="account-profile-heading"><div><p className="eyebrow">ROVANDA · {t('inlineText044')}</p><h1>{t('inlineText045')}</h1><p>{customer?.first_name ? (t('inlineText046')) + customer.first_name : customer?.email}</p>{error && <p className="form-message form-message-error" role="alert">{error}</p>}{message && <p className="form-message" role="status">{message}</p>}</div><button className="light-button account-logout" onClick={() => void logout()}>{t('inlineText047')}</button></div>
      <section className="account-orders"><div className="account-section-heading"><div><p className="eyebrow">{t('inlineText048')}</p><h2>{t('inlineText049')}</h2></div><span>{orders.length} {t('inlineText050')}</span></div>
        {orders.length ? <div className="account-order-list">{orders.map((order) => <article className="account-order" key={order.id}><div className="account-order-top"><div><small>{t('inlineText051')}</small><h3>#{order.number}</h3></div><span className={'order-status status-' + order.status}>{order.status.replaceAll('-', ' ')}</span></div><div className="account-order-items">{order.items.map((item, index) => <div className="account-order-item" key={order.id + '-' + index}>{item.image?.trim() ? <img src={item.image} alt="" loading="lazy"/> : <span className="account-order-image-placeholder" aria-hidden="true"/>}<span>{item.name}<small>{t('inlineText052')} · {item.quantity}</small></span><b>{formatPrice(item.total, order.currency)}</b></div>)}</div><div className="account-order-footer"><span>{formatDate(order.date)}</span><b>{formatPrice(order.total, order.currency)}</b></div><div className="order-shipping-details"><p><b>{language === 'ar' ? 'طريقة الشحن' : 'Shipping method'}:</b> {order.shipping_method_title} · {Number(order.shipping_total ?? 0) === 0 ? (language === 'ar' ? 'مجاني' : 'Free') : formatPrice(order.shipping_total ?? '0', order.currency)}</p><p><b>{language === 'ar' ? 'المحافظة' : 'Governorate'}:</b> {order.shipping_state}</p><p><b>{language === 'ar' ? 'طريقة الدفع' : 'Payment method'}:</b> {order.payment_method_title}</p><p><b>{language === 'ar' ? 'التوصيل المتوقع' : 'Estimated delivery'}:</b> {language === 'ar' ? 'من 5 إلى 15 يوم' : '5 to 15 days'}</p></div></article>)}</div> : <div className="account-empty-orders"><span>✳</span><h3>{t('inlineText053')}</h3><p>{t('inlineText054')}</p><Link className="dark-button" to="/collections">{t('continueShopping')} →</Link></div>}
      <section className="account-details"><div><p className="eyebrow">{t('inlineText055')}</p><h2>{customer?.first_name} {customer?.last_name}</h2><p>{customer?.email}</p>{addresses?.shipping?.address_1 && <p>{addresses.shipping.address_1}{addresses.shipping.address_2 ? ', ' + addresses.shipping.address_2 : ''} · {addresses.shipping.city}</p>}{addresses?.billing?.phone && <p>{addresses.billing.phone}</p>}</div><Link to="/collections" className="light-button">{t('continueShopping')}</Link></section>
    </section></div> : <div className="account-auth">
      <div className="account-auth-copy"><p className="eyebrow">ROVANDA · {t('inlineText056')}</p><h1>{mode === 'register' ? (t('inlineText057')) : mode === 'reset' ? (t('inlineText058')) : t('loginTitle')}</h1><p>{mode === 'reset' ? (t('inlineText059')) : t('inlineText060')}</p></div>
      <form className="account-auth-form" onSubmit={mode === 'reset' ? resetPassword : authenticate}>
        {mode === 'register' && <div className="account-name-fields"><label>{t('firstName')}<input required autoComplete="given-name" value={firstName} onChange={(event) => setFirstName(event.target.value)}/></label><label>{t('lastName')}<input required autoComplete="family-name" value={lastName} onChange={(event) => setLastName(event.target.value)}/></label></div>}
        <label>{t('email')}<input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t('emailPlaceholder')}/></label>
        {mode !== 'reset' && <label>{t('password')}<input type="password" required minLength={mode === 'register' ? 10 : undefined} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••••"/></label>}
        <button className="dark-button full-button" disabled={busy}>{busy ? (t('inlineText061')) : mode === 'register' ? (t('inlineText062')) : mode === 'reset' ? (t('inlineText063')) : t('signIn')} →</button>
        {error && <p className="form-message form-message-error" role="alert">{error}</p>}{emailAlreadyRegistered && <div className="account-auth-links"><button type="button" onClick={() => { setMode('login'); setError(''); setEmailAlreadyRegistered(false) }}>{t('inlineText064')}</button><button type="button" onClick={() => { setMode('reset'); setError(''); setEmailAlreadyRegistered(false) }}>{t('inlineText065')}</button></div>}{message && <p className="form-message" role="status">{message}</p>}
        <div className="account-auth-links">{mode === 'login' && <button type="button" onClick={() => { setMode('reset'); setMessage(''); setError('') }}>{t('inlineText066')}</button>}{mode !== 'login' && <button type="button" onClick={() => { setMode('login'); setMessage(''); setError('') }}>{t('inlineText067')}</button>}{mode !== 'register' && <button type="button" onClick={() => { setMode('register'); setMessage(''); setError('') }}>{t('inlineText068')}</button>}</div>
      </form>
    </div>}
  </main>
}
