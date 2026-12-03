import { createContext } from 'react'

export type Language = 'en' | 'ar'
export type CartItem = { productId: string; quantity: number; discountPercent: number; variant?: string; variantId?: number; variantPrice?: number; variation?: { attribute: string; value: string }[] }
export type Review = { id: string; productId: string; name: string; rating: number; title: string; body: string; createdAt: string }
export type Store = {
  language: Language
  setLanguage: (language: Language) => void
  cart: CartItem[]
  cartCount: number
  subtotal: number
  verifiedCartSubtotal: number | null
  cartOpen: boolean
  setCartOpen: (open: boolean) => void
  wishlistIds: string[]
  toggleWishlist: (productId: string) => void
  reviews: Review[]
  addReview: (review: Omit<Review, 'id' | 'createdAt'>) => void
  addToCart: (productId: string, quantity?: number, discountPercent?: number, variant?: string, variantPrice?: number, variation?: { attribute: string; value: string }[], variantId?: number) => void
  changeQuantity: (productId: string, quantity: number, variant?: string, variantId?: number) => void
  removeFromCart: (productId: string, variant?: string, variantId?: number) => void
  clearCart: () => void
  toast: string
  notify: (message: string) => void
}
export const StoreContext = createContext<Store | null>(null)
