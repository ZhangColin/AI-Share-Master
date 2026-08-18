import { getDb } from "./connection";
import { trades } from "@db/schema";
import { eq, desc, and } from "drizzle-orm";
import type { InsertTradeRecord } from "@db/schema";

export async function findAllTrades(unionId: string) {
  return getDb()
    .select()
    .from(trades)
    .where(eq(trades.unionId, unionId))
    .orderBy(desc(trades.timestamp));
}

export async function findTradesBySymbol(unionId: string, symbol: string) {
  return getDb()
    .select()
    .from(trades)
    .where(and(eq(trades.unionId, unionId), eq(trades.symbol, symbol)))
    .orderBy(desc(trades.timestamp));
}

export async function createTrade(data: InsertTradeRecord) {
  const [row] = await getDb().insert(trades).values(data).returning({ id: trades.id });
  return findTradeById(row.id);
}

async function findTradeById(id: number) {
  return getDb().query.trades.findFirst({
    where: eq(trades.id, id),
  });
}
