import { useAuth } from "@/hooks/useAuth";
import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useParams } from '@/lib/router';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, TrendingUp, TrendingDown, Clock, Zap, BarChart3, BrainCircuit,
  Plus, Trash2, Loader2, Target, AlertTriangle, CheckCircle2, X,
  Sparkles, Shield, Layers, Flame, Crosshair, Timer, FlaskConical,
  FileText,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatPriceNoSymbol, formatPercent, formatChange, formatVolume } from '@/lib/formatters';
import { useAppStore, type DailyReportRecord } from '@/store/useAppStore';
import { useStockAnalysis } from '@/hooks/useStockAnalysis';
import { useRealtimeQuotes } from '@/hooks/useRealtimeQuotes';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

/* ═══════════════════════════════════════════════════════
   个股详情 — 真实技术指标 + 持久化持仓
   ═══════════════════════════════════════════════════════ */

const fadeUp = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0, transition: { duration: 0.35 } } };

/* ═══ 指标卡片 ═══ */
function IndicatorCard({ label, value, signal }: { label: string; value: string; signal?: 'up' | 'down' | 'neutral' }) {
  return (
    <div className="bg-[#0A1628] rounded-lg p-3 border border-[#1E3A5F]/50">
      <p className="text-xs text-[#94A3B8] mb-1">{label}</p>
      <p className={cn('text-sm font-bold font-mono-number', signal === 'up' ? 'text-[#EF4444]' : signal === 'down' ? 'text-[#10B981]' : 'text-[#F1F5F9]')}>{value}</p>
    </div>
  );
}

/* ═══ 主页面 ═══ */
/* ═══ 每日AI报告子组件 ═══ */
function DailyReportTab({ symbol, name }: { symbol: string; name: string }) {
  const { user } = useAuth();
  const userId = user?.id || "";
  const [reports, setReports] = useState<DailyReportRecord[]>([]);
  const [dates, setDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false);

  // 加载所有有报告的日期
  useEffect(() => {
    async function loadDates() {
      if (!userId) return;
      const { getDailyReportDates } = await import('@/lib/db');
      const d = await getDailyReportDates(userId);
      setDates(d);
      if (d.length > 0 && !d.includes(selectedDate)) {
        setSelectedDate(d[0]);
      }
    }
    loadDates();
  }, [userId]);

  // 加载选定日期的报告
  useEffect(() => {
    async function load() {
      if (!userId || !selectedDate) return;
      setLoading(true);
      const { getDailyReports } = await import('@/lib/db');
      const all = await getDailyReports(userId, selectedDate);
      // 过滤当前股票
      const filtered = all.filter((r) => r.symbol === symbol);
      setReports(filtered);
      setLoading(false);
    }
    load();
  }, [userId, selectedDate, symbol]);

  const report = reports[0];

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      {/* 日期选择 */}
      <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 card-glow">
        <div className="flex items-center gap-2 mb-3">
          <FileText className="w-4 h-4 text-[#3B82F6]" />
          <h3 className="text-sm font-semibold text-[#F1F5F9]">每日AI分析报告</h3>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-1.5 text-sm text-[#94A3B8] focus:outline-none focus:border-[#3B82F6]/50"
          />
          {dates.length > 0 ? (
            <span className="text-xs text-[#475569]">共 {dates.length} 天历史报告</span>
          ) : (
            <span className="text-xs text-[#475569]">暂无历史报告（每日16点后自动生成）</span>
          )}
        </div>
      </div>

      {/* 报告内容 */}
      {loading && (
        <div className="flex items-center gap-2 text-sm text-[#94A3B8] py-8">
          <Loader2 className="w-4 h-4 animate-spin" />加载报告中...
        </div>
      )}

      {!loading && !report && (
        <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-8 card-glow text-center">
          <FileText className="w-10 h-10 text-[#475569] mx-auto mb-3" />
          <p className="text-sm text-[#94A3B8] mb-1">{selectedDate} 暂无报告</p>
          <p className="text-xs text-[#475569]">每日16点后自动对所有自选股生成AI分析报告</p>
        </div>
      )}

      {!loading && report && (
        <>
          {/* 股票信息 */}
          <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 card-glow">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-[#F1F5F9]">{report.name} ({report.symbol})</h3>
                <p className="text-xs text-[#475569]">收盘价 ¥{formatPriceNoSymbol(report.price)} · 最佳结论: {report.bestVerdict}</p>
              </div>
              <div className={cn('text-lg font-bold font-mono-number',
                report.bestConfidence >= 70 ? 'text-[#EF4444]' :
                report.bestConfidence >= 50 ? 'text-[#F59E0B]' : 'text-[#94A3B8]'
              )}>
                {report.bestConfidence}%
              </div>
            </div>
          </div>

          {/* 各策略结论 */}
          {report.strategies.map((s) => (
            <div key={s.name} className={cn('bg-[#111D32] rounded-xl border p-4 card-glow',
              s.name === '波段分析' ? 'border-[#3B82F6]/30' :
              s.name === 'Gemini策略' ? 'border-[#8B5CF6]/30' :
              'border-[#F97316]/30'
            )}>
              <div className="flex items-center gap-2 mb-2">
                {s.name === '波段分析' ? <BarChart3 className="w-4 h-4 text-[#3B82F6]" /> :
                 s.name === 'Gemini策略' ? <Sparkles className="w-4 h-4 text-[#8B5CF6]" /> :
                 <FlaskConical className="w-4 h-4 text-[#F97316]" />}
                <span className="text-sm font-semibold text-[#F1F5F9]">{s.name}</span>
                <span className={cn('ml-auto px-2 py-0.5 rounded text-xs font-bold',
                  s.verdict === '买入' || s.verdict === '强烈买入' ? 'bg-[#EF4444]/20 text-[#EF4444]' :
                  s.verdict === '卖出' ? 'bg-[#10B981]/20 text-[#10B981]' :
                  s.verdict === '减仓' ? 'bg-[#F59E0B]/20 text-[#F59E0B]' :
                  'bg-[#94A3B8]/20 text-[#94A3B8]'
                )}>
                  {s.verdict} ({s.confidence}%)
                </span>
              </div>
              <p className="text-xs text-[#94A3B8] leading-relaxed">{s.summary}</p>
            </div>
          ))}
        </>
      )}
    </motion.div>
  );
}

