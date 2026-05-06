import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

/** 统一导出给各组件使用的认证 Hook */
export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // 初始化：监听登录状态（延迟初始化，避免阻塞）
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user && mounted) {
          setUser({
            id: session.user.id,
            email: session.user.email || "",
            name: session.user.user_metadata?.name || session.user.email?.split("@")[0] || "用户",
          });
        }
      } catch {
        // Supabase可能不可用，静默失败
      }
      if (mounted) setIsLoading(false);
    };
    // 延迟100ms初始化，避免阻塞页面渲染
    const timer = setTimeout(init, 100);
    
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        setUser({ id: session.user.id, email: session.user.email || "", name: session.user.user_metadata?.name || session.user.email?.split("@")[0] || "用户" });
      } else {
        setUser(null);
      }
    });

    return () => {
      mounted = false;
      clearTimeout(timer);
      listener.subscription.unsubscribe();
    };
  }, []);

  /** 注册 */
  const register = useCallback(async (email: string, password: string, name: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } },
    });
    if (error) return { success: false, error: error.message };
    return { success: true };
  }, []);

  /** 登录 */
  const login = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { success: false, error: error.message };
    return { success: true };
  }, []);

  /** 退出登录 */
  const logout = useCallback(async () => {
    await supabase.auth.signOut();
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
