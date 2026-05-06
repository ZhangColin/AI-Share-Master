import { Link } from '@/lib/router'
import { TrendingUp, Mail, Github, Twitter } from 'lucide-react'
import { useAppStore } from '@/store/useAppStore'

const DEFAULT_CONFIG = {
  brandName: '智投助手',
  brandDescription: '智能股票跟踪与交易信号系统，基于AI技术为您的投资决策提供数据支持。',
  quickLinks: [
    { to: '/', label: 'Dashboard' },
    { to: '/watchlist', label: '自选股管理' },
    { to: '/portfolio', label: '持仓管理' },
    { to: '/signals', label: 'AI信号中心' },
  ],
  contactEmail: 'support@zhitouzhushou.com',
  showGithub: true,
  showTwitter: true,
  copyrightText: '. All rights reserved. 本应用仅供学习交流，不构成投资建议。',
  showCopyrightYear: true,
}

export default function Footer() {
  const footerConfig = useAppStore((s) => s.settings?.footerConfig)
  const cfg = { ...DEFAULT_CONFIG, ...(footerConfig || {}) }
  const year = new Date().getFullYear()

  return (
    <footer className="bg-[#111D32] border-t border-[#1E3A5F] mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
          {/* Brand Info */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#3B82F6] flex items-center justify-center">
                <TrendingUp className="w-4 h-4 text-white" />
              </div>
              <span className="text-base font-bold text-[#F1F5F9]">{cfg.brandName}</span>
            </div>
            <p className="text-sm text-[#94A3B8] leading-relaxed">{cfg.brandDescription}</p>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-sm font-semibold text-[#F1F5F9] mb-4">快速链接</h4>
            <ul className="space-y-2.5">
              {cfg.quickLinks.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="text-sm text-[#94A3B8] hover:text-[#3B82F6] transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="text-sm font-semibold text-[#F1F5F9] mb-4">联系我们</h4>
            <ul className="space-y-2.5">
              <li className="flex items-center gap-2 text-sm text-[#94A3B8]">
                <Mail className="w-4 h-4" />
                <span>{cfg.contactEmail}</span>
              </li>
              {(cfg.showGithub || cfg.showTwitter) && (
                <li className="flex items-center gap-3 mt-3">
                  {cfg.showGithub && (
                    <span className="p-2 rounded-lg bg-[#1A2A45] text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#3B82F6]/20 transition-colors cursor-pointer">
                      <Github className="w-4 h-4" />
                    </span>
                  )}
                  {cfg.showTwitter && (
                    <span className="p-2 rounded-lg bg-[#1A2A45] text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#3B82F6]/20 transition-colors cursor-pointer">
                      <Twitter className="w-4 h-4" />
                    </span>
                  )}
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Copyright */}
        <div className="mt-8 pt-6 border-t border-[#1E3A5F] text-center">
          <p className="text-xs text-[#475569]">
            &copy; {cfg.showCopyrightYear ? `${year} ` : ''}{cfg.brandName}{cfg.copyrightText}
          </p>
        </div>
      </div>
    </footer>
  )
}
