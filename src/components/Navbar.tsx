import { Link, useLocation } from '@/lib/router'
import { TrendingUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import UserMenu from './UserMenu'

const navLinks = [
  { to: '/', label: 'Dashboard' },
  { to: '/watchlist', label: '自选股' },
  { to: '/portfolio', label: '持仓' },
  { to: '/market', label: '市场洞察' },
  { to: '/signals', label: 'AI分析' },
]

export default function Navbar() {
  const location = useLocation()

  return (
    <nav
      className={cn(
        'fixed top-0 left-0 right-0 z-50 h-14',
        'bg-[#0A1628]/90 backdrop-blur-xl',
        'border-b border-[#1E3A5F]',
        'flex items-center justify-between px-3 sm:px-4 lg:px-6'
      )}
    >
      {/* Left: Brand + Nav Links */}
      <div className="flex items-center gap-6">
        <Link to="/" className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-[#3B82F6] flex items-center justify-center">
            <TrendingUp className="w-5 h-5 text-white" />
          </div>
          <span className="text-lg font-bold text-[#F1F5F9] hidden sm:block">
            智投助手
          </span>
        </Link>

        <div className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => {
            const isActive = location.pathname === link.to
            return (
              <Link
                key={link.to}
                to={link.to}
                className={cn(
                  'relative px-3 py-2 text-sm font-medium rounded-md transition-colors',
                  isActive
                    ? 'text-[#3B82F6]'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1A2A45]'
                )}
              >
                {link.label}
                {isActive && (
                  <span className="absolute bottom-0 left-3 right-3 h-0.5 bg-[#3B82F6] rounded-full" />
                )}
              </Link>
            )
          })}
        </div>
      </div>

      {/* Right: User Menu */}
      <UserMenu />
    </nav>
  )
}
