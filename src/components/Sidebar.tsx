import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  LayoutDashboard,
  Star,
  Briefcase,
  BrainCircuit,
  BarChart3,
  Target,
  Settings as SettingsIcon,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { Link, useLocation } from '@/lib/router'
import { cn } from '@/lib/utils'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/watchlist', label: '自选股', icon: Star },
  { to: '/portfolio', label: '持仓', icon: Briefcase },
  { to: '/signals', label: 'AI信号', icon: BrainCircuit },
  { to: '/market', label: '市场', icon: BarChart3 },
  { to: '/tracker', label: '策略测试', icon: Target },
  { to: '/settings', label: '设置', icon: SettingsIcon },
]

export default function Sidebar() {
  const location = useLocation()
  const [isExpanded, setIsExpanded] = useState(false)

  return (
    <motion.aside
      initial={false}
      animate={{ width: isExpanded ? 200 : 72 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      className={cn(
        'fixed left-0 top-16 bottom-0 z-40 bg-[#111D32]/95 backdrop-blur-xl border-r border-[#1E3A5F]',
        'hidden md:flex flex-col py-4'
      )}
    >
      <nav className="flex-1 flex flex-col gap-1 px-3">
        {navItems.map((item) => {
          const isActive = location.pathname === item.to
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                'flex items-center gap-3 px-3 py-3 rounded-xl transition-all duration-200',
                isActive
                  ? 'bg-[#3B82F6]/15 text-[#3B82F6]'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1A2A45]'
              )}
            >
              <item.icon className={cn('w-5 h-5 shrink-0', isActive && 'text-[#3B82F6]')} />
              {isExpanded && (
                <motion.span
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="text-sm font-medium whitespace-nowrap"
                >
                  {item.label}
                </motion.span>
              )}
            </Link>
          )
        })}
      </nav>

      <div className="px-3 mt-auto">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex items-center justify-center w-full p-3 rounded-xl text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1A2A45] transition-colors"
        >
          {isExpanded ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
        </button>
      </div>
    </motion.aside>
  )
}
