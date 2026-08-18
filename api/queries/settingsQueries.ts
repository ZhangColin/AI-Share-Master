import { getDb } from "./connection";
import { settings } from "@db/schema";
import { eq } from "drizzle-orm";
import type { InsertUserSettings } from "@db/schema";

/** 获取设置（按unionId） */
export async function findSettings(unionId: string) {
  const rows = await getDb()
    .query.settings.findMany({
      where: eq(settings.unionId, unionId),
      limit: 1,
    });
  if (rows.length === 0) {
    // 首次使用，创建默认设置
    const [row] = await getDb().insert(settings).values({ unionId }).returning({ id: settings.id });
    return getDb().query.settings.findFirst({
      where: eq(settings.id, row.id),
    });
  }
  return rows[0];
}

/** 更新设置 */
export async function updateSettings(unionId: string, data: Partial<InsertUserSettings>) {
  const existing = await findSettings(unionId);
  if (!existing) return findSettings(unionId);

  await getDb()
    .update(settings)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(settings.id, existing.id));

  return findSettings(unionId);
}

/** 重置为默认值 */
export async function resetSettings(unionId: string) {
  const existing = await findSettings(unionId);
  if (!existing) return findSettings(unionId);

  await getDb()
    .update(settings)
    .set({
      riskLevel: "moderate",
      minConfidence: 70,
      signalPush: 1,
      opportunityAlert: 1,
      portfolioChange: 1,
      priceWarning: 0,
      dailySummary: 1,
      refreshInterval: 30,
      updatedAt: new Date(),
    })
    .where(eq(settings.id, existing.id));

  return findSettings(unionId);
}

/** 删除用户所有数据 */
export async function resetAllData(unionId: string) {
  const { watchlist: wl, positions: pos, trades: tr, signals: sig } = await import("@db/schema");
  const db = getDb();
  await db.delete(wl).where(eq(wl.unionId, unionId));
  await db.delete(pos).where(eq(pos.unionId, unionId));
  await db.delete(tr).where(eq(tr.unionId, unionId));
  await db.delete(sig).where(eq(sig.unionId, unionId));
}
