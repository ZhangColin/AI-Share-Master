/**
 * useDailyReport — 全局每日报告自动调度 + 手动补跑
 *
 * 在 App 顶层运行（autoSchedule=true），确保16点后自动触发。
 * 在设置页面手动调用（autoSchedule=false），只暴露生成/补跑能力。
 */
import { useCallback, useEffect, useRef } from "react";
import { useAppStore } from "@/store/useAppStore";
import { analyzeMultiStrategy } from "@/pages/Signals";
import type { DailyReportRecord } from "@/lib/db-types";

export function useDailyReport(autoSchedule = true) {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const watchlist = useAppStore((s) => s.watchlist);
  const signals = useAppStore((s) => s.signals);
  const saveDailyReportsBatch = useAppStore((s) => s.saveDailyReportsBatch);

  const lockRef = useRef<Set<string>>(new Set());
  const lastCheckRef = useRef<number>(0);

  interface StockItem { symbol: string; name: string }

  /* ─── 核心：生成某日报告 ───
   * 返回值：{ saved: 保存条数, skipped: 是否因已有而跳过, debug?: 调试信息 }
   *
   * 关键修复：允许外部直接传入 userId 和 stockList，绕开 useCallback 闭包陷阱。
   * Settings 页面补跑时，通过 options 参数传入实时读取的 userId 与 watchlist。
   */
  const generateReport = useCallback(
    async (
      targetDate?: string,
      options?: { userId?: string; stockList?: StockItem[] }
    ): Promise<{ saved: number; skipped: boolean; debug?: string }> => {
      // 优先使用外部传入的参数，否则回退到闭包值
      const resolvedUserId = options?.userId ?? userId;
      // 从 store 实时读取最新状态
      const { watchlist: currentWl, signals: currentSig } = useAppStore.getState();
      // 外部传入 stockList > store.watchlist > store.signals 提取
      const stockList: StockItem[] =
        options?.stockList && options.stockList.length > 0
          ? options.stockList
          : currentWl.length > 0
            ? currentWl
            : currentSig.length > 0
              ? [...new Map(currentSig.map((s) => [s.symbol, { symbol: s.symbol, name: s.name }])).values()]
              : [];

      if (!resolvedUserId) return { saved: 0, skipped: false, debug: "no userId" };
      if (stockList.length === 0) return { saved: 0, skipped: false, debug: `no stocks. wl=${currentWl.length}, sig=${currentSig.length}` };

      const now = new Date();
      const hour = now.getHours();
      const dateStr = targetDate || now.toISOString().slice(0, 10);

      // 正常模式必须16点之后
      if (!targetDate && hour < 16) return { saved: 0, skipped: false, debug: "before 16h" };

      const { hasDailyReport } = await import("@/lib/db");
      const alreadyHas = await hasDailyReport(resolvedUserId, dateStr);
      if (alreadyHas) return { saved: 0, skipped: true, debug: "already exists" }; // 已有报告 → 标记为跳过

      // 日期级锁
      if (lockRef.current.has(dateStr)) return { saved: 0, skipped: false, debug: "locked" };
      lockRef.current.add(dateStr);

      let savedCount = 0;
      try {
        const reports: DailyReportRecord[] = [];

        // 1. 实时分析所有股票（每只间隔1秒，避免并发限制）
        for (let i = 0; i < stockList.length; i++) {
          const w = stockList[i];
          if (i > 0) await new Promise((r) => setTimeout(r, 1000));
          try {
            const result = await analyzeMultiStrategy(w.symbol, w.name, true, 0);
            if (!result) continue;
            reports.push({
              date: dateStr,
              symbol: result.symbol,
              name: result.name,
              price: result.price,
              strategies: result.strategies.map((s) => ({
                name: s.name, verdict: s.verdict, confidence: s.confidence, summary: s.summary,
              })),
              bestVerdict: result.bestVerdict,
              bestConfidence: result.bestConfidence,
              createdAt: now.toISOString(),
            });
          } catch (e) { /* ignore single stock failure */ }
        }

        // 2. Fallback A：使用缓存AI信号（自选股范围内）
        if (reports.length === 0 && currentSig.length > 0) {
          const wlSet = new Set(stockList.map((w) => w.symbol));
          for (const s of currentSig) {
            if (!wlSet.has(s.symbol)) continue;
            const strategies = (s as any).strategies?.length > 0
              ? (s as any).strategies.map((st: any) => ({
                  name: st.name, verdict: st.verdict, confidence: st.confidence, summary: st.summary,
                }))
              : [{ name: "AI信号", verdict: "持有", confidence: s.confidence, summary: s.reasons?.[0] || "历史信号" }];
            reports.push({
              date: dateStr, symbol: s.symbol, name: s.name, price: s.triggerPrice,
              strategies, bestVerdict: (s as any).bestVerdict ?? "持有",
              bestConfidence: (s as any).bestConfidence ?? s.confidence, createdAt: now.toISOString(),
            });
          }
        }

        // 3. Fallback B：用股票列表生成基础报告（保底）
        if (reports.length === 0 && stockList.length > 0) {
          for (const w of stockList) {
            reports.push({
              date: dateStr, symbol: w.symbol, name: w.name, price: 0,
              strategies: [{ name: "系统", verdict: "持有", confidence: 50, summary: "等待实时数据" }],
              bestVerdict: "持有", bestConfidence: 50, createdAt: now.toISOString(),
            });
          }
        }

        if (reports.length > 0) {
          await saveDailyReportsBatch(resolvedUserId, reports);
          savedCount = reports.length;
        }
      } catch (e) {
        console.error("[DailyReport] failed:", e);
      } finally {
        lockRef.current.delete(dateStr);
      }

      return { saved: savedCount, skipped: false, debug: `stockList=${stockList.length},wl=${currentWl.length},sig=${currentSig.length}` };
    },
    // 依赖保持最小：userId 仅作为默认值兜底，saveDailyReportsBatch 是 store action
    [userId, saveDailyReportsBatch]
  );

  /* ─── 定时轮询：每分钟检查一次（仅autoSchedule=true时） ─── */
  useEffect(() => {
    if (!autoSchedule || !userId) return;

    const check = () => {
      const now = Date.now();
      // 避免1分钟内重复检查
      if (now - lastCheckRef.current < 55_000) return;
      lastCheckRef.current = now;

      const h = new Date().getHours();
      if (h >= 16) {
        generateReport(); // 自动模式用 today
      }
    };

    // 立即检查一次
    check();

    const timer = setInterval(check, 60_000); // 1分钟
    return () => clearInterval(timer);
  }, [autoSchedule, userId, generateReport]);

  /* ─── 工具：日期对象 → YYYY-MM-DD（本地时间） ─── */
  const fmtLocal = (d: Date): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  /* ─── 判断是否为交易日（去除周末） ─── */
  const isTradingDay = useCallback((dateStr: string): boolean => {
    const d = new Date(dateStr + "T12:00:00"); // 用中午12点避免时区偏移
    const day = d.getDay();
    return day !== 0 && day !== 6; // 0=周日, 6=周六
  }, []);

  /* ─── 获取两个日期之间的交易日列表 ─── */
  const getTradingDays = useCallback(
    (startDate: string, endDate: string): string[] => {
      const days: string[] = [];
      const cur = new Date(startDate + "T12:00:00");
      const end = new Date(endDate + "T12:00:00");
      while (cur <= end) {
        const str = fmtLocal(cur);
        if (isTradingDay(str)) days.push(str);
        cur.setDate(cur.getDate() + 1);
      }
      return days;
    },
    [isTradingDay]
  );

  /* ─── 补跑某日报告 ───
   * 返回 { saved: 1/0, skipped: true/false, debug?: string }
   * 透传 options，允许外部传入 userId + stockList 绕开闭包陷阱
   */
  const runBackfill = useCallback(
    async (
      dateStr: string,
      options?: { userId?: string; stockList?: StockItem[] }
    ): Promise<{ saved: number; skipped: boolean; debug?: string }> => {
      return generateReport(dateStr, options);
    },
    [generateReport]
  );

  return { generateReport, runBackfill };
}
