import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { compareSync as compareBcryptSync } from "bcryptjs";
import type { Hono } from "hono";
import { query } from "./postgres";

const SESSION_COOKIE = "zhitou_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

type UserRow = {
  id: string;
  email: string;
  name: string;
  role: string;
};

function normalizeEmail(email: unknown): string {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

function getCookie(request: Request, name: string): string | null {
  const value = request.headers.get("cookie") ?? "";
  const match = value.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  if (/^\$2[aby]\$\d{2}\$/.test(stored)) {
    return compareBcryptSync(password, stored);
  }
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}

function publicUser(user: UserRow) {
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

function setSessionCookie(headers: Headers, token: string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  headers.set(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}${secure}`,
  );
}

function clearSessionCookie(headers: Headers) {
  headers.set(
    "Set-Cookie",
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
  );
}

async function createSession(userId: string, headers: Headers) {
  const token = randomBytes(32).toString("base64url");
  await query(
    `INSERT INTO app_sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '30 days')`,
    [hashSessionToken(token), userId],
  );
  setSessionCookie(headers, token);
}

export async function getSessionUser(request: Request): Promise<UserRow | null> {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;

  const result = await query<UserRow>(
    `SELECT u.id, u.email, u.name, u.role
     FROM app_sessions s
     JOIN app_users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW()
     LIMIT 1`,
    [hashSessionToken(token)],
  );
  return result.rows[0] ?? null;
}

async function readCredentials(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  return {
    email: normalizeEmail(body.email),
    password: typeof body.password === "string" ? body.password : "",
    name: typeof body.name === "string" ? body.name.trim() : "",
  };
}

export function registerAuthRoutes(app: Hono<any>) {
  app.post("/api/auth/register", async (c) => {
    const { email, password, name } = await readCredentials(c.req.raw);
    if (!email || !email.includes("@")) {
      return c.json({ error: "请输入有效的邮箱" }, 400);
    }
    if (password.length < 6) {
      return c.json({ error: "密码至少6位" }, 400);
    }
    if (!name || name.length > 100) {
      return c.json({ error: "请输入昵称" }, 400);
    }

    const userId = randomUUID();
    try {
      const result = await query<UserRow>(
        `INSERT INTO app_users (id, email, password_hash, name)
         VALUES ($1, $2, $3, $4)
         RETURNING id, email, name, role`,
        [userId, email, hashPassword(password), name],
      );
      const headers = new Headers();
      await createSession(userId, headers);
      return new Response(JSON.stringify({ user: publicUser(result.rows[0]) }), {
        status: 201,
        headers: new Headers([
          ["Content-Type", "application/json"],
          ["Set-Cookie", headers.get("Set-Cookie") ?? ""],
        ]),
      });
    } catch (error: any) {
      if (error?.code === "23505") {
        return c.json({ error: "该邮箱已注册，请直接登录" }, 409);
      }
      console.error("[Auth] register failed:", error);
      return c.json({ error: "注册失败，请稍后重试" }, 500);
    }
  });

  app.post("/api/auth/login", async (c) => {
    const { email, password } = await readCredentials(c.req.raw);
    const result = await query<UserRow & { password_hash: string }>(
      `SELECT id, email, name, role, password_hash
       FROM app_users WHERE email = $1 LIMIT 1`,
      [email],
    );
    const user = result.rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      return c.json({ error: "邮箱或密码错误" }, 401);
    }

    await query("UPDATE app_users SET last_sign_in_at = NOW(), updated_at = NOW() WHERE id = $1", [user.id]);
    const headers = new Headers();
    await createSession(user.id, headers);
    return new Response(JSON.stringify({ user: publicUser(user) }), {
      headers: new Headers([
        ["Content-Type", "application/json"],
        ["Set-Cookie", headers.get("Set-Cookie") ?? ""],
      ]),
    });
  });

  app.get("/api/auth/session", async (c) => {
    const user = await getSessionUser(c.req.raw);
    return c.json({ user: user ? publicUser(user) : null });
  });

  app.post("/api/auth/logout", async (c) => {
    const token = getCookie(c.req.raw, SESSION_COOKIE);
    if (token) {
      await query("DELETE FROM app_sessions WHERE token_hash = $1", [hashSessionToken(token)]);
    }
    const headers = new Headers();
    clearSessionCookie(headers);
    return new Response(JSON.stringify({ ok: true }), {
      headers: new Headers([
        ["Content-Type", "application/json"],
        ["Set-Cookie", headers.get("Set-Cookie") ?? ""],
      ]),
    });
  });
}