export default function StockDetail() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const userId = user?.id || "";
  const { symbol: encodedSymbol } = useParams<{ symbol: string }>();
  const symbol = useMemo(() => decodeURIComponent(encodedSymbol || ''), [encodedSymbol]);

  const [buyModalOpen, setBuyModalOpen] = useState(false);
  const [buyShares, setBuyShares] = useState(100);
  const [buyPrice, setBuyPrice] = useState(0);
  const [activeTab, setActiveTab] = useState<'indicators' | 'band' | 'claude' | 'gemini' | 'analysis' | 'history' | 'dailyReport'>('indicators');

  /* ─── 持久化Store ─── */
  const watchlist = useAppStore((s) => s.watchlist);
  const addToWatchlist = useAppStore((s) => s.addToWatchlist);
  const removeFromWatchlist = useAppStore((s) => s.removeFromWatchlist);
  const isInWatchlist = useAppStore((s) => s.isInWatchlist);
  const positions = useAppStore((s) => s.positions);
  const addPosition = useAppStore((s) => s.addPosition);
  const addToPosition = useAppStore((s) => s.addToPosition);
  const addTrade = useAppStore((s) => s.addTrade);
  const getPosition = useAppStore((s) => s.getPosition);
  const settings = useAppStore((s) => s.settings);

  const inWatchlist = isInWatchlist(symbol);
  const position = getPosition(symbol);
  const hasPosition = !!position;

  /* ─── 真实分析 ─── */
  const { quote, technical, bandAnalysis, advice, gemini, claude, klines, isLoading: analysisLoading, refresh } = useStockAnalysis(
    symbol, hasPosition, settings.riskLevel, settings.minConfidence
  );

  /* ─── 实时行情 ─── */
  const { quotes: rtQuotes } = useRealtimeQuotes([symbol], 10000);
  const rtQuote = rtQuotes[symbol];

  const name = quote?.name || watchlist.find((w) => w.symbol === symbol)?.name || symbol;
  const price = rtQuote?.price || quote?.price || 0;
  const change = rtQuote?.change || quote?.change || 0;
  const changePercent = rtQuote?.changePercent || quote?.changePercent || 0;
  const isUp = change >= 0;

  useEffect(() => { if (price > 0) setBuyPrice(price); }, [price]);

  /* ─── 买入操作 ─── */
  const handleBuy = () => {
    if (!symbol || !name || price <= 0) return;
    if (!inWatchlist) {
      addToWatchlist(userId, { symbol, name });
    }
    if (!hasPosition) {
      addPosition(userId, symbol, name, buyShares, buyPrice);
    } else {
      addToPosition(userId, symbol, buyShares, buyPrice);
    }
    addTrade(userId, { symbol, name, action: 'buy', price: buyPrice, shares: buyShares, amount: buyPrice * buyShares });
    setBuyModalOpen(false);
  };

  /* ─── 技术指标值 ─── */
  const latest = technical?.macd?.dif.length || 0;

  return (
    <div className="min-h-[100dvh] bg-[#0A1628]">
      {/* Header */}
      <section className="hero-gradient border-b border-[#1E3A5F] px-3 md:px-6 pt-3 pb-4">
        {/* 第一行：返回 + 名称/代码 */}
        <div className="flex items-center gap-2 mb-2">
          <button onClick={() => navigate('/watchlist')} className="p-1.5 rounded-lg hover:bg-[#1A2A45] text-[#94A3B8]">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-[80px]">
            <div className="flex items-center gap-1.5">
              <h1 className="text-lg md:text-2xl font-bold text-[#F1F5F9] whitespace-nowrap">{name}</h1>
              <span className="text-[10px] text-[#475569] font-mono shrink-0">{symbol}</span>
              {rtQuote && <span className="px-1 py-0.5 rounded bg-[#EF4444]/15 text-[#EF4444] text-[9px] shrink-0">实时</span>}
            </div>
          </div>
        </div>

        {/* 第二行：操作按钮 */}
        <div className="flex items-center gap-2 mb-3">
          <button onClick={() => inWatchlist ? removeFromWatchlist(userId, symbol) : addToWatchlist(userId, { symbol, name })}
            className={cn('flex-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors border text-center',
              inWatchlist ? 'border-[#EF4444]/30 text-[#10B981] hover:bg-[#10B981]/10' : 'border-[#3B82F6]/30 text-[#3B82F6] hover:bg-[#3B82F6]/10')}>
            {inWatchlist ? '删除自选' : '加入自选'}
          </button>
          <button onClick={() => setBuyModalOpen(true)} className="flex-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-[#3B82F6] text-white hover:bg-[#3B82F6]/90 text-center">
            {hasPosition ? '补仓' : '买入'}
          </button>
        </div>

        {/* Price */}
        <div className="flex items-end gap-3">
          <div>
            <p className="text-2xl md:text-4xl font-bold font-mono-number text-[#F1F5F9]">{price > 0 ? formatPriceNoSymbol(price) : '--'}</p>
            <div className={cn('flex items-center gap-1.5 mt-1', isUp ? 'text-[#EF4444]' : 'text-[#10B981]')}>
              {isUp ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              <span className="text-xs font-mono-number">{price > 0 ? formatChange(change) : '--'}</span>
              <span className="text-xs font-mono-number">({price > 0 ? formatPercent(changePercent) : '--'})</span>
            </div>
          </div>
          {position && (
            <div className="ml-auto text-right">
              <p className="text-[10px] text-[#94A3B8]">持仓 {position.shares}股 · 成本 {formatPriceNoSymbol(position.avgCost)}</p>
              {(() => {
                const pnl = (price - position.avgCost) * position.shares;
                const pnlPct = ((price - position.avgCost) / position.avgCost) * 100;
                return (
                  <p className={cn('text-xs font-mono-number', pnl >= 0 ? 'text-[#EF4444]' : 'text-[#10B981]')}>
                    盈亏 {pnl >= 0 ? '+' : ''}{formatPriceNoSymbol(Math.abs(pnl))} ({formatPercent(pnlPct)})
                  </p>
                );
              })()}
            </div>
          )}
        </div>
      </section>

      <div className="px-3 md:px-6 py-4 md:py-6 max-w-[1200px] mx-auto space-y-4 md:space-y-6">
        {/* Tabs — 手机端横向滚动，防止文字竖排 */}
        <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
          <div className="flex items-center gap-0.5 bg-[#111D32] rounded-lg p-0.5 border border-[#1E3A5F] w-fit min-w-max">
            {([
              { key: 'indicators', label: '技术指标', icon: BarChart3 },
              { key: 'band', label: '波段分析', icon: TrendingUp },
              { key: 'claude', label: 'Claude策略', icon: FlaskConical },
              { key: 'gemini', label: 'Gemini策略', icon: Sparkles },
              { key: 'analysis', label: 'AI分析', icon: BrainCircuit },
              { key: 'history', label: '交易记录', icon: Clock },
              { key: 'dailyReport', label: '每日报告', icon: FileText },
            ] as const).map((tab) => {
              const Icon = tab.icon;
              return (
                <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                  className={cn('flex items-center gap-1 px-2 md:px-4 py-2 rounded-md text-xs md:text-sm font-medium transition-colors whitespace-nowrap shrink-0', activeTab === tab.key ? 'bg-[#1A2A45] text-[#F1F5F9]' : 'text-[#94A3B8] hover:text-[#F1F5F9]')}>
                  <Icon className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ─── 技术指标 Tab ─── */}
        {activeTab === 'indicators' && (
          <motion.div initial={fadeUp.initial} animate={fadeUp.animate} className="space-y-4">
            {analysisLoading && (
              <div className="flex items-center gap-2 text-sm text-[#94A3B8]"><Loader2 className="w-4 h-4 animate-spin" />正在计算技术指标...</div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <IndicatorCard label="MA5" value={technical?.ma5 ? formatPriceNoSymbol(technical.ma5) : '--'} signal={technical?.ma5 && price > technical.ma5 ? 'up' : 'down'} />
              <IndicatorCard label="MA10" value={technical?.ma10 ? formatPriceNoSymbol(technical.ma10) : '--'} signal={technical?.ma10 && price > technical.ma10 ? 'up' : 'down'} />
              <IndicatorCard label="MA20" value={technical?.ma20 ? formatPriceNoSymbol(technical.ma20) : '--'} signal={technical?.ma20 && price > technical.ma20 ? 'up' : 'down'} />
              <IndicatorCard label="MA60" value={technical?.ma60 ? formatPriceNoSymbol(technical.ma60) : '--'} signal={technical?.ma60 && price > technical.ma60 ? 'up' : 'down'} />
              <IndicatorCard label="成交量" value={rtQuote?.volume ? formatVolume(rtQuote.volume) : '--'} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              <IndicatorCard label="MACD DIF" value={technical?.macd?.dif[latest - 1] !== undefined ? technical.macd.dif[latest - 1].toFixed(2) : '--'} />
              <IndicatorCard label="MACD DEA" value={technical?.macd?.dea[latest - 1] !== undefined ? technical.macd.dea[latest - 1].toFixed(2) : '--'} />
              <IndicatorCard label="RSI(14)" value={technical?.rsi?.[latest - 1] !== null && technical?.rsi?.[latest - 1] !== undefined ? (technical.rsi[latest - 1] as number).toFixed(1) : '--'}
                signal={(technical?.rsi?.[latest - 1] as number) > 70 ? 'down' : (technical?.rsi?.[latest - 1] as number) < 30 ? 'up' : 'neutral'} />
              <IndicatorCard label="KDJ K" value={technical?.kdj?.k[latest - 1] !== null && technical?.kdj?.k[latest - 1] !== undefined ? (technical.kdj.k[latest - 1] as number).toFixed(1) : '--'} />
            </div>
            {/* Signal list */}
            <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 card-glow">
              <h3 className="text-sm font-semibold text-[#F1F5F9] mb-3">指标信号</h3>
              {technical?.signals && technical.signals.length > 0 ? (
                <div className="space-y-2">
                  {technical.signals.map((sig, i) => (
                    <div key={i} className="flex items-start gap-2 text-sm">
                      <Zap className="w-4 h-4 text-[#3B82F6] mt-0.5 shrink-0" />
                      <span className="text-[#94A3B8]">{sig}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#475569]">{analysisLoading ? '计算中...' : '暂无指标信号'}</p>
              )}
            </div>
          </motion.div>
        )}

        {/* ─── 波段分析 Tab ─── */}
        {activeTab === 'band' && (
          <motion.div initial={fadeUp.initial} animate={fadeUp.animate} className="space-y-4">
            {analysisLoading ? (
              <div className="flex items-center gap-2 text-sm text-[#94A3B8]"><Loader2 className="w-4 h-4 animate-spin" />波段分析引擎计算中...</div>
            ) : bandAnalysis ? (
              <>
                {/* 综合评分 */}
                <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-5 card-glow">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-5 h-5 text-[#3B82F6]" />
                      <h3 className="text-base font-semibold text-[#F1F5F9]">波段综合评分</h3>
                    </div>
                    <div className={cn('text-2xl font-bold font-mono-number',
                      bandAnalysis.score.total >= 65 ? 'text-[#EF4444]' :
                      bandAnalysis.score.total >= 45 ? 'text-[#F59E0B]' : 'text-[#10B981]')}>
                      {bandAnalysis.score.total}<span className="text-sm text-[#94A3B8]">/100</span>
                    </div>
                  </div>
                  {/* 评分条 */}
                  <div className="space-y-2.5">
                    {[
                      { label: '趋势强度', score: bandAnalysis.score.components.trend, max: 25, color: 'bg-[#3B82F6]' },
                      { label: '动量评分', score: bandAnalysis.score.components.momentum, max: 20, color: 'bg-[#8B5CF6]' },
                      { label: '量价配合', score: bandAnalysis.score.components.volume, max: 15, color: 'bg-[#EF4444]' },
                      { label: '支撑阻力', score: bandAnalysis.score.components.supportResistance, max: 15, color: 'bg-[#F59E0B]' },
                      { label: '波段位置', score: bandAnalysis.score.components.bandPosition, max: 15, color: 'bg-[#EC4899]' },
                      { label: '风险评分', score: bandAnalysis.score.components.risk, max: 10, color: 'bg-[#10B981]' },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center gap-3">
                        <span className="text-xs text-[#94A3B8] w-20 shrink-0">{item.label}</span>
                        <div className="flex-1 h-2 bg-[#0A1628] rounded-full overflow-hidden">
                          <motion.div initial={{ width: 0 }} animate={{ width: `${(item.score / item.max) * 100}%` }} transition={{ duration: 0.6 }}
                            className={cn('h-full rounded-full', item.color)} />
                        </div>
                        <span className="text-xs font-mono-number text-[#F1F5F9] w-10 text-right">{item.score}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 趋势强度 + 量价 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 card-glow">
                    <h4 className="text-sm font-medium text-[#94A3B8] mb-3">趋势强度</h4>
                    <div className="flex items-center gap-3 mb-2">
                      <div className={cn('w-3 h-3 rounded-full',
                        bandAnalysis.trendStrength.direction === 'up' ? 'bg-[#EF4444]' :
                        bandAnalysis.trendStrength.direction === 'down' ? 'bg-[#10B981]' : 'bg-[#94A3B8]')} />
                      <span className={cn('text-lg font-bold',
                        bandAnalysis.trendStrength.direction === 'up' ? 'text-[#EF4444]' :
                        bandAnalysis.trendStrength.direction === 'down' ? 'text-[#10B981]' : 'text-[#94A3B8]')}>
                        {bandAnalysis.trendStrength.direction === 'up' ? '上升' : bandAnalysis.trendStrength.direction === 'down' ? '下降' : '盘整'}
                      </span>
                      <span className="text-sm text-[#475569]">({bandAnalysis.trendStrength.value})</span>
                    </div>
                    <p className="text-xs text-[#94A3B8]">{bandAnalysis.trendStrength.description}</p>
                  </div>
                  <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 card-glow">
                    <h4 className="text-sm font-medium text-[#94A3B8] mb-3">量价关系</h4>
                    <div className="flex items-center gap-2 mb-2">
                      <span className={cn('px-2 py-0.5 rounded text-xs font-medium',
                        bandAnalysis.volumeAnalysis.trend === 'healthy' ? 'bg-[#EF4444]/15 text-[#EF4444]' :
                        bandAnalysis.volumeAnalysis.trend === 'warning' ? 'bg-[#10B981]/15 text-[#10B981]' :
                        bandAnalysis.volumeAnalysis.trend === 'divergence' ? 'bg-[#F59E0B]/15 text-[#F59E0B]' :
                        'bg-[#94A3B8]/15 text-[#94A3B8]')}>
                        {bandAnalysis.volumeAnalysis.trend === 'healthy' ? '健康' :
                         bandAnalysis.volumeAnalysis.trend === 'warning' ? '警示' :
                         bandAnalysis.volumeAnalysis.trend === 'divergence' ? '背离' : '中性'}
                      </span>
                    </div>
                    <p className="text-xs text-[#94A3B8]">{bandAnalysis.volumeAnalysis.description}</p>
                  </div>
                </div>

                {/* 支撑阻力 */}
                <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 card-glow">
                  <h4 className="text-sm font-medium text-[#94A3B8] mb-3">支撑与阻力</h4>
                  <div className="flex items-center justify-between mb-3">
                    <div className="text-center">
                      <p className="text-[10px] text-[#94A3B8] mb-1">最近支撑</p>
                      <p className="text-sm font-bold font-mono-number text-[#EF4444]">{bandAnalysis.supportResistance.nearestSupport.toFixed(2)}</p>
                    </div>
                    <div className="flex-1 mx-4 h-2 bg-[#0A1628] rounded-full overflow-hidden relative">
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#EF4444] rounded-l" />
                      <div className="absolute right-0 top-0 bottom-0 w-1 bg-[#10B981] rounded-r" />
                      <div className={cn('absolute top-0 w-2 h-2 rounded-full -mt-0 transform -translate-x-1/2',
                        bandAnalysis.score.total >= 60 ? 'bg-[#EF4444]' : bandAnalysis.score.total >= 40 ? 'bg-[#F59E0B]' : 'bg-[#10B981]')}
                        style={{ left: `${((price - bandAnalysis.supportResistance.nearestSupport) / (bandAnalysis.supportResistance.nearestResistance - bandAnalysis.supportResistance.nearestSupport || 1)) * 100}%` }}
                      />
                    </div>
                    <div className="text-center">
                      <p className="text-[10px] text-[#94A3B8] mb-1">最近阻力</p>
                      <p className="text-sm font-bold font-mono-number text-[#10B981]">{bandAnalysis.supportResistance.nearestResistance.toFixed(2)}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {bandAnalysis.supportResistance.supports.map((s, i) => (
                      <span key={i} className="px-2 py-0.5 rounded bg-[#EF4444]/10 text-[#EF4444] text-xs font-mono">支{i+1}: {s.toFixed(2)}</span>
                    ))}
                    {bandAnalysis.supportResistance.resistances.map((r, i) => (
                      <span key={i} className="px-2 py-0.5 rounded bg-[#10B981]/10 text-[#10B981] text-xs font-mono">阻{i+1}: {r.toFixed(2)}</span>
                    ))}
                  </div>
                </div>

                {/* 波段阶段 */}
                <div className={cn('rounded-xl border p-4 card-glow',
                  bandAnalysis.bandPhase.phase === 'rise' ? 'bg-[#EF4444]/5 border-[#10B981]/20' :
                  bandAnalysis.bandPhase.phase === 'fall' ? 'bg-[#10B981]/5 border-[#EF4444]/20' :
                  bandAnalysis.bandPhase.phase === 'accumulation' ? 'bg-[#3B82F6]/5 border-[#3B82F6]/20' :
                  'bg-[#111D32] border-[#1E3A5F]')}>
                  <div className="flex items-center gap-2 mb-2">
                    <Target className={cn('w-5 h-5',
                      bandAnalysis.bandPhase.phase === 'rise' ? 'text-[#EF4444]' :
                      bandAnalysis.bandPhase.phase === 'fall' ? 'text-[#10B981]' :
                      bandAnalysis.bandPhase.phase === 'accumulation' ? 'text-[#3B82F6]' : 'text-[#94A3B8]')} />
                    <h4 className="text-sm font-semibold text-[#F1F5F9]">
                      波段阶段：{bandAnalysis.bandPhase.phase === 'rise' ? '上升段' : bandAnalysis.bandPhase.phase === 'fall' ? '下降段' : bandAnalysis.bandPhase.phase === 'accumulation' ? '筑底阶段' : bandAnalysis.bandPhase.phase === 'distribution' ? '派发阶段' : '方向不明'}
                    </h4>
                  </div>
                  <p className="text-sm text-[#94A3B8]">{bandAnalysis.bandPhase.description}</p>
                  <p className={cn('text-sm font-medium mt-2',
                    bandAnalysis.bandPhase.advice === 'buy' || bandAnalysis.bandPhase.advice === 'add' ? 'text-[#EF4444]' :
                    bandAnalysis.bandPhase.advice === 'sell' || bandAnalysis.bandPhase.advice === 'reduce' ? 'text-[#10B981]' : 'text-[#F59E0B]')}>
                    建议：{bandAnalysis.bandPhase.advice === 'buy' ? '买入机会' : bandAnalysis.bandPhase.advice === 'add' ? '加仓时机' : bandAnalysis.bandPhase.advice === 'hold' ? '继续持有' : bandAnalysis.bandPhase.advice === 'reduce' ? '减仓防范' : bandAnalysis.bandPhase.advice === 'sell' ? '卖出离场' : '观望等待'}
                  </p>
                </div>
              </>
            ) : (
              <p className="text-sm text-[#94A3B8]">暂无波段分析数据</p>
            )}
          </motion.div>
        )}

        {/* ─── Claude策略 Tab ─── */}
        {activeTab === 'claude' && (
          <motion.div initial={fadeUp.initial} animate={fadeUp.animate} className="space-y-4">
            {analysisLoading ? (
              <div className="flex items-center gap-2 text-sm text-[#94A3B8]"><Loader2 className="w-4 h-4 animate-spin" />Claude策略引擎计算中...</div>
            ) : claude ? (
              <>
                {/* 六大因子综合评分 */}
                <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-5 card-glow">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <FlaskConical className="w-5 h-5 text-[#F97316]" />
                      <h3 className="text-base font-semibold text-[#F1F5F9]">Claude中线波段多因子评分</h3>
                    </div>
                    <div className={cn('text-2xl font-bold font-mono-number',
                      claude.selectedScore >= 65 ? 'text-[#F97316]' :
                      claude.selectedScore >= 50 ? 'text-[#EF4444]' :
                      claude.selectedScore >= 40 ? 'text-[#F59E0B]' : 'text-[#10B981]')}
                    >
                      {claude.selectedScore}<span className="text-sm text-[#94A3B8]">/100</span>
                    </div>
                  </div>
                  {/* 方案切换器标识 */}
                  <div className="flex items-center gap-2 mb-3 px-3 py-1.5 rounded-lg bg-[#F97316]/10 border border-[#F97316]/20">
                    <BrainCircuit className="w-4 h-4 text-[#F97316]" />
                    <span className="text-xs text-[#F97316]">AI自动切换器选中方案</span>
                    <span className={cn('ml-auto px-2 py-0.5 rounded text-xs font-bold',
                      claude.selectedPlan === 'A' ? 'bg-[#3B82F6]/20 text-[#3B82F6]' :
                      claude.selectedPlan === 'B' ? 'bg-[#EF4444]/20 text-[#EF4444]' :
                      'bg-[#8B5CF6]/20 text-[#8B5CF6]')}
                    >
                      {claude.selectedPlan === 'A' ? '方案A · 均等加权' : claude.selectedPlan === 'B' ? '方案B · 有效性加权' : '方案C · 动态IC'}
                    </span>
                  </div>
                  {/* 六大因子评分条 */}
                  <div className="space-y-2.5">
                    {[
                      { label: '反转因子 REV', score: claude.scores.rev, max: 100, color: 'bg-[#EF4444]', desc: '20日反转，跌多者得高分' },
                      { label: '换手率 TURN', score: claude.scores.turn, max: 100, color: 'bg-[#3B82F6]', desc: '低换手溢价，均值回复' },
                      { label: '低波动率 VOL', score: claude.scores.vol, max: 100, color: 'bg-[#10B981]', desc: '低波动异象，学术稳健' },
                      { label: '北向资金 NORTH', score: claude.scores.north, max: 100, color: 'bg-[#8B5CF6]', desc: '聪明钱持仓变化' },
                      { label: '估值分位 VAL', score: claude.scores.val, max: 100, color: 'bg-[#F59E0B]', desc: 'PE/PB三年分位数' },
                      { label: 'XGBoost ML', score: claude.scores.ml, max: 100, color: 'bg-[#F97316]', desc: '非线性多因子合成' },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center gap-3">
                        <div className="w-28 shrink-0">
                          <span className="text-xs text-[#94A3B8] block">{item.label}</span>
                          <span className="text-[10px] text-[#475569]">{item.desc}</span>
                        </div>
                        <div className="flex-1 h-2 bg-[#0A1628] rounded-full overflow-hidden">
                          <motion.div initial={{ width: 0 }} animate={{ width: `${(item.score / item.max) * 100}%` }} transition={{ duration: 0.6 }}
                            className={cn('h-full rounded-full', item.color)} />
                        </div>
                        <span className="text-xs font-mono-number text-[#F1F5F9] w-8 text-right">{item.score}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 三套方案对比 */}
                <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 card-glow">
                  <h3 className="text-sm font-semibold text-[#F1F5F9] mb-3">三套权重方案对比</h3>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { key: 'A', name: '方案A', desc: '均等加权', score: claude.plans.planA, weights: '1/6×6' },
                      { key: 'B', name: '方案B', desc: '有效性加权', score: claude.plans.planB, weights: 'REV21%·TURN20%·NORTH20%·ML20%·VOL11%·VAL8%' },
                      { key: 'C', name: '方案C', desc: '动态IC', score: claude.plans.planC, weights: '滚动60日IC自适应' },
                    ].map((plan) => (
                      <div key={plan.key} className={cn('rounded-lg p-3 border text-center',
                        claude.selectedPlan === plan.key
                          ? 'bg-[#F97316]/10 border-[#F97316]/40'
                          : 'bg-[#0A1628] border-[#1E3A5F]/50')}
                      >
                        <div className="text-xs text-[#94A3B8] mb-1">{plan.name}</div>
                        <div className={cn('text-lg font-bold font-mono-number mb-1',
                          claude.selectedPlan === plan.key ? 'text-[#F97316]' : 'text-[#F1F5F9]')}
                        >{plan.score}</div>
                        <div className="text-[10px] text-[#475569]">{plan.desc}</div>
                        {claude.selectedPlan === plan.key && (
                          <div className="mt-1.5 text-[10px] text-[#F97316] font-medium">✓ AI采纳</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 仓位系数 β */}
                <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 card-glow">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold text-[#F1F5F9]">仓位系数 β（大盘择时）</h3>
                    <span className={cn('px-2 py-0.5 rounded text-xs font-bold',
                      claude.beta >= 1.0 ? 'bg-[#EF4444]/20 text-[#EF4444]' :
                      claude.beta >= 0.8 ? 'bg-[#F59E0B]/20 text-[#F59E0B]' :
                      'bg-[#10B981]/20 text-[#10B981]')}
                    >
                      {claude.beta >= 1.0 ? '进攻 β=1.0' : claude.beta >= 0.8 ? '中性 β=0.8' : '防御 β=0.5'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-2 bg-[#0A1628] rounded-full overflow-hidden">
                      <div className={cn('h-full rounded-full',
                        claude.beta >= 1.0 ? 'bg-[#EF4444]' :
                        claude.beta >= 0.8 ? 'bg-[#F59E0B]' : 'bg-[#10B981]')}
                        style={{ width: `${claude.beta * 100}%` }} />
                    </div>
                    <span className="text-xs font-mono-number text-[#F1F5F9] w-10">{claude.beta.toFixed(1)}</span>
                  </div>
                  <p className="text-xs text-[#475569] mt-2">
                    基于市场宽度(涨停-跌停)/全A + 沪深300 MA20位置计算：
                    {claude.beta >= 1.0 ? ' 市场宽度>1%且大盘在MA20之上 → 满仓进攻' :
                     claude.beta >= 0.8 ? ' 市场宽度>0或大盘在MA20之上 → 八成仓中性' :
                     ' 市场宽度≤0且大盘在MA20之下 → 半仓防御'}
                  </p>
                </div>

                {/* 策略结论 */}
                <div className={cn('rounded-xl border p-4 card-glow',
                  claude.verdict === 'strong-buy' || claude.verdict === 'buy' ? 'bg-[#F97316]/5 border-[#F97316]/30' :
                  claude.verdict === 'sell' ? 'bg-[#10B981]/5 border-[#EF4444]/30' :
                  claude.verdict === 'reduce' ? 'bg-[#F59E0B]/5 border-[#F59E0B]/30' :
                  'bg-[#111D32] border-[#1E3A5F]')}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Crosshair className={cn('w-5 h-5',
                      claude.verdict === 'strong-buy' || claude.verdict === 'buy' ? 'text-[#F97316]' :
                      claude.verdict === 'sell' ? 'text-[#EF4444]' :
                      claude.verdict === 'reduce' ? 'text-[#F59E0B]' : 'text-[#94A3B8]')} />
                    <h4 className="text-sm font-semibold text-[#F1F5F9]">
                      Claude策略：{claude.verdict === 'strong-buy' ? '强烈买入' : claude.verdict === 'buy' ? '买入' : claude.verdict === 'hold' ? '观察' : claude.verdict === 'reduce' ? '减仓' : claude.verdict === 'sell' ? '卖出' : '观望'}
                    </h4>
                  </div>
                  <p className="text-xs text-[#94A3B8] mb-3">{claude.summary}</p>
                  {/* 风控参数 */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <div className="bg-[#0A1628] rounded-lg p-2.5 text-center border border-[#1E3A5F]/50">
                      <p className="text-[10px] text-[#94A3B8] mb-1">建议仓位</p>
                      <p className={cn('text-sm font-bold font-mono-number',
                        claude.riskControl.positionRatio >= 0.6 ? 'text-[#F97316]' :
                        claude.riskControl.positionRatio >= 0.3 ? 'text-[#EF4444]' : 'text-[#94A3B8]')}
                      >{(claude.riskControl.positionRatio * 100).toFixed(0)}%</p>
                    </div>
                    <div className="bg-[#0A1628] rounded-lg p-2.5 text-center border border-[#1E3A5F]/50">
                      <p className="text-[10px] text-[#94A3B8] mb-1">持有周期</p>
                      <p className="text-sm font-bold font-mono-number text-[#F1F5F9]">{claude.riskControl.minHoldingDays}-{claude.riskControl.maxHoldingDays}日</p>
                    </div>
                    <div className="bg-[#0A1628] rounded-lg p-2.5 text-center border border-[#1E3A5F]/50">
                      <p className="text-[10px] text-[#94A3B8] mb-1">硬止损</p>
                      <p className="text-sm font-bold font-mono-number text-[#10B981]">{(claude.riskControl.hardStopLoss).toFixed(2)}</p>
                    </div>
                    <div className="bg-[#0A1628] rounded-lg p-2.5 text-center border border-[#1E3A5F]/50">
                      <p className="text-[10px] text-[#94A3B8] mb-1">止盈目标</p>
                      <p className="text-sm font-bold font-mono-number text-[#EF4444]">{(claude.riskControl.takeProfit).toFixed(2)}</p>
                    </div>
                    <div className="bg-[#0A1628] rounded-lg p-2.5 text-center border border-[#1E3A5F]/50">
                      <p className="text-[10px] text-[#94A3B8] mb-1">置信度</p>
                      <p className={cn('text-sm font-bold font-mono-number',
                        claude.confidence >= 70 ? 'text-[#F97316]' :
                        claude.confidence >= 50 ? 'text-[#EF4444]' : 'text-[#94A3B8]')}
                      >{claude.confidence}%</p>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-[#94A3B8]">暂无Claude策略数据</p>
            )}
          </motion.div>
        )}

        {/* ─── Gemini策略 Tab ─── */}
        {activeTab === 'gemini' && (
          <motion.div initial={fadeUp.initial} animate={fadeUp.animate} className="space-y-4">
            {analysisLoading ? (
              <div className="flex items-center gap-2 text-sm text-[#94A3B8]"><Loader2 className="w-4 h-4 animate-spin" />Gemini策略引擎计算中...</div>
            ) : gemini ? (
              <>
                {/* 合规性检查 */}
                {!gemini.eligible && (
                  <div className="bg-[#EF4444]/10 rounded-xl border border-[#EF4444]/30 p-4 card-glow">
                    <div className="flex items-center gap-2 mb-2">
                      <Shield className="w-5 h-5 text-[#EF4444]" />
                      <h3 className="text-sm font-semibold text-[#EF4444]">数据清洗拦截</h3>
                    </div>
                    <p className="text-xs text-[#94A3B8]">{gemini.dataFilter?.rejectionReason}</p>
                    <p className="text-xs text-[#475569] mt-1">该标的未通过Swing-AI Engine准入矩阵，不予纳入核心待选池</p>
                  </div>
                )}

                {/* 四维综合评分 */}
                <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-5 card-glow">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-[#A78BFA]" />
                      <h3 className="text-base font-semibold text-[#F1F5F9]">Gemini四维综合评分</h3>
                    </div>
                    <div className={cn('text-2xl font-bold font-mono-number',
                      gemini.score.total >= 85 ? 'text-[#A78BFA]' :
                      gemini.score.total >= 65 ? 'text-[#EF4444]' :
                      gemini.score.total >= 45 ? 'text-[#F59E0B]' : 'text-[#10B981]')}>
                      {gemini.score.total}<span className="text-sm text-[#94A3B8]">/100</span>
                    </div>
                  </div>
                  {/* 四维评分条 */}
                  <div className="space-y-2.5">
                    {[
                      { label: '趋势动量(35%)', score: gemini.score.components.trendMomentum, max: 35, color: 'bg-[#3B82F6]' },
                      { label: '情绪流动性(30%)', score: gemini.score.components.sentimentLiquidity, max: 30, color: 'bg-[#EF4444]' },
                      { label: '形态识别(20%)', score: gemini.score.components.patternRecognition, max: 20, color: 'bg-[#A78BFA]' },
                      { label: '宏观预警(15%)', score: gemini.score.components.macroWarning, max: 15, color: 'bg-[#10B981]' },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center gap-3">
                        <span className="text-xs text-[#94A3B8] w-28 shrink-0">{item.label}</span>
                        <div className="flex-1 h-2 bg-[#0A1628] rounded-full overflow-hidden">
                          <motion.div initial={{ width: 0 }} animate={{ width: `${(item.score / item.max) * 100}%` }} transition={{ duration: 0.6 }}
                            className={cn('h-full rounded-full', item.color)} />
                        </div>
                        <span className="text-xs font-mono-number text-[#F1F5F9] w-8 text-right">{item.score}</span>
                      </div>
                    ))}
                  </div>
                  {/* 置信度 */}
                  <div className="mt-4 flex items-center gap-3">
                    <span className="text-xs text-[#94A3B8]">置信度</span>
                    <div className="flex-1 h-1.5 bg-[#0A1628] rounded-full overflow-hidden">
                      <div className={cn('h-full rounded-full',
                        gemini.score.confidence >= 70 ? 'bg-[#A78BFA]' :
                        gemini.score.confidence >= 45 ? 'bg-[#F59E0B]' : 'bg-[#94A3B8]')}
                        style={{ width: `${gemini.score.confidence}%` }} />
                    </div>
                    <span className={cn('text-xs font-mono-number',
                      gemini.score.confidence >= 70 ? 'text-[#A78BFA]' :
                      gemini.score.confidence >= 45 ? 'text-[#F59E0B]' : 'text-[#94A3B8]')}>
                      {gemini.score.confidence}%
                    </span>
                  </div>
                </div>

                {/* 策略结论 */}
                <div className={cn('rounded-xl border p-4 card-glow',
                  gemini.score.verdict === 'strong-buy' || gemini.score.verdict === 'buy' ? 'bg-[#A78BFA]/5 border-[#A78BFA]/30' :
                  gemini.score.verdict === 'sell' ? 'bg-[#10B981]/5 border-[#EF4444]/30' :
                  gemini.score.verdict === 'reduce' ? 'bg-[#F59E0B]/5 border-[#F59E0B]/30' :
                  'bg-[#111D32] border-[#1E3A5F]')}>
                  <div className="flex items-center gap-2 mb-2">
                    <Crosshair className={cn('w-5 h-5',
                      gemini.score.verdict === 'strong-buy' || gemini.score.verdict === 'buy' ? 'text-[#A78BFA]' :
                      gemini.score.verdict === 'sell' ? 'text-[#EF4444]' :
                      gemini.score.verdict === 'reduce' ? 'text-[#F59E0B]' : 'text-[#94A3B8]')} />
                    <h4 className="text-sm font-semibold text-[#F1F5F9]">
                      Gemini策略：{gemini.score.verdict === 'strong-buy' ? '强烈买入' : gemini.score.verdict === 'buy' ? '买入' : gemini.score.verdict === 'hold' ? '观察' : gemini.score.verdict === 'reduce' ? '减仓' : gemini.score.verdict === 'sell' ? '卖出' : '观望'}
                    </h4>
                  </div>
                  <p className="text-xs text-[#94A3B8] mb-3">{gemini.summary}</p>
                  {/* 仓位与风控 */}
                  {gemini.eligible && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="bg-[#0A1628] rounded-lg p-2.5 text-center border border-[#1E3A5F]/50">
                        <p className="text-[10px] text-[#94A3B8] mb-1">建议仓位</p>
                        <p className={cn('text-sm font-bold font-mono-number',
                          gemini.score.positionRatio >= 0.7 ? 'text-[#A78BFA]' :
                          gemini.score.positionRatio >= 0.4 ? 'text-[#EF4444]' : 'text-[#94A3B8]')}>
                          {(gemini.score.positionRatio * 100).toFixed(0)}%
                        </p>
                      </div>
                      <div className="bg-[#0A1628] rounded-lg p-2.5 text-center border border-[#1E3A5F]/50">
                        <p className="text-[10px] text-[#94A3B8] mb-1">持有周期</p>
                        <p className="text-sm font-bold font-mono-number text-[#F1F5F9]">{gemini.score.holdingPeriod}日</p>
                      </div>
                      <div className="bg-[#0A1628] rounded-lg p-2.5 text-center border border-[#1E3A5F]/50">
                        <p className="text-[10px] text-[#94A3B8] mb-1">硬止损</p>
                        <p className="text-sm font-bold font-mono-number text-[#10B981]">
                          {gemini.riskControl.hardStopLoss > 0 ? gemini.riskControl.hardStopLoss.toFixed(2) : '--'}
                        </p>
                      </div>
                      <div className="bg-[#0A1628] rounded-lg p-2.5 text-center border border-[#1E3A5F]/50">
                        <p className="text-[10px] text-[#94A3B8] mb-1">追踪止盈</p>
                        <p className="text-sm font-bold font-mono-number text-[#3B82F6]">{gemini.riskControl.trailingStopR}R</p>
                      </div>
                    </div>
                  )}
                </div>

                {/* 智能执行计划 */}
                {gemini.eligible && (
                  <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 card-glow">
                    <h4 className="text-sm font-semibold text-[#F1F5F9] mb-3 flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[#3B82F6]" />
                      智能执行计划 (Swing-AI Router)
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
                      <div className="bg-[#0A1628] rounded-lg p-2 border border-[#1E3A5F]/50">
                        <p className="text-[10px] text-[#94A3B8] mb-0.5">TWAP拆单</p>
                        <p className="text-xs font-mono-number text-[#F1F5F9]">{gemini.execution.twapSlices}笔</p>
                      </div>
                      <div className="bg-[#0A1628] rounded-lg p-2 border border-[#1E3A5F]/50">
                        <p className="text-[10px] text-[#94A3B8] mb-0.5">开盘30分钟</p>
                        <p className={cn('text-xs font-medium', gemini.execution.avoidFirst30Min ? 'text-[#EF4444]' : 'text-[#10B981]')}>
                          {gemini.execution.avoidFirst30Min ? '禁止交易' : '允许'}
                        </p>
                      </div>
                      <div className="bg-[#0A1628] rounded-lg p-2 border border-[#1E3A5F]/50">
                        <p className="text-[10px] text-[#94A3B8] mb-0.5">尾盘30分钟</p>
                        <p className={cn('text-xs font-medium', gemini.execution.avoidLast30Min ? 'text-[#EF4444]' : 'text-[#10B981]')}>
                          {gemini.execution.avoidLast30Min ? '禁止交易' : '允许'}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {gemini.execution.usePassiveOrder && (
                        <span className="px-2 py-0.5 rounded bg-[#3B82F6]/15 text-[#3B82F6] text-[10px]">被动挂单</span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-[#F59E0B]/15 text-[#F59E0B] text-[10px]">最大滑点 {gemini.execution.maxSlippage}%</span>
                      <span className="px-2 py-0.5 rounded bg-[#8B5CF6]/15 text-[#8B5CF6] text-[10px]">{gemini.execution.requoteTimeout}分钟无成交重挂</span>
                      <span className="px-2 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] text-[10px]">有效窗口 10:00-14:30</span>
                    </div>
                  </div>
                )}

                {/* 详细分析理由 */}
                <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 card-glow">
                  <h4 className="text-sm font-semibold text-[#F1F5F9] mb-3 flex items-center gap-2">
                    <Flame className="w-4 h-4 text-[#EF4444]" />
                    因子分析详情
                  </h4>
                  <div className="space-y-2 max-h-[320px] overflow-y-auto">
                    {gemini.score.reasons.map((r, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs">
                        <Zap className="w-3 h-3 text-[#A78BFA] mt-0.5 shrink-0" />
                        <span className={cn('text-[#94A3B8]',
                          r.startsWith('【') ? 'font-medium text-[#F1F5F9]' : '')}>{r}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-[#94A3B8]">暂无Gemini策略数据，请确保历史K线数据充足（至少120个交易日）</p>
            )}
          </motion.div>
        )}

        {/* ─── AI分析 Tab ─── */}
        {activeTab === 'analysis' && (
          <motion.div initial={fadeUp.initial} animate={fadeUp.animate} className="space-y-4">
            {analysisLoading ? (
              <div className="flex items-center gap-2 text-sm text-[#94A3B8]"><Loader2 className="w-4 h-4 animate-spin" />AI分析引擎计算中...</div>
            ) : advice ? (
              <>
                {/* Verdict */}
                <div className={cn('bg-[#111D32] rounded-xl border p-5 card-glow',
                  advice.verdict === 'buy' ? 'border-[#10B981]/30' :
                  advice.verdict === 'sell' ? 'border-[#EF4444]/30' :
                  advice.verdict === 'add_position' ? 'border-[#F59E0B]/30' :
                  'border-[#1E3A5F]')}
                >
                  <div className="flex items-center gap-3 mb-4">
                    <BrainCircuit className={cn('w-6 h-6',
                      advice.verdict === 'buy' ? 'text-[#EF4444]' :
                      advice.verdict === 'sell' ? 'text-[#10B981]' :
                      advice.verdict === 'add_position' ? 'text-[#F59E0B]' :
                      'text-[#94A3B8]')} />
                    <div>
                      <p className="text-lg font-bold text-[#F1F5F9]">
                        {advice.verdict === 'buy' ? '建议买入' :
                         advice.verdict === 'sell' ? '建议卖出' :
                         advice.verdict === 'add_position' ? '建议补仓' :
                         advice.verdict === 'hold' ? '建议持有' : '观望等待'}
                      </p>
                      <p className="text-xs text-[#94A3B8]">AI分析基于{technical?.signals.length || 0}项技术指标 · 置信度 {advice.confidence}%</p>
                    </div>
                  </div>
                  <div className="h-2 bg-[#0A1628] rounded-full overflow-hidden mb-4">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${advice.confidence}%` }} transition={{ duration: 0.8, ease: 'easeOut' }}
                      className={cn('h-full rounded-full',
                        advice.verdict === 'buy' || advice.verdict === 'add_position' ? 'bg-[#EF4444]' :
                        advice.verdict === 'sell' ? 'bg-[#10B981]' : 'bg-[#94A3B8]')} />
                  </div>
                  <div className="space-y-2">
                    {advice.reasons.map((r, i) => (
                      <div key={i} className="flex items-start gap-2 text-sm">
                        <CheckCircle2 className="w-4 h-4 text-[#3B82F6] mt-0.5 shrink-0" />
                        <span className="text-[#94A3B8]">{r}</span>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-3 mt-4">
                    <div className="bg-[#0A1628] rounded-lg p-2.5 text-center border border-[#1E3A5F]/50">
                      <p className="text-[10px] text-[#94A3B8] mb-1">目标价(低)</p>
                      <p className="text-sm font-mono-number text-[#F1F5F9]">{formatPriceNoSymbol(advice.targetPrice.low)}</p>
                    </div>
                    <div className="bg-[#0A1628] rounded-lg p-2.5 text-center border border-[#1E3A5F]/50">
                      <p className="text-[10px] text-[#94A3B8] mb-1">目标价(基准)</p>
                      <p className="text-sm font-mono-number text-[#F1F5F9]">{formatPriceNoSymbol(advice.targetPrice.base)}</p>
                    </div>
                    <div className="bg-[#0A1628] rounded-lg p-2.5 text-center border border-[#1E3A5F]/50">
                      <p className="text-[10px] text-[#94A3B8] mb-1">目标价(高)</p>
                      <p className="text-sm font-mono-number text-[#F1F5F9]">{formatPriceNoSymbol(advice.targetPrice.high)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-4 text-xs">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B]" />
                    <span className="text-[#94A3B8]">风险等级：</span>
                    <span className={cn('font-medium',
                      advice.riskLevel === 'low' ? 'text-[#EF4444]' :
                      advice.riskLevel === 'high' ? 'text-[#10B981]' : 'text-[#F59E0B]')}>
                      {advice.riskLevel === 'low' ? '低' : advice.riskLevel === 'high' ? '高' : '中'}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-[#94A3B8]">暂无分析数据</p>
            )}
          </motion.div>
        )}

        {/* ─── 交易记录 Tab ─── */}
        {activeTab === 'history' && (
          <motion.div initial={fadeUp.initial} animate={fadeUp.animate}>
            <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] overflow-hidden">
              <div className="overflow-x-auto -mx-3 px-3 md:mx-0 md:px-0">
                <div className="min-w-[480px]">
                  <div className="grid grid-cols-[1fr_80px_100px_100px_80px] gap-3 px-4 py-2.5 text-xs text-[#94A3B8] border-b border-[#1E3A5F]">
                    <span>时间</span><span className="text-center">操作</span><span className="text-right">价格</span><span className="text-right">数量</span><span className="text-right">金额</span>
                  </div>
                  {(() => {
                    const trades = useAppStore.getState().trades.filter((t) => t.symbol === symbol);
                    return trades.length > 0 ? trades.map((t) => (
                      <div key={t.id} className="grid grid-cols-[1fr_80px_100px_100px_80px] gap-3 px-4 py-2.5 border-b border-[#1E3A5F]/50 text-sm">
                        <span className="text-[#94A3B8]">{t.timestamp ? new Date(t.timestamp).toLocaleDateString() : ''}</span>
                        <span className={cn('text-center font-medium', t.action === 'buy' ? 'text-[#EF4444]' : 'text-[#10B981]')}>{t.action === 'buy' ? '买入' : '卖出'}</span>
                        <span className="text-right font-mono-number text-[#F1F5F9]">{formatPriceNoSymbol(t.price)}</span>
                        <span className="text-right font-mono-number text-[#F1F5F9]">{t.shares}</span>
                        <span className="text-right font-mono-number text-[#F1F5F9]">{formatPriceNoSymbol(t.amount)}</span>
                      </div>
                    )) : <p className="px-4 py-8 text-center text-sm text-[#94A3B8]">暂无交易记录</p>;
                  })()}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ─── 每日AI报告 Tab ─── */}
        {activeTab === 'dailyReport' && (
          <DailyReportTab symbol={symbol} name={name} />
        )}
      </div>

      {/* Buy Modal */}
      {buyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-5 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#F1F5F9]">{hasPosition ? '补仓' : '买入'} {name}</h3>
              <button onClick={() => setBuyModalOpen(false)} className="p-1 rounded hover:bg-[#1A2A45] text-[#94A3B8]"><X className="w-5 h-5" /></button>
            </div>
            {position && (
              <div className="mb-3 p-2.5 bg-[#0A1628] rounded-lg border border-[#1E3A5F]/50 text-xs text-[#94A3B8]">
                当前持仓: {position.shares}股 · 成本价 {formatPriceNoSymbol(position.avgCost)}
              </div>
            )}
            <div className="space-y-3">
              <div>
                <label className="text-xs text-[#94A3B8] mb-1 block">买入价格</label>
                <div className="relative">
                  <Input type="number" value={buyPrice} onChange={(e) => setBuyPrice(parseFloat(e.target.value) || 0)}
                    className="bg-[#0A1628] border-[#1E3A5F] text-[#F1F5F9] h-10 font-mono" />
                  <button onClick={() => setBuyPrice(price)} className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-[#3B82F6] hover:underline">最新价</button>
                </div>
              </div>
              <div>
                <label className="text-xs text-[#94A3B8] mb-1 block">买入数量</label>
                <div className="flex items-center gap-2">
                  <Input type="number" value={buyShares} onChange={(e) => setBuyShares(parseInt(e.target.value) || 0)}
                    className="bg-[#0A1628] border-[#1E3A5F] text-[#F1F5F9] h-10 font-mono" />
                  <button onClick={() => setBuyShares(100)} className="px-2 py-1 rounded bg-[#1A2A45] text-xs text-[#94A3B8]">100</button>
                  <button onClick={() => setBuyShares(500)} className="px-2 py-1 rounded bg-[#1A2A45] text-xs text-[#94A3B8]">500</button>
                </div>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-[#94A3B8]">预估金额</span>
                <span className="font-mono-number text-[#F1F5F9]">¥{formatPriceNoSymbol(buyPrice * buyShares)}</span>
              </div>
            </div>
            <div className="flex gap-2 mt-5">
              <Button variant="outline" onClick={() => setBuyModalOpen(false)} className="flex-1 border-[#1E3A5F] text-[#94A3B8]">取消</Button>
              <Button onClick={handleBuy} disabled={buyPrice <= 0 || buyShares <= 0} className="flex-1 bg-[#3B82F6] text-white disabled:opacity-50">确认{hasPosition ? '补仓' : '买入'}</Button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
