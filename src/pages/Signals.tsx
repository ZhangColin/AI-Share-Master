import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import { Link, useNavigate } from '@/lib/router'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from "@/hooks/useAuth";
import {
  BrainCircuit, Loader2, RefreshCw, Zap, ChevronRight, Calendar, FileText,
  TrendingUp, TrendingDown, AlertTriangle, Crosshair,
  Sparkles, Target, Clock, FlaskConical,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatPriceNoSymbol, formatPercent } from '@/lib/formatters'
import { useAppStore, type DailyReportRecord } from '@/store/useAppStore'
import { useRealtimeQuotes } from '@/hooks/useRealtimeQuotes'
import { useIndexQuotes } from '@/hooks/useRealtimeQuotes'
import { generateBandAnalysis, type BandAnalysisReport } from '@/lib/bandAnalysis'
import { analyzeGeminiStrategy, type GeminiStrategyReport } from '@/lib/geminiStrategy'
import { analyzeClaudeStrategy, type ClaudeStrategyResult } from '@/lib/claudeStrategy'
import { analyzeTechnicals, type TechnicalAnalysis } from '@/lib/technicalAnalysis'
import { fetchRealtimeQuotes, fetchKlines, type RealtimeQuote } from '@/services/stockApi'
import type { SignalRecord } from '@/lib/db-types'
// 板块定义 — 使用内部symbol格式(603019.SH)，stockApi会自动转为腾讯格式
const SECTORS_DEF = [
  { label: 'AI算力', stocks: ['603019.SH', '603083.SH', '600756.SH', '300212.SZ'] },
  { label: '新能源', stocks: ['300750.SZ', '601012.SH', '600438.SH', '002594.SZ'] },
  { label: '半导体', stocks: ['603501.SH', '002371.SZ', '688981.SH', '300782.SZ'] },
  { label: '机器人', stocks: ['603586.SH', '002050.SZ', '300124.SZ', '688169.SH'] },
  { label: '券商金融', stocks: ['600030.SH', '601688.SH', '600999.SH', '601211.SH'] },
  { label: '消费电子', stocks: ['002475.SZ', '000725.SZ', '688036.SH', '300136.SZ'] },
  { label: '创新药', stocks: ['600276.SH', '603259.SH', '300122.SZ', '000963.SZ'] },
  { label: '白酒饮料', stocks: ['600519.SH', '000858.SZ', '603288.SH', '600887.SH'] },
];

/* ─── 信号类型配置 ─── */
const signalConfig = {
  buy: { label: '买入', bg: 'bg-[#EF4444]/15', color: 'text-[#EF4444]', border: 'border-[#EF4444]/30' },
  add_position: { label: '补仓', bg: 'bg-[#EF4444]/15', color: 'text-[#EF4444]', border: 'border-[#EF4444]/30' },
  sell: { label: '卖出', bg: 'bg-[#10B981]/15', color: 'text-[#10B981]', border: 'border-[#10B981]/30' },
  hold: { label: '持有', bg: 'bg-[#F59E0B]/15', color: 'text-[#F59E0B]', border: 'border-[#F59E0B]/30' },
  opportunity: { label: '机会', bg: 'bg-[#3B82F6]/15', color: 'text-[#3B82F6]', border: 'border-[#3B82F6]/30' },
};

/* ─── 策略结论标签 ─── */
function StrategyBadge({
  name, verdict, confidence,
}: { name: string; verdict: string; confidence: number }) {
  const color =
    verdict === '强烈买入' || verdict === '买入' ? 'bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/20' :
    verdict === '卖出' ? 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/20' :
    verdict === '减仓' ? 'bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/20' :
    'bg-[#94A3B8]/10 text-[#94A3B8] border-[#94A3B8]/20';
  const confStr = typeof confidence === 'number' && !isNaN(confidence) ? `${Math.round(confidence)}%` : '-';
  return (
    <span className={cn('inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border', color)}>
      {name}: {verdict} ({confStr})
    </span>
  );
}

