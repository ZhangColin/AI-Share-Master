import { useAuth } from "@/hooks/useAuth";
import { useState, useMemo, useCallback } from 'react';
import { useNavigate } from '@/lib/router';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Briefcase, TrendingUp, TrendingDown, Plus, Minus, Eye,
  History, X, Search, CheckCircle2, Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatPrice, formatPercent, formatPriceNoSymbol } from '@/lib/formatters';
import { useAppStore } from '@/store/useAppStore';
import { useRealtimeQuotes } from '@/hooks/useRealtimeQuotes';
import { useStockAnalysis } from '@/hooks/useStockAnalysis';

/* ═══════════════════════════════════════════════════════════
   持仓管理 — 全部真实数据 + 完整操作功能
   ═══════════════════════════════════════════════════════════ */

const fadeUp = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0, transition: { duration: 0.35 } } };

/* ─── 盈亏颜色 ─── */
const pnlColor = (v: number | null | undefined) => (v ?? 0) >= 0 ? 'text-[#EF4444]' : 'text-[#10B981]';
const pnlBg = (v: number | null | undefined) => (v ?? 0) >= 0 ? 'bg-[#EF4444]/15' : 'bg-[#10B981]/15';

/* ═══ 买入新股票弹窗 ═══ */
function BuyNewStockModal({ open, onClose, userId }: { open: boolean; onClose: () => void; userId: string }) {
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [shares, setShares] = useState('100');
  const [isLoading, setIsLoading] = useState(false);
  const addPosition = useAppStore((s) => s.addPosition);
  const addTrade = useAppStore((s) => s.addTrade);
  const addToWatchlist = useAppStore((s) => s.addToWatchlist);

  const handleBuy = useCallback(() => {
    const p = parseFloat(price);
    const s = parseInt(shares);
    const sym = symbol.trim();
    const n = name.trim() || sym;
    if (!sym || p <= 0 || s <= 0) return;

    // 1. 添加到自选股
    addToWatchlist(userId, { symbol: sym, name: n });
    // 2. 添加持仓
    addPosition(userId, sym, n, s, p);
    // 3. 记录交易
    addTrade(userId, {
      symbol: sym,
      name: n,
      action: 'buy',
      price: p,
      shares: s,
      amount: p * s,
    });
    onClose();
    setSymbol('');
    setName('');
    setPrice('');
    setShares('100');
  }, [symbol, name, price, shares, addPosition, addTrade, addToWatchlist, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-[#111D32] border border-[#1E3A5F] rounded-xl p-6 w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-[#EF4444] flex items-center gap-2">
            <Plus className="w-5 h-5" /> 买入新股票
          </h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-[#1A2A45] text-[#94A3B8]"><X className="w-5 h-5" /></button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-[#94A3B8] mb-1 block">股票代码 *</label>
            <input
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="如 600519.SH 或 000001.SZ"
              className="w-full bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono text-sm focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <div>
            <label className="text-xs text-[#94A3B8] mb-1 block">股票名称</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="如贵州茅台（选填，未填则使用代码）"
              className="w-full bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-[#F1F5F9] text-sm focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <div>
            <label className="text-xs text-[#94A3B8] mb-1 block">买入价格 *</label>
            <input
              type="number"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="输入买入单价"
              className="w-full bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono text-sm focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <div>
            <label className="text-xs text-[#94A3B8] mb-1 block">买入数量 *</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={shares}
                onChange={(e) => setShares(e.target.value)}
                className="flex-1 bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono text-sm focus:outline-none focus:border-[#3B82F6]"
              />
              {[100, 500, 1000].map((q) => (
                <button key={q} onClick={() => setShares(String(q))} className="px-2 py-1.5 rounded bg-[#1A2A45] text-xs text-[#94A3B8] hover:text-[#3B82F6] transition-colors">
                  {q}
                </button>
              ))}
            </div>
          </div>

          {parseFloat(price) > 0 && parseInt(shares) > 0 && (
            <div className="p-3 bg-[#0A1628] rounded-lg border border-[#1E3A5F]/50">
              <div className="flex justify-between text-sm">
                <span className="text-[#94A3B8]">预估总金额</span>
                <span className="font-mono-number text-[#F1F5F9] font-bold">
                  ¥{formatPriceNoSymbol(parseFloat(price) * parseInt(shares))}
                </span>
              </div>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button onClick={onClose} className="flex-1 px-4 py-2.5 border border-[#475569] text-[#94A3B8] rounded-lg hover:bg-[#1A2A45] transition-colors text-sm">
              取消
            </button>
            <button
              onClick={handleBuy}
              disabled={!symbol.trim() || parseFloat(price) <= 0 || parseInt(shares) <= 0}
              className="flex-1 px-4 py-2.5 bg-[#EF4444] text-white rounded-lg hover:bg-[#EF4444]/90 transition-all font-medium text-sm disabled:opacity-40 disabled:cursor-not-allowed"
            >
              确认买入
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/* ═══ 补仓弹窗 ═══ */
function AddPositionModal({ symbol, name, avgCost, isOpen, onClose, userId }: {
  symbol: string; name: string; avgCost: number; isOpen: boolean; onClose: () => void; userId: string;
}) {
  const [price, setPrice] = useState('');
  const [shares, setShares] = useState('100');
  const addToPosition = useAppStore((s) => s.addToPosition);
  const addTrade = useAppStore((s) => s.addTrade);

  const handleConfirm = useCallback(() => {
    const p = parseFloat(price);
    const s = parseInt(shares);
    if (p <= 0 || s <= 0) return;
    addToPosition(userId, symbol, s, p);
    addTrade(userId, { symbol, name, action: 'buy', price: p, shares: s, amount: p * s });
    onClose();
    setPrice('');
    setShares('100');
  }, [price, shares, symbol, name, addToPosition, addTrade, onClose]);

  if (!isOpen) return null;

  const p = parseFloat(price) || 0;
  const s = parseInt(shares) || 0;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-[#111D32] border border-[#1E3A5F] rounded-xl p-6 w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-[#F59E0B] flex items-center gap-2">
            <Plus className="w-5 h-5" /> 补仓 {name}
          </h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-[#1A2A45] text-[#94A3B8]"><X className="w-5 h-5" /></button>
        </div>

        <div className="mb-3 p-2.5 bg-[#0A1628] rounded-lg border border-[#1E3A5F]/50 text-xs text-[#94A3B8]">
          当前成本: {formatPrice(avgCost)} · 代码: {symbol}
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-[#94A3B8] mb-1 block">补仓价格</label>
            <input
              type="number" value={price} onChange={(e) => setPrice(e.target.value)}
              placeholder="输入补仓价格"
              className="w-full bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono text-sm focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <div>
            <label className="text-xs text-[#94A3B8] mb-1 block">补仓数量</label>
            <div className="flex items-center gap-2">
              <input
                type="number" value={shares} onChange={(e) => setShares(e.target.value)}
                className="flex-1 bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono text-sm focus:outline-none focus:border-[#3B82F6]"
              />
              {[50, 100, 200].map((q) => (
                <button key={q} onClick={() => setShares(String(q))} className="px-2 py-1.5 rounded bg-[#1A2A45] text-xs text-[#94A3B8] hover:text-[#3B82F6]">{q}</button>
              ))}
            </div>
          </div>
          {p > 0 && s > 0 && (
            <div className="p-3 bg-[#0A1628] rounded-lg border border-[#1E3A5F]/50">
              <div className="flex justify-between text-sm">
                <span className="text-[#94A3B8]">补仓金额</span>
                <span className="font-mono-number text-[#F1F5F9]">¥{formatPriceNoSymbol(p * s)}</span>
              </div>
            </div>
          )}
          <div className="flex gap-2 pt-2">
            <button onClick={onClose} className="flex-1 px-4 py-2.5 border border-[#475569] text-[#94A3B8] rounded-lg hover:bg-[#1A2A45] text-sm">取消</button>
            <button onClick={handleConfirm} disabled={p <= 0 || s <= 0}
              className="flex-1 px-4 py-2.5 bg-[#F59E0B] text-white rounded-lg hover:bg-[#F59E0B]/90 font-medium text-sm disabled:opacity-40">
              确认补仓
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/* ═══ 卖出弹窗 ═══ */
function SellModal({ symbol, name, shares: maxShares, avgCost, isOpen, onClose, userId }: {
  symbol: string; name: string; shares: number; avgCost: number; isOpen: boolean; onClose: () => void; userId: string;
}) {
  const [price, setPrice] = useState('');
  const [sellShares, setSellShares] = useState('');
  const sellPosition = useAppStore((s) => s.sellPosition);
  const addTrade = useAppStore((s) => s.addTrade);

  const handleConfirm = useCallback(() => {
    const p = parseFloat(price);
    const s = parseInt(sellShares);
    if (p <= 0 || s <= 0 || s > maxShares) return;
    const pnl = (p - avgCost) * s;
    sellPosition(userId, symbol, s);
    addTrade(userId, { symbol, name, action: 'sell', price: p, shares: s, amount: p * s, pnl });
    onClose();
    setPrice('');
    setSellShares('');
  }, [price, sellShares, symbol, name, maxShares, avgCost, sellPosition, addTrade, onClose]);

  if (!isOpen) return null;

  const p = parseFloat(price) || 0;
  const s = parseInt(sellShares) || 0;
  const estPnl = (p - avgCost) * s;
  const allPnl = (p - avgCost) * maxShares;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-[#111D32] border border-[#1E3A5F] rounded-xl p-6 w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-[#10B981] flex items-center gap-2">
            <Minus className="w-5 h-5" /> 卖出 {name}
          </h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-[#1A2A45] text-[#94A3B8]"><X className="w-5 h-5" /></button>
        </div>

        <div className="mb-3 p-2.5 bg-[#0A1628] rounded-lg border border-[#1E3A5F]/50 text-xs text-[#94A3B8]">
          持仓: {maxShares}股 · 成本: {formatPrice(avgCost)} · 代码: {symbol}
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-[#94A3B8] mb-1 block">卖出价格</label>
            <input
              type="number" value={price} onChange={(e) => setPrice(e.target.value)}
              placeholder="输入卖出价格"
              className="w-full bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono text-sm focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <div>
            <label className="text-xs text-[#94A3B8] mb-1 block">卖出数量（最大 {maxShares}）</label>
            <div className="flex items-center gap-2">
              <input
                type="number" value={sellShares} onChange={(e) => setSellShares(e.target.value)}
                placeholder={`最大 ${maxShares}`}
                className="flex-1 bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-[#F1F5F9] font-mono text-sm focus:outline-none focus:border-[#3B82F6]"
              />
              <button onClick={() => setSellShares(String(Math.floor(maxShares * 0.5)))} className="px-2 py-1.5 rounded bg-[#1A2A45] text-xs text-[#94A3B8] hover:text-[#3B82F6]">50%</button>
              <button onClick={() => setSellShares(String(maxShares))} className="px-2 py-1.5 rounded bg-[#1A2A45] text-xs text-[#94A3B8] hover:text-[#10B981]">全部</button>
            </div>
          </div>
          {p > 0 && s > 0 && (
            <div className="p-3 bg-[#0A1628] rounded-lg border border-[#1E3A5F]/50 space-y-1">
              <div className="flex justify-between text-sm">
                <span className="text-[#94A3B8]">预计收入</span>
                <span className="font-mono-number text-[#F1F5F9]">¥{formatPriceNoSymbol(p * s)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-[#94A3B8]">预计盈亏</span>
                <span className={cn('font-mono-number font-bold', pnlColor(estPnl))}>
                  {estPnl >= 0 ? '+' : ''}¥{formatPriceNoSymbol(Math.abs(estPnl))}
                </span>
              </div>
              {s < maxShares && (
                <div className="flex justify-between text-xs pt-1 border-t border-[#1E3A5F]/50">
                  <span className="text-[#475569]">若全部卖出</span>
                  <span className={cn('font-mono-number', pnlColor(allPnl))}>
                    {allPnl >= 0 ? '+' : ''}¥{formatPriceNoSymbol(Math.abs(allPnl))}
                  </span>
                </div>
              )}
            </div>
          )}
          <div className="flex gap-2 pt-2">
            <button onClick={onClose} className="flex-1 px-4 py-2.5 border border-[#475569] text-[#94A3B8] rounded-lg hover:bg-[#1A2A45] text-sm">取消</button>
            <button onClick={handleConfirm} disabled={p <= 0 || s <= 0 || s > maxShares}
              className="flex-1 px-4 py-2.5 bg-[#10B981] text-white rounded-lg hover:bg-[#10B981]/90 font-medium text-sm disabled:opacity-40">
              确认卖出
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/* ═══ AI 分析弹窗 ═══ */
function AIAnalysisModal({ symbol, name, isOpen, onClose }: {
  symbol: string; name: string; isOpen: boolean; onClose: () => void;
}) {
  const settings = useAppStore((s) => s.settings);
  const hasPosition = !!useAppStore((s) => s.getPosition(symbol));
  const { bandAnalysis, advice, isLoading } = useStockAnalysis(
    symbol, hasPosition, settings.riskLevel, settings.minConfidence
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-[#111D32] border border-[#8B5CF6]/30 rounded-xl p-6 w-full max-w-lg max-h-[80vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-[#8B5CF6]">AI 分析: {name}</h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-[#1A2A45] text-[#94A3B8]"><X className="w-5 h-5" /></button>
        </div>

        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-[#94A3B8] py-8 justify-center">
            <Loader2 className="w-4 h-4 animate-spin" />分析中...
          </div>
        ) : bandAnalysis ? (
          <div className="space-y-4">
            {/* 综合评分 */}
            <div className="p-4 bg-[#0A1628] rounded-lg border border-[#1E3A5F]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-[#94A3B8]">波段综合评分</span>
                <span className={cn('text-xl font-bold font-mono-number',
                  bandAnalysis.score.total >= 65 ? 'text-[#EF4444]' : bandAnalysis.score.total >= 45 ? 'text-[#F59E0B]' : 'text-[#10B981]')}>
                  {bandAnalysis.score.total}/100
                </span>
              </div>
              <div className="h-2 bg-[#1A2A45] rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${bandAnalysis.score.total}%` }}
                  transition={{ duration: 0.6 }}
                  className={cn('h-full rounded-full',
                    bandAnalysis.score.total >= 65 ? 'bg-[#EF4444]' : bandAnalysis.score.total >= 45 ? 'bg-[#F59E0B]' : 'bg-[#10B981]')}
                />
              </div>
            </div>

            {/* 趋势 + 量价 */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-[#0A1628] rounded-lg border border-[#1E3A5F]/50">
                <p className="text-xs text-[#94A3B8] mb-1">趋势</p>
                <p className={cn('text-sm font-bold',
                  bandAnalysis.trendStrength.direction === 'up' ? 'text-[#EF4444]' :
                  bandAnalysis.trendStrength.direction === 'down' ? 'text-[#10B981]' : 'text-[#94A3B8]')}>
                  {bandAnalysis.trendStrength.direction === 'up' ? '↗ 上升' :
                   bandAnalysis.trendStrength.direction === 'down' ? '↘ 下降' : '→ 盘整'}
                  ({bandAnalysis.trendStrength.value})
                </p>
              </div>
              <div className="p-3 bg-[#0A1628] rounded-lg border border-[#1E3A5F]/50">
                <p className="text-xs text-[#94A3B8] mb-1">量价</p>
                <p className={cn('text-sm font-bold',
                  bandAnalysis.volumeAnalysis.trend === 'healthy' ? 'text-[#EF4444]' :
                  bandAnalysis.volumeAnalysis.trend === 'warning' ? 'text-[#10B981]' : 'text-[#F59E0B]')}>
                  {bandAnalysis.volumeAnalysis.trend === 'healthy' ? '✓ 健康' :
                   bandAnalysis.volumeAnalysis.trend === 'warning' ? '⚠ 警示' :
                   bandAnalysis.volumeAnalysis.trend === 'divergence' ? '⇄ 背离' : '− 中性'}
                </p>
              </div>
            </div>

            {/* 支撑阻力 */}
            <div className="p-3 bg-[#0A1628] rounded-lg border border-[#1E3A5F]/50">
              <p className="text-xs text-[#94A3B8] mb-2">支撑 / 阻力</p>
              <div className="flex items-center gap-2 flex-wrap">
                {bandAnalysis.supportResistance.supports.slice(0, 2).map((s, i) => (
                  <span key={i} className="px-2 py-0.5 rounded bg-[#EF4444]/15 text-[#EF4444] text-xs font-mono">支{i + 1}: {s.toFixed(2)}</span>
                ))}
                <span className="text-[#475569]">/</span>
                {bandAnalysis.supportResistance.resistances.slice(0, 2).map((r, i) => (
                  <span key={i} className="px-2 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] text-xs font-mono">阻{i + 1}: {r.toFixed(2)}</span>
                ))}
              </div>
            </div>

            {/* AI建议 */}
            {advice && (
              <div className={cn('p-3 rounded-lg border',
                advice.verdict === 'buy' || advice.verdict === 'add_position' ? 'bg-[#EF4444]/5 border-[#10B981]/30' :
                advice.verdict === 'sell' ? 'bg-[#10B981]/5 border-[#EF4444]/30' :
                'bg-[#F59E0B]/5 border-[#F59E0B]/30')}>
                <p className="text-xs text-[#94A3B8] mb-1">AI 建议</p>
                <p className={cn('text-base font-bold mb-1',
                  advice.verdict === 'buy' || advice.verdict === 'add_position' ? 'text-[#EF4444]' :
                  advice.verdict === 'sell' ? 'text-[#10B981]' : 'text-[#F59E0B]')}>
                  {advice.verdict === 'buy' ? '建议买入' : advice.verdict === 'add_position' ? '建议补仓' :
                   advice.verdict === 'sell' ? '建议卖出' : advice.verdict === 'hold' ? '建议持有' : '观望等待'}
                  （置信度 {advice.confidence}%）
                </p>
                <div className="space-y-1">
                  {advice.reasons.slice(0, 3).map((r, i) => (
                    <p key={i} className="text-xs text-[#94A3B8]">• {r}</p>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-[#94A3B8] py-8 text-center">暂无分析数据</p>
        )}
      </motion.div>
    </div>
  );
}

/* ═══ 持仓行 ═══ */
function PositionRow({
  symbol, name, shares, avgCost, rtPrice,
  onAdd, onSell, onAI,
}: {
  symbol: string; name: string; shares: number; avgCost: number; rtPrice: number;
  onAdd: () => void; onSell: () => void; onAI: () => void;
}) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const userId = user?.id || "";
  const currentPrice = rtPrice || avgCost;
  const marketValue = currentPrice * shares;
  const pnl = (currentPrice - avgCost) * shares;
  const pnlPct = avgCost > 0 ? ((currentPrice - avgCost) / avgCost) * 100 : 0;

  return (
    <tr className="border-b border-[#1E3A5F]/50 hover:bg-[#1A2A45] transition-colors">
      <td className="px-3 py-3">
        <div className="text-sm font-medium text-[#F1F5F9]">{name}</div>
        <div className="text-xs text-[#475569] font-mono">{symbol}</div>
      </td>
      <td className="px-3 py-3 text-right font-mono-number text-sm text-[#F1F5F9]">{shares}</td>
      <td className="px-3 py-3 text-right font-mono-number text-sm text-[#94A3B8]">{formatPrice(avgCost)}</td>
      <td className="px-3 py-3 text-right font-mono-number text-sm text-[#F1F5F9]">
        {rtPrice > 0 ? formatPrice(rtPrice) : <span className="text-[#475569]">--</span>}
      </td>
      <td className="px-3 py-3 text-right font-mono-number text-sm text-[#F1F5F9]">{formatPriceNoSymbol(marketValue)}</td>
      <td className={cn('px-3 py-3 text-right font-mono-number text-sm font-medium', pnlColor(pnl))}>
        {pnl >= 0 ? '+' : ''}{formatPriceNoSymbol(Math.abs(pnl))}
      </td>
      <td className={cn('px-3 py-3 text-right font-mono-number text-sm font-medium', pnlColor(pnlPct))}>
        {pnlPct >= 0 ? '+' : ''}{formatPercent(pnlPct)}
      </td>
      <td className="px-3 py-3">
        <div className="flex items-center justify-center gap-1">
          <button onClick={onAdd} title="补仓" className="p-1.5 rounded hover:bg-[#EF4444]/15 text-[#EF4444] transition-colors">
            <Plus className="w-4 h-4" />
          </button>
          <button onClick={onSell} title="卖出" className="p-1.5 rounded hover:bg-[#10B981]/15 text-[#10B981] transition-colors">
            <Minus className="w-4 h-4" />
          </button>
          <button onClick={onAI} title="AI分析" className="p-1.5 rounded hover:bg-[#8B5CF6]/15 text-[#8B5CF6] transition-colors">
            <TrendingUp className="w-4 h-4" />
          </button>
          <button onClick={() => navigate(`/stock/${encodeURIComponent(symbol)}`)} title="详情" className="p-1.5 rounded hover:bg-[#3B82F6]/15 text-[#3B82F6] transition-colors">
            <Eye className="w-4 h-4" />
          </button>
        </div>
      </td>
    </tr>
  );
}

/* ═══ 主页面 ═══ */
export default function Portfolio() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const userId = user?.id || "";

  /* ─── Store 数据 ─── */
  const positions = useAppStore((s) => s.positions);
  const trades = useAppStore((s) => s.trades);
  const watchlist = useAppStore((s) => s.watchlist);

  /* ─── 实时行情 ─── */
  const symbols = useMemo(() => positions.map((p) => p.symbol), [positions]);
  const { quotes } = useRealtimeQuotes(symbols, 30000);

  /* ─── 弹窗状态 ─── */
  const [buyNewOpen, setBuyNewOpen] = useState(false);
  const [addModal, setAddModal] = useState<{ open: boolean; symbol: string; name: string; avgCost: number } | null>(null);
  const [sellModal, setSellModal] = useState<{ open: boolean; symbol: string; name: string; shares: number; avgCost: number } | null>(null);
  const [aiModal, setAiModal] = useState<{ open: boolean; symbol: string; name: string } | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'buy' | 'sell' | 'add'>('all');

  /* ─── 汇总计算 ─── */
  const summary = useMemo(() => {
    if (positions.length === 0) return null;
    let totalCost = 0;
    let totalValue = 0;
    let totalPnl = 0;
    positions.forEach((p) => {
      const rtPrice = quotes[p.symbol]?.price || p.avgCost;
      const cost = p.avgCost * p.shares;
      const value = rtPrice * p.shares;
      totalCost += cost;
      totalValue += value;
      totalPnl += (value - cost);
    });
    return {
      totalCost,
      totalValue,
      totalPnl,
      pnlPercent: totalCost > 0 ? (totalPnl / totalCost) * 100 : 0,
      count: positions.length,
    };
  }, [positions, quotes]);

  /* ─── 交易历史过滤 ─── */
  const filteredTrades = useMemo(() => {
    let list = [...trades];
    if (historyFilter !== 'all') list = list.filter((t) => t.action === historyFilter);
    return list.slice(0, 50); // 最多50条
  }, [trades, historyFilter]);

  /* ─── 空状态 ─── */
  if (positions.length === 0) {
    return (
      <div className="min-h-[100dvh] bg-[#0A1628]">
        <section className="hero-gradient border-b border-[#1E3A5F] px-4 md:px-6 lg:px-8 pt-6 pb-6">
          <h1 className="text-2xl md:text-3xl font-bold text-[#F1F5F9] mb-1">我的持仓</h1>
          <p className="text-sm text-[#94A3B8]">跟踪您的投资组合，AI实时分析</p>
        </section>
        <div className="flex flex-col items-center justify-center py-16 px-6">
          <Briefcase className="w-16 h-16 text-[#475569] mb-4" />
          <h2 className="text-xl font-bold text-[#F1F5F9] mb-2">暂无持仓</h2>
          <p className="text-[#94A3B8] mb-6 text-center">您还没有买入任何股票<br />可以通过下方按钮买入新股票，或从自选股中选择</p>
          <div className="flex gap-3">
            <button onClick={() => setBuyNewOpen(true)} className="px-6 py-3 bg-[#EF4444] text-white rounded-lg hover:bg-[#EF4444]/90 font-medium flex items-center gap-2 transition-all">
              <Plus className="w-4 h-4" /> 买入新股票
            </button>
            <button onClick={() => navigate('/watchlist')} className="px-6 py-3 bg-[#3B82F6] text-white rounded-lg hover:bg-[#3B82F6]/90 font-medium flex items-center gap-2 transition-all">
              <Eye className="w-4 h-4" /> 去自选股
            </button>
          </div>
          <BuyNewStockModal open={buyNewOpen} onClose={() => setBuyNewOpen(false)} userId={userId} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#0A1628]">
      {/* Header */}
      <section className="hero-gradient border-b border-[#1E3A5F] px-4 md:px-6 lg:px-8 pt-6 pb-6">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-center justify-between mb-2">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-[#F1F5F9]">我的持仓</h1>
              <p className="text-sm text-[#94A3B8] mt-1">{summary?.count} 只股票 · 数据自动保存</p>
            </div>
            <button onClick={() => setBuyNewOpen(true)} className="flex items-center gap-2 px-4 py-2.5 bg-[#EF4444] text-white rounded-lg hover:bg-[#EF4444]/90 text-sm font-medium transition-all">
              <Plus className="w-4 h-4" />买入新股票
            </button>
          </div>

          {/* 汇总卡片 */}
          {summary && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
              {[
                { label: '总成本', value: `¥${formatPriceNoSymbol(summary.totalCost)}`, color: 'text-[#F1F5F9]' },
                { label: '总市值', value: `¥${formatPriceNoSymbol(summary.totalValue)}`, color: 'text-[#F1F5F9]' },
                { label: '累计盈亏', value: `${summary.totalPnl >= 0 ? '+' : ''}¥${formatPriceNoSymbol(Math.abs(summary.totalPnl))}`, color: pnlColor(summary.totalPnl) },
                { label: '盈亏比例', value: `${summary.pnlPercent >= 0 ? '+' : ''}${formatPercent(summary.pnlPercent)}`, color: pnlColor(summary.pnlPercent) },
              ].map((s, i) => (
                <motion.div key={s.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                  className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-3 card-glow">
                  <div className="text-xs text-[#94A3B8] mb-1">{s.label}</div>
                  <div className={cn('text-lg font-bold font-mono-number', s.color)}>{s.value}</div>
                </motion.div>
              ))}
            </div>
          )}
        </motion.div>
      </section>

      <div className="px-4 md:px-6 lg:px-8 py-6 max-w-[1200px] mx-auto space-y-6">
        {/* 持仓明细 */}
        <motion.div initial={fadeUp.initial} animate={fadeUp.animate} className="bg-[#111D32] rounded-xl border border-[#1E3A5F] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#1E3A5F] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F1F5F9]">持仓明细</h2>
            <span className="text-xs text-[#94A3B8]">{positions.length} 只股票</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead>
                <tr className="bg-[#1A2A45]">
                  {['股票', '持仓', '成本价', '现价', '市值', '盈亏额', '盈亏%', '操作'].map((h, i) => (
                    <th key={h} className={cn('px-3 py-2.5 text-xs font-medium text-[#94A3B8]', i >= 1 && i <= 6 ? 'text-right' : i === 7 ? 'text-center' : 'text-left')}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {positions.map((pos) => (
                  <PositionRow
                    key={pos.symbol}
                    symbol={pos.symbol}
                    name={pos.name}
                    shares={pos.shares}
                    avgCost={pos.avgCost}
                    rtPrice={quotes[pos.symbol]?.price || 0}
                    onAdd={() => setAddModal({ open: true, symbol: pos.symbol, name: pos.name, avgCost: pos.avgCost })}
                    onSell={() => setSellModal({ open: true, symbol: pos.symbol, name: pos.name, shares: pos.shares, avgCost: pos.avgCost })}
                    onAI={() => setAiModal({ open: true, symbol: pos.symbol, name: pos.name })}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>

        {/* 交易历史 */}
        <motion.div initial={fadeUp.initial} animate={fadeUp.animate} className="bg-[#111D32] rounded-xl border border-[#1E3A5F] overflow-hidden">
          <button onClick={() => setShowHistory(!showHistory)} className="w-full px-4 py-3 flex items-center justify-between border-b border-[#1E3A5F]">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#94A3B8]" />
              <h2 className="text-sm font-semibold text-[#F1F5F9]">交易历史</h2>
              <span className="text-xs text-[#94A3B8]">({trades.length} 笔)</span>
            </div>
            <span className="text-[#94A3B8]">{showHistory ? '▲' : '▼'}</span>
          </button>

          <AnimatePresence>
            {showHistory && (
              <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                {/* 筛选 */}
                <div className="flex items-center gap-2 px-4 py-2 border-b border-[#1E3A5F]/50">
                  {([
                    { key: 'all' as const, label: '全部' },
                    { key: 'buy' as const, label: '买入' },
                    { key: 'sell' as const, label: '卖出' },
                    { key: 'add' as const, label: '补仓' },
                  ]).map((f) => (
                    <button key={f.key} onClick={() => setHistoryFilter(f.key)}
                      className={cn('px-2.5 py-1 rounded text-xs transition-colors',
                        historyFilter === f.key ? 'bg-[#3B82F6] text-white' : 'text-[#94A3B8] hover:text-[#F1F5F9]')}>
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* 列表 */}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px]">
                    <thead>
                      <tr className="bg-[#1A2A45]">
                        {['时间', '股票', '操作', '价格', '数量', '金额', '盈亏'].map((h, i) => (
                          <th key={h} className={cn('px-3 py-2 text-xs font-medium text-[#94A3B8]', i >= 3 ? 'text-right' : 'text-left')}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTrades.length === 0 ? (
                        <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-[#94A3B8]">暂无交易记录</td></tr>
                      ) : filteredTrades.map((t) => (
                        <tr key={t.id} className="border-b border-[#1E3A5F]/50 hover:bg-[#1A2A45] transition-colors">
                          <td className="px-3 py-2 text-xs text-[#94A3B8]">{t.timestamp ? new Date(t.timestamp).toLocaleDateString() : ''} {t.timestamp ? new Date(t.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</td>
                          <td className="px-3 py-2">
                            <span className="text-sm text-[#F1F5F9]">{t.name}</span>
                            <span className="text-xs text-[#475569] ml-1">{t.symbol}</span>
                          </td>
                          <td className="px-3 py-2">
                            <span className={cn('inline-block px-2 py-0.5 rounded text-xs font-medium',
                              t.action === 'buy' ? 'text-[#EF4444] bg-[#EF4444]/15' :
                              t.action === 'sell' ? 'text-[#10B981] bg-[#10B981]/15' :
                              'text-[#F59E0B] bg-[#F59E0B]/15')}>
                              {t.action === 'buy' ? '买入' : t.action === 'sell' ? '卖出' : '补仓'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-mono-number text-sm text-[#F1F5F9]">{formatPrice(t.price)}</td>
                          <td className="px-3 py-2 text-right font-mono-number text-sm text-[#F1F5F9]">{t.shares}</td>
                          <td className="px-3 py-2 text-right font-mono-number text-sm text-[#94A3B8]">{formatPriceNoSymbol(t.amount)}</td>
                          <td className={cn('px-3 py-2 text-right font-mono-number text-sm', t.pnl != null ? pnlColor(t.pnl) : 'text-[#475569]')}>
                            {t.pnl != null ? `${t.pnl >= 0 ? '+' : ''}${formatPriceNoSymbol(Math.abs(t.pnl))}` : '--'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      {/* 弹窗 */}
      <BuyNewStockModal open={buyNewOpen} onClose={() => setBuyNewOpen(false)} userId={userId} />
      {addModal && <AddPositionModal symbol={addModal.symbol} name={addModal.name} avgCost={addModal.avgCost} isOpen={addModal.open} onClose={() => setAddModal(null)} userId={userId} />}
      {sellModal && <SellModal symbol={sellModal.symbol} name={sellModal.name} shares={sellModal.shares} avgCost={sellModal.avgCost} isOpen={sellModal.open} onClose={() => setSellModal(null)} userId={userId} />}
      {aiModal && <AIAnalysisModal symbol={aiModal.symbol} name={aiModal.name} isOpen={aiModal.open} onClose={() => setAiModal(null)} />}
    </div>
  );
}
