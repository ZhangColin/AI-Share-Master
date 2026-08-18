import { create } from "zustand";
import {
  getWatchlist,
  addWatchlistItem,
  removeWatchlistItem,
  getPositions,
  addPosition,
  updatePosition,
  removePosition,
  getTrades,
  addTrade,
  getSignals,
  addSignalItem,
  addSignalItems,
  resolveSignalItem,
  getSettings,
  updateSettings,
  resetAllData,
  closeDb,
  downloadUserData,
  unbundleUserData,
  getDailyReports,
  saveDailyReports,
} from "@/lib/db";
import type { UserDataBundle } from "@/lib/db";
import type {
  WatchlistItem,
  Position,
  TradeRecord,
  SignalRecord,
  UserSettings,
  DailyReportRecord,
} from "@/lib/db-types";
export type { WatchlistItem, Position, TradeRecord, SignalRecord, UserSettings, DailyReportRecord };

interface AppState {
  watchlist: WatchlistItem[];
  positions: Position[];
  trades: TradeRecord[];
  signals: SignalRecord[];
  settings: UserSettings;
  isLoading: boolean;
  isReady: boolean;
  userId: string | null;
  dailyReports: DailyReportRecord[];

  loadAll: (userId: string) => Promise<void>;

  loadDailyReports: (userId: string, date: string) => Promise<void>;
  saveDailyReportsBatch: (userId: string, reports: DailyReportRecord[]) => Promise<void>;

  addToWatchlist: (userId: string, item: { symbol: string; name: string }) => Promise<void>;
  removeFromWatchlist: (userId: string, symbol: string) => Promise<void>;
  isInWatchlist: (symbol: string) => boolean;

  addPosition: (userId: string, symbol: string, name: string, shares: number, price: number) => Promise<void>;
  addToPosition: (userId: string, symbol: string, shares: number, price: number) => Promise<void>;
  sellPosition: (userId: string, symbol: string, shares: number) => Promise<void>;
  getPosition: (symbol: string) => Position | undefined;

  addTrade: (userId: string, trade: Omit<TradeRecord, "id" | "timestamp">) => Promise<void>;

  addSignal: (userId: string, signal: Omit<SignalRecord, "id" | "createdAt" | "resolvedAt">) => Promise<void>;
  addSignals: (userId: string, signals: Omit<SignalRecord, "id" | "createdAt" | "resolvedAt">[]) => Promise<void>;
  resolveSignal: (userId: string, id: number, result: "success" | "fail") => Promise<void>;

  updateStoreSettings: (userId: string, settings: Partial<UserSettings>) => Promise<void>;
  resetAll: (userId: string) => Promise<void>;
}

