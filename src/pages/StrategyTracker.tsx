/**
 * StrategyTracker — AI策略跟踪验证
 *
 * 核心逻辑：验证AI策略的"预言"是否被实际走势验证
 * - 发起跟踪：对自选股运行AI分析，记录分析结论和当前价格
 * - 5个交易日后：获取实际价格，判定每条策略是否命中
 * - 历史统计：按策略维度统计命中率
 */
import { useState, useCallback, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, BarChart3, BrainCircuit, Crosshair, Loader2,
  Play, Target, Award, CheckCircle2, XCircle,
  TrendingUp, Minus, Trash2, Eye, X,
  Timer, ChevronDown, ChevronUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useAppStore } from "@/store/useAppStore";
import { analyzeMultiStrategy } from "@/pages/Signals";
import {
  createStrategyTracking,
  getStrategyTrackings,
  updateStrategyTracking,
  deleteStrategyTracking,
} from "@/lib/db";
import type { StrategyTrackingRecord } from "@/lib/db-types";
import {
  addTradingDays,
  checkHit,
  verdictExpectation,
  countTradingDays,
} from "@/lib/strategyTracking";

/* ─── 策略配置 ─── */
const STRATEGY_CONFIG = [
  { name: "波段分析", key: "波段分析", icon: BarChart3, color: "#3B82F6" },
  { name: "Gemini策略", key: "Gemini策略", icon: BrainCircuit, color: "#8B5CF6" },
  { name: "Claude策略", key: "Claude策略", icon: Crosshair, color: "#10B981" },
];

/* ─── 命中图标 ─── */
function HitIcon({ hit }: { hit: boolean }) {
  return hit
    ? <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
    : <XCircle className="w-4 h-4 text-[#EF4444]" />;
}

