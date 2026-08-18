export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role?: string;
}

type AuthResponse = { user?: AuthUser | null; error?: string };
type AuthListener = (user: AuthUser | null) => void;

const listeners = new Set<AuthListener>();

function notify(user: AuthUser | null) {
  listeners.forEach((listener) => listener(user));
}

async function request<T extends AuthResponse>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { error: body.error || "请求失败" } as T;
  }
  return body as T;
}

export async function getSession(): Promise<{ user: AuthUser | null }> {
  const response = await request<{ user: AuthUser | null }>("/api/auth/session");
  return { user: response.user ?? null };
}

export async function register(email: string, password: string, name: string) {
  const response = await request<{ user?: AuthUser; error?: string }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, name }),
  });
  if (response.error) return { success: false, error: response.error };
  if (response.user) notify(response.user);
  return { success: true };
}

export async function login(email: string, password: string) {
  const response = await request<{ user?: AuthUser; error?: string }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (response.error) return { success: false, error: response.error };
  if (response.user) notify(response.user);
  return { success: true };
}

export async function logout() {
  await request("/api/auth/logout", { method: "POST" });
  notify(null);
}

export function onAuthStateChange(listener: AuthListener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}