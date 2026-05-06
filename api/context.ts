import type { FetchCreateContextFnOptions } from "@trpc/server/adapters/fetch";
import { getDb } from "./queries/connection";
import { users } from "@db/schema";
import { eq } from "drizzle-orm";

export type TrpcContext = {
  req: Request;
  resHeaders: Headers;
  user?: { id: number; unionId: string; name: string | null; role: string };
};

function getCookie(req: Request, name: string): string | undefined {
  const cookie = req.headers.get("cookie");
  if (!cookie) return undefined;
  const match = cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

export async function createContext(
  opts: FetchCreateContextFnOptions,
): Promise<TrpcContext> {
  const req = opts.req;
  const unionId = getCookie(req, "unionId");

  if (!unionId) {
    return { req, resHeaders: opts.resHeaders };
  }

  try {
    const db = getDb();
    const user = await db.select().from(users).where(eq(users.unionId, unionId)).limit(1);
    if (user.length > 0) {
      return {
        req,
        resHeaders: opts.resHeaders,
        user: {
          id: user[0].id,
          unionId: user[0].unionId,
          name: user[0].name,
          role: user[0].role,
        },
      };
    }
  } catch (e) {
    console.warn("[context] 用户查询失败:", e);
  }

  return { req, resHeaders: opts.resHeaders };
}