/* ─── 主页面 ─── */
export default function StrategyTracker() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.id || "";
  const watchlist = useAppStore((s) => s.watchlist);

  const [trackings, setTrackings] = useState<StrategyTrackingRecord[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [selectedStocks, setSelectedStocks] = useState<Set<string>>(new Set());
  const [showNewTracker, setShowNewTracker] = useState(false);
  const [detailRecord, setDetailRecord] = useState<StrategyTrackingRecord | null>(null);
  const [expandedSections, setExpandedSections] = useState({
    pending: true,
    matured: true,
    verified: true,
  });

  /* ─── 从云端同步后加载（仅页面初次打开时调用） ─── */
  const loadTrackings = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      try {
        const { downloadUserData, unbundleUserData } = await import("@/lib/db");
        const cloudBundle = await downloadUserData(userId);
        if (cloudBundle) {
          await unbundleUserData(userId, cloudBundle);
        }
      } catch (e) {
        console.warn("[Tracker] cloud sync failed:", e);
      }
      const all = await getStrategyTrackings(userId);
      setTrackings(all);
    } catch (e) {
      console.error("[Tracker] load failed:", e);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  /* ─── 本地刷新（本地写操作后调用，不下载云端，避免覆盖未同步的数据） ─── */
  const refreshFromLocal = useCallback(async () => {
    if (!userId) return;
    const all = await getStrategyTrackings(userId);
    setTrackings(all);
  }, [userId]);

  /* ─── 页面加载：云同步 + 自动检查到期 ─── */
  useEffect(() => {
    if (!userId) return;
    (async () => {
      await loadTrackings();
      // 自动检查并处理已到期的跟踪记录，无需用户手动触发
      try {
        const { checkMaturedTrackings } = await import("@/lib/strategyTracking");
        const count = await checkMaturedTrackings(userId);
        if (count > 0) {
          const all = await getStrategyTrackings(userId);
          setTrackings(all);
        }
      } catch (e) {
        console.warn("[Tracker] auto-mature check failed:", e);
      }
    })();
  }, [userId, loadTrackings]);

  /* ─── 按状态分组 ─── */
  const { pendingList, maturedList, verifiedList } = useMemo(() => {
    const pending = trackings.filter((t) => t.status === "pending");
    const matured = trackings.filter((t) => t.status === "matured");
    const verified = trackings.filter((t) => t.status === "verified");
    return { pendingList: pending, maturedList: matured, verifiedList: verified };
  }, [trackings]);

  /* ─── 策略命中率统计（只统计已归档的 verified 记录） ─── */
  const strategyStats = useMemo(() => {
    const stats = STRATEGY_CONFIG.map((s) => {
      const name = s.name;
      let total = 0;
      let hits = 0;
      for (const record of verifiedList) {
        if (record.results && record.results[name]) {
          total++;
          if (record.results[name].hit) hits++;
        }
      }
      return {
        name,
        color: s.color,
        total,
        hits,
        rate: total > 0 ? Math.round((hits / total) * 100) : 0,
      };
    });
    return stats;
  }, [verifiedList]);

  /* ─── 发起新跟踪 ─── */
  const handleStartTracking = useCallback(async () => {
    if (selectedStocks.size === 0 || !userId || isRunning) return;

    // 已有进行中（pending/matured）的股票跳过，避免重复计入统计
    const activeSymbols = new Set(
      trackings.filter((t) => t.status === "pending" || t.status === "matured").map((t) => t.symbol)
    );
    const stocksToTrack = watchlist.filter(
      (w) => selectedStocks.has(w.symbol) && !activeSymbols.has(w.symbol)
    );
    if (stocksToTrack.length === 0) return;

    setIsRunning(true);
    setProgress({ current: 0, total: stocksToTrack.length });

    const today = new Date().toISOString().slice(0, 10);
    const targetDate = addTradingDays(today, 5);

    try {
      for (let i = 0; i < stocksToTrack.length; i++) {
        const stock = stocksToTrack[i];
        setProgress({ current: i + 1, total: stocksToTrack.length });

        try {
          const result = await analyzeMultiStrategy(stock.symbol, stock.name, true, 0);
          if (!result || !result.strategies || result.strategies.length === 0) continue;

          await createStrategyTracking(userId, {
            userId,
            symbol: stock.symbol,
            name: stock.name,
            analysisDate: today,
            analysisPrice: typeof result.price === "number" ? result.price : Number(result.price) || 0,
            targetDate,
            strategies: result.strategies.map((s) => ({
              name: s.name || "未知策略",
              verdict: s.verdict || "持有",
              confidence: typeof s.confidence === "number" ? s.confidence : 0,
            })),
            status: "pending",
          });
        } catch (e) {
          console.error(`[Tracker] ${stock.symbol} failed:`, e);
        }
      }

      // 直接读本地，不下载云端（scheduleSync 会在 3s 后上传）
      await refreshFromLocal();
      setShowNewTracker(false);
      setSelectedStocks(new Set());
    } catch (e) {
      console.error("[Tracker] start tracking failed:", e);
    } finally {
      setIsRunning(false);
    }
  }, [selectedStocks, userId, isRunning, watchlist, trackings, refreshFromLocal]);

  /* ─── 手动刷新到期（写操作后只读本地，避免云端竞态） ─── */
  const handleRefreshMatured = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const { checkMaturedTrackings } = await import("@/lib/strategyTracking");
      const count = await checkMaturedTrackings(userId);
      console.log(`[Tracker] matured ${count} records`);
      // 直接读本地，不下载云端（scheduleSync 会在 3s 后上传）
      await refreshFromLocal();
    } catch (e) {
      console.error("[Tracker] refresh failed:", e);
    } finally {
      setLoading(false);
    }
  }, [userId, refreshFromLocal]);

  /* ─── 确认验证归档（写操作后只读本地，避免云端覆盖未同步数据） ─── */
  const handleVerify = useCallback(async (record: StrategyTrackingRecord) => {
    if (!userId || !record.id) return;
    await updateStrategyTracking(userId, record.id, {
      status: "verified",
      verifiedAt: new Date().toISOString(),
    });
    // 不调 loadTrackings（会下载旧的云端数据覆盖本地），直接读本地
    await refreshFromLocal();
    setDetailRecord(null);
  }, [userId, refreshFromLocal]);

  /* ─── 取消跟踪 ─── */
  const handleCancel = useCallback(async (record: StrategyTrackingRecord) => {
    if (!userId || !record.id) return;
    await deleteStrategyTracking(userId, record.id);
    await refreshFromLocal();
  }, [userId, refreshFromLocal]);

  /* ─── 切换展开 ─── */
  const toggleSection = (key: keyof typeof expandedSections) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  /* ─── 距到期天数 ─── */
  const getDaysRemaining = (record: StrategyTrackingRecord): number => {
    const today = new Date().toISOString().slice(0, 10);
    if (record.targetDate <= today) return 0;
    return countTradingDays(today, record.targetDate);
  };

  return (
    <div className="min-h-screen bg-[#0A1628]">
      {/* Header */}
      <div className="bg-[#111D32] border-b border-[#1E3A5F]">
        <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <button onClick={() => navigate(-1)} className="p-1.5 rounded-lg hover:bg-[#1E3A5F] transition-colors">
                <ArrowLeft className="w-5 h-5 text-[#94A3B8]" />
              </button>
              <div>
                <h1 className="text-base md:text-lg font-semibold text-[#F1F5F9]">AI策略跟踪验证</h1>
                <p className="text-[10px] text-[#475569] hidden sm:block">验证策略预言是否被实际走势验证</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleRefreshMatured}
                disabled={loading}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] sm:text-xs font-medium bg-[#1E3A5F] text-[#94A3B8] hover:bg-[#2A4A6F] transition-colors disabled:opacity-50"
              >
                <Timer className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">刷新到期</span>
                <span className="sm:hidden">刷新</span>
              </button>
              <button
                onClick={() => setShowNewTracker(true)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] sm:text-xs font-medium bg-[#3B82F6] text-white hover:bg-[#60A5FA] transition-colors"
              >
                <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">发起跟踪</span>
                <span className="sm:hidden">跟踪</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-6 space-y-6">
        {/* ─── 策略准确率总览 ─── */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {strategyStats.map((s) => (
            <div key={s.name} className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${s.color}15` }}>
                  {s.name === "波段分析" && <BarChart3 className="w-4 h-4" style={{ color: s.color }} />}
                  {s.name === "Gemini策略" && <BrainCircuit className="w-4 h-4" style={{ color: s.color }} />}
                  {s.name === "Claude策略" && <Crosshair className="w-4 h-4" style={{ color: s.color }} />}
                </div>
                <span className="text-sm font-medium text-[#F1F5F9]">{s.name}</span>
              </div>
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-2xl font-bold" style={{ color: s.color }}>
                    {s.total > 0 ? `${s.rate}%` : "-"}
                  </p>
                  <p className="text-[10px] text-[#475569] mt-0.5">
                    {s.total > 0 ? `命中 ${s.hits}/${s.total} 次` : "暂无验证数据"}
                  </p>
                </div>
                {s.total > 0 && (
                  <div className="w-16 h-1.5 bg-[#0A1628] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${s.rate}%`, backgroundColor: s.color }}
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* ─── 发起新跟踪面板 ─── */}
        <AnimatePresence>
          {showNewTracker && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="bg-[#111D32] rounded-xl border border-[#3B82F6]/30 p-4 md:p-5">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-[#3B82F6]" />
                    <h2 className="text-sm font-semibold text-[#F1F5F9]">选择要跟踪的自选股</h2>
                  </div>
                  <button onClick={() => { setShowNewTracker(false); setSelectedStocks(new Set()); }}>
                    <X className="w-4 h-4 text-[#475569] hover:text-[#94A3B8]" />
                  </button>
                </div>

                {watchlist.length === 0 ? (
                  <p className="text-xs text-[#F59E0B]">请先添加自选股</p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 mb-4">
                      {watchlist.map((w) => {
                        const selected = selectedStocks.has(w.symbol);
                        const isActive = trackings.some(
                          (t) => t.symbol === w.symbol && (t.status === "pending" || t.status === "matured")
                        );
                        return (
                          <button
                            key={w.symbol}
                            disabled={isActive}
                            onClick={() => {
                              if (isActive) return;
                              const next = new Set(selectedStocks);
                              if (selected) next.delete(w.symbol);
                              else next.add(w.symbol);
                              setSelectedStocks(next);
                            }}
                            className={cn(
                              "flex items-center gap-2 px-3 py-2 rounded-lg border text-xs transition-all",
                              isActive
                                ? "border-[#1E3A5F] bg-[#0A1628] text-[#475569] opacity-50 cursor-not-allowed"
                                : selected
                                ? "border-[#3B82F6] bg-[#3B82F6]/10 text-[#F1F5F9]"
                                : "border-[#1E3A5F] bg-[#0A1628] text-[#94A3B8] hover:border-[#3B82F6]/30"
                            )}
                          >
                            <div className={cn(
                              "w-3.5 h-3.5 rounded border flex items-center justify-center transition-colors flex-shrink-0",
                              isActive ? "border-[#475569]" : selected ? "bg-[#3B82F6] border-[#3B82F6]" : "border-[#475569]"
                            )}>
                              {selected && !isActive && <CheckCircle2 className="w-3 h-3 text-white" />}
                              {isActive && <Timer className="w-2.5 h-2.5 text-[#475569]" />}
                            </div>
                            <span className="truncate">{w.name}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] text-[#475569]">
                        选中 {selectedStocks.size} 只 · 跟踪周期：5个交易日
                        {trackings.some((t) => t.status === "pending" || t.status === "matured") && (
                          <span className="ml-1 text-[#F59E0B]">· 灰色股票已有进行中的跟踪</span>
                        )}
                      </p>
                      <button
                        onClick={handleStartTracking}
                        disabled={isRunning || selectedStocks.size === 0}
                        className={cn(
                          "flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all",
                          isRunning
                            ? "bg-[#1E3A5F] text-[#94A3B8] opacity-60 cursor-not-allowed"
                            : "bg-[#3B82F6] text-white hover:bg-[#60A5FA]"
                        )}
                      >
                        {isRunning ? (
                          <><Loader2 className="w-3.5 h-3.5 animate-spin" />分析中 {progress.current}/{progress.total}</>
                        ) : (
                          <><Play className="w-3.5 h-3.5" />开始跟踪</>
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── 跟踪中 ─── */}
        {pendingList.length > 0 && (
          <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] overflow-hidden">
            <button
              onClick={() => toggleSection("pending")}
              className="w-full flex items-center justify-between p-4 hover:bg-[#0D1525]/30 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Timer className="w-4 h-4 text-[#F59E0B]" />
                <h2 className="text-sm font-semibold text-[#F1F5F9]">跟踪中</h2>
                <span className="text-xs text-[#475569] ml-1">({pendingList.length}只)</span>
              </div>
              {expandedSections.pending ? <ChevronUp className="w-4 h-4 text-[#475569]" /> : <ChevronDown className="w-4 h-4 text-[#475569]" />}
            </button>
            <AnimatePresence>
              {expandedSections.pending && (
                <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
                  <div className="px-4 pb-4 space-y-2">
                    {pendingList.map((record) => {
                      const daysLeft = getDaysRemaining(record);
                      return (
                        <div key={record.id} className="bg-[#0A1628] rounded-lg p-3 border border-[#1E3A5F]/50">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-[#F1F5F9]">{record.name}</span>
                              <span className="text-[10px] text-[#475569]">{record.symbol}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-[#F59E0B]">
                                <Timer className="w-3 h-3 inline mr-0.5" />
                                {daysLeft > 0 ? `还有${daysLeft}天` : "即将到期"}
                              </span>
                              <button
                                onClick={() => handleCancel(record)}
                                className="p-1 rounded hover:bg-[#EF4444]/10 transition-colors"
                              >
                                <Trash2 className="w-3 h-3 text-[#475569] hover:text-[#EF4444]" />
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {record.strategies.map((s) => (
                              <span key={s.name} className={cn(
                                "text-[10px] px-1.5 py-0.5 rounded border",
                                s.verdict.includes("买入") ? "border-[#EF4444]/20 text-[#EF4444] bg-[#EF4444]/5" :
                                s.verdict.includes("卖出") ? "border-[#10B981]/20 text-[#10B981] bg-[#10B981]/5" :
                                "border-[#94A3B8]/20 text-[#94A3B8] bg-[#94A3B8]/5"
                              )}>
                                {s.name}: {s.verdict} ({s.confidence}%)
                              </span>
                            ))}
                          </div>
                          <p className="text-[10px] text-[#475569] mt-1.5">
                            分析日 {record.analysisDate} · 分析价 ¥{record.analysisPrice.toFixed(2)} · 到期日 {record.targetDate}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* ─── 待验证 ─── */}
        {maturedList.length > 0 && (
          <div className="bg-[#111D32] rounded-xl border border-[#3B82F6]/30 overflow-hidden">
            <button
              onClick={() => toggleSection("matured")}
              className="w-full flex items-center justify-between p-4 hover:bg-[#0D1525]/30 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#3B82F6]" />
                <h2 className="text-sm font-semibold text-[#F1F5F9]">待验证</h2>
                <span className="text-xs text-[#475569] ml-1">({maturedList.length}只)</span>
              </div>
              {expandedSections.matured ? <ChevronUp className="w-4 h-4 text-[#475569]" /> : <ChevronDown className="w-4 h-4 text-[#475569]" />}
            </button>
            <AnimatePresence>
              {expandedSections.matured && (
                <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
                  <div className="px-4 pb-4 space-y-2">
                    {maturedList.map((record) => (
                      <div key={record.id} className="bg-[#0A1628] rounded-lg p-3 border border-[#3B82F6]/20">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-[#F1F5F9]">{record.name}</span>
                            <span className="text-[10px] text-[#475569]">{record.symbol}</span>
                          </div>
                          <button
                            onClick={() => setDetailRecord(record)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-medium bg-[#3B82F6]/15 text-[#3B82F6] hover:bg-[#3B82F6]/25 transition-colors"
                          >
                            <Eye className="w-3 h-3" />查看验证
                          </button>
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <span className="text-[#475569]">
                            分析: <span className="text-[#94A3B8]">¥{record.analysisPrice.toFixed(2)}</span>
                          </span>
                          <TrendingUp className="w-3 h-3 text-[#475569]" />
                          <span className="text-[#475569]">
                            实际: <span className={cn(
                              (record.actualChangePercent || 0) >= 0 ? "text-[#EF4444]" : "text-[#10B981]"
                            )}>
                              ¥{Number(record.actualPrice || 0).toFixed(2)} ({record.actualChangePercent && record.actualChangePercent >= 0 ? "+" : ""}{record.actualChangePercent?.toFixed(2)}%)
                            </span>
                          </span>
                        </div>
                        {/* 各策略命中预览 */}
                        {record.results && (
                          <div className="flex flex-wrap gap-2 mt-2">
                            {Object.entries(record.results).map(([name, result]) => (
                              <span key={name} className="flex items-center gap-1 text-[10px]">
                                <HitIcon hit={result.hit} />
                                <span className="text-[#94A3B8]">{name}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* ─── 验证历史 ─── */}
        {verifiedList.length > 0 && (
          <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] overflow-hidden">
            <button
              onClick={() => toggleSection("verified")}
              className="w-full flex items-center justify-between p-4 hover:bg-[#0D1525]/30 transition-colors"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                <h2 className="text-sm font-semibold text-[#F1F5F9]">验证历史</h2>
                <span className="text-xs text-[#475569] ml-1">({verifiedList.length}条)</span>
              </div>
              {expandedSections.verified ? <ChevronUp className="w-4 h-4 text-[#475569]" /> : <ChevronDown className="w-4 h-4 text-[#475569]" />}
            </button>
            <AnimatePresence>
              {expandedSections.verified && (
                <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-[#0A1628] text-[#475569]">
                          <th className="text-left px-4 py-2">分析日</th>
                          <th className="text-left px-4 py-2">股票</th>
                          <th className="text-left px-4 py-2">策略</th>
                          <th className="text-left px-4 py-2">预言</th>
                          <th className="text-right px-4 py-2">实际</th>
                          <th className="text-center px-4 py-2">结果</th>
                        </tr>
                      </thead>
                      <tbody>
                        {verifiedList.flatMap((record) =>
                          record.strategies.map((s, si) => {
                            const result = record.results?.[s.name];
                            return (
                              <tr key={`${record.id}-${si}`} className="border-t border-[#0D1525] hover:bg-[#0D1525]/50">
                                <td className="px-4 py-2 text-[#475569]">{record.analysisDate}</td>
                                <td className="px-4 py-2 text-[#F1F5F9]">{record.name}</td>
                                <td className="px-4 py-2 text-[#94A3B8]">{s.name}</td>
                                <td className="px-4 py-2">
                                  <span className={cn(
                                    s.verdict.includes("买入") ? "text-[#EF4444]" :
                                    s.verdict.includes("卖出") ? "text-[#10B981]" :
                                    "text-[#94A3B8]"
                                  )}>{s.verdict}</span>
                                </td>
                                <td className="px-4 py-2 text-right font-mono">
                                  <span className={cn(
                                    (record.actualChangePercent || 0) >= 0 ? "text-[#EF4444]" : "text-[#10B981]"
                                  )}>
                                    {record.actualChangePercent && record.actualChangePercent >= 0 ? "+" : ""}
                                    {record.actualChangePercent?.toFixed(2)}%
                                  </span>
                                </td>
                                <td className="px-4 py-2 text-center">
                                  {result ? <HitIcon hit={result.hit} /> : <Minus className="w-4 h-4 text-[#475569] inline" />}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* ─── 空状态 ─── */}
        {trackings.length === 0 && !loading && (
          <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-12 text-center">
            <Target className="w-12 h-12 text-[#475569] mx-auto mb-3" />
            <p className="text-sm text-[#94A3B8] mb-1">暂无跟踪记录</p>
            <p className="text-xs text-[#475569]">点击右上角"发起跟踪"开始对自选股进行策略验证</p>
          </div>
        )}

        {/* ─── 加载中 ─── */}
        {loading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-5 h-5 animate-spin text-[#3B82F6]" />
            <span className="text-xs text-[#94A3B8] ml-2">加载中...</span>
          </div>
        )}
      </div>

      {/* ─── 验证详情弹窗 ─── */}
      <AnimatePresence>
        {detailRecord && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
            onClick={() => setDetailRecord(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[#111D32] rounded-xl border border-[#3B82F6]/40 p-5 w-full max-w-md"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-[#F1F5F9]">
                  验证结果：{detailRecord.name}
                </h3>
                <button onClick={() => setDetailRecord(null)}>
                  <X className="w-4 h-4 text-[#475569] hover:text-[#94A3B8]" />
                </button>
              </div>

              <div className="space-y-3 mb-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#475569]">分析日价格</span>
                  <span className="text-[#F1F5F9] font-mono">¥{detailRecord.analysisPrice.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#475569]">到期日价格</span>
                  <span className="text-[#F1F5F9] font-mono">¥{Number(detailRecord.actualPrice || 0).toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#475569]">实际涨跌幅</span>
                  <span className={cn(
                    "font-mono font-bold",
                    (detailRecord.actualChangePercent || 0) >= 0 ? "text-[#EF4444]" : "text-[#10B981]"
                  )}>
                    {detailRecord.actualChangePercent && detailRecord.actualChangePercent >= 0 ? "+" : ""}
                    {detailRecord.actualChangePercent?.toFixed(2)}%
                  </span>
                </div>
              </div>

              {/* 各策略命中详情 */}
              <div className="bg-[#0A1628] rounded-lg p-3 mb-4">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[#475569]">
                      <th className="text-left pb-2">策略</th>
                      <th className="text-left pb-2">预言</th>
                      <th className="text-left pb-2">实际</th>
                      <th className="text-center pb-2">结果</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailRecord.strategies.map((s) => {
                      const result = detailRecord.results?.[s.name];
                      return (
                        <tr key={s.name} className="border-t border-[#1E3A5F]/50">
                          <td className="py-2 text-[#94A3B8]">{s.name}</td>
                          <td className="py-2">
                            <span className={cn(
                              s.verdict.includes("买入") ? "text-[#EF4444]" :
                              s.verdict.includes("卖出") ? "text-[#10B981]" :
                              "text-[#94A3B8]"
                            )}>{s.verdict}</span>
                          </td>
                          <td className="py-2 text-[#94A3B8]">{result?.actual || "-"}</td>
                          <td className="py-2 text-center">
                            {result ? <HitIcon hit={result.hit} /> : "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* 综合结论 */}
              {detailRecord.results && (() => {
                const entries = Object.entries(detailRecord.results);
                const hitCount = entries.filter(([, r]) => r.hit).length;
                const best = entries.reduce((a, b) => a[1].score >= b[1].score ? a : b);
                return (
                  <p className="text-xs text-[#94A3B8] mb-4">
                    <span className="text-[#3B82F6] font-semibold">{hitCount}/{entries.length}</span> 策略命中
                    {best[1].score > 0 && (
                      <>，<span className="text-[#F59E0B]">{best[0]}</span> 表现最佳</>
                    )}
                  </p>
                );
              })()}

              <button
                onClick={() => handleVerify(detailRecord)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#3B82F6] text-white hover:bg-[#60A5FA] transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                确认并归档
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
