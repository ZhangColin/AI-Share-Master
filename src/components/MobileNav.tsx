import { motion } from 'framer-motion'
import {
  LayoutDashboard,
  Star,
  Briefcase,
  BrainCircuit,
  BarChart3,
  Target,
  Settings,
} from 'lucide-react'
import { Link, useLocation } from '@/lib/router'
import { cn } from '@/lib/utils'

const navItems = [
  { to: '/', icon: LayoutDashboard, label: '首页' },
  { to: '/watchlist', icon: Star, label: '自选' },
  { to: '/portfolio', icon: Briefcase, label: '持仓' },
  { to: '/signals', icon: BrainCircuit, label: '信号' },
  { to: '/tracker', icon: Target, label: '跟踪' },
  { to: '/market', icon: BarChart3, label: '市场' },
  { to: '/settings', icon: Settings, label: '设置' },
]

export default function MobileNav() {
  const location = useLocation()

  return (
    <nav
      className="md:hidden fixed left-0 right-0 z-50 bg-[#111D32]/95 backdrop-blur-xl border-t border-[#1E3A5F]"
      style={{ bottom: '48px' }} // 向上移动 48px，避开 Kimi 标识
    >
      <div className="flex items-center justify-around h-14">
        {navItems.map((item) => {
          const isActive = location.pathname === item.to
          const Icon = item.icon

          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 w-[calc(100%/7)] h-14 rounded-lg transition-colors relative select-none active:scale-95',
                isActive ? 'text-[#3B82F6]' : 'text-[#94A3B8]'
              )}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className={cn('text-[9px] font-medium leading-tight', isActive ? 'text-[#3B82F6]' : 'text-[#94A3B8]')}>
                {item.label}
              </span>
              {isActive && (
                <motion.div
                  layoutId="mobileActive"
                  className="absolute -top-px left-1/2 -translate-x-1/2 w-6 h-0.5 bg-[#3B82F6] rounded-full"
                />
              )}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
