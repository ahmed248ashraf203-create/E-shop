import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useStore } from '../context/store-state'
import type { Product } from '../data/catalog'

type Review = { id: string; product: number; name: string; rating: number; body: string; createdAt: string; verified: boolean; approved?: boolean }
const api = (import.meta.env.VITE_WP_URL as string | undefined)?.replace(/\/$/, '')

export function ProductReviews({ product }: { product: Product }) {
  const { language } = useStore()
  const [reviews, setReviews] = useState<Review[]>([])
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [body, setBody] = useState(''); const [rating, setRating] = useState(5)
  const [sort, setSort] = useState<'recent' | 'high' | 'low'>('recent')
  const [loading, setLoading] = useState(true); const [sending, setSending] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('')
  const copy = language === 'en'
  const reviewsUnavailable = !api || !/^\d+$/.test(product.id)
  useEffect(() => {
    let active = true
    if (!api || !/^\d+$/.test(product.id)) return
    fetch(`${api}/rovanda/v1/reviews?product=${encodeURIComponent(product.id)}`)
      .then(async (response) => { if (!response.ok) throw new Error('Could not load reviews.'); return response.json() as Promise<Review[]> })
      .then((data) => { if (active) setReviews(data) })
      .catch(() => { if (active) setError(copy ? 'Reviews could not be loaded. Please try again later.' : 'تعذر تحميل التقييمات، حاولي مرة أخرى لاحقًا.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [product.id, copy])
  const ordered = useMemo(() => [...reviews].sort((a, b) => sort === 'high' ? b.rating - a.rating : sort === 'low' ? a.rating - b.rating : Date.parse(b.createdAt) - Date.parse(a.createdAt)), [reviews, sort])
  const average = reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 0
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(''); setNotice('')
    if (!api) { setError(copy ? 'WordPress is not configured, so the review was not sent.' : 'ووردبريس غير مُعد، لم يتم إرسال التقييم.'); return }
    setSending(true)
    try {
      const response = await fetch(`${api}/rovanda/v1/reviews`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ product: Number(product.id), name: name.trim(), email: email.trim(), rating, body: body.trim() }) })
      const data = await response.json() as Review & { message?: string; approved?: boolean }
      if (!response.ok) throw new Error(data.message || (copy ? 'The review could not be submitted.' : 'تعذر إرسال التقييم.'))
      if (data.approved) setReviews((current) => [data, ...current])
      setNotice(data.approved ? (copy ? 'Thank you. Your review is now published.' : 'شكرًا لك، تم نشر تقييمك.') : (copy ? 'Thank you. Your review was submitted and may appear after store approval.' : 'شكرًا لك، تم استلام تقييمك وقد يظهر بعد موافقة المتجر.'))
      setName(''); setEmail(''); setBody(''); setRating(5)
    } catch (reason) { setError(reason instanceof Error ? reason.message : (copy ? 'The review could not be submitted.' : 'تعذر إرسال التقييم.')) }
    finally { setSending(false) }
  }
  return <section className="product-reviews" aria-labelledby="reviews-title">
    <div className="reviews-heading"><div><p className="eyebrow">ROVANDA</p><h2 id="reviews-title">{copy ? 'Customer reviews' : 'آراء العملاء'}</h2></div><div className="reviews-heading-actions"><div className="reviews-summary"><b>{average ? average.toFixed(1) : '—'} ★</b><span>{reviews.length} {copy ? 'reviews' : 'تقييمات'}</span></div><button className="review-write-button" type="button" onClick={() => document.getElementById('write-review')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>{copy ? 'Write a review' : 'اكتبي تقييمك'}</button></div></div>
    {reviews.length > 0 && <div className="review-distribution">{[5,4,3,2,1].map((stars) => { const count = reviews.filter((review) => review.rating === stars).length; return <div key={stars}><span>{stars} ★</span><i><b style={{ width: `${count / reviews.length * 100}%` }}/></i><small>{count}</small></div> })}</div>}
    <form className="review-form" id="write-review" onSubmit={submit}><div className="review-product-identity">{product.image && <img src={product.image} alt=""/>}<div><h3>{product.name[language]}</h3><p>{copy ? 'Share your experience with this product.' : 'شاركي تجربتك مع هذا المنتج.'}</p></div></div>
      <label>{copy ? 'Your rating' : 'تقييمك'}<span className="review-star-picker" role="radiogroup" aria-label={copy ? 'Your rating' : 'تقييمك'}>{[1,2,3,4,5].map((value) => <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} stars`} onClick={() => setRating(value)} className={value <= rating ? 'selected' : ''}>★</button>)}</span></label>
      <div className="review-form-row"><label>{copy ? 'Display name' : 'الاسم'}<input required value={name} onChange={(event) => setName(event.target.value)} maxLength={60}/></label><label>{copy ? 'Email address' : 'البريد الإلكتروني'}<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254}/></label></div>
      <label>{copy ? 'Your review' : 'تقييمك'}<textarea required rows={4} value={body} onChange={(event) => setBody(event.target.value)} minLength={5} maxLength={1200}/></label>
      <button className="dark-button" type="submit" disabled={sending}>{sending ? (copy ? 'Submitting…' : 'جارٍ الإرسال…') : (copy ? 'Post review →' : 'إرسال التقييم ←')}</button>
      {notice && <p className="form-message" role="status">{notice}</p>}{error && <p className="review-error" role="alert">{error}</p>}
    </form>
    <div className="review-toolbar"><b>{copy ? 'Customer reviews' : 'تقييمات العملاء'}</b><label>{copy ? 'Sort by' : 'ترتيب'} <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}><option value="recent">{copy ? 'Most recent' : 'الأحدث'}</option><option value="high">{copy ? 'Highest rating' : 'الأعلى تقييمًا'}</option><option value="low">{copy ? 'Lowest rating' : 'الأقل تقييمًا'}</option></select></label></div>
    <div className="review-list" aria-busy={!reviewsUnavailable && loading}>{reviewsUnavailable ? <p className="reviews-empty">{copy ? 'Reviews are unavailable until the WordPress API is configured.' : 'التقييمات غير متاحة حتى يتم إعداد واجهة ووردبريس.'}</p> : loading ? <p className="reviews-empty">{copy ? 'Loading reviews…' : 'جارٍ تحميل التقييمات…'}</p> : ordered.length ? ordered.map((review) => <article className="review-card" key={review.id}><div className="review-card-top"><span aria-label={`${review.rating} stars`}>{'★'.repeat(review.rating)}<i>{'★'.repeat(5-review.rating)}</i></span><time dateTime={review.createdAt}>{new Intl.DateTimeFormat(copy ? 'en-EG' : 'ar-EG',{dateStyle:'medium'}).format(new Date(review.createdAt))}</time></div><p>{review.body}</p><small>{review.name}{review.verified && <b className="verified-review"> · {copy ? 'Verified purchase' : 'شراء موثق'}</b>}</small></article>) : <p className="reviews-empty">{error || (copy ? 'Be the first to review this piece.' : 'كوني أول من يقيّم هذا المنتج.')}</p>}</div>
  </section>
}
