import type { ReactNode } from 'react'
import { useLocation } from '@/lib/router'
import { motion } from 'framer-motion'
import Navbar from './Navbar'
import Sidebar from './Sidebar'
import MobileNav from './MobileNav'
import Footer from './Footer'

interface LayoutProps {
  children: ReactNode
}

export default function Layout({ children }: LayoutProps) {
  const location = useLocation()

  return (
    <div className="min-h-[100dvh] bg-[#0A1628]">
      <Navbar />
      <Sidebar />
      <MobileNav />

      <main className="pt-14 pb-28 md:pb-0 md:ml-[72px] min-h-[100dvh] flex flex-col">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] }}
          className="flex-1"
        >
          {children}
        </motion.div>
        <Footer />
      </main>
    </div>
  )
}
