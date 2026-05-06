import { useState, useEffect, useRef } from 'react'
import { HashRouter, useLocation } from '@/lib/router'
import { supabase } from '@/lib/supabase'
import Layout from './components/Layout'
import { DataInitializer } from './components/DataInitializer'
import Dashboard from './pages/Dashboard'
import Watchlist from './pages/Watchlist'
import StockDetail from './pages/StockDetail'
import Portfolio from './pages/Portfolio'
import Signals from './pages/Signals'
import Market from './pages/Market'
import Settings from './pages/Settings'
import StrategyTracker from './pages/StrategyTracker'
import Login from './pages/Login'

function PageRouter() {
  const location = useLocation()
  const pathname = location.pathname
  if (pathname === '/login') return <Login />
  if (pathname === '/' || pathname === '') return <Dashboard />
  if (pathname === '/watchlist') return <Watchlist />
  if (pathname === '/portfolio') return <Portfolio />
  if (pathname === '/signals') return <Signals />
  if (pathname === '/market') return <Market />
  if (pathname === '/settings') return <Settings />
  if (pathname === '/tracker') return <StrategyTracker />
  if (pathname.startsWith('/stock/')) return <StockDetail />
  return <Dashboard />
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [checking, setChecking] = useState(true)
  const completedRef = useRef(false)

  useEffect(() => {
    let mounted = true
    const timeoutId = setTimeout(() => {
      if (mounted && !completedRef.current) {
        completedRef.current = true
        setChecking(false)
        setIsLoggedIn(false)
      }
    }, 5000)

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return
      completedRef.current = true
      clearTimeout(timeoutId)
      if (session?.user) setIsLoggedIn(true)
      setChecking(false)
    }).catch(() => {
      if (!mounted) return
      completedRef.current = true
      clearTimeout(timeoutId)
      setChecking(false)
      setIsLoggedIn(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return
      setIsLoggedIn(!!session?.user)
    })
    return () => {
      mounted = false
      clearTimeout(timeoutId)
      listener.subscription.unsubscribe()
    }
  }, [])

  if (checking) {
    return (
      <div style={{ minHeight: '100vh', background: '#0A1628', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'white' }}>Loading...</div>
      </div>
    )
  }

  if (!isLoggedIn) {
    return <Login />
  }

  return <>{children}</>
}

export default function App() {
  return (
    <HashRouter>
      <AuthGate>
        <DataInitializer />
        <Layout>
          <PageRouter />
        </Layout>
      </AuthGate>
    </HashRouter>
  )
}
