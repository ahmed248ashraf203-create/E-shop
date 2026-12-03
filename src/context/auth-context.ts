import { createContext, useContext } from 'react'
import type { Customer, SessionResult } from '../data/wordpressCommerce'

export type AuthStatus = 'initializing' | 'guest' | 'authenticated'
export type AuthContextValue = {
  status: AuthStatus
  customer: Customer | null
  refreshSession: () => Promise<SessionResult>
  setCustomer: (customer: Customer | null) => void
  signOut: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider.')
  return value
}