/* ─── 信号分析 ─── */
export interface StrategyVerdict {
  name: string;
  verdict: string;
  confidence: number;
  summary: string;
  meetsThreshold: boolean;
}

export interface AnalyzedSignal {
  id: string;
  symbol: string;
  name: string;
  price: number;
  changePercent: number;
  trend: 'up' | 'down' | 'flat';
  bestVerdict: string;
  bestConfidence: number;
  strategies: StrategyVerdict[];
  isFromWatchlist: boolean;
}

export async function analyzeMultiStrategy(
  symbol: string,
  name: string,
  isFromWatchlist: boolean,
  minConfidence: number,
): Promise<AnalyzedSignal | null> {
  try {
    const quotes = await fetchRealtimeQuotes([symbol]);
    const quote = quotes[symbol];
    if (!quote || quote.price <= 0) return null;

    let trend: 'up' | 'down' | 'flat' = 'flat';
    if (quote.changePercent > 0.5) trend = 'up';
    else if (quote.changePercent < -0.5) trend = 'down';

    // 获取K线数据（所有策略共用）— 需90天确保Claude策略60日因子完整计算
    const klines = await fetchKlines(symbol, 90);

    // 计算技术指标（Claude策略ML因子需要）
    const technical = klines.length >= 30 ? analyzeTechnicals(klines) : null;

    // 运行所有3个策略
    const strategies: StrategyVerdict[] = [];

    // 1. 波段分析
    try {
      const band = technical
        ? generateBandAnalysis(klines, technical.rsi || [], technical.macd, false)
        : null;
      if (band) {
        const verdictMap: Record<string, string> = {
          'strong-buy': '强烈买入', 'buy': '买入', 'add': '加仓',
          'hold': '持有', 'reduce': '减仓', 'sell': '卖出', 'wait': '观望',
        };
        const verdict = verdictMap[band.score.verdict] || band.score.verdict;
        const conf = Math.round(band.score.confidence);
        strategies.push({
          name: '波段分析',
          verdict,
          confidence: conf,
          summary: band.summary,
          meetsThreshold: conf >= minConfidence,
        });
      }
    } catch (e) { /* ignore */ }

    // 2. Gemini策略（verdict/confidence 嵌套在 score 对象内）
    try {
      const gemini = analyzeGeminiStrategy(klines, symbol, name, quote.price);
      if (gemini && gemini.score) {
        const verdictMap: Record<string, string> = {
          'strong-buy': '强烈买入', 'buy': '买入', 'hold': '持有',
          'reduce': '减仓', 'sell': '卖出', 'wait': '观望',
        };
        const verdict = verdictMap[gemini.score.verdict] || gemini.score.verdict;
        strategies.push({
          name: 'Gemini策略',
          verdict,
          confidence: gemini.score.confidence,
          summary: gemini.summary,
          meetsThreshold: gemini.score.confidence >= minConfidence,
        });
      }
    } catch (e) { /* ignore */ }

    // 3. Claude策略
    try {
      const claude = analyzeClaudeStrategy(klines, symbol, name, quote.price, technical);
      if (claude) {
        const verdictMap: Record<string, string> = {
          'strong-buy': '强烈买入', 'buy': '买入', 'hold': '持有',
          'reduce': '减仓', 'sell': '卖出',
        };
        strategies.push({
          name: 'Claude策略',
          verdict: verdictMap[claude.verdict] || claude.verdict,
          confidence: claude.confidence,
          summary: claude.summary,
          meetsThreshold: claude.confidence >= minConfidence,
        });
      }
    } catch (e) { /* ignore */ }

    // 至少需要一个策略有结果
    if (strategies.length === 0) return null;

    // 只要有任何一个策略置信度达标，就展示
    const anyMeets = strategies.some((s) => s.meetsThreshold);
    if (!anyMeets) return null;

    // 取最高置信度作为代表
    const best = strategies.reduce((a, b) => a.confidence > b.confidence ? a : b);

    return {
      id: `${symbol}_${Date.now()}`,
      symbol,
      name,
      price: quote.price,
      changePercent: quote.changePercent,
      trend,
      bestVerdict: best.verdict,
      bestConfidence: best.confidence,
      strategies,
      isFromWatchlist,
    };
  } catch {
    return null;
  }
}

