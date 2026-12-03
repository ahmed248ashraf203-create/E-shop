import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useStore } from '../context/store-state'
import type { Product } from '../data/catalog'
import { useCopy } from '../i18n'

type Review = { id: string; product: number; name: string; rating: number; body: string; createdAt: string; verified: boolean; approved?: boolean }
const api = (import.meta.env.VITE_WP_URL as string | undefined)?.replace(/\/$/, '')
const pageSize = 10

export function ProductReviews({ product }: { product: Product }) {
  const { language } = useStore()
  const t = useCopy(language)
  const [reviews, setReviews] = useState<Review[]>([])
  const [totalReviews, setTotalReviews] = useState(product.reviewCount ?? 0)
  const [page, setPage] = useState(1)
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [body, setBody] = useState(''); const [rating, setRating] = useState(5)
  const [sort, setSort] = useState<'recent' | 'high' | 'low'>('recent')
  const [loading, setLoading] = useState(true); const [sending, setSending] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [endpointMissing, setEndpointMissing] = useState(false)
  // Both translated product pages share reviews through the canonical English product id.
  const canonicalProductId = product.localizedIds?.en ?? product.id
  const reviewsUnavailable = !api || !/^\d+$/.test(canonicalProductId)

  useEffect(() => {
    let active = true
    if (!api || !/^\d+$/.test(canonicalProductId)) return
    fetch(`${api}/rovanda/v1/reviews?product=${encodeURIComponent(canonicalProductId)}&page=1&per_page=${pageSize}`)
      .then(async (response) => {
        if (response.status === 404) { if (active) setEndpointMissing(true); throw new Error('endpoint-unavailable') }
        if (!response.ok) throw new Error('load-failed')
        const total = Number(response.headers.get('X-WP-Total'))
        const data = await response.json() as Review[]
        if (active) { setReviews(data); setTotalReviews(Number.isFinite(total) ? total : product.reviewCount ?? data.length) }
      })
      .catch((reason: unknown) => { if (active && (!(reason instanceof Error) || reason.message !== 'endpoint-unavailable')) setError(t('reviewError')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [canonicalProductId, product.reviewCount, t])

  const ordered = useMemo(() => [...reviews].sort((a, b) => sort === 'high' ? b.rating - a.rating : sort === 'low' ? a.rating - b.rating : Date.parse(b.createdAt) - Date.parse(a.createdAt)), [reviews, sort])
  const average = product.rating
  const loadMore = async () => {
    if (!api || loading || reviews.length >= totalReviews) return
    const nextPage = page + 1
    setLoading(true); setError('')
    try {
      const response = await fetch(`${api}/rovanda/v1/reviews?product=${encodeURIComponent(canonicalProductId)}&page=${nextPage}&per_page=${pageSize}`)
      if (!response.ok) throw new Error('load-failed')
      const data = await response.json() as Review[]
      setReviews((current) => [...current, ...data]); setPage(nextPage)
    } catch { setError(t('reviewError')) }
    finally { setLoading(false) }
  }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(''); setNotice('')
    if (!api) { setError(t('reviewSubmitError')); return }
    setSending(true)
    try {
      const response = await fetch(`${api}/rovanda/v1/reviews`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ product: Number(canonicalProductId), name: name.trim(), email: email.trim(), rating, body: body.trim() }) })
      const data = await response.json() as Review & { message?: string; approved?: boolean }
      if (!response.ok) throw new Error(data.message || t('reviewSubmitError'))
      if (data.approved) { setReviews((current) => [data, ...current]); setTotalReviews((count) => count + 1) }
      setNotice(data.approved ? t('reviewPublished') : t('reviewSubmitted'))
      setName(''); setEmail(''); setBody(''); setRating(5)
    } catch (reason) { setError(reason instanceof Error && reason.message !== 'endpoint-unavailable' ? reason.message : t('reviewSubmitError')) }
    finally { setSending(false) }
  }
  return <section className="product-reviews" aria-labelledby="reviews-title">
    <div className="reviews-heading"><div><p className="eyebrow">ROVANDA</p><h2 id="reviews-title">{t('reviews')}</h2></div><div className="reviews-heading-actions"><div className="reviews-summary"><b>{average ? average.toFixed(1) : '—'} ★</b><span>{totalReviews} {t('reviewCount')}</span></div><button className="review-write-button" type="button" onClick={() => document.getElementById('write-review')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>{t('writeReview')}</button></div></div>
    <form className="review-form" id="write-review" onSubmit={submit}><div className="review-product-identity">{product.image && <img src={product.image} alt=""/>}<div><h3>{product.name[language]}</h3><p>{t('reviewSharePrompt')}</p></div></div>
      <label>{t('yourRating')}<span className="review-star-picker" role="radiogroup" aria-label={t('yourRating')}>{[1,2,3,4,5].map((value) => <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} ${t('ratingOutOfFive')}`} onClick={() => setRating(value)} className={value <= rating ? 'selected' : ''}>★</button>)}</span></label>
      <div className="review-form-row"><label>{t('reviewDisplayName')}<input required value={name} onChange={(event) => setName(event.target.value)} maxLength={60}/></label><label>{t('reviewEmail')}<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254}/></label></div>
      <label>{t('yourReview')}<textarea required rows={4} value={body} onChange={(event) => setBody(event.target.value)} minLength={5} maxLength={1200}/></label>
      <button className="dark-button" type="submit" disabled={sending}>{sending ? t('reviewSubmitting') : t('submitReview')}</button>
      {notice && <p className="form-message" role="status">{notice}</p>}{error && <p className="review-error" role="alert">{error}</p>}
    </form>
    <div className="review-toolbar"><b>{t('reviews')}</b><label>{t('reviewSort')} <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}><option value="recent">{t('reviewRecent')}</option><option value="high">{t('reviewHighest')}</option><option value="low">{t('reviewLowest')}</option></select></label></div>
    <div className="review-list" aria-busy={!reviewsUnavailable && loading}>{reviewsUnavailable ? <p className="reviews-empty">{t('reviewEndpointUnavailable')}</p> : endpointMissing ? <p className="reviews-empty">{t('reviewEndpointUnavailable')}</p> : loading && reviews.length === 0 ? <p className="reviews-empty">{t('reviewLoading')}</p> : ordered.length ? ordered.map((review) => <article className="review-card" key={review.id}><div className="review-card-top"><span aria-label={`${review.rating} ${t('ratingOutOfFive')}`}>{'★'.repeat(review.rating)}<i>{'☆'.repeat(5-review.rating)}</i></span><time dateTime={review.createdAt}>{new Intl.DateTimeFormat(language === 'en' ? 'en-EG' : 'ar-EG',{dateStyle:'medium'}).format(new Date(review.createdAt))}</time></div><p>{review.body}</p><small>{review.name}{review.verified && <b className="verified-review"> · {t('reviewVerifiedPurchase')}</b>}</small></article>) : <p className="reviews-empty">{error || t('noReviews')}</p>}{error && reviews.length > 0 && <p className="review-error" role="alert">{error}</p>}{!endpointMissing && reviews.length < totalReviews && <button className="light-button" type="button" onClick={() => void loadMore()} disabled={loading}>{t('reviewMore')}</button>}</div>
  </section>
}
