import { createContext, useContext } from 'react'

export type Router = { path: string; navigate: (to: string) => void }
export const RouterContext = createContext<Router | null>(null)
export const useRouter = () => {
  const router = useContext(RouterContext)
  if (!router) throw new Error('useRouter must be used inside RouterProvider')
  return router
}
