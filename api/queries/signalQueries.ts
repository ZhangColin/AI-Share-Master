import { getDb } from "./connection";
import { signals } from "@db/schema";
import { eq, desc, and } from "drizzle-orm";
import type { InsertSignalRecord } from "@db/schema";

export async function findAllSignals(unionId: string) {
  return getDb()
    .select()
    .from(signals)
    .where(eq(signals.unionId, unionId))
    .orderBy(desc(signals.createdAt));
}

export async function findSignalsBySymbol(unionId: string, symbol: string) {
  return getDb()
    .select()
    .from(signals)
    .where(and(eq(signals.unionId, unionId), eq(signals.symbol, symbol)))
    .orderBy(desc(signals.createdAt));
}

export async function createSignal(data: InsertSignalRecord) {
  const [id] = await getDb().insert(signals).values(data).$returningId();
  return findSignalById(id.id);
}

async function findSignalById(id: number) {
  return getDb().query.signals.findFirst({
    where: eq(signals.id, id),
  });
}

export async function resolveSignal(id: number, result: "success" | "fail") {
  await getDb()
    .update(signals)
    .set({ result, resolvedAt: new Date() })
    .where(eq(signals.id, id));
  return findSignalById(id);
}
