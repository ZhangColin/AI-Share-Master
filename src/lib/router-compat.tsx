/** react-router-dom v6 兼容层 — 底层使用原生 hash 路由 */
import { useState, useEffect, useCallback, createContext, useContext } from 'react'

interface RouterContextValue {
  pathname: string
  navigate: (to: string) => void
}

const RouterCtx = createContext<RouterContextValue>({
  pathname: '/',
  navigate: () => {},
})

export function HashRouterCompat({ children }: { children: React.ReactNode }) {
  const [pathname, setPathname] = useState(() => window.location.hash.replace('#', '') || '/')

  useEffect(() => {
    const handler = () => setPathname(window.location.hash.replace('#', '') || '/')
    window.addEventListener('hashchange', handler)
    return () => window.removeEventListener('hashchange', handler)
  }, [])

  const navigate = useCallback((to: string) => {
    window.location.hash = to
  }, [])

  return (
    <RouterCtx.Provider value={{ pathname, navigate }}>
      {children}
    </RouterCtx.Provider>
  )
}

export function useLocation() {
  const { pathname } = useContext(RouterCtx)
  return { pathname, search: '', hash: '', state: null, key: 'default' }
}

export function useNavigate() {
  const { navigate } = useContext(RouterCtx)
  return navigate
}

export function useParams<T extends Record<string, string> = Record<string, string>>(): Partial<T> {
  const { pathname } = useContext(RouterCtx)
  // 简单解析 /stock/:symbol → { symbol: 'xxx' }
  const parts = pathname.split('/').filter(Boolean)
  const params: Record<string, string> = {}
  if (parts[0] === 'stock' && parts[1]) params.symbol = parts[1]
  return params as Partial<T>
}

export function Link({ to, children, className, onClick }: {
  to: string
  children: React.ReactNode
  className?: string
  onClick?: () => void
}) {
  const { navigate } = useContext(RouterCtx)
  return (
    <a
      href={`#${to}`}
      className={className}
      onClick={(e) => {
        e.preventDefault()
        navigate(to)
        onClick?.()
      }}
    >
      {children}
    </a>
  )
}

export function Routes({ children }: { children: React.ReactNode }) {
  const { pathname } = useContext(RouterCtx)

  // 找到匹配的 Route
  let matched: React.ReactNode = null
  const routeElements = Array.isArray(children) ? children : [children]

  for (const el of routeElements) {
    if (!el || typeof el !== 'object') continue
    const props = (el as any).props as { path?: string; element?: React.ReactNode }
    if (!props) continue

    if (props.path === pathname) {
      matched = props.element
      break
    }
    // 支持 /stock/:symbol 参数路由
    if (props.path?.startsWith('/stock/') && pathname.startsWith('/stock/')) {
      matched = props.element
      break
    }
  }

  return <>{matched}</>
}

export function Route(_props: { path: string; element: React.ReactNode }) {
  return null
}
