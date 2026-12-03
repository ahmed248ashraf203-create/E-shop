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
      setError(reason instanceof Error ? reason.message : 'Please sign in again.')
      if (reason instanceof WordPressApiError && [401, 403].includes(reason.status)) {
        void refreshSession().catch(() => undefined)
      }
    })
    return () => { active = false }
  }, [authStatus, refreshSession, setCustomer])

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
        } catch (claimError) {
          setError(claimError instanceof Error ? claimError.message : 'The guest order could not be linked to this account.')
        }
      }
      setCustomer(session.customer)
      setPassword('')
      setMessage(registering
        ? (language === 'en' ? 'Your account was created and you are now signed in.' : 'تم إنشاء حسابك وتسجيل دخولك تلقائيًا.')
        : (language === 'en' ? 'You are signed in. Your order history is ready.' : 'تم تسجيل الدخول، وطلباتك بقت ظاهرة في حسابك.'))
      store.notify(registering
        ? (language === 'en' ? 'Account created successfully.' : 'تم إنشاء الحساب بنجاح.')
        : (language === 'en' ? 'Signed in successfully.' : 'تم تسجيل الدخول بنجاح.'))
    } catch (reason) {
      const detail = reason instanceof Error ? reason.message : ''
      const apiError = reason instanceof WordPressApiError ? reason : null
      const isDuplicateEmail = apiError?.status === 409 || ['rovanda_email_exists', 'registration-error-email-exists', 'email_exists'].includes(apiError?.code ?? '')
      setEmailAlreadyRegistered(isDuplicateEmail)
      if (isDuplicateEmail) {
        setError(language === 'en' ? 'This email is already registered. Sign in or reset its password.' : 'البريد الإلكتروني مسجل بالفعل. سجّلي الدخول أو أعيدي تعيين كلمة المرور.')
        return
      }
      setError(/rest_no_route|no route|404|not configured/i.test(detail)
        ? (language === 'en' ? 'The WordPress customer API is not active. Install and activate the Rovanda Storefront API extension, then try again.' : 'خدمة حسابات ووردبريس غير مفعّلة. ثبّت وفعّل إضافة Rovanda Storefront API ثم جرّب تاني.')
        : detail || (language === 'en' ? 'Could not connect to the account service.' : 'تعذّر الاتصال بخدمة الحسابات.'))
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
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not request a password reset.')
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

  const formatDate = (value: string) => value ? new Intl.DateTimeFormat(language === 'en' ? 'en-EG' : 'ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value)) : ''
  const formatPrice = (value: string, currency: string) => new Intl.NumberFormat(language === 'en' ? 'en-EG' : 'ar-EG', { style: 'currency', currency: currency || 'EGP', maximumFractionDigits: 2 }).format(Number(value) || 0)

  if (authStatus === 'initializing') return <main className="account-page section-wrap" aria-busy="true"><div className="account-auth"><div className="skeleton-block"/><div className="skeleton-block"/></div></main>

  return <main className="account-page section-wrap">
    <div className="breadcrumbs"><Link to="/">{t('home')}</Link><span>/</span><b>{t('account')}</b></div>
    {authenticated ? <div className="account-profile">
      <div className="account-profile-heading"><div><p className="eyebrow">ROVANDA · {language === 'en' ? 'YOUR ACCOUNT' : 'حسابك'}</p><h1>{language === 'en' ? 'My account' : 'حسابي'}</h1><p>{customer?.first_name ? (language === 'en' ? 'Welcome back, ' : 'أهلًا بعودتك يا ') + customer.first_name : customer?.email}</p>{error && <p className="form-message form-message-error" role="alert">{error}</p>}{message && <p className="form-message" role="status">{message}</p>}</div><button className="light-button account-logout" onClick={() => void logout()}>{language === 'en' ? 'Sign out' : 'تسجيل الخروج'}</button></div>
      <section className="account-orders"><div className="account-section-heading"><div><p className="eyebrow">{language === 'en' ? 'YOUR PURCHASES' : 'مشترياتك'}</p><h2>{language === 'en' ? 'Order history' : 'سجل الطلبات'}</h2></div><span>{orders.length} {language === 'en' ? 'orders' : 'طلبات'}</span></div>
        {orders.length ? <div className="account-order-list">{orders.map((order) => <article className="account-order" key={order.id}><div className="account-order-top"><div><small>{language === 'en' ? 'ORDER' : 'طلب رقم'}</small><h3>#{order.number}</h3></div><span className={'order-status status-' + order.status}>{order.status.replaceAll('-', ' ')}</span></div><div className="account-order-items">{order.items.map((item, index) => <div className="account-order-item" key={order.id + '-' + index}>{item.image?.trim() ? <img src={item.image} alt="" loading="lazy"/> : <span className="account-order-image-placeholder" aria-hidden="true"/>}<span>{item.name}<small>{language === 'en' ? 'Qty' : 'الكمية'} · {item.quantity}</small></span><b>{formatPrice(item.total, order.currency)}</b></div>)}</div><div className="account-order-footer"><span>{formatDate(order.date)}</span><b>{formatPrice(order.total, order.currency)}</b></div></article>)}</div> : <div className="account-empty-orders"><span>✳</span><h3>{language === 'en' ? 'Your next favorite starts here.' : 'طلبك الجاي مستنيكي هنا.'}</h3><p>{language === 'en' ? 'Orders you place while signed in will appear in this space.' : 'الطلبات اللي هتعمليها وإنتِ مسجلة دخول هتظهر هنا.'}</p><Link className="dark-button" to="/collections">{t('continueShopping')} →</Link></div>}
      <section className="account-details"><div><p className="eyebrow">{language === 'en' ? 'ACCOUNT DETAILS' : 'بيانات الحساب'}</p><h2>{customer?.first_name} {customer?.last_name}</h2><p>{customer?.email}</p>{addresses?.shipping?.address_1 && <p>{addresses.shipping.address_1}{addresses.shipping.address_2 ? ', ' + addresses.shipping.address_2 : ''} · {addresses.shipping.city}</p>}{addresses?.billing?.phone && <p>{addresses.billing.phone}</p>}</div><Link to="/collections" className="light-button">{t('continueShopping')}</Link></section>
    </section></div> : <div className="account-auth">
      <div className="account-auth-copy"><p className="eyebrow">ROVANDA · {language === 'en' ? 'A MORE PERSONAL EXPERIENCE' : 'تجربة أريح وأقرب ليك'}</p><h1>{mode === 'register' ? (language === 'en' ? 'Create your account' : 'اعملي حسابك') : mode === 'reset' ? (language === 'en' ? 'Reset your password' : 'استعادة كلمة المرور') : t('loginTitle')}</h1><p>{mode === 'reset' ? (language === 'en' ? 'We will email a secure reset link if the account exists.' : 'هنبعت لك رابط آمن لإعادة تعيين كلمة المرور لو الحساب موجود.') : language === 'en' ? 'Keep your favorite pieces and order history close.' : 'خلي قطعك المفضلة وطلباتك دايمًا في متناولك.'}</p></div>
      <form className="account-auth-form" onSubmit={mode === 'reset' ? resetPassword : authenticate}>
        {mode === 'register' && <div className="account-name-fields"><label>{t('firstName')}<input required autoComplete="given-name" value={firstName} onChange={(event) => setFirstName(event.target.value)}/></label><label>{t('lastName')}<input required autoComplete="family-name" value={lastName} onChange={(event) => setLastName(event.target.value)}/></label></div>}
        <label>{t('email')}<input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t('emailPlaceholder')}/></label>
        {mode !== 'reset' && <label>{t('password')}<input type="password" required minLength={mode === 'register' ? 10 : undefined} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••••"/></label>}
        <button className="dark-button full-button" disabled={busy}>{busy ? (language === 'en' ? 'Please wait…' : 'لحظة واحدة…') : mode === 'register' ? (language === 'en' ? 'Create account' : 'إنشاء حساب') : mode === 'reset' ? (language === 'en' ? 'Send reset link' : 'إرسال رابط الاستعادة') : t('signIn')} →</button>
        {error && <p className="form-message form-message-error" role="alert">{error}</p>}{emailAlreadyRegistered && <div className="account-auth-links"><button type="button" onClick={() => { setMode('login'); setError(''); setEmailAlreadyRegistered(false) }}>{language === 'en' ? 'Sign in' : 'تسجيل الدخول'}</button><button type="button" onClick={() => { setMode('reset'); setError(''); setEmailAlreadyRegistered(false) }}>{language === 'en' ? 'Forgot password?' : 'نسيت كلمة المرور؟'}</button></div>}{message && <p className="form-message" role="status">{message}</p>}
        <div className="account-auth-links">{mode === 'login' && <button type="button" onClick={() => { setMode('reset'); setMessage(''); setError('') }}>{language === 'en' ? 'Forgot password?' : 'نسيت كلمة المرور؟'}</button>}{mode !== 'login' && <button type="button" onClick={() => { setMode('login'); setMessage(''); setError('') }}>{language === 'en' ? 'Sign in' : 'تسجيل الدخول'}</button>}{mode !== 'register' && <button type="button" onClick={() => { setMode('register'); setMessage(''); setError('') }}>{language === 'en' ? 'Create an account' : 'إنشاء حساب جديد'}</button>}</div>
      </form>
    </div>}
  </main>
}
