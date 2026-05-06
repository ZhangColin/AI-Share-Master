import { useEffect, useState, useRef } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useAuth } from "@/hooks/useAuth";
import { useDailyReport } from "@/hooks/useDailyReport";
import { loadFullStockData } from "@/data/stockSearchData";

export function DataInitializer() {
  const isReady = useAppStore((s) => s.isReady);
  const isLoading = useAppStore((s) => s.isLoading);
  const loadAll = useAppStore((s) => s.loadAll);
  const storeUserId = useAppStore((s) => s.userId);
  const { user, isLoggedIn } = useAuth();

  // 全局每日报告自动调度（16点触发）
  useDailyReport();

  // 追踪已经发起过loadAll的userId，避免重复加载
  const [loadedForUser, setLoadedForUser] = useState<string | null>(null);

  // 策略跟踪自动到期检查（每5分钟一次）
  const trackingCheckRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    // 未登录时不加载（AuthGate会拦截，这里是防御性检查）
    if (!isLoggedIn || !user?.id) return;

    // 已经为这个userId加载过了，跳过
    if (loadedForUser === user.id) return;

    // store中已经有这个userId的数据且已完成，跳过
    if (storeUserId === user.id && isReady) return;

    setLoadedForUser(user.id);
    loadAll(user.id);
    loadFullStockData();
  }, [isLoggedIn, user?.id, storeUserId, isReady, loadedForUser, loadAll]);

  // 策略跟踪到期检查：每5分钟检查一次
  useEffect(() => {
    if (!isLoggedIn || !user?.id) return;

    const check = async () => {
      try {
        const { checkMaturedTrackings } = await import("@/lib/strategyTracking");
        const count = await checkMaturedTrackings(user.id);
        if (count > 0) {
          console.log(`[DataInitializer] ${count} tracking records matured`);
        }
      } catch (e) {
        // 静默处理，不影响主流程
      }
    };

    // 立即检查一次
    check();

    trackingCheckRef.current = setInterval(check, 5 * 60 * 1000); // 5分钟

    return () => {
      if (trackingCheckRef.current) clearInterval(trackingCheckRef.current);
    };
  }, [isLoggedIn, user?.id]);

  // 只有在真的有数据在加载中（且已登录）时才显示loading遮罩
  if (isLoggedIn && user?.id && !isReady && isLoading) {
    return (
      <div className="fixed inset-0 z-[100] bg-[#0A1628] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-[#3B82F6] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-[#94A3B8]">正在加载数据...</p>
        </div>
      </div>
    );
  }

  return null;
}
