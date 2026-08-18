import { getDb } from "./connection";
import { watchlist } from "@db/schema";
import { eq, and } from "drizzle-orm";
import type { InsertWatchlistItem } from "@db/schema";

export async function findAllWatchlist(unionId: string) {
  return getDb().query.watchlist.findMany({
    where: eq(watchlist.unionId, unionId),
    orderBy: (w, { desc }) => [desc(w.addedAt)],
  });
}

export async function findWatchlistBySymbol(unionId: string, symbol: string) {
  return getDb().query.watchlist.findFirst({
    where: and(eq(watchlist.unionId, unionId), eq(watchlist.symbol, symbol)),
  });
}

export async function createWatchlistItem(data: InsertWatchlistItem) {
  const [row] = await getDb().insert(watchlist).values(data).returning({ id: watchlist.id });
  return findWatchlistById(row.id);
}

async function findWatchlistById(id: number) {
  return getDb().query.watchlist.findFirst({
    where: eq(watchlist.id, id),
  });
}

export async function deleteWatchlistBySymbol(unionId: string, symbol: string) {
  await getDb()
    .delete(watchlist)
    .where(and(eq(watchlist.unionId, unionId), eq(watchlist.symbol, symbol)));
}
