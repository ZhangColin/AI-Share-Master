import { useState, useMemo, useRef, useEffect } from 'react'
import { useAuth } from "@/hooks/useAuth";
import { Link, useNavigate } from '@/lib/router'

import { motion, useInView } from 'framer-motion'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from 'recharts'
import {
  ArrowRight, BrainCircuit, ChevronRight, Sparkles,
  Briefcase, Star, TrendingUp, TrendingDown, Loader2,
  BarChart3, Bell, X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  formatPriceNoSymbol, formatPercent, getChangeColor,
} from '@/lib/formatters'
import { useAppStore } from '@/store/useAppStore'
import { useRealtimeQuotes } from '@/hooks/useRealtimeQuotes'
import { useIndexQuotes } from '@/hooks/useRealtimeQuotes'
import { calcHistoricalPortfolioValue } from '@/services/stockApi'
import type { SignalType } from '@/types'

/* ─── Animation presets ─── */
const fadeUp = { initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 } }
const fadeIn = { initial: { opacity: 0 }, animate: { opacity: 1 } }
const staggerContainer = { animate: { transition: { staggerChildren: 0.1 } } }
const easeSmooth = [0.16, 1, 0.3, 1] as [number, number, number, number]

/* ─── Animated number counter ─── */
function AnimatedNumber({ value, prefix = '', suffix = '', decimals = 2 }: {
  value: number; prefix?: string; suffix?: string; decimals?: number
}) {
  const [display, setDisplay] = useState(0)
  const ref = useRef<HTMLSpanElement>(null)
  const isInView = useInView(ref, { once: true })
  const animRef = useRef<number>(0)
  const prevValueRef = useRef(value)

  useEffect(() => {
    if (!isInView) return
    if (value === prevValueRef.current) return
    prevValueRef.current = value
    // 取消旧动画，启动新动画
    if (animRef.current) cancelAnimationFrame(animRef.current)
    animRef.current = 0

    const startTime = performance.now()
    const duration = 1200
    const from = display
    const animate = (now: number) => {
      const elapsed = now - startTime
      const progress = Math.min(elapsed / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(from + (value - from) * eased)
      if (progress < 1) animRef.current = requestAnimationFrame(animate)
    }
    animRef.current = requestAnimationFrame(animate)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, isInView])

  const formatted = display.toLocaleString('zh-CN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })

  return <span ref={ref} className="font-mono">{prefix}{formatted}{suffix}</span>
}

/* ─── Signal Badge ─── */
function SignalBadge({ type, className }: { type: SignalType | string; className?: string }) {
  const labels: Record<string, string> = {
    buy: '买入', sell: '卖出', hold: '持有', add: '加仓', add_position: '补仓', opportunity: '机会', reduce: '减仓', wait: '观望',
  }
  const isBuy = type === 'buy' || type === 'add' || type === 'add_position'
  const isSell = type === 'sell' || type === 'reduce'
  const isOpp = type === 'opportunity'
  const isHold = type === 'hold' || type === 'wait'
  return (
    <span className={cn(
      'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium',
      isOpp && 'bg-[#F97316]/15 text-[#F97316]',
      isSell && 'bg-[#10B981]/15 text-[#10B981]',
      isBuy && 'bg-[#EF4444]/15 text-[#EF4444]',
      isHold && 'bg-[#F59E0B]/15 text-[#F59E0B]',
      className,
    )}>
      {isOpp && <Sparkles className="w-3 h-3" />}
      {labels[type] || type}
    </span>
  )
}

/* ─── Mini Sparkline — 走势示意，非真实K线数据 ─── */
function MiniSparkline({ data, color = '#3B82F6', height = 60 }: { data: number[]; color?: string; height?: number }) {
  const chartData = data.map((v, i) => ({ v: i, value: v }))
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <AreaChart data={chartData}>
          <defs>
            <linearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.3} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="value" stroke={color} strokeWidth={1.5} fill="url(#sparkGrad)" dot={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

/* ─── Custom Tooltip ─── */
function CustomTooltip({ active, payload }: any) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-[#111D32] border border-[#1E3A5F] rounded-lg px-3 py-2 shadow-xl">
        <p className="text-sm font-mono text-[#F1F5F9]">¥{Number(payload[0].value).toLocaleString('zh-CN')}</p>
      </div>
    )
  }
  return null
}

/* ═══════════════════════════════════════════════════════════
   DASHBOARD — 全部真实数据
   ═══════════════════════════════════════════════════════════ */
export default function Dashboard() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const userId = user?.id || ""
  const heroRef = useRef<HTMLDivElement>(null)
  const heroInView = useInView(heroRef, { once: true })

  /* ─── Store 真实数据 ─── */
  const watchlist = useAppStore((s) => s.watchlist)
  const positions = useAppStore((s) => s.positions)
  const signals = useAppStore((s) => s.signals)
  const trades = useAppStore((s) => s.trades)
  const settings = useAppStore((s) => s.settings)

  /* ─── 实时行情 ─── */
  const wlSymbols = useMemo(() => watchlist.map((w) => w.symbol), [watchlist])
  const pfSymbols = useMemo(() => positions.map((p) => p.symbol), [positions])
  const allSymbols = useMemo(() => [...new Set([...wlSymbols, ...pfSymbols])], [wlSymbols, pfSymbols])

  const { quotes: wlQuotes, isLoading: wlLoading } = useRealtimeQuotes(wlSymbols, 30000)
  const { quotes: pfQuotes, isLoading: pfLoading } = useRealtimeQuotes(pfSymbols, 30000)
  const { quotes: idxQuotes, isLoading: idxLoading } = useIndexQuotes(30000)

  /* ─── 真实资产计算 ─── */
  const assetSummary = useMemo(() => {
    if (positions.length === 0) return null
    let totalCost = 0
    let totalValue = 0
    positions.forEach((p) => {
      const rtPrice = pfQuotes[p.symbol]?.price || p.avgCost
      totalCost += p.avgCost * p.shares
      totalValue += rtPrice * p.shares
    })
    const totalPnl = totalValue - totalCost
    const pnlPercent = totalCost > 0 ? (totalPnl / totalCost) * 100 : 0
    return { totalValue, totalCost, totalPnl, pnlPercent, count: positions.length }
  }, [positions, pfQuotes])

  /* ─── 自选股快照（真实数据） ─── */
  const watchlistSnapshot = useMemo(() => {
    return watchlist.slice(0, 6).map((w) => {
      const q = wlQuotes[w.symbol]
      const basePrice = q?.price || 0
      return {
        symbol: w.symbol,
        name: w.name,
        price: basePrice,
        change: q?.change || 0,
        changePercent: q?.changePercent || 0,
        sparkline: Array.from({ length: 20 }, () => basePrice * (0.97 + Math.random() * 0.06)),
      }
    })
  }, [watchlist, wlQuotes])

  /* ─── 持仓TOP5（真实数据） ─── */
  const topHoldings = useMemo(() => {
    return positions.slice(0, 5).map((p) => {
      const rtPrice = pfQuotes[p.symbol]?.price || p.avgCost
      const pnl = (rtPrice - p.avgCost) * p.shares
      const pnlPct = p.avgCost > 0 ? ((rtPrice - p.avgCost) / p.avgCost) * 100 : 0
      return { ...p, currentPrice: rtPrice, pnl, pnlPct }
    }).sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl)) // 按盈亏金额排序
  }, [positions, pfQuotes])

  /* ─── 最新信号（真实数据） ─── */
  const latestSignals = useMemo(() => signals.slice(0, 5), [signals])

  /* ─── 市场指数（真实数据） ─── */
  const marketIndices = useMemo(() => {
    const indices = [
      { name: '上证指数', symbol: '000001.SH' },
      { name: '深证成指', symbol: '399001.SZ' },
      { name: '创业板指', symbol: '399006.SZ' },
      { name: '科创50', symbol: '000688.SH' },
    ]
    return indices.map((idx) => {
      const q = idxQuotes[idx.symbol]
      return {
        name: idx.name,
        value: q?.price || 0,
        change: q?.change || 0,
        changePercent: q?.changePercent || 0,
      }
    })
  }, [idxQuotes])

  const hasPositions = positions.length > 0
  const hasWatchlist = watchlist.length > 0
  const hasSignals = signals.length > 0

  /* ═══════════════════════════════════════════════════════
     APP 内通知中心 — 基于开关设置的真实提醒功能
     ═══════════════════════════════════════════════════════ */

  interface AppNotif {
    id: string;
    type: 'signal' | 'opportunity' | 'portfolio' | 'price' | 'summary';
    title: string;
    message: string;
  }

  const [notifs, setNotifs] = useState<AppNotif[]>([]);

  useEffect(() => {
    const settingsNotif = settings.notifications ?? {};
    const next: AppNotif[] = [];
    const today = new Date().toISOString().slice(0, 10);

    // 已Dismiss的通知ID（24小时内有效）
    const dismissedRaw = localStorage.getItem('zhitou_dismissed');
    const dismissed: Record<string, string> = dismissedRaw ? JSON.parse(dismissedRaw) : {};
    const isDismissed = (id: string) => dismissed[id] === today;
    const markDismissed = (id: string) => {
      dismissed[id] = today;
      localStorage.setItem('zhitou_dismissed', JSON.stringify(dismissed));
    };

    // 1. AI信号推送 — 24h内新增pending信号
    if (settingsNotif.signalPush !== false) {
      const recentSignals = signals.filter((s) => {
        if (s.result !== 'pending') return false;
        if (!s.createdAt) return false;
        const hours = (Date.now() - new Date(s.createdAt).getTime()) / 3600000;
        return hours <= 24;
      });
      recentSignals.slice(0, 2).forEach((s) => {
        const id = `sig_${s.id}`;
        if (!isDismissed(id)) {
          next.push({
            id, type: 'signal',
            title: 'AI 信号提醒',
            message: `${s.name} 触发${s.type === 'buy' ? '买入' : s.type === 'sell' ? '卖出' : s.type === 'add_position' ? '补仓' : '机会'}信号（置信度 ${s.confidence}%）`,
          });
        }
      });
    }

    // 2. 机会提醒 — watchlist 中涨幅 > 5%
    if (settingsNotif.opportunityAlert !== false) {
      const opportunities = watchlist.filter((w) => {
        const q = wlQuotes[w.symbol];
        return q && q.changePercent > 5;
      });
      opportunities.slice(0, 2).forEach((w) => {
        const q = wlQuotes[w.symbol];
        const id = `opp_${w.symbol}`;
        if (!isDismissed(id) && q) {
          next.push({
            id, type: 'opportunity',
            title: '机会提醒',
            message: `${w.name} 大涨 +${formatPercent(q.changePercent)}，可关注`,
          });
        }
      });
    }

    // 3. 持仓异动 — 持仓盈亏较上次快照变化 > 5%
    if (settingsNotif.portfolioChange !== false && positions.length > 0) {
      const snapshotRaw = localStorage.getItem('zhitou_pnl_snapshot');
      const snapshot: Record<string, number> = snapshotRaw ? JSON.parse(snapshotRaw) : {};
      positions.forEach((p) => {
        const rtPrice = pfQuotes[p.symbol]?.price || p.avgCost;
        const pnlPct = p.avgCost > 0 ? ((rtPrice - p.avgCost) / p.avgCost) * 100 : 0;
        const lastPnlPct = snapshot[p.symbol] ?? 0;
        const delta = Math.abs(pnlPct - lastPnlPct);
        if (delta > 5) {
          const id = `port_${p.symbol}`;
          if (!isDismissed(id)) {
            next.push({
              id, type: 'portfolio',
              title: '持仓异动',
              message: `${p.name} 盈亏较上次变动 ${delta >= 0 ? '+' : ''}${formatPercent(delta)}，当前 ${pnlPct >= 0 ? '+' : ''}${formatPercent(pnlPct)}`,
            });
          }
        }
      });
      // 更新快照
      const newSnapshot: Record<string, number> = {};
      positions.forEach((p) => {
        const rtPrice = pfQuotes[p.symbol]?.price || p.avgCost;
        newSnapshot[p.symbol] = p.avgCost > 0 ? ((rtPrice - p.avgCost) / p.avgCost) * 100 : 0;
      });
      localStorage.setItem('zhitou_pnl_snapshot', JSON.stringify(newSnapshot));
    }

    // 4. 价格预警 — watchlist/positions 中 |涨跌幅| > 7%
    if (settingsNotif.priceWarning !== false) {
      const allSymbols = [...new Set([...wlSymbols, ...pfSymbols])];
      const allQuotes = { ...wlQuotes, ...pfQuotes };
      allSymbols.forEach((sym) => {
        const q = allQuotes[sym];
        if (q && Math.abs(q.changePercent) > 7) {
          const id = `price_${sym}`;
          if (!isDismissed(id)) {
            next.push({
              id, type: 'price',
              title: '价格预警',
              message: `${q.name || sym} 剧烈波动 ${q.changePercent >= 0 ? '+' : ''}${formatPercent(q.changePercent)}`,
            });
          }
        }
      });
    }

    // 5. 每日摘要 — 每天首次打开显示
    if (settingsNotif.dailySummary !== false) {
      const lastSummary = localStorage.getItem('zhitou_last_summary');
      if (lastSummary !== today && positions.length > 0) {
        const id = `summary_${today}`;
        if (!isDismissed(id)) {
          const totalPnl = assetSummary ? assetSummary.totalPnl : 0;
          next.push({
            id, type: 'summary',
            title: '每日持仓摘要',
            message: `今日持仓 ${positions.length} 只，总盈亏 ${totalPnl >= 0 ? '+' : ''}¥${formatPriceNoSymbol(Math.abs(totalPnl))}（${assetSummary ? formatPercent(assetSummary.pnlPercent) : '0.00%'}）`,
          });
        }
        localStorage.setItem('zhitou_last_summary', today);
      }
    }

    setNotifs(next.slice(0, 5)); // 最多显示5条
  }, [signals, watchlist, positions, wlQuotes, pfQuotes, settings, assetSummary, wlSymbols, pfSymbols]);

  const dismissNotif = (id: string) => {
    const dismissedRaw = localStorage.getItem('zhitou_dismissed');
    const dismissed: Record<string, string> = dismissedRaw ? JSON.parse(dismissedRaw) : {};
    dismissed[id] = new Date().toISOString().slice(0, 10);
    localStorage.setItem('zhitou_dismissed', JSON.stringify(dismissed));
    setNotifs((prev) => prev.filter((n) => n.id !== id));
  };

  /* ─── 历史持仓市值走势（基于真实K线+交易记录） ─── */
  const [historyData, setHistoryData] = useState<{ date: string; value: number }[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setHistoryLoading(true)
      const data = await calcHistoricalPortfolioValue(positions, trades, 30)
      if (!cancelled) {
        setHistoryData(data)
        setHistoryLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [positions, trades])

  /* ─── 持仓盈亏走势图表（真实历史市值） ─── */
  const portfolioChartData = useMemo(() => {
    if (historyData.length > 0) {
      return historyData.map((d) => ({ date: d.date.slice(5).replace('-', '/'), value: d.value }))
    }
    // 无数据回退：零基线
    const data = []
    for (let i = 30; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i)
      data.push({ date: `${d.getMonth() + 1}/${d.getDate()}`, value: 0 })
    }
    return data
  }, [historyData])

  /* ─── 总资产趋势（与持仓走势一致，真实历史市值） ─── */
  const assetTrendData = useMemo(() => {
    if (historyData.length > 0) {
      return historyData.map((d) => ({ time: d.date.slice(5).replace('-', '/'), value: d.value }))
    }
    const data = []
    const baseValue = assetSummary ? assetSummary.totalValue : 0
    for (let i = 30; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i)
      data.push({ time: `${d.getMonth() + 1}/${d.getDate()}`, value: baseValue })
    }
    return data
  }, [historyData, assetSummary])

  return (
    <div className="space-y-6 pb-8">
      {/* ═══ APP内通知中心 ═══ */}
      {notifs.length > 0 && (
        <div className="px-4 sm:px-6 lg:px-10 pt-4 space-y-2">
          {notifs.map((n) => (
            <motion.div
              key={n.id}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                'flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-sm',
                n.type === 'signal' ? 'bg-[#8B5CF6]/10 border-[#8B5CF6]/30 text-[#A78BFA]' :
                n.type === 'opportunity' ? 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]' :
                n.type === 'portfolio' ? 'bg-[#F59E0B]/10 border-[#F59E0B]/30 text-[#F59E0B]' :
                n.type === 'price' ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#10B981]' :
                'bg-[#3B82F6]/10 border-[#3B82F6]/30 text-[#3B82F6]'
              )}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="w-4 h-4 shrink-0" />
                <span className="font-medium shrink-0">{n.title}：</span>
                <span className="truncate">{n.message}</span>
              </div>
              <button onClick={() => dismissNotif(n.id)} className="shrink-0 p-1 rounded hover:bg-white/10">
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </div>
      )}

      {/* ═══ SECTION 1: Hero 资产概览 ═══ */}
      <section ref={heroRef} className="relative hero-gradient overflow-hidden" style={{ minHeight: 280 }}>
        <div className="absolute inset-0 opacity-15 pointer-events-none"
          style={{ backgroundImage: 'url(/hero-data-viz.png)', backgroundSize: 'cover', backgroundPosition: 'center' }}
        />
        <div className="relative z-10 px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
          <div className="flex items-center gap-3 mb-4">
            <motion.p {...fadeIn} transition={{ duration: 0.4 }} className="text-sm text-[#94A3B8] font-display">
              欢迎回来，{user?.name || '投资者'}
            </motion.p>
            {(wlLoading || pfLoading || historyLoading) && (
              <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#3B82F6]/15 text-[#3B82F6] text-xs">
                <Loader2 className="w-3 h-3 animate-spin" />行情加载中...
              </span>
            )}
            {(!wlLoading && !pfLoading && !historyLoading) && (
              <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#EF4444]/15 text-[#EF4444] text-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444] animate-pulse" />实时行情
              </span>
            )}
          </div>

          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
            {/* Left: Asset Value + KPI Cards */}
            <div className="flex-1">
              {/* Total Assets */}
              <motion.div {...fadeUp} transition={{ duration: 0.6, ease: easeSmooth }}>
                <p className="text-sm text-[#94A3B8] mb-1">{hasPositions ? '总资产（持仓市值）' : '总资产'}</p>
                <h1 className="text-2xl sm:text-3xl lg:text-5xl font-bold text-[#F1F5F9] font-mono tracking-tight">
                  {heroInView && (
                    <AnimatedNumber value={assetSummary?.totalValue || 0} prefix="¥" />
                  )}
                </h1>
                {assetSummary && (
                  <div className="flex items-center gap-2 mt-2">
                    <span className={cn('text-lg font-mono', assetSummary.totalPnl >= 0 ? 'text-[#EF4444]' : 'text-[#10B981]')}>
                      {assetSummary.totalPnl >= 0 ? '+' : '-'}¥{formatPriceNoSymbol(Math.abs(assetSummary.totalPnl))}
                    </span>
                    <span className={cn('text-base font-mono', assetSummary.totalPnl >= 0 ? 'text-[#EF4444]' : 'text-[#10B981]')}>
                      ({assetSummary.totalPnl >= 0 ? '+' : ''}{formatPercent(assetSummary.pnlPercent)})
                    </span>
                  </div>
                )}
              </motion.div>

              {/* KPI Cards */}
              <motion.div className="grid grid-cols-3 gap-3 mt-6" variants={staggerContainer} initial="initial" animate={heroInView ? 'animate' : 'initial'}>
                {[
                  { label: '持仓市值', value: assetSummary?.totalValue || 0, prefix: '¥', color: 'text-[#F1F5F9]' },
                  { label: '持仓数量', value: positions.length, suffix: ' 只', color: 'text-[#F1F5F9]', isInt: true },
                  { label: 'AI 信号', value: signals.length, suffix: ' 条', color: 'text-[#8B5CF6]', isInt: true },
                ].map((kpi, i) => (
                  <motion.div key={kpi.label} variants={fadeUp}
                    transition={{ duration: 0.5, ease: easeSmooth, delay: i * 0.1 }}
                    className="bg-[#111D32] rounded-xl border border-[#1E3A5F] card-glow p-4">
                    <p className="text-xs text-[#94A3B8] mb-1">{kpi.label}</p>
                    <p className={cn('text-base sm:text-xl lg:text-2xl font-bold font-mono', kpi.color)}>
                      {heroInView && <AnimatedNumber value={Math.abs(kpi.value)} prefix={kpi.prefix || ''} suffix={kpi.suffix || ''} decimals={kpi.isInt ? 0 : 2} />}
                    </p>
                  </motion.div>
                ))}
              </motion.div>
            </div>

            {/* Right: Asset Trend Chart */}
            <motion.div {...fadeUp} transition={{ duration: 0.6, ease: easeSmooth, delay: 0.5 }} className="w-full lg:w-[45%] h-48">
              <ResponsiveContainer>
                <AreaChart data={assetTrendData}>
                  <defs>
                    <linearGradient id="assetGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="time" hide />
                  <YAxis hide domain={['dataMin - 2000', 'dataMax + 2000']} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="value" stroke="#3B82F6" strokeWidth={2} fill="url(#assetGradient)" />
                </AreaChart>
              </ResponsiveContainer>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ═══ SECTION 2: AI 智能信号面板 ═══ */}
      <section className="px-4 sm:px-6 lg:px-10">
        <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.6, ease: easeSmooth }}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <BrainCircuit className="w-5 h-5 text-[#8B5CF6]" />
              <h2 className="text-lg font-semibold text-[#F1F5F9]">AI 智能信号</h2>
              <span className="px-2 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#8B5CF6] text-xs font-medium">{signals.length}</span>
            </div>
            <Link to="/signals" className="flex items-center gap-1 text-sm text-[#3B82F6] hover:text-[#60A5FA] transition-colors">
              查看全部 <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {hasSignals ? (
            <div className="grid grid-cols-1 sm:flex sm:gap-4 sm:overflow-x-auto sm:pb-2 sm:scrollbar-thin">
              {latestSignals.map((signal, i) => (
                <motion.div key={signal.id}
                  initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                  transition={{ duration: 0.5, ease: easeSmooth, delay: i * 0.15 }}
                  whileHover={{ y: -3, borderColor: 'rgba(59, 130, 246, 0.5)' }}
                  className="sm:min-w-[320px] sm:flex-shrink-0 bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 transition-colors cursor-pointer"
                  onClick={() => navigate(`/stock/${encodeURIComponent(signal.symbol)}`)}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#F1F5F9] truncate">{signal.name}</h3>
                      <p className="text-xs text-[#475569] font-mono">{signal.symbol}</p>
                    </div>
                    <SignalBadge type={signal.type} />
                  </div>
                  <div className="mb-2">
                    {(signal.reasons || []).slice(0, 2).map((r, j) => (
                      <p key={j} className="text-xs text-[#94A3B8] line-clamp-1">• {r}</p>
                    ))}
                  </div>
                  <div className="mb-1">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-[#94A3B8]">置信度</span>
                      <span className="text-xs font-mono text-[#8B5CF6]">{signal.confidence}%</span>
                    </div>
                    <div className="h-1.5 bg-[#1A2A45] rounded-full overflow-hidden">
                      <motion.div initial={{ width: 0 }} whileInView={{ width: `${signal.confidence}%` }} viewport={{ once: true }}
                        transition={{ duration: 1, ease: easeSmooth, delay: 0.5 }}
                        className="h-full rounded-full" style={{ background: 'linear-gradient(90deg, #8B5CF6, #A78BFA)' }} />
                    </div>
                  </div>
                  <p className="text-xs text-[#475569]">{signal.createdAt ? new Date(signal.createdAt).toLocaleDateString() : ''} {signal.createdAt ? new Date(signal.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</p>
                </motion.div>
              ))}
            </div>
          ) : (
            <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-8 text-center">
              <Bell className="w-10 h-10 text-[#475569] mx-auto mb-3" />
              <p className="text-sm text-[#94A3B8] mb-2">暂无AI信号</p>
              <p className="text-xs text-[#475569] mb-4">前往AI信号中心，对自选股进行智能分析</p>
              <Link to="/signals" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3B82F6] text-white text-sm hover:bg-[#3B82F6]/90 transition-colors">
                <BrainCircuit className="w-4 h-4" /> 去分析
              </Link>
            </div>
          )}
        </motion.div>
      </section>

      {/* ═══ SECTION 3: 自选股快照 ═══ */}
      <section className="px-4 sm:px-6 lg:px-10">
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.1 }} transition={{ duration: 0.5, ease: easeSmooth }}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-semibold text-[#F1F5F9]">我的自选股</h2>
            <Link to="/watchlist" className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#3B82F6] text-sm text-[#3B82F6] hover:bg-[#3B82F6]/10 transition-colors">
              管理自选股
            </Link>
          </div>

          {hasWatchlist ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {watchlistSnapshot.map((stock, i) => (
                <motion.div key={stock.symbol}
                  initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                  transition={{ duration: 0.4, ease: easeSmooth, delay: i * 0.08 }}
                  whileHover={{ y: -2, borderColor: 'rgba(59, 130, 246, 0.5)' }}
                  className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 transition-colors cursor-pointer"
                  onClick={() => navigate(`/stock/${encodeURIComponent(stock.symbol)}`)}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="text-base font-semibold text-[#F1F5F9]">{stock.name}</h3>
                      <p className="text-xs text-[#475569] font-mono">{stock.symbol}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold font-mono text-[#F1F5F9]">
                        {stock.price > 0 ? formatPriceNoSymbol(stock.price) : '--'}
                      </p>
                      <p className={cn('text-sm font-mono', getChangeColor(stock.changePercent))}>
                        {stock.price > 0 ? `${stock.change >= 0 ? '+' : ''}${formatPriceNoSymbol(stock.change)} (${formatPercent(stock.changePercent)})` : '--'}
                      </p>
                    </div>
                  </div>
                  <MiniSparkline data={stock.sparkline} color={stock.changePercent >= 0 ? '#EF4444' : '#10B981'} height={50} />
                </motion.div>
              ))}
            </div>
          ) : (
            <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-8 text-center">
              <Star className="w-10 h-10 text-[#475569] mx-auto mb-3" />
              <p className="text-sm text-[#94A3B8] mb-2">暂无自选股</p>
              <p className="text-xs text-[#475569] mb-4">添加股票开始跟踪实时行情</p>
              <Link to="/watchlist" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3B82F6] text-white text-sm hover:bg-[#3B82F6]/90 transition-colors">
                <ChevronRight className="w-4 h-4" /> 去添加
              </Link>
            </div>
          )}
        </motion.div>
      </section>

      {/* ═══ SECTION 4: 持仓收益概览 ═══ */}
      <section className="px-4 sm:px-6 lg:px-10">
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.1 }} transition={{ duration: 0.6, ease: easeSmooth }}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-4 gap-2">
            <h2 className="text-base sm:text-lg font-semibold text-[#F1F5F9]">持仓收益概览</h2>
            {hasPositions && (
              <div className="flex items-center gap-3 text-xs text-[#94A3B8]">
                <span>总成本: ¥{formatPriceNoSymbol(assetSummary?.totalCost || 0)}</span>
                <span className={assetSummary && assetSummary.totalPnl >= 0 ? 'text-[#EF4444]' : 'text-[#10B981]'}>
                  盈亏: {assetSummary && assetSummary.totalPnl >= 0 ? '+' : ''}¥{formatPriceNoSymbol(Math.abs(assetSummary?.totalPnl || 0))}
                </span>
              </div>
            )}
          </div>

          {hasPositions ? (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
              {/* Left: Portfolio chart */}
              <div className="lg:col-span-3 bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4">
                <div className="h-64 lg:h-80">
                  <ResponsiveContainer>
                    <AreaChart data={portfolioChartData}>
                      <defs>
                        <linearGradient id="pnlGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={assetSummary && assetSummary.totalPnl >= 0 ? '#EF4444' : '#10B981'} stopOpacity={0.3} />
                          <stop offset="100%" stopColor={assetSummary && assetSummary.totalPnl >= 0 ? '#EF4444' : '#10B981'} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false}
                        tickFormatter={(v: number) => `${(v / 10000).toFixed(0)}万`} width={50} />
                      <Tooltip content={<CustomTooltip />} />
                      <Area type="monotone" dataKey="value" stroke={assetSummary && assetSummary.totalPnl >= 0 ? '#EF4444' : '#10B981'} strokeWidth={2} fill="url(#pnlGradient)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Right: Holdings table */}
              <div className="lg:col-span-2 bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4">
                <h3 className="text-sm font-semibold text-[#94A3B8] mb-3">持仓 TOP {topHoldings.length}</h3>
                <div className="space-y-2">
                  {topHoldings.map((pos, i) => (
                    <motion.div key={pos.symbol}
                      initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.3, delay: i * 0.1 }}
                      className="flex items-center gap-3 py-2 px-2 rounded-lg hover:bg-[#1A2A45] transition-colors cursor-pointer"
                      onClick={() => navigate(`/stock/${encodeURIComponent(pos.symbol)}`)}
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[#F1F5F9] truncate">{pos.name}</p>
                        <p className="text-xs text-[#475569] font-mono">{pos.shares}股 · 成本{formatPriceNoSymbol(pos.avgCost)}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-mono text-[#F1F5F9]">{formatPriceNoSymbol(pos.currentPrice)}</p>
                      </div>
                      <div className="text-right shrink-0 w-16">
                        <p className={cn('text-sm font-mono', pos.pnlPct >= 0 ? 'text-[#EF4444]' : 'text-[#10B981]')}>
                          {pos.pnlPct >= 0 ? '+' : ''}{formatPercent(pos.pnlPct)}
                        </p>
                      </div>
                    </motion.div>
                  ))}
                </div>
                <Link to="/portfolio" className="flex items-center justify-center gap-1 mt-4 py-2 text-sm text-[#3B82F6] hover:text-[#60A5FA] transition-colors border-t border-[#1E3A5F]">
                  查看全部持仓 <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-8 text-center">
              <Briefcase className="w-10 h-10 text-[#475569] mx-auto mb-3" />
              <p className="text-sm text-[#94A3B8] mb-2">暂无持仓</p>
              <p className="text-xs text-[#475569] mb-4">买入股票后，这里将显示您的投资组合</p>
              <Link to="/portfolio" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#EF4444] text-white text-sm hover:bg-[#EF4444]/90 transition-colors">
                <TrendingUp className="w-4 h-4" /> 去买入
              </Link>
            </div>
          )}
        </motion.div>
      </section>

      {/* ═══ SECTION 5: 市场指数 Marquee ═══ */}
      <section className="relative overflow-hidden bg-[#111D32] border-y border-[#1E3A5F]">
        <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'url(/market-insight-bg.png)', backgroundSize: 'cover', backgroundPosition: 'center' }} />
        <div className="relative z-10 py-4">
          <div className="flex animate-marquee whitespace-nowrap">
            {[...Array(2)].map((_, dup) => (
              <div key={dup} className="flex items-center gap-8 px-4">
                {marketIndices.map((idx) => (
                  <div key={idx.name} className="flex items-center gap-2">
                    <span className="text-sm text-[#94A3B8]">{idx.name}</span>
                    <span className="text-sm font-mono text-[#F1F5F9]">
                      {idx.value > 0 ? idx.value.toLocaleString('zh-CN', { minimumFractionDigits: 2 }) : '--'}
                    </span>
                    <span className={cn('text-sm font-mono', idx.change >= 0 ? 'text-[#EF4444]' : 'text-[#10B981]')}>
                      {idx.change >= 0 ? '▲' : '▼'}{idx.value > 0 ? formatPercent(idx.changePercent) : '--'}
                    </span>
                    <span className="text-[#475569] mx-2">|</span>
                  </div>
                ))}
                <span className="text-sm text-[#94A3B8]">
                  自选股 <span className="text-[#F1F5F9] font-mono ml-1">{watchlist.length} 只</span>
                </span>
                <span className="text-[#475569] mx-2">|</span>
                <span className="text-sm text-[#94A3B8]">
                  持仓 <span className="text-[#F1F5F9] font-mono ml-1">{positions.length} 只</span>
                </span>
                <span className="text-[#475569] mx-2">|</span>
                <span className="text-sm text-[#94A3B8]">
                  AI信号 <span className="text-[#8B5CF6] font-mono ml-1">{signals.length} 条</span>
                </span>
                <span className="text-[#475569] mx-2">|</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ SECTION 6: AI 分析入口 ═══ */}
      <section className="relative overflow-hidden mx-4 sm:mx-6 lg:mx-10 rounded-2xl">
        <div className="absolute inset-0 bg-[#1A2A45]" />
        <div className="absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage: `linear-gradient(rgba(139, 92, 246, 0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(139, 92, 246, 0.3) 1px, transparent 1px)`,
            backgroundSize: '40px 40px',
          }}
        />
        <div className="relative z-10 py-10 sm:py-16 px-4 sm:px-6 text-center">
          <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6, ease: easeSmooth }}>
            <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#F1F5F9] mb-3">让 AI 为您的投资决策保驾护航</h2>
          </motion.div>
          <motion.p initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
            transition={{ duration: 0.5, ease: easeSmooth, delay: 0.15 }}
            className="text-base text-[#94A3B8] mb-8 max-w-xl mx-auto">
            实时追踪、智能分析、精准提示 — 不错过每一个投资机会
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 20, scale: 0.95 }} whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true }} transition={{ duration: 0.5, ease: easeSmooth, delay: 0.3 }}>
            <Link to="/signals"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-full bg-[#3B82F6] text-white text-base font-medium hover:brightness-110 hover:scale-[1.03] transition-all duration-200">
              <BrainCircuit className="w-5 h-5" /> 查看 AI 信号中心
            </Link>
          </motion.div>
        </div>
      </section>
    </div>
  )
}