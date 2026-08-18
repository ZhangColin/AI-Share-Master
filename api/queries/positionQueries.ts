import { getDb } from "./connection";
import { positions } from "@db/schema";
import { eq, and } from "drizzle-orm";
import type { InsertPosition } from "@db/schema";

export async function findAllPositions(unionId: string) {
  return getDb().query.positions.findMany({
    where: eq(positions.unionId, unionId),
    orderBy: (p, { desc }) => [desc(p.addedAt)],
  });
}

export async function findPositionBySymbol(unionId: string, symbol: string) {
  return getDb().query.positions.findFirst({
    where: and(eq(positions.unionId, unionId), eq(positions.symbol, symbol)),
  });
}

export async function createPosition(data: InsertPosition) {
  const [row] = await getDb().insert(positions).values(data).returning({ id: positions.id });
  return findPositionById(row.id);
}

async function findPositionById(id: number) {
  return getDb().query.positions.findFirst({
    where: eq(positions.id, id),
  });
}

export async function updatePosition(unionId: string, symbol: string, shares: number, avgCost: number) {
  await getDb()
    .update(positions)
    .set({ shares, avgCost })
    .where(and(eq(positions.unionId, unionId), eq(positions.symbol, symbol)));
  return findPositionBySymbol(unionId, symbol);
}

export async function deletePositionBySymbol(unionId: string, symbol: string) {
  await getDb()
    .delete(positions)
    .where(and(eq(positions.unionId, unionId), eq(positions.symbol, symbol)));
}
