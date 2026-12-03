import { useEffect, useState } from 'react'
import { Link } from '../context/RouterContext'
import { useStore } from '../context/store-state'
import { useCatalog } from '../context/catalog-state'
import type { HeroSlide } from '../data/wordpress'
import { useCopy } from '../i18n'
import { belongsToBuildSetCategory, getProductSlug, getRegularStorefrontCategories, getRegularStorefrontProducts, isBuildSetProduct } from '../data/catalog'
import './HeroCarousel.css'

export function HeroCarousel() {
  const { slides: wordpressSlides, products, categories } = useCatalog()
  const { language } = useStore(); const t = useCopy(language)
  const regularCategories = getRegularStorefrontCategories(categories, language)
  const regularProducts = getRegularStorefrontProducts(products, categories, language)
  const regularWordPressSlides = wordpressSlides.filter((slide) => {
    const [kind, slug] = slide.href.split('?')[0].split('/').filter(Boolean)
    if (kind === 'collections') {
      const category = categories.find((item) => item.slug === slug)
      return !category || !belongsToBuildSetCategory(category, categories)
    }
    if (kind === 'products') {
      const product = products.find((item) => item.slug === slug)
      return !product || !isBuildSetProduct(product, categories)
    }
    return true
  })
  const slides: HeroSlide[] = regularWordPressSlides.length ? regularWordPressSlides : [
    ...regularCategories.slice(0, 3).map((category) => ({ image: category.image, title: category.name, copy: category.name, eyebrow: { en: 'SHOP BY CATEGORY', ar: 'تسوّقي حسب التصنيف' }, href: `/collections/${category.slug}` })),
    ...regularProducts.slice(0, 1).map((product) => ({ image: product.image, title: product.name, copy: product.subtitle, eyebrow: { en: 'FEATURED PRODUCT', ar: 'منتج مميز' }, href: `/products/${getProductSlug(product, language)}` })),
  ].filter((slide) => slide.image)
  const [active, setActive] = useState(0); const [paused, setPaused] = useState(false)
  useEffect(() => { if (paused || slides.length < 2) return; const timer = window.setInterval(() => setActive((index) => (index + 1) % slides.length), 6000); return () => window.clearInterval(timer) }, [paused, slides.length])
  if (!slides.length) return null
  const current = active % slides.length
  return <section className="hero-carousel" aria-roledescription="carousel" aria-label={language === 'en' ? 'Featured rugs' : 'اختيارات دار'} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false) }}>
    <div className="hero-slides">{slides.map((slide, index) => <div className={`hero-slide ${index === current ? 'is-active' : ''}`} key={`${slide.image}-${index}`} aria-hidden={index !== current}>{slide.image ? <img src={slide.image} alt={slide.title[language]} fetchPriority={index === 0 ? 'high' : undefined} loading={index === 0 ? 'eager' : 'lazy'} decoding="async"/> : null}<div className="hero-shade"/><div className="hero-copy"><p className="eyebrow">{slide.eyebrow[language]}</p><h1>{slide.title[language]}</h1><p className="hero-description">{slide.copy[language]}</p><Link to={slide.href} tabIndex={index === current ? 0 : -1} className="hero-cta">{slide.buttonText?.[language] ?? t('shopNow')} <span>↗</span></Link></div></div>)}</div>
    {slides.length > 1 && <div className="hero-controls"><button type="button" aria-label={language === 'en' ? 'Previous slide' : 'الصورة السابقة'} onClick={() => setActive((index) => (index - 1 + slides.length) % slides.length)}>‹</button><div className="hero-dots">{slides.map((slide, index) => <button type="button" key={`${slide.image}-${index}`} aria-label={`${language === 'en' ? 'Go to slide' : 'انتقل للصورة'} ${index + 1}`} aria-current={current === index ? 'true' : undefined} className={current === index ? 'active' : ''} onClick={() => setActive(index)}/>)}</div><button type="button" aria-label={language === 'en' ? 'Next slide' : 'الصورة التالية'} onClick={() => setActive((index) => (index + 1) % slides.length)}>›</button></div>}
  </section>
}
