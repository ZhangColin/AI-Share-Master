import Dexie, { type EntityTable } from "dexie";
import { supabase } from "./supabase";
import type {
  WatchlistItem,
  Position,
  TradeRecord,
  SignalRecord,
  UserSettings,
  DailyReportRecord,
  StrategyTrackingRecord,
} from "./db-types";

/** 当前数据库实例（按userId隔离） */
let currentDb: ZhiTouDatabase | null = null;
let currentUserId: string | null = null;

class ZhiTouDatabase extends Dexie {
  watchlist!: EntityTable<WatchlistItem, "id">;
  positions!: EntityTable<Position, "id">;
  trades!: EntityTable<TradeRecord, "id">;
  signals!: EntityTable<SignalRecord, "id">;
  settings!: EntityTable<UserSettings, "id">;
  dailyReports!: EntityTable<DailyReportRecord, "id">;
  strategyTracking!: EntityTable<StrategyTrackingRecord, "id">;

  constructor(dbName: string) {
    super(dbName);
    this.version(1).stores({
      watchlist: "++id, symbol, name, addedAt",
      positions: "++id, symbol, name, shares, avgCost, addedAt",
      trades: "++id, symbol, name, action, price, shares, amount, timestamp",
      signals: "++id, symbol, name, type, confidence, result, createdAt",
      settings: "++id",
    });
    this.version(2).stores({
      watchlist: "++id, symbol, name, addedAt",
      positions: "++id, symbol, name, shares, avgCost, addedAt",
      trades: "++id, symbol, name, action, price, shares, amount, timestamp",
      signals: "++id, symbol, name, type, confidence, result, createdAt",
      settings: "++id",
      dailyReports: "++id, date, symbol, createdAt",
    });
    this.version(3).stores({
      watchlist: "++id, symbol, name, addedAt",
      positions: "++id, symbol, name, shares, avgCost, addedAt",
      trades: "++id, symbol, name, action, price, shares, amount, timestamp",
      signals: "++id, symbol, name, type, confidence, result, createdAt",
      settings: "++id",
      dailyReports: "++id, date, symbol, createdAt",
      strategyTracking: "++id, symbol, status, targetDate",
    });
  }
}

/** 获取指定用户的数据库实例 */
function getDb(userId: string): ZhiTouDatabase {
  if (!currentDb || currentUserId !== userId) {
    if (currentDb) currentDb.close();
    currentDb = new ZhiTouDatabase(`zhitou_${userId}`);
    currentUserId = userId;
  }
  return currentDb;
}

/** 关闭当前数据库 */
export function closeDb() {
  if (currentDb) {
    currentDb.close();
    currentDb = null;
    currentUserId = null;
  }
}

// ═══ 全量数据打包/解包（本地 ↔ 云端） ═══

export interface UserDataBundle {
  version: string;
  updatedAt: string;
  userId: string;
  watchlist: WatchlistItem[];
  positions: Position[];
  trades: TradeRecord[];
  signals: SignalRecord[];
  settings: UserSettings;
  dailyReports: DailyReportRecord[];
  strategyTracking: StrategyTrackingRecord[];
}

/** 打包当前用户的所有数据 */
export async function bundleUserData(userId: string): Promise<UserDataBundle> {
  const db = getDb(userId);
  const [watchlist, positions, trades, signals, settingsArr, dailyReports, strategyTracking] = await Promise.all([
    db.watchlist.toArray(),
    db.positions.toArray(),
    db.trades.toArray(),
    db.signals.toArray(),
    db.settings.toArray(),
    db.dailyReports.toArray(),
    db.strategyTracking.toArray(),
  ]);
  return {
    version: "3.0",
    updatedAt: new Date().toISOString(),
    userId,
    watchlist,
    positions,
    trades,
    signals,
    settings: settingsArr[0] || {
      id: 0,
      riskLevel: "moderate",
      minConfidence: 80,
      signalPush: 1,
      opportunityAlert: 1,
      portfolioChange: 1,
      priceWarning: 0,
      dailySummary: 1,
      refreshInterval: 30,
    },
    dailyReports,
    strategyTracking,
  };
}

