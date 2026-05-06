/** 智投助手 — Hash 路由系统（完全替代 react-router-dom） */
import { useState, useEffect, useCallback, createContext, useContext, type ReactNode } from 'react'

/* ─── 类型 ─── */
interface RouterCtx {
  pathname: string
  navigate: (to: string) => void
}

const RouterContext = createContext<RouterCtx>({
  pathname: '/',
  navigate: () => {},
})

/* ─── HashRouter ─── */
export function HashRouter({ children }: { children: ReactNode }) {
  const [pathname, setPathname] = useState(() => {
    const hash = window.location.hash
    return hash ? hash.replace('#', '') : '/'
  })

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash
      setPathname(hash ? hash.replace('#', '') : '/')
    }
    window.addEventListener('hashchange', onHashChange)
    // 初始无 hash 时重定向到 /
    if (!window.location.hash) {
      window.location.hash = '/'
    }
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const navigate = useCallback((to: string) => {
    window.location.hash = to
  }, [])

  return (
    <RouterContext.Provider value={{ pathname, navigate }}>
      {children}
    </RouterContext.Provider>
  )
}

/* ─── Hooks ─── */
export function useLocation() {
  const { pathname } = useContext(RouterContext)
  return { pathname, search: '', hash: '', state: null, key: 'default' }
}

export function useNavigate() {
  const { navigate } = useContext(RouterContext)
  return navigate
}

export function useParams<T extends Record<string, string> = Record<string, string>>(): Partial<T> {
  const { pathname } = useContext(RouterContext)
  const parts = pathname.split('/').filter(Boolean)
  const params: Record<string, string> = {}
  if (parts[0] === 'stock' && parts[1]) params.symbol = parts[1]
  return params as Partial<T>
}

/* ─── Link 组件 ─── */
export function Link({
  to,
  children,
  className,
  onClick,
}: {
  to: string
  children: ReactNode
  className?: string
  onClick?: () => void
}) {
  const { navigate } = useContext(RouterContext)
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
