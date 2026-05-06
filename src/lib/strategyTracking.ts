/**
 * 策略跟踪验证工具函数
 * - 交易日计算
 * - 命中判定
 * - 期望值推导
 */

import { fetchRealtimeQuotes } from "@/services/stockApi";
import type { StrategyTrackingRecord } from "./db-types";
import { updateStrategyTracking } from "./db";

/** 本地日期格式化（避免时区偏移） */
function fmtLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * 增加N个交易日（跳过周末）
 */
export function addTradingDays(startDate: string, days: number): string {
  const d = new Date(startDate + "T12:00:00");
  let added = 0;
  while (added < days) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) added++;
  }
  return fmtLocal(d);
}

/**
 * 计算两个日期之间经过的交易日数（含start，不含end）
 */
export function countTradingDays(startDate: string, endDate: string): number {
  const start = new Date(startDate + "T12:00:00");
  const end = new Date(endDate + "T12:00:00");
  let count = 0;
  const d = new Date(start);
  while (d < end) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) count++;
  }
  return count;
}

/**
 * 根据策略结论推导期望走势方向
 */
export function verdictExpectation(verdict: string): string {
  const v = (verdict || "").trim();
  if (v.includes("强烈买入") || v.includes("买入")) return "涨";
  if (v.includes("卖出")) return "跌";
  if (v.includes("减仓")) return "弱涨或跌";
  if (v.includes("持有") || v.includes("观望")) return "横盘";
  return "未知";
}

/**
 * 判定策略结论是否被实际走势命中
 * 
 * 命中规则：
 * - 强烈买入: 涨幅 >= +5%
 * - 买入:     涨幅 >= +2%
 * - 持有/观望: 涨跌幅在 -2% ~ +2%
 * - 减仓:     跌幅 >= -2% 或 涨幅 <= +1%
 * - 卖出:     跌幅 >= -2%
 */
export function checkHit(verdict: string, changePercent: number): boolean {
  const v = (verdict || "").trim();
  if (v.includes("强烈买入")) return changePercent >= 5;
  if (v.includes("买入")) return changePercent >= 2;
  if (v.includes("持有") || v.includes("观望")) {
    return changePercent >= -2 && changePercent <= 2;
  }
  if (v.includes("减仓")) return changePercent <= 1;
  if (v.includes("卖出")) return changePercent <= -2;
  return false;
}

/**
 * 对一条跟踪记录进行到期验证
 * - 获取实际价格
 * - 计算涨跌幅
 * - 判定每条策略的命中
 * - 更新数据库记录
 */
export async function matureTracking(
  userId: string,
  record: StrategyTrackingRecord
): Promise<StrategyTrackingRecord | null> {
  if (!record.id) return null;

  try {
    const quotes = await fetchRealtimeQuotes([record.symbol]);
    const quote = quotes[record.symbol];
    if (!quote || quote.price <= 0) return null;

    const actualPrice = quote.price;
    const changePercent = record.analysisPrice > 0
      ? ((actualPrice - record.analysisPrice) / record.analysisPrice) * 100
      : 0;

    const roundedChange = Math.round(changePercent * 100) / 100;

    // 判定每条策略
    const results: StrategyTrackingRecord["results"] = {};
    for (const s of record.strategies) {
      const hit = checkHit(s.verdict, roundedChange);
      results[s.name] = {
        hit,
        expected: verdictExpectation(s.verdict),
        actual: roundedChange >= 0 ? `+${roundedChange}%` : `${roundedChange}%`,
        score: hit ? 1 : 0,
      };
    }

    const updated: Partial<StrategyTrackingRecord> = {
      actualPrice,
      actualChangePercent: roundedChange,
      results,
      status: "matured",
    };

    await updateStrategyTracking(userId, record.id, updated);

    return { ...record, ...updated };
  } catch (e) {
    console.error("[matureTracking] failed:", e);
    return null;
  }
}

/**
 * 批量检查并处理到期的跟踪记录
 * 返回已处理的记录数
 */
export async function checkMaturedTrackings(userId: string): Promise<number> {
  try {
    const { getPendingTrackingsBeforeDate } = await import("./db");
    const today = fmtLocal(new Date());
    const pending = await getPendingTrackingsBeforeDate(userId, today);

    let matured = 0;
    for (const record of pending) {
      const result = await matureTracking(userId, record);
      if (result) matured++;
    }
    return matured;
  } catch (e) {
    console.error("[checkMaturedTrackings] failed:", e);
    return 0;
  }
}