/** 将打包数据写入本地数据库（合并模式：云端数据覆盖本地，缺失的表保留本地） */
export async function unbundleUserData(userId: string, bundle: UserDataBundle): Promise<void> {
  const db = getDb(userId);
  // 旧版本云端数据可能不含 strategyTracking，为避免清空本地新数据，
  // 采用：云端有该表数据才清空，否则保留本地
  const clearAll = async () => {
    await db.watchlist.clear();
    await db.positions.clear();
    await db.trades.clear();
    await db.signals.clear();
    await db.settings.clear();
    await db.dailyReports.clear();
  };

  // strategyTracking 特殊处理：云端有数据才清空本地，否则保留
  const hasCloudTracking = Array.isArray(bundle.strategyTracking) && bundle.strategyTracking.length > 0;
  if (hasCloudTracking) {
    await db.strategyTracking.clear();
  }

  await clearAll();

  if (bundle.watchlist?.length) await db.watchlist.bulkAdd(bundle.watchlist);
  if (bundle.positions?.length) await db.positions.bulkAdd(bundle.positions);
  if (bundle.trades?.length) await db.trades.bulkAdd(bundle.trades);
  if (bundle.signals?.length) await db.signals.bulkAdd(bundle.signals);
  if (bundle.settings) await db.settings.add(bundle.settings);
  if (bundle.dailyReports?.length) await db.dailyReports.bulkAdd(bundle.dailyReports);
  if (hasCloudTracking) await db.strategyTracking.bulkAdd(bundle.strategyTracking);
}

// ═══ 云同步：Supabase 数据库表 ═══

/** 上传用户数据到云端（JSONB），带5秒超时 */
export async function uploadUserData(userId: string): Promise<boolean> {
  try {
    const bundle = await bundleUserData(userId);
    const { error } = await withTimeout(
      supabase
        .from("user_data")
        .upsert({
          id: userId,
          data: bundle as unknown as Record<string, unknown>,
          updated_at: new Date().toISOString(),
        }),
      5000,
      { error: { message: "timeout" } } as any
    );

    if (error) {
      console.warn("[Cloud] 上传失败:", error.message || error);
      return false;
    }
    return true;
  } catch (e) {
    console.warn("[Cloud] 上传异常:", e);
    return false;
  }
}

/** 从云端下载用户数据（JSONB），带5秒超时 */
export async function downloadUserData(userId: string): Promise<UserDataBundle | null> {
  try {
    const { data, error } = await withTimeout(
      supabase
        .from("user_data")
        .select("data")
        .eq("id", userId)
        .single(),
      5000,
      { data: null, error: { message: "timeout" } } as any
    );

    if (error || !data) {
      console.warn("[Cloud] 下载失败:", error?.message || "无数据");
      return null;
    }

    return data.data as unknown as UserDataBundle;
  } catch (e) {
    console.warn("[Cloud] 下载异常:", e);
    return null;
  }
}

/** 带超时的Promise包装 */
function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSync(userId: string) {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    uploadUserData(userId);
  }, 3000); // 3秒后同步，防抖
}

// ─── Watchlist ───
export async function getWatchlist(userId: string): Promise<WatchlistItem[]> {
  return getDb(userId).watchlist.toArray();
}

export async function addWatchlistItem(
  userId: string,
  item: Omit<WatchlistItem, "id">
): Promise<WatchlistItem> {
  const id = await getDb(userId).watchlist.add(item as WatchlistItem);
  scheduleSync(userId);
  return (await getDb(userId).watchlist.get(id))!;
}

export async function removeWatchlistItem(userId: string, symbol: string): Promise<void> {
  await getDb(userId).watchlist.where("symbol").equals(symbol).delete();
  scheduleSync(userId);
}

// ─── Positions ───
export async function getPositions(userId: string): Promise<Position[]> {
  return getDb(userId).positions.toArray();
}

export async function addPosition(
  userId: string,
  pos: Omit<Position, "id">
): Promise<Position> {
  const id = await getDb(userId).positions.add(pos as Position);
  scheduleSync(userId);
  return (await getDb(userId).positions.get(id))!;
}

export async function updatePosition(
  userId: string,
  symbol: string,
  shares: number,
  avgCost: number
): Promise<void> {
  await getDb(userId).positions.where("symbol").equals(symbol).modify({ shares, avgCost });
  scheduleSync(userId);
}

export async function removePosition(userId: string, symbol: string): Promise<void> {
  await getDb(userId).positions.where("symbol").equals(symbol).delete();
  scheduleSync(userId);
}

// ─── Trades ───
export async function getTrades(userId: string): Promise<TradeRecord[]> {
  return getDb(userId).trades.toArray();
}

export async function addTrade(
  userId: string,
  trade: Omit<TradeRecord, "id">
): Promise<TradeRecord> {
  const id = await getDb(userId).trades.add(trade as TradeRecord);
  scheduleSync(userId);
  return (await getDb(userId).trades.get(id))!;
}

// ─── Signals ───
export async function getSignals(userId: string): Promise<SignalRecord[]> {
  return getDb(userId).signals.toArray();
}

export async function addSignalItem(
  userId: string,
  signal: Omit<SignalRecord, "id">
): Promise<SignalRecord> {
  const id = await getDb(userId).signals.add(signal as SignalRecord);
  scheduleSync(userId);
  return (await getDb(userId).signals.get(id))!;
}

