import { useState, useEffect, useCallback } from "react";
import * as auth from "@/lib/auth";
import type { AuthUser } from "@/lib/auth";
export type { AuthUser };

/** 统一导出给各组件使用的认证 Hook */
export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // 初始化：监听登录状态（延迟初始化，避免阻塞）
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const { user } = await auth.getSession();
        if (user && mounted) setUser(user);
      } catch {
        // 未登录或服务暂时不可用时由 AuthGate 显示登录页
      }
      if (mounted) setIsLoading(false);
    };
    // 延迟100ms初始化，避免阻塞页面渲染
    const timer = setTimeout(init, 100);
    
    const unsubscribe = auth.onAuthStateChange((nextUser) => {
      if (mounted) setUser(nextUser);
    });

    return () => {
      mounted = false;
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  /** 注册 */
  const register = useCallback(async (email: string, password: string, name: string) => {
    return auth.register(email, password, name);
  }, []);

  /** 登录 */
  const login = useCallback(async (email: string, password: string) => {
    return auth.login(email, password);
  }, []);

  /** 退出登录 */
  const logout = useCallback(async () => {
    await auth.logout();
    setUser(null);
  }, []);

  return {
    user,
    isLoggedIn: !!user,
    isLoading,
    register,
    login,
    logout,
  };
}
