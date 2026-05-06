import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useAuth } from "@/hooks/useAuth";
import { useNavigate } from '@/lib/router';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Grid3X3, List, Plus, ChevronDown, MoreHorizontal,
  Eye, Trash2, TrendingUp, TrendingDown, Loader2,
  CheckCircle2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  formatPriceNoSymbol, formatPercent, formatChange, formatVolume,
} from '@/lib/formatters';
import { useAppStore } from '@/store/useAppStore';
import { useRealtimeQuotes } from '@/hooks/useRealtimeQuotes';
import { searchStockUniversal } from '@/data/stockSearchData';
import { fetchBatchSparklineData } from '@/services/stockApi';
import type { RealtimeQuote } from '@/services/stockApi';

/* ═══════════════════════════════════════════════════════
   自选股页面 — 使用真实持久化数据 + 联网搜索
   ═══════════════════════════════════════════════════════ */

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.35 } },
};

/* ─── Sparkline (mini chart) — 走势示意，非真实K线数据 ─── */
function MiniSparkline({ data, color }: { data: number[]; color: string }) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * 60;
    const y = 20 - ((v - min) / range) * 18;
    return `${x},${y}`;
  }).join(' ');
  return (
    <svg width="60" height="22" className="overflow-visible">
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ═══ 股票卡片 ═══ */
function StockCard({
  symbol, name, quote, sparkline, onView, onDelete,
}: {
  symbol: string;
  name: string;
  quote: RealtimeQuote | undefined;
  sparkline: number[];
  onView: () => void;
  onDelete: () => void;
}) {
  const price = quote?.price ?? 0;
  const change = quote?.change ?? 0;
  const changePct = quote?.changePercent ?? 0;
  const isUp = change >= 0;
  // 若真实K线未加载，用当前价生成平直线占位
  const sparkData = sparkline.length > 1 ? sparkline : Array.from({ length: 10 }, () => price || 1);

  return (
    <motion.div
      layout
      variants={fadeUp}
      className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 card-glow hover:border-[#3B82F6]/40 transition-all cursor-pointer group"
      onClick={onView}
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <h3 className="text-sm font-semibold text-[#F1F5F9] truncate">{name}</h3>
          <p className="text-xs text-[#475569] font-mono">{symbol}</p>
        </div>
        <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
          <button onClick={(e) => { e.stopPropagation(); onView(); }} className="p-1 rounded hover:bg-[#1A2A45] text-[#94A3B8]"><Eye className="w-3.5 h-3.5" /></button>
          <button onClick={(e) => { e.stopPropagation(); onDelete(); }} className="p-1 rounded hover:bg-[#10B981]/20 text-[#94A3B8] hover:text-[#10B981]"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      </div>
      <div className="flex items-end justify-between mb-2">
        <div>
          <p className="text-xl font-bold font-mono-number text-[#F1F5F9]">{price > 0 ? formatPriceNoSymbol(price) : '--'}</p>
          <div className={cn('flex items-center gap-1 text-xs font-mono-number mt-0.5', isUp ? 'text-[#EF4444]' : 'text-[#10B981]')}>
            {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            {price > 0 ? formatChange(change) : '--'}
            <span>({price > 0 ? formatPercent(changePct) : '--'})</span>
          </div>
        </div>
        <MiniSparkline data={sparkData} color={isUp ? '#EF4444' : '#10B981'} />
      </div>
      <div className="flex items-center justify-between text-[10px] text-[#475569]">
        <span>量 {quote?.volume ? formatVolume(quote.volume) : '--'}</span>
        <span>换 {quote?.turnoverRate ? formatPercent(quote.turnoverRate) : '--'}</span>
      </div>
    </motion.div>
  );
}

/* ═══ 添加股票弹窗 — 专业搜索建议（代码/名称/首字母/全拼） ═══ */
function AddStockModal({ open, onClose, userId }: { open: boolean; onClose: () => void; userId: string }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Array<{ symbol: string; name: string; code: string; initials: string }>>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const addToWatchlist = useAppStore((s) => s.addToWatchlist);
  const watchlist = useAppStore((s) => s.watchlist);
  const existing = useMemo(() => new Set(watchlist.map((w) => w.symbol)), [watchlist]);

  /* ─── 混合搜索（本地热股567 + 全量JSON 5510 + 联网兜底） ─── */
  const doSearch = useCallback(async (q: string) => {
    if (!q.trim()) { setResults([]); setIsSearching(false); return; }
    setIsSearching(true);
    // 使用综合搜索：先本地热股 → 全量JSON → 联网兜底
    const searchResults = await searchStockUniversal(q.trim());
    setResults(searchResults.map((s) => ({
      symbol: s.symbol,
      name: s.name,
      code: s.code,
      initials: s.initials,
    })));
    setIsSearching(false);
  }, []);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!query.trim()) { setResults([]); setSelectedIndex(-1); return; }
    timerRef.current = setTimeout(() => doSearch(query), 150); // 150ms debounce
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [query, doSearch]);

  useEffect(() => { if (open) { setQuery(''); setResults([]); setJustAdded(null); setSelectedIndex(-1); } }, [open]);

  const handleAdd = (symbol: string, name: string) => {
    if (existing.has(symbol)) return;
    addToWatchlist(userId, { symbol, name });
    setJustAdded(symbol);
    setTimeout(() => setJustAdded((p) => (p === symbol ? null : p)), 1500);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((p) => Math.min(p + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((p) => Math.max(p - 1, -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && results[selectedIndex]) {
        const s = results[selectedIndex];
        handleAdd(s.symbol, s.name);
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  /* ─── 热门推荐 ─── */
  const hotStocks = [
    { symbol: '600519.SH', name: '贵州茅台', initials: 'gzmt' },
    { symbol: '300750.SZ', name: '宁德时代', initials: 'ndsd' },
    { symbol: '002594.SZ', name: '比亚迪', initials: 'byd' },
    { symbol: '688981.SH', name: '中芯国际', initials: 'zxgj' },
    { symbol: '000333.SZ', name: '美的集团', initials: 'mdjt' },
    { symbol: '601318.SH', name: '中国平安', initials: 'zgpa' },
    { symbol: '600036.SH', name: '招商银行', initials: 'zsyh' },
    { symbol: '600900.SH', name: '长江电力', initials: 'cjdl' },
  ];

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="bg-[#111D32] border-[#1E3A5F] text-[#F1F5F9] max-w-lg p-0 overflow-hidden">
        {/* 搜索头部 */}
        <div className="p-4 pb-2">
          <DialogHeader className="mb-3">
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <Search className="w-5 h-5 text-[#3B82F6]" />
              添加自选股
            </DialogTitle>
          </DialogHeader>

          {/* 搜索输入框 */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />
            <Input
              ref={inputRef}
              placeholder="输入代码/名称/首字母，如 gzmt、茅台、600519"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setSelectedIndex(-1); }}
              onKeyDown={handleKeyDown}
              className="pl-10 pr-10 bg-[#0A1628] border-[#1E3A5F] text-[#F1F5F9] placeholder:text-[#475569] h-11 text-sm focus:border-[#3B82F6] focus:ring-1 focus:ring-[#3B82F6]/30"
              autoFocus
            />
            {isSearching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#3B82F6] animate-spin" />}
            {query && (
              <button onClick={() => { setQuery(''); setResults([]); inputRef.current?.focus(); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#94A3B8]">
                <span className="text-xs">ESC</span>
              </button>
            )}
          </div>

          {/* 搜索提示 */}
          {query.trim() && (
            <div className="flex items-center gap-1.5 text-[11px] text-[#475569] mt-1.5">
              <span className="px-1 py-0.5 rounded bg-[#1A2A45] text-[#94A3B8]">567只股票</span>
              <span>支持代码、名称、拼音首字母搜索</span>
            </div>
          )}
        </div>

        {/* 搜索结果区域 */}
        <div className="max-h-[360px] overflow-y-auto px-4 pb-2">
          {/* 热门推荐（无输入时显示） */}
          {!query.trim() && (
            <div className="mb-3">
              <p className="text-[11px] text-[#475569] uppercase tracking-wider mb-2 font-medium">热门推荐</p>
              <div className="grid grid-cols-2 gap-1.5">
                {hotStocks.map((s) => {
                  const isAdded = existing.has(s.symbol);
                  const wasAdded = justAdded === s.symbol;
                  return (
                    <button key={s.symbol}
                      onClick={() => !isAdded && handleAdd(s.symbol, s.name)}
                      disabled={isAdded}
                      className={cn('flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left transition-all',
                        wasAdded ? 'bg-[#10B981]/10 border-[#10B981]/40' :
                        isAdded ? 'opacity-40 border-[#1E3A5F]/50 cursor-not-allowed' :
                        'bg-[#0A1628] border-[#1E3A5F] hover:border-[#3B82F6]/50 hover:bg-[#1A2A45]')}>
                      <div className="w-8 h-8 rounded-lg bg-[#1A2A45] flex items-center justify-center text-xs font-bold text-[#3B82F6] shrink-0">{s.name.charAt(0)}</div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F1F5F9] truncate">{s.name}</div>
                        <div className="flex items-center gap-1.5 text-[10px]">
                          <span className="text-[#475569] font-mono">{s.symbol.split('.')[0]}</span>
                          <span className="text-[#94A3B8]">{s.initials}</span>
                        </div>
                      </div>
                      {wasAdded && <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 ml-auto" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 搜索结果 */}
          <AnimatePresence>
            {results.map((s, idx) => {
              const isAdded = existing.has(s.symbol);
              const wasAdded = justAdded === s.symbol;
              const isSelected = idx === selectedIndex;
              return (
                <motion.div
                  key={s.symbol}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.02 }}
                  onClick={() => !isAdded && handleAdd(s.symbol, s.name)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={cn('flex items-center gap-3 px-3 py-2.5 rounded-lg border cursor-pointer transition-all mb-1',
                    wasAdded ? 'bg-[#10B981]/10 border-[#10B981]/40' :
                    isAdded ? 'opacity-40 border-transparent cursor-not-allowed' :
                    isSelected ? 'bg-[#1A2A45] border-[#3B82F6]/60' :
                    'bg-[#0A1628]/50 border-transparent hover:bg-[#0D1525] hover:border-[#1E3A5F]')}>
                  <div className="w-9 h-9 rounded-lg bg-[#1A2A45] flex items-center justify-center text-sm font-bold text-[#3B82F6] shrink-0">{s.name.charAt(0)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[#F1F5F9]">{s.name}</span>
                      <span className="text-[10px] text-[#475569] font-mono bg-[#1A2A45] px-1 py-0.5 rounded">{s.code}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[10px] text-[#475569]">{s.symbol}</span>
                      <span className="text-[10px] text-[#94A3B8]">首字母: {s.initials}</span>
                    </div>
                  </div>
                  {wasAdded ? (
                    <span className="flex items-center gap-1 text-[10px] text-[#10B981] shrink-0"><CheckCircle2 className="w-3.5 h-3.5" />已添加</span>
                  ) : isAdded ? (
                    <span className="text-[10px] text-[#475569] shrink-0">已添加</span>
                  ) : (
                    <Button size="sm" className="h-7 px-3 bg-[#3B82F6] hover:bg-[#3B82F6]/80 text-white text-xs shrink-0">
                      <Plus className="w-3 h-3 mr-0.5" />添加
                    </Button>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>

          {/* 无结果提示 */}
          {query.trim() && !isSearching && results.length === 0 && (
            <div className="text-center py-10">
              <Search className="w-8 h-8 text-[#475569] mx-auto mb-2" />
              <p className="text-[#94A3B8] text-sm">未找到匹配的股票</p>
              <p className="text-[#475569] text-xs mt-1">尝试输入6位股票代码（如 600519）</p>
              <p className="text-[#475569] text-xs mt-0.5">或输入拼音首字母（如 gzmt → 贵州茅台）</p>
            </div>
          )}
        </div>

        {/* 底部 */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-[#1E3A5F] bg-[#0D1525]">
          <span className="text-[11px] text-[#475569]">↑↓ 选择 · Enter 添加 · ESC 关闭</span>
          <Button variant="outline" size="sm" onClick={onClose} className="border-[#1E3A5F] text-[#94A3B8] h-8">完成</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ═══ 删除确认 ═══ */
function DeleteDialog({ open, onClose, onConfirm, name }: { open: boolean; onClose: () => void; onConfirm: () => void; name: string }) {
  return (
    <AlertDialog open={open} onOpenChange={onClose}>
      <AlertDialogContent className="bg-[#111D32] border-[#1E3A5F]">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-[#F1F5F9]">确认删除</AlertDialogTitle>
          <AlertDialogDescription className="text-[#94A3B8]">确定移除 <span className="text-[#F1F5F9]">{name}</span> 吗？</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onClose} className="border-[#1E3A5F] text-[#94A3B8]">取消</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-[#10B981] text-white">确认删除</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ═══ 主页面 ═══ */
export default function Watchlist() {
  const navigate = useNavigate();
  const { user } = useAuth()
  const userId = user?.id || ""
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<'name' | 'price' | 'change'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState<{ open: boolean; symbol: string; name: string } | null>(null);

  /* ─── 持久化数据 ─── */
  const watchlist = useAppStore((s) => s.watchlist);
  const removeFromWatchlist = useAppStore((s) => s.removeFromWatchlist);
  const isInWatchlist = useAppStore((s) => s.isInWatchlist);

  /* ─── 实时行情 ─── */
  const symbols = useMemo(() => watchlist.map((w) => w.symbol), [watchlist]);
  const { quotes, isLoading: quotesLoading } = useRealtimeQuotes(symbols, 30000);

  /* ─── 真实K线Sparkline数据 ─── */
  const [sparklines, setSparklines] = useState<Record<string, number[]>>({});
  const [spLoading, setSpLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (symbols.length === 0) return;
      setSpLoading(true);
      const data = await fetchBatchSparklineData(symbols, 10);
      if (!cancelled) {
        setSparklines(data);
        setSpLoading(false);
      }
    }
    load();
    return () => { cancelled = true };
  }, [symbols.join(',')]);

  /* ─── 过滤排序 ─── */
  const filtered = useMemo(() => {
    let list = watchlist.map((w) => ({
      ...w,
      quote: quotes[w.symbol],
      price: quotes[w.symbol]?.price ?? 0,
      changePercent: quotes[w.symbol]?.changePercent ?? 0,
    }));
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((s) => s.name.toLowerCase().includes(q) || s.symbol.toLowerCase().includes(q));
    }
    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortField === 'price') cmp = a.price - b.price;
      else if (sortField === 'change') cmp = a.changePercent - b.changePercent;
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [watchlist, quotes, searchQuery, sortField, sortDir]);

  const handleDelete = useCallback(() => {
    if (deleteDialog && userId) {
      removeFromWatchlist(userId, deleteDialog.symbol);
      setDeleteDialog(null);
    }
  }, [deleteDialog, removeFromWatchlist, userId]);

  const isEmpty = watchlist.length === 0;

  return (
    <div className="min-h-[100dvh] bg-[#0A1628]">
      <section className="hero-gradient border-b border-[#1E3A5F] px-4 md:px-6 lg:px-8 pt-6 pb-6">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-2xl md:text-3xl font-bold text-[#F1F5F9] mb-1">自选股</h1>
          <p className="text-sm text-[#94A3B8]">{watchlist.length} 只股票 · 数据保存至本地</p>
        </motion.div>
      </section>

      <div className="px-4 md:px-6 lg:px-8 py-6 max-w-[1440px] mx-auto">
        {/* Controls */}
        <div className="flex flex-wrap items-center gap-3 mb-5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />
            <Input placeholder="搜索自选股..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 bg-[#111D32] border-[#1E3A5F] text-[#F1F5F9] h-10" />
          </div>
          <div className="flex items-center gap-1 bg-[#111D32] rounded-lg p-0.5 border border-[#1E3A5F]">
            <button onClick={() => setViewMode('grid')} className={cn('p-2 rounded-md transition-colors', viewMode === 'grid' ? 'bg-[#1A2A45] text-[#F1F5F9]' : 'text-[#94A3B8]')}><Grid3X3 className="w-4 h-4" /></button>
            <button onClick={() => setViewMode('list')} className={cn('p-2 rounded-md transition-colors', viewMode === 'list' ? 'bg-[#1A2A45] text-[#F1F5F9]' : 'text-[#94A3B8]')}><List className="w-4 h-4" /></button>
          </div>
          <Button onClick={() => setAddModalOpen(true)} className="bg-[#3B82F6] hover:bg-[#3B82F6]/90 text-white h-10">
            <Plus className="w-4 h-4 mr-1.5" />添加股票
          </Button>
        </div>

        {quotesLoading && symbols.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-[#94A3B8] mb-3">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />实时行情加载中...
          </div>
        )}

        {/* Empty State */}
        {isEmpty && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-16">
            <img src="/empty-state.png" alt="" className="w-32 h-32 mx-auto mb-4 opacity-60" />
            <p className="text-lg text-[#94A3B8] mb-2">暂无自选股</p>
            <p className="text-sm text-[#475569] mb-6">添加股票开始跟踪实时行情</p>
            <Button onClick={() => setAddModalOpen(true)} className="bg-[#3B82F6] text-white">
              <Plus className="w-4 h-4 mr-1.5" />添加第一只股票
            </Button>
          </motion.div>
        )}

        {/* Grid View */}
        {!isEmpty && viewMode === 'grid' && (
          <motion.div layout className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            <AnimatePresence>
              {filtered.map((stock) => (
                <StockCard key={stock.symbol} symbol={stock.symbol} name={stock.name} quote={stock.quote}
                  sparkline={sparklines[stock.symbol] || []}
                  onView={() => navigate(`/stock/${encodeURIComponent(stock.symbol)}`)}
                  onDelete={() => setDeleteDialog({ open: true, symbol: stock.symbol, name: stock.name })} />
              ))}
            </AnimatePresence>
          </motion.div>
        )}

        {/* List View — 横向滚动表格 */}
        {!isEmpty && viewMode === 'list' && (
          <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
            {/* 表头 */}
            <div className="min-w-[480px] grid grid-cols-[160px_80px_72px_72px_72px_80px] gap-2 px-3 py-2 text-[11px] text-[#94A3B8] border-b border-[#1E3A5F]">
              <span className="pl-1">股票</span>
              <span className="text-right cursor-pointer hover:text-[#F1F5F9]" onClick={() => { setSortField('price'); setSortDir((d) => (sortField === 'price' ? (d === 'asc' ? 'desc' : 'asc') : 'desc')); }}>最新价</span>
              <span className="text-right cursor-pointer hover:text-[#F1F5F9]" onClick={() => { setSortField('change'); setSortDir((d) => (sortField === 'change' ? (d === 'asc' ? 'desc' : 'asc') : 'desc')); }}>涨跌幅</span>
              <span className="text-right">涨跌额</span>
              <span className="text-right">成交量</span>
              <span className="text-center">操作</span>
            </div>

            {/* 数据行 */}
            {filtered.map((stock) => (
              <div
                key={stock.symbol}
                className="min-w-[480px] grid grid-cols-[160px_80px_72px_72px_72px_80px] gap-2 px-3 py-2.5 border-b border-[#1E3A5F]/50 hover:bg-[#1A2A45] transition-colors items-center"
              >
                {/* 股票名+代码 */}
                <div className="pl-1 min-w-0">
                  <p className="text-[13px] font-medium text-[#F1F5F9] truncate">{stock.name}</p>
                  <p className="text-[10px] text-[#475569] font-mono leading-tight">{stock.symbol}</p>
                </div>

                {/* 最新价 */}
                <p className="text-right text-[13px] font-mono-number text-[#F1F5F9] truncate">
                  {stock.price > 0 ? formatPriceNoSymbol(stock.price) : '--'}
                </p>

                {/* 涨跌幅 */}
                <p className={cn('text-right text-[13px] font-mono-number truncate', stock.changePercent >= 0 ? 'text-[#EF4444]' : 'text-[#10B981]')}>
                  {stock.price > 0 ? formatPercent(stock.changePercent) : '--'}
                </p>

                {/* 涨跌额 */}
                <p className={cn('text-right text-[12px] font-mono-number truncate', stock.changePercent >= 0 ? 'text-[#EF4444]' : 'text-[#10B981]')}>
                  {stock.price > 0 && stock.quote ? formatPriceNoSymbol(stock.price * stock.changePercent / 100) : '--'}
                </p>

                {/* 成交量 */}
                <p className="text-right text-[11px] text-[#94A3B8] font-mono-number truncate">
                  {stock.quote?.volume ? formatVolume(stock.quote.volume) : '--'}
                </p>

                {/* 操作 */}
                <div className="flex justify-center gap-0.5">
                  <button
                    onClick={() => navigate(`/stock/${encodeURIComponent(stock.symbol)}`)}
                    className="p-1.5 rounded hover:bg-[#1A2A45] text-[#94A3B8]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setDeleteDialog({ open: true, symbol: stock.symbol, name: stock.name })}
                    className="p-1.5 rounded hover:bg-[#10B981]/20 text-[#94A3B8] hover:text-[#10B981]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AddStockModal open={addModalOpen} onClose={() => setAddModalOpen(false)} userId={userId} />
      {deleteDialog && <DeleteDialog open={deleteDialog.open} onClose={() => setDeleteDialog(null)} onConfirm={handleDelete} name={deleteDialog.name} />}
    </div>
  );
}

/* ─── shadcn/ui imports ─── */
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