export const useAppStore = create<AppState>()((set, get) => ({
  watchlist: [],
  positions: [],
  trades: [],
  signals: [],
  settings: {} as UserSettings,
  isLoading: true,
  isReady: false,
  userId: null,
  dailyReports: [],

  loadAll: async (userId: string) => {
    if (!userId) { set({ isLoading: false, isReady: true, userId: null }); return; }
    try {
      set({ isLoading: true, isReady: false, userId });

      // 1. 尝试从云端恢复（带超时保护）
      let cloudBundle: UserDataBundle | null = null;
      try {
        cloudBundle = await downloadUserData(userId);
      } catch (e) {
        console.warn("[Store] 云端下载失败，使用本地数据:", e);
      }

      if (cloudBundle) {
        try {
          await unbundleUserData(userId, cloudBundle);
        } catch (e) {
          console.warn("[Store] 云端数据解包失败:", e);
        }
      }

      // 2. 从本地数据库读取（各表独立，任一失败不影响其他）
      let wl: WatchlistItem[] = [];
      let pos: Position[] = [];
      let tr: TradeRecord[] = [];
      let sig: SignalRecord[] = [];
      let cfg: UserSettings | undefined;
      let dlr: DailyReportRecord[] = [];

      try { wl = await getWatchlist(userId); } catch (e) { console.warn("[Store] watchlist读取失败:", e); }
      try { pos = await getPositions(userId); } catch (e) { console.warn("[Store] positions读取失败:", e); }
      try { tr = await getTrades(userId); } catch (e) { console.warn("[Store] trades读取失败:", e); }
      try { sig = await getSignals(userId); } catch (e) { console.warn("[Store] signals读取失败:", e); }
      try { cfg = await getSettings(userId); } catch (e) { console.warn("[Store] settings读取失败:", e); }
      try { dlr = await getDailyReports(userId, new Date().toISOString().slice(0, 10)); } catch (e) { /* ignore */ }

      set({
        watchlist: wl,
        positions: pos,
        trades: tr,
        signals: sig,
        dailyReports: dlr,
        settings: cfg || {
          riskLevel: "moderate",
          minConfidence: 80,
          signalPush: 1,
          opportunityAlert: 1,
          portfolioChange: 1,
          priceWarning: 0,
          dailySummary: 1,
          refreshInterval: 30,
        } as UserSettings,
        isLoading: false,
        isReady: true,
        userId,
      });
    } catch (err) {
      console.error("[Store] loadAll 致命错误:", err);
      // 兜底：空数据直接放行，不让用户卡在loading
      set({
        watchlist: [],
        positions: [],
        trades: [],
        signals: [],
        dailyReports: [],
        settings: {
          riskLevel: "moderate",
          minConfidence: 80,
          signalPush: 1,
          opportunityAlert: 1,
          portfolioChange: 1,
          priceWarning: 0,
          dailySummary: 1,
          refreshInterval: 30,
        } as UserSettings,
        isLoading: false,
        isReady: true,
        userId,
      });
    }
  },

  addToWatchlist: async (userId, item) => {
    if (!userId) return;
    await addWatchlistItem(userId, { ...item, addedAt: new Date().toISOString() });
    const wl = await getWatchlist(userId);
    set({ watchlist: wl });
  },

  removeFromWatchlist: async (userId, symbol) => {
    if (!userId) return;
    await removeWatchlistItem(userId, symbol);
    set({ watchlist: get().watchlist.filter((w) => w.symbol !== symbol) });
  },

  isInWatchlist: (symbol) => !!get().watchlist.find((w) => w.symbol === symbol),

  addPosition: async (userId, symbol, name, shares, price) => {
    if (!userId) return;
    await addPosition(userId, { symbol, name, shares, avgCost: price, addedAt: new Date().toISOString() });
    const pos = await getPositions(userId);
    set({ positions: pos });
  },

  addToPosition: async (userId, symbol, shares, price) => {
    if (!userId) return;
    const pos = get().positions.find((p) => p.symbol === symbol);
    if (pos) {
      const totalShares = pos.shares + shares;
      const totalCost = pos.avgCost * pos.shares + price * shares;
      await updatePosition(userId, symbol, totalShares, totalCost / totalShares);
    } else {
      await addPosition(userId, { symbol, name: symbol, shares, avgCost: price, addedAt: new Date().toISOString() });
    }
    const all = await getPositions(userId);
    set({ positions: all });
  },

  sellPosition: async (userId, symbol, shares) => {
    if (!userId) return;
    const pos = get().positions.find((p) => p.symbol === symbol);
    if (!pos) return;
    const remaining = pos.shares - shares;
    if (remaining <= 0) {
      await removePosition(userId, symbol);
      set({ positions: get().positions.filter((p) => p.symbol !== symbol) });
    } else {
      await updatePosition(userId, symbol, remaining, pos.avgCost);
      set({ positions: get().positions.map((p) => p.symbol === symbol ? { ...p, shares: remaining } : p) });
    }
  },

  getPosition: (symbol) => get().positions.find((p) => p.symbol === symbol),

  addTrade: async (userId, trade) => {
    if (!userId) return;
    await addTrade(userId, { ...trade, timestamp: new Date().toISOString() });
    const tr = await getTrades(userId);
    set({ trades: tr });
  },

  addSignal: async (userId, signal) => {
    if (!userId) return;
    await addSignalItem(userId, { ...signal, result: "pending", createdAt: new Date().toISOString(), resolvedAt: null });
    const sig = await getSignals(userId);
    set({ signals: sig });
  },

  addSignals: async (userId, newSignals) => {
    if (!userId || newSignals.length === 0) return;
    const toAdd = newSignals.map((s) => ({
      ...s,
      result: "pending" as const,
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    }));
    await addSignalItems(userId, toAdd);
    const sig = await getSignals(userId);
    set({ signals: sig });
  },

  resolveSignal: async (userId, id, result) => {
    if (!userId) return;
    await resolveSignalItem(userId, id, result);
    const sig = await getSignals(userId);
    set({ signals: sig });
  },

  updateStoreSettings: async (userId, newSettings) => {
    if (!userId) return;
    await updateSettings(userId, newSettings);
    const cfg = await getSettings(userId);
    if (cfg) set({ settings: cfg });
  },

  loadDailyReports: async (userId, date) => {
    if (!userId) return;
    try {
      const dlr = await getDailyReports(userId, date);
      set({ dailyReports: dlr });
    } catch (e) { /* ignore */ }
  },

  saveDailyReportsBatch: async (userId, reports) => {
    if (!userId || reports.length === 0) return;
    await saveDailyReports(userId, reports);
    set({ dailyReports: reports });
  },

  resetAll: async (userId) => {
    if (!userId) return;
    await resetAllData(userId);
    const cfg = await getSettings(userId);
    set({ watchlist: [], positions: [], trades: [], signals: [], dailyReports: [], settings: cfg || ({} as UserSettings) });
  },
}));
