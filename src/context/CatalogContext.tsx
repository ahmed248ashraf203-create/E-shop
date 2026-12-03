import { useEffect, useState, type ReactNode } from 'react'
import { type Category, type Product } from '../data/catalog'
import { fetchCatalog, fetchHeroSlides, type HeroSlide } from '../data/wordpress'
import { CatalogContext } from './catalog-context'

export type Catalog = { products: Product[]; categories: Category[]; slides: HeroSlide[]; loading: boolean }
const initialCatalog: Catalog = { products: [], categories: [], slides: [], loading: true }
export function CatalogProvider({ children }: { children: ReactNode }) {
  const [catalog, setCatalog] = useState<Catalog>(initialCatalog)
  useEffect(() => {
    let active = true
    fetchCatalog().then((data) => {
      if (active) setCatalog({ ...data, slides: [], loading: false })
      fetchHeroSlides(data.categories).then((slides) => {
        if (active) setCatalog((current) => ({ ...current, slides }))
      }).catch((error: unknown) => { console.warn('Could not load WordPress homepage banners.', error) })
    }).catch((error: unknown) => {
      console.error('Could not load the configured WordPress catalog.', error)
      if (active) setCatalog({ products: [], categories: [], slides: [], loading: false })
    })
    return () => { active = false }
  }, [])
  return <CatalogContext.Provider value={catalog}>{children}</CatalogContext.Provider>
}
