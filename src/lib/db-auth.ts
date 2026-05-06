import Dexie, { type EntityTable } from "dexie";

/** 用户账号元数据表（所有用户集中在一个表中，用于登录验证） */
interface UserAccount {
  id?: number;
  unionId: string;      // 唯一标识
  username: string;     // 显示用户名
  passwordHash: string; // SHA-256哈希
  createdAt: string;
  lastLoginAt: string;
}

class AuthDatabase extends Dexie {
  accounts!: EntityTable<UserAccount, "id">;

  constructor() {
    super("zhitou_auth");
    this.version(1).stores({
      accounts: "++id, unionId, username",
    });
  }
}

const authDb = new AuthDatabase();

/** SHA-256 哈希 */
export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** 验证密码 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const inputHash = await hashPassword(password);
  return inputHash === hash;
}

/** 生成 unionId */
function generateUnionId(username: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${username}_${ts}_${rand}`;
}

/** 注册新账号 */
export async function registerAccount(
  username: string,
  password: string
): Promise<{ success: boolean; error?: string; unionId?: string }> {
  // 检查用户名是否已存在
  const existing = await authDb.accounts.where("username").equals(username).first();
  if (existing) {
    return { success: false, error: "用户名已存在" };
  }

  const passwordHash = await hashPassword(password);
  const unionId = generateUnionId(username);

  await authDb.accounts.add({
    unionId,
    username,
    passwordHash,
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
  });

  return { success: true, unionId };
}

/** 登录验证 */
export async function loginAccount(
  username: string,
  password: string
): Promise<{ success: boolean; error?: string; unionId?: string; username?: string }> {
  const account = await authDb.accounts.where("username").equals(username).first();
  if (!account) {
    return { success: false, error: "用户名不存在" };
  }

  const valid = await verifyPassword(password, account.passwordHash);
  if (!valid) {
    return { success: false, error: "密码错误" };
  }

  // 更新最后登录时间
  await authDb.accounts.where("unionId").equals(account.unionId).modify({
    lastLoginAt: new Date().toISOString(),
  });

  return { success: true, unionId: account.unionId, username: account.username };
}

/** 通过 unionId 获取用户信息 */
export async function getAccountByUnionId(unionId: string): Promise<UserAccount | undefined> {
  return authDb.accounts.where("unionId").equals(unionId).first();
}

/** 列出所有账号 */
export async function listAccounts(): Promise<
  { unionId: string; username: string; lastLoginAt: string }[]
> {
  const accounts = await authDb.accounts.toArray();
  return accounts
    .map((a) => ({
      unionId: a.unionId,
      username: a.username,
      lastLoginAt: a.lastLoginAt,
    }))
    .sort((a, b) => b.lastLoginAt.localeCompare(a.lastLoginAt));
}

/** 修改密码 */
export async function changePassword(
  unionId: string,
  oldPassword: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  const account = await authDb.accounts.where("unionId").equals(unionId).first();
  if (!account) return { success: false, error: "账号不存在" };

  const valid = await verifyPassword(oldPassword, account.passwordHash);
  if (!valid) return { success: false, error: "原密码错误" };

  const newHash = await hashPassword(newPassword);
  await authDb.accounts.where("unionId").equals(unionId).modify({
    passwordHash: newHash,
  });
  return { success: true };
}

/** 删除账号 */
export async function deleteAccount(unionId: string): Promise<void> {
  await authDb.accounts.where("unionId").equals(unionId).delete();
}

// ─── Session 管理 ───

const SESSION_KEY = "zhitou_session";

export interface Session {
  unionId: string;
  username: string;
  loggedInAt: string;
}

/** 保存登录会话 */
export function saveSession(session: Session): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

/** 获取当前会话 */
export function getSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

/** 清除会话（退出登录） */
export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

/** 设置cookie（用于数据库路由） */
export function setUnionIdCookie(unionId: string): void {
  const maxAge = 365 * 24 * 60 * 60;
  document.cookie = `unionId=${encodeURIComponent(unionId)}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

/** 清除cookie */
export function clearUnionIdCookie(): void {
  document.cookie = "unionId=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
}