export async function addSignalItems(
  userId: string,
  signals: Omit<SignalRecord, "id">[]
): Promise<SignalRecord[]> {
  const db = getDb(userId);
  const added: SignalRecord[] = [];
  for (const signal of signals) {
    const id = await db.signals.add(signal as SignalRecord);
    const item = await db.signals.get(id);
    if (item) added.push(item);
  }
  scheduleSync(userId);
  return added;
}

export async function resolveSignalItem(
  userId: string,
  id: number,
  result: "success" | "fail"
): Promise<void> {
  await getDb(userId).signals.where("id").equals(id).modify({
    result,
    resolvedAt: new Date().toISOString(),
  });
  scheduleSync(userId);
}

// ─── Settings ───
export async function getSettings(userId: string): Promise<UserSettings> {
  const all = await getDb(userId).settings.toArray();
  if (all.length === 0) {
    const defaultSettings: UserSettings = {
      id: 0,
      riskLevel: "moderate",
      minConfidence: 80,
      signalPush: 1,
      opportunityAlert: 1,
      portfolioChange: 1,
      priceWarning: 0,
      dailySummary: 1,
      refreshInterval: 30,
    };
    const id = await getDb(userId).settings.add(defaultSettings);
    return (await getDb(userId).settings.get(id))!;
  }
  return all[0];
}

export async function updateSettings(
  userId: string,
  partial: Partial<UserSettings>
): Promise<void> {
  const all = await getDb(userId).settings.toArray();
  if (all.length === 0) {
    await getSettings(userId);
    await updateSettings(userId, partial);
    return;
  }
  await getDb(userId).settings.update(all[0].id, partial);
  scheduleSync(userId);
}

/** 重置所有数据 */
export async function resetAllData(userId: string): Promise<void> {
  const db = getDb(userId);
  await db.watchlist.clear();
  await db.positions.clear();
  await db.trades.clear();
  await db.signals.clear();
  await db.dailyReports.clear();
  await db.strategyTracking.clear();
  scheduleSync(userId);
}

// ─── Daily Reports ───
export async function getDailyReports(userId: string, date: string): Promise<DailyReportRecord[]> {
  return getDb(userId).dailyReports.where({ date }).toArray();
}

export async function getDailyReportDates(userId: string): Promise<string[]> {
  const records = await getDb(userId).dailyReports.toArray();
  return [...new Set(records.map((r) => r.date))].sort().reverse();
}

export async function saveDailyReports(userId: string, reports: DailyReportRecord[]): Promise<void> {
  if (reports.length === 0) return;
  const db = getDb(userId);
  const date = reports[0].date;
  const existing = await db.dailyReports.where({ date }).toArray();
  const idsToDelete = existing.map((r) => r.id).filter((id): id is number => id !== undefined);
  if (idsToDelete.length > 0) {
    await db.dailyReports.bulkDelete(idsToDelete);
  }
  await db.dailyReports.bulkAdd(reports);
  scheduleSync(userId);
}

export async function hasDailyReport(userId: string, date: string): Promise<boolean> {
  const count = await getDb(userId).dailyReports.where({ date }).count();
  return count > 0;
}

// ─── Strategy Tracking ───
export async function createStrategyTracking(
  userId: string,
  record: Omit<StrategyTrackingRecord, "id">
): Promise<StrategyTrackingRecord> {
  const db = getDb(userId);
  const now = new Date().toISOString();
  const toAdd: StrategyTrackingRecord = { ...record, createdAt: now };
  const id = await db.strategyTracking.add(toAdd);
  const item = await db.strategyTracking.get(id);
  scheduleSync(userId);
  return item!;
}

export async function getStrategyTrackings(userId: string, status?: 'pending' | 'matured' | 'verified'): Promise<StrategyTrackingRecord[]> {
  const db = getDb(userId);
  if (status) {
    return db.strategyTracking.where({ status }).toArray();
  }
  return db.strategyTracking.toArray();
}

export async function updateStrategyTracking(
  userId: string,
  id: number,
  partial: Partial<StrategyTrackingRecord>
): Promise<void> {
  await getDb(userId).strategyTracking.update(id, partial);
  scheduleSync(userId);
}

export async function deleteStrategyTracking(userId: string, id: number): Promise<void> {
  await getDb(userId).strategyTracking.delete(id);
  scheduleSync(userId);
}

export async function getPendingTrackingsBeforeDate(
  userId: string,
  dateStr: string
): Promise<StrategyTrackingRecord[]> {
  return getDb(userId)
    .strategyTracking
    .where('status')
    .equals('pending')
    .and((r) => r.targetDate <= dateStr)
    .toArray();
}