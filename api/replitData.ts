import type { Hono } from "hono";
import { getSessionUser } from "./replitAuth";
import { query } from "./postgres";

export function registerDataRoutes(app: Hono<any>) {
  app.get("/api/data", async (c) => {
    const user = await getSessionUser(c.req.raw);
    if (!user) return c.json({ error: "请先登录" }, 401);

    const result = await query<{ data: unknown }>(
      "SELECT data FROM app_user_data WHERE user_id = $1 LIMIT 1",
      [user.id],
    );
    return c.json({ data: result.rows[0]?.data ?? null });
  });

  app.put("/api/data", async (c) => {
    const user = await getSessionUser(c.req.raw);
    if (!user) return c.json({ error: "请先登录" }, 401);

    const body = await c.req.json().catch(() => null);
    if (!body || typeof body.data !== "object" || body.data === null || Array.isArray(body.data)) {
      return c.json({ error: "数据格式不正确" }, 400);
    }

    await query(
      `INSERT INTO app_user_data (user_id, data, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [user.id, JSON.stringify(body.data)],
    );
    return c.json({ ok: true });
  });
}