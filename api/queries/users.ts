import { getDb } from "./connection";
import { users } from "@db/schema";
import { eq } from "drizzle-orm";

export async function findUserByUnionId(unionId: string) {
  const db = getDb();
  const result = await db.select().from(users).where(eq(users.unionId, unionId)).limit(1);
  return result[0] ?? null;
}

export async function createUser(data: { unionId: string; name?: string; email?: string; avatar?: string }) {
  const db = getDb();
  const result = await db.insert(users).values({
    unionId: data.unionId,
    name: data.name ?? null,
    email: data.email ?? null,
    avatar: data.avatar ?? null,
  }).returning({ id: users.id });
  const id = result[0]?.id;
  if (!id) return null;
  return findUserByUnionId(data.unionId);
}

export async function upsertUser(data: { unionId: string; name?: string; email?: string; avatar?: string }) {
  const existing = await findUserByUnionId(data.unionId);
  if (existing) return existing;
  return createUser(data);
}

export async function updateUserLastSignIn(unionId: string) {
  const db = getDb();
  await db.update(users).set({ lastSignInAt: new Date() }).where(eq(users.unionId, unionId));
}
