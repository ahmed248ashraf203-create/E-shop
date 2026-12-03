import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { clearCustomerSession, refreshCustomerSession, type Customer } from '../data/wordpressCommerce'
import { AuthContext, type AuthStatus } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('initializing')
  const [customer, setCustomer] = useState<Customer | null>(null)

  const refreshSession = useCallback(async () => {
    try {
      const session = await refreshCustomerSession()
      setCustomer(session.authenticated ? session.customer ?? null : null)
      setStatus(session.authenticated && session.customer && session.nonce ? 'authenticated' : 'guest')
      return session
    } catch (error) {
      clearCustomerSession()
      setCustomer(null)
      setStatus('guest')
      throw error
    }
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const session = await refreshCustomerSession()
        if (!active) return
        setCustomer(session.authenticated ? session.customer ?? null : null)
        setStatus(session.authenticated && session.customer && session.nonce ? 'authenticated' : 'guest')
        if (import.meta.env.DEV) console.debug('[auth] startup session', { authenticated: Boolean(session.authenticated), nonceReceived: Boolean(session.nonce) })
      } catch (error) {
        if (!active) return
        clearCustomerSession()
        setCustomer(null)
        setStatus('guest')
        if (import.meta.env.DEV) console.debug('[auth] startup session failed', error instanceof Error ? error.message : 'unknown error')
      }
    })()
    return () => { active = false }
  }, [])

  const signOut = useCallback(() => {
    clearCustomerSession()
    setCustomer(null)
    setStatus('guest')
  }, [])

  const value = useMemo(() => ({ status, customer, refreshSession, setCustomer, signOut }), [status, customer, refreshSession, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