/* ═══════════════════════════════════════
   主页面
   ═══════════════════════════════════════ */
export default function Signals() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const userId = user?.id || "";
  const [signals, setSignals] = useState<AnalyzedSignal[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [filter, setFilter] = useState<'all' | 'watchlist' | 'sector'>('all');
  const [saved, setSaved] = useState(false);
  const [backfillStatus, setBackfillStatus] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [backfillDate, setBackfillDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  });
  const analysisRef = useRef(false);
  const reportGenRef = useRef(false);

  /* ─── Store ─── */
  const watchlist = useAppStore((s) => s.watchlist);
  const storeSignals = useAppStore((s) => s.signals);
  const addSignals = useAppStore((s) => s.addSignals);
  const saveDailyReportsBatch = useAppStore((s) => s.saveDailyReportsBatch);
  const settings = useAppStore((s) => s.settings);

  /* ─── 执行AI分析 ─── */
  const runAnalysis = useCallback(async () => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);

    const results: AnalyzedSignal[] = [];

    // 1. 分析所有自选股
    for (const stock of watchlist) {
      const result = await analyzeMultiStrategy(stock.symbol, stock.name, true, settings.minConfidence);
      if (result) results.push(result);
    }

    // 2. 获取所有板块股票的实时行情，计算板块涨跌幅
    const allSectorSymbols = SECTORS_DEF.flatMap((s) => s.stocks);
    const uniqueSectorSymbols = [...new Set(allSectorSymbols)].filter(
      (sym) => !watchlist.find((w) => w.symbol === sym)
    );
    const sectorQuotes = await fetchRealtimeQuotes(uniqueSectorSymbols);

    // 计算每个板块平均涨跌幅，筛选上涨板块
    const risingSectorStocks: { symbol: string; name: string }[] = [];
    for (const sector of SECTORS_DEF) {
      let sumChange = 0;
      let count = 0;
      for (const sym of sector.stocks) {
        const q = sectorQuotes[sym];
        if (q && q.price > 0) {
          sumChange += q.changePercent;
          count++;
        }
      }
      const avgChange = count > 0 ? sumChange / count : 0;
      if (avgChange > 0) {
        for (const sym of sector.stocks) {
          if (!watchlist.find((w) => w.symbol === sym) && !risingSectorStocks.find((s) => s.symbol === sym)) {
            const q = sectorQuotes[sym];
            risingSectorStocks.push({ symbol: sym, name: q?.name || sym });
          }
        }
      }
    }

    // 3. 分析所有上涨板块下的股票
    for (const stock of risingSectorStocks) {
      const result = await analyzeMultiStrategy(stock.symbol, stock.name, false, settings.minConfidence);
      if (result) results.push(result);
    }

    // 按最高置信度排序
    results.sort((a, b) => b.bestConfidence - a.bestConfidence);

    // 保存到store（持久化完整AI分析字段）
    if (userId && results.length > 0) {
      const signalRecords = results.map((r) => {
        const typeMap: Record<string, SignalRecord['type']> = {
          '强烈买入': 'buy', '买入': 'buy', '补仓': 'add_position',
          '卖出': 'sell', '减仓': 'hold', '持有': 'hold', '观望': 'hold',
          '机会': 'opportunity',
        };
        const reasons = r.strategies
          .filter((s) => s.meetsThreshold)
          .map((s) => `${s.name}: ${s.summary}`);
        return {
          symbol: r.symbol,
          name: r.name,
          type: typeMap[r.bestVerdict] || 'hold',
          triggerPrice: r.price,
          confidence: r.bestConfidence,
          reasons: reasons.length > 0 ? reasons : [`${r.bestVerdict}（置信度${r.bestConfidence}%）`],
          result: 'pending' as const,
          createdAt: new Date().toISOString(),
          resolvedAt: null,
          // AI分析完整字段
          changePercent: r.changePercent,
          trend: r.trend,
          strategies: r.strategies,
          bestVerdict: r.bestVerdict,
          bestConfidence: r.bestConfidence,
          isFromWatchlist: r.isFromWatchlist,
        };
      });
      addSignals(userId, signalRecords).catch(() => {});
    }

    setSignals(results);
    setIsAnalyzing(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }, [watchlist, settings.minConfidence, isAnalyzing, userId, addSignals]);

  /* ─── 每日16点自动报告 ─── */
  const generateDailyReport = useCallback(async (targetDate?: string): Promise<number> => {
    if (!userId || watchlist.length === 0) return 0;
    const now = new Date();
    const hour = now.getHours();
    const today = targetDate || now.toISOString().slice(0, 10);

    // 非补跑模式：必须16点之后且今天未生成过
    if (!targetDate && hour < 16) return 0;
    const { hasDailyReport } = await import('@/lib/db');
    const alreadyHas = await hasDailyReport(userId, today);
    if (alreadyHas && !targetDate) return 0;

    // 使用本地锁防止同一日期并发生成（正常模式用日期锁，避免定时轮询重叠）
    const lockKey = `reportGen_${today}`;
    if ((window as any)[lockKey]) return 0;
    (window as any)[lockKey] = true;

    let savedCount = 0;
    try {
      const allSymbols = watchlist.map((w) => ({ symbol: w.symbol, name: w.name }));
      const reports: DailyReportRecord[] = [];

      for (const stock of allSymbols) {
        const result = await analyzeMultiStrategy(stock.symbol, stock.name, true, 0);
        if (!result) continue;
        reports.push({
          date: today,
          symbol: result.symbol,
          name: result.name,
          price: result.price,
          strategies: result.strategies.map((s) => ({
            name: s.name,
            verdict: s.verdict,
            confidence: s.confidence,
            summary: s.summary,
          })),
          bestVerdict: result.bestVerdict,
          bestConfidence: result.bestConfidence,
          createdAt: now.toISOString(),
        });
      }

      // 备用：如果实时分析全部失败，使用当前已缓存的AI信号数据生成报告
      if (reports.length === 0 && signals.length > 0) {
        const watchlistSymbols = new Set(watchlist.map((w) => w.symbol));
        for (const s of signals) {
          if (!watchlistSymbols.has(s.symbol)) continue;
          reports.push({
            date: today,
            symbol: s.symbol,
            name: s.name,
            price: s.price,
            strategies: s.strategies.map((st) => ({
              name: st.name,
              verdict: st.verdict,
              confidence: st.confidence,
              summary: st.summary,
            })),
            bestVerdict: s.bestVerdict,
            bestConfidence: s.bestConfidence,
            createdAt: now.toISOString(),
          });
        }
      }

      if (reports.length > 0) {
        await saveDailyReportsBatch(userId, reports);
        savedCount = reports.length;
      }
    } finally {
      delete (window as any)[lockKey];
    }
    return savedCount;
  }, [userId, watchlist, saveDailyReportsBatch, signals]);

  // ─── 从Store加载历史AI分析结果 ───
  useEffect(() => {
    if (storeSignals.length === 0 || signals.length > 0) return;
    const restored: AnalyzedSignal[] = storeSignals
      .filter((s): s is SignalRecord & { strategies?: any[]; bestVerdict?: string; bestConfidence?: number } => !!s.strategies && s.strategies.length > 0)
      .map((s) => ({
        id: `${s.symbol}_${s.createdAt || Date.now()}`,
        symbol: s.symbol,
        name: s.name,
        price: s.triggerPrice || 0,
        changePercent: s.changePercent ?? 0,
        trend: s.trend ?? 'neutral',
        bestVerdict: s.bestVerdict ?? (s.type === 'buy' ? '买入' : s.type === 'sell' ? '卖出' : '持有'),
        bestConfidence: s.bestConfidence ?? s.confidence,
        strategies: s.strategies ?? [],
        isFromWatchlist: s.isFromWatchlist ?? true,
      }));
    if (restored.length > 0) setSignals(restored);
  }, [storeSignals]);
  const runBackfill = useCallback(async (dateStr: string) => {
    if (!userId || backfillStatus === 'running') return;
    setBackfillStatus('running');

    const { saveDailyReports } = await import('@/lib/db');
    const reports: DailyReportRecord[] = [];

    // 直接使用当前已缓存的自选股AI信号数据生成报告
    for (const s of signals) {
      if (!s.isFromWatchlist) continue;
      reports.push({
        date: dateStr,
        symbol: s.symbol,
        name: s.name,
        price: s.price,
        strategies: s.strategies.map((st) => ({
          name: st.name,
          verdict: st.verdict,
          confidence: st.confidence,
          summary: st.summary,
        })),
        bestVerdict: s.bestVerdict,
        bestConfidence: s.bestConfidence,
        createdAt: new Date().toISOString(),
      });
    }

    // Fallback：如果没有缓存的自选股信号，尝试实时分析
    if (reports.length === 0) {
      const count = await generateDailyReport(dateStr);
      if (count > 0) {
        setBackfillStatus('done');
        setTimeout(() => setBackfillStatus('idle'), 3000);
        return;
      }
    }

    if (reports.length > 0) {
      await saveDailyReports(userId, reports);
      setBackfillStatus('done');
    } else {
      setBackfillStatus('error');
    }
    setTimeout(() => setBackfillStatus('idle'), 3000);
  }, [userId, backfillStatus, signals, generateDailyReport]);

  /* ─── 过滤 ─── */
  const filteredSignals = useMemo(() => {
    if (filter === 'all') return signals;
    if (filter === 'watchlist') return signals.filter((s) => s.isFromWatchlist);
    return signals.filter((s) => !s.isFromWatchlist);
  }, [signals, filter]);

  /* ─── 统计 ─── */
  const stats = useMemo(() => {
    const buy = signals.filter((s) => s.bestVerdict === '买入' || s.bestVerdict === '强烈买入' || s.bestVerdict === '补仓').length;
    const sell = signals.filter((s) => s.bestVerdict === '卖出').length;
    const reduce = signals.filter((s) => s.bestVerdict === '减仓').length;
    const hold = signals.filter((s) => s.bestVerdict === '持有').length;
    const avgConfidence = signals.length > 0 ? Math.round(signals.reduce((s, v) => s + v.bestConfidence, 0) / signals.length) : 0;
    return { buy, sell, reduce, hold, avgConfidence, total: signals.length };
  }, [signals]);

  return (
    <div className="min-h-[100dvh] bg-[#0A1628]">
      {/* Header */}
      <section className="border-b border-[#1E3A5F] px-4 md:px-6 lg:px-8 pt-6 pb-6">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-[#F1F5F9] mb-1">AI信号中心</h1>
              <p className="text-sm text-[#94A3B8]">
                多策略加权分析（波段/Gemini/Claude）· {watchlist.length}只自选股 + 上涨板块
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={backfillDate}
                onChange={(e) => setBackfillDate(e.target.value)}
                className="bg-[#111D32] border border-[#1E3A5F] rounded-lg px-2 py-1.5 text-xs text-[#94A3B8]"
              />
              <button
                onClick={() => runBackfill(backfillDate)}
                disabled={backfillStatus === 'running'}
                className={cn(
                  'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border border-[#1E3A5F]',
                  backfillStatus === 'done' ? 'bg-[#10B981]/20 text-[#10B981]' :
                  backfillStatus === 'error' ? 'bg-[#EF4444]/20 text-[#EF4444]' :
                  'bg-[#111D32] text-[#94A3B8] hover:bg-[#1A2A45] hover:text-[#F1F5F9]'
                )}
              >
                {backfillStatus === 'running' ? (
                  <><Loader2 className="w-3.5 h-3.5 animate-spin" />生成中</>
                ) : backfillStatus === 'done' ? (
                  <><FileText className="w-3.5 h-3.5" />已生成</>
                ) : backfillStatus === 'error' ? (
                  <><AlertTriangle className="w-3.5 h-3.5" />失败</>
                ) : (
                  <><Calendar className="w-3.5 h-3.5" />补发</>
                )}
              </button>
              <button
                onClick={runAnalysis}
                disabled={isAnalyzing}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all',
                  saved ? 'bg-[#EF4444]/20 text-[#EF4444]' : 'bg-[#3B82F6] text-white hover:bg-[#60A5FA]',
                  isAnalyzing && 'opacity-60 cursor-not-allowed'
                )}
              >
                {isAnalyzing ? (
                  <><Loader2 className="w-3.5 h-3.5 animate-spin" />分析中</>
                ) : saved ? (
                  <><Zap className="w-3.5 h-3.5" />已更新</>
                ) : (
                  <><RefreshCw className="w-3.5 h-3.5" />分析</>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </section>

      <div className="px-4 md:px-6 lg:px-8 py-6 max-w-[1200px] mx-auto space-y-6">
        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: '总信号', value: stats.total, color: 'text-[#F1F5F9]' },
            { label: '买入/补仓', value: stats.buy, color: 'text-[#EF4444]' },
            { label: '减仓/卖出', value: stats.sell + stats.reduce, color: 'text-[#10B981]' },
            { label: '持有/观望', value: stats.hold, color: 'text-[#94A3B8]' },
            { label: '平均置信度', value: `${stats.avgConfidence}%`, color: 'text-[#3B82F6]' },
          ].map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-3 card-glow text-center"
            >
              <div className={cn('text-xl font-bold font-mono-number', s.color)}>{s.value}</div>
              <div className="text-xs text-[#94A3B8] mt-0.5">{s.label}</div>
            </motion.div>
          ))}
        </div>

        {/* Filter */}
        <div className="flex items-center gap-2">
          {([
            { key: 'all', label: '全部信号' },
            { key: 'watchlist', label: '自选股信号' },
            { key: 'sector', label: '板块机会' },
          ] as const).map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
                filter === f.key ? 'bg-[#1A2A45] text-[#F1F5F9] border border-[#3B82F6]/50' : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Signal List */}
        {isAnalyzing && signals.length === 0 && (
          <div className="text-center py-16">
            <Loader2 className="w-8 h-8 text-[#3B82F6] animate-spin mx-auto mb-3" />
            <p className="text-sm text-[#94A3B8]">正在对 {watchlist.length}只自选股 + 上涨板块股票进行多策略AI分析...</p>
            <p className="text-xs text-[#475569] mt-1">波段分析 → Gemini策略 → Claude策略 → 综合评分</p>
          </div>
        )}

        {!isAnalyzing && filteredSignals.length === 0 && (
          <div className="text-center py-16">
            <BrainCircuit className="w-12 h-12 text-[#475569] mx-auto mb-3" />
            <p className="text-sm text-[#94A3B8] mb-1">暂无AI信号</p>
            <p className="text-xs text-[#475569]">
              {watchlist.length === 0
                ? '请先添加自选股，系统将自动分析'
                : `置信度阈值 ${settings.minConfidence}% 较高，3个策略均未产生有效信号`
              }
            </p>
          </div>
        )}

        <div className="space-y-3">
          <AnimatePresence>
            {filteredSignals.map((signal, i) => {
              const bestCfg = signalConfig[signal.bestVerdict === '强烈买入' ? 'buy' : signal.bestVerdict === '买入' ? 'buy' : signal.bestVerdict === '补仓' ? 'add_position' : signal.bestVerdict === '减仓' ? 'hold' : signal.bestVerdict === '卖出' ? 'sell' : 'hold'];
              const Icon = signal.bestVerdict === '买入' || signal.bestVerdict === '强烈买入' ? TrendingUp :
                           signal.bestVerdict === '卖出' ? TrendingDown :
                           signal.bestVerdict === '机会' ? Target :
                           signal.bestVerdict === '减仓' ? AlertTriangle : Crosshair;

              return (
                <motion.div
                  key={signal.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className={cn(
                    'bg-[#111D32] rounded-xl border p-4 card-glow hover:border-[#3B82F6]/40 transition-all cursor-pointer',
                    bestCfg.border
                  )}
                  onClick={() => navigate(`/stock/${encodeURIComponent(signal.symbol)}`)}
                >
                  <div className="flex items-start gap-3">
                    {/* Icon */}
                    <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center shrink-0 mt-0.5', bestCfg.bg)}>
                      <Icon className={cn('w-5 h-5', bestCfg.color)} />
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-1.5">
                        <span className="text-sm font-semibold text-[#F1F5F9] truncate">{signal.name}</span>
                        <span className="text-[11px] text-[#475569] font-mono shrink-0">{signal.symbol}</span>
                        <span className={cn('px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0', bestCfg.bg, bestCfg.color)}>
                          {signal.bestVerdict}
                        </span>
                        {signal.isFromWatchlist && (
                          <span className="px-1.5 py-0.5 rounded bg-[#8B5CF6]/15 text-[#8B5CF6] text-[10px] shrink-0">自选</span>
                        )}
                      </div>

                      {/* 多策略结论标签 */}
                      <div className="flex flex-wrap gap-1 mb-2">
                        {signal.strategies.map((s) => (
                          <StrategyBadge key={s.name} name={s.name} verdict={s.verdict} confidence={s.confidence} />
                        ))}
                      </div>

                      {/* 摘要 */}
                      <div className="space-y-0.5 mb-2">
                        {signal.strategies.filter((s) => s.meetsThreshold).slice(0, 1).map((s, j) => (
                          <div key={j} className="flex items-start gap-1.5 text-xs">
                            <Zap className="w-3 h-3 text-[#3B82F6] mt-0.5 shrink-0" />
                            <span className="text-[#94A3B8] line-clamp-1">{s.name}: {s.summary}</span>
                          </div>
                        ))}
                      </div>

                      {/* Meta */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="text-xs text-[#475569]">¥{formatPriceNoSymbol(signal.price)}</span>
                        <span className={cn('text-xs font-medium', signal.changePercent >= 0 ? 'text-[#EF4444]' : 'text-[#10B981]')}>
                          {signal.changePercent >= 0 ? '+' : ''}{formatPercent(signal.changePercent)}
                        </span>
                        <span className="text-xs text-[#475569]">{signal.trend === 'up' ? '↗ 上升' : signal.trend === 'down' ? '↘ 下降' : '→ 盘整'}</span>
                        <div className="flex items-center gap-1">
                          <div className="w-12 h-1.5 bg-[#0A1628] rounded-full overflow-hidden">
                            <div
                              className={cn('h-full rounded-full',
                                signal.bestConfidence >= 70 ? 'bg-[#EF4444]' :
                                signal.bestConfidence >= 50 ? 'bg-[#F59E0B]' : 'bg-[#94A3B8]'
                              )}
                              style={{ width: `${signal.bestConfidence}%` }}
                            />
                          </div>
                          <span className={cn('text-xs font-mono-number',
                            signal.bestConfidence >= 70 ? 'text-[#EF4444]' :
                            signal.bestConfidence >= 50 ? 'text-[#F59E0B]' : 'text-[#94A3B8]'
                          )}>
                            {signal.bestConfidence}%
                          </span>
                        </div>
                      </div>
                    </div>

                    <ChevronRight className="w-5 h-5 text-[#475569] shrink-0 mt-3" />
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
