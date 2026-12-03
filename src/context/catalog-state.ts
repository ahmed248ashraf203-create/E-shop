import { useContext } from 'react'
import { CatalogContext } from './catalog-context'

export const useCatalog = () => useContext(CatalogContext)
