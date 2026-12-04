import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useStore } from '../context/store-state'
import type { Product } from '../data/catalog'
import { useCopy } from '../i18n'

type Review = { id: string; product: number; name: string; rating: number; body: string; createdAt: string; verified: boolean; approved?: boolean; images?: { id: number; url: string; thumb: string }[] }
const api = (import.meta.env.VITE_WP_URL as string | undefined)?.replace(/\/$/, '')
const pageSize = 10

export function ProductReviews({ product }: { product: Product }) {
  const { language } = useStore()
  const t = useCopy(language)
  const [reviews, setReviews] = useState<Review[]>([])
  const [totalReviews, setTotalReviews] = useState(product.reviewCount ?? 0)
  const [page, setPage] = useState(1)
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [body, setBody] = useState(''); const [rating, setRating] = useState(5)
  const [imageFiles, setImageFiles] = useState<File[]>([]); const [imageError, setImageError] = useState(''); const [previewImage, setPreviewImage] = useState<string | null>(null)
  const uploadRef = useRef<HTMLInputElement>(null)
  const previewUrls = useMemo(() => imageFiles.map((file) => URL.createObjectURL(file)), [imageFiles])
  useEffect(() => () => previewUrls.forEach((url) => URL.revokeObjectURL(url)), [previewUrls])
  const [sort, setSort] = useState<'recent' | 'high' | 'low'>('recent')
  const [loading, setLoading] = useState(true); const [sending, setSending] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [endpointMissing, setEndpointMissing] = useState(false)
  // Both translated product pages share reviews through the canonical English product id.
  const canonicalProductId = product.localizedIds?.en ?? product.id
  const reviewsUnavailable = !api || !/^\d+$/.test(canonicalProductId)
  const imageCopy = (en: string, ar: string) => language === 'ar' ? ar : en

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
  const selectImages = (files: FileList | null) => {
    setImageError('')
    const added = Array.from(files ?? [])
    const allowed = added.filter((file) => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 5 * 1024 * 1024)
    if (allowed.length !== added.length) setImageError(imageCopy('Use JPG, PNG or WebP images up to 5 MB each.', 'استخدمي صور JPG أو PNG أو WebP بحجم لا يتجاوز 5 ميجابايت للصورة.'))
    if (imageFiles.length + allowed.length > 3) setImageError(imageCopy('You can add up to 3 images.', 'يمكنكِ إضافة 3 صور كحد أقصى.'))
    setImageFiles([...imageFiles, ...allowed].slice(0, 3))
  }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(''); setNotice('')
    if (!api) { setError(t('reviewSubmitError')); return }
    setSending(true)
    try {
      const form = new FormData()
      form.append('product', String(Number(canonicalProductId))); form.append('name', name.trim()); form.append('email', email.trim()); form.append('rating', String(rating)); form.append('body', body.trim())
      imageFiles.forEach((file) => form.append('images[]', file, file.name))
      const response = await fetch(`${api}/rovanda/v1/reviews`, { method: 'POST', body: form })
      const data = await response.json() as Review & { message?: string; code?: string; approved?: boolean }
      if (!response.ok) {
        const errors: Record<string, { en: string; ar: string }> = {
          rovanda_review_too_many_images: { en: 'You can add up to 3 review images.', ar: 'يمكنكِ إضافة 3 صور للتقييم كحد أقصى.' },
          rovanda_review_image_invalid: { en: 'Use JPG, PNG or WebP images up to 5 MB each.', ar: 'استخدمي صور JPG أو PNG أو WebP بحجم لا يتجاوز 5 ميجابايت للصورة.' },
          rovanda_review_image_upload_failed: { en: 'A review image could not be uploaded. Please try again.', ar: 'تعذّر رفع صورة التقييم. حاولي مرة أخرى.' },
          rovanda_review_rate_limited: { en: 'Please wait before submitting another review.', ar: 'يرجى الانتظار قبل إرسال تقييم آخر.' },
          rovanda_review_unavailable: { en: 'Reviews are not available for this product.', ar: 'التقييمات غير متاحة لهذا المنتج.' },
          rovanda_review_invalid: { en: 'Enter your name, a valid email, a rating, and a review.', ar: 'أدخلي اسمك وبريدًا إلكترونيًا صحيحًا وتقييمك ورأيك.' },
        }
        throw new Error(errors[data.code ?? '']?.[language] ?? t('reviewSubmitError'))
      }
      if (data.approved) { setReviews((current) => [data, ...current]); setTotalReviews((count) => count + 1) }
      setNotice(data.approved ? t('reviewThanks') : t('reviewSubmitted'))
      setName(''); setEmail(''); setBody(''); setRating(5); setImageFiles([]); if (uploadRef.current) uploadRef.current.value = ''
    } catch (reason) { setError(reason instanceof Error && reason.message !== 'endpoint-unavailable' ? reason.message : t('reviewSubmitError')) }
    finally { setSending(false) }
  }
  return <section className="product-reviews" aria-labelledby="reviews-title">
    <div className="reviews-heading"><div><p className="eyebrow">ROVANDA</p><h2 id="reviews-title">{t('reviews')}</h2></div><div className="reviews-heading-actions"><div className="reviews-summary"><b>{average ? average.toFixed(1) : '—'} ★</b><span>{totalReviews} {t('reviewCount')}</span></div><button className="review-write-button" type="button" onClick={() => document.getElementById('write-review')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>{t('writeReview')}</button></div></div>
    <form className="review-form" id="write-review" onSubmit={submit}><div className="review-product-identity">{product.image && <img src={product.image} alt=""/>}<div><h3>{product.name[language]}</h3><p>{t('reviewSharePrompt')}</p></div></div>
      <label>{t('yourRating')}<span className="review-star-picker" role="radiogroup" aria-label={t('yourRating')}>{[1,2,3,4,5].map((value) => <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} ${t('ratingOutOfFive')}`} onClick={() => setRating(value)} className={value <= rating ? 'selected' : ''}>★</button>)}</span></label>
      <div className="review-form-row"><label>{t('yourName')}<input required value={name} onChange={(event) => setName(event.target.value)} maxLength={60}/></label><label>{t('reviewEmail')}<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254}/></label></div>
      <label>{t('yourReview')}<textarea required rows={4} value={body} onChange={(event) => setBody(event.target.value)} minLength={5} maxLength={1200}/></label>
      <label>{imageCopy('Photos (up to 3, JPG / PNG / WebP, max 5 MB each)', 'صور (حتى 3 صور، JPG أو PNG أو WebP، بحد أقصى 5 ميجابايت للصورة)')}<input ref={uploadRef} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => { selectImages(event.target.files); event.target.value = '' }}/></label>
      {imageError && <p className="review-error" role="alert">{imageError}</p>}{imageFiles.length > 0 && <div className="review-image-previews">{imageFiles.map((file, index) => <div key={`${file.name}-${index}`}><img src={previewUrls[index]} alt=""/><button type="button" aria-label={imageCopy(`Remove image ${index + 1}`, `إزالة الصورة ${index + 1}`)} onClick={() => setImageFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}>×</button></div>)}</div>}
      <button className="dark-button" type="submit" disabled={sending}>{sending ? t('reviewSubmitting') : t('submitReview')}</button>
      {notice && <p className="form-message" role="status">{notice}</p>}{error && <p className="review-error" role="alert">{error}</p>}
    </form>
    <div className="review-toolbar"><b>{t('reviews')}</b><label>{t('reviewSort')} <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}><option value="recent">{t('reviewRecent')}</option><option value="high">{t('reviewHighest')}</option><option value="low">{t('reviewLowest')}</option></select></label></div>
    <div className="review-list" aria-busy={!reviewsUnavailable && loading}>{reviewsUnavailable ? <p className="reviews-empty">{t('reviewEndpointUnavailable')}</p> : endpointMissing ? <p className="reviews-empty">{t('reviewEndpointUnavailable')}</p> : loading && reviews.length === 0 ? <p className="reviews-empty">{t('reviewLoading')}</p> : ordered.length ? ordered.map((review) => <article className="review-card" key={review.id}><div className="review-card-top"><span aria-label={`${review.rating} ${t('ratingOutOfFive')}`}>{'★'.repeat(review.rating)}<i>{'☆'.repeat(5-review.rating)}</i></span><time dateTime={review.createdAt}>{new Intl.DateTimeFormat(t('inlineText017'),{dateStyle:'medium'}).format(new Date(review.createdAt))}</time></div><p>{review.body}</p><small>{review.name}{review.verified && <b className="verified-review"> · {t('reviewVerifiedPurchase')}</b>}</small>{review.images?.length ? <div className="review-image-list">{review.images.map((image) => <button type="button" key={image.id} aria-label={imageCopy('View review photo', 'عرض صورة التقييم')} onClick={() => setPreviewImage(image.url)}><img src={image.thumb || image.url} alt={imageCopy('Customer review photo', 'صورة من تقييم العميلة')} loading="lazy"/></button>)}</div> : null}</article>) : <p className="reviews-empty">{error || t('noReviews')}</p>}{error && reviews.length > 0 && <p className="review-error" role="alert">{error}</p>}{!endpointMissing && reviews.length < totalReviews && <button className="light-button" type="button" onClick={() => void loadMore()} disabled={loading}>{t('reviewMore')}</button>}</div>
    {previewImage && <div className="product-image-overlay" role="dialog" aria-modal="true" aria-label={imageCopy('Review photo', 'صورة التقييم')} onKeyDown={(event) => { if (event.key === 'Escape') setPreviewImage(null) }} onClick={(event) => { if (event.target === event.currentTarget) setPreviewImage(null) }}><button type="button" aria-label={imageCopy('Close image', 'إغلاق الصورة')} onClick={() => setPreviewImage(null)}>×</button><img src={previewImage} alt={imageCopy('Customer review photo', 'صورة من تقييم العميلة')}/></div>}
  </section>
}
