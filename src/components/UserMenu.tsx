import { useState, useRef, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useNavigate } from "@/lib/router";
import { cn } from "@/lib/utils";
import { User, LogOut, Download, Users, ChevronDown } from "lucide-react";

export default function UserMenu() {
  const { user, isLoggedIn, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleLogout = async () => {
    await logout();
    setOpen(false);
    window.location.hash = "/login";
    window.location.reload();
  };

  const handleExport = async () => {
    try {
      const { bundleUserData } = await import("@/lib/db");
      if (!user) return;
      const data = await bundleUserData(user.id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `zhitou_backup_${user.id.slice(0, 8)}_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("导出失败:", e);
    }
    setOpen(false);
  };

  if (!isLoggedIn || !user) {
    return (
      <a href="#/login" className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-[#3B82F6] hover:bg-[#1A2A45] rounded-lg transition-colors">
        <User className="w-4 h-4" />
        <span className="hidden sm:block">登录</span>
      </a>
    );
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className={cn("flex items-center gap-2 px-3 py-1.5 rounded-lg transition-all bg-[#1A2A45] border border-[#1E3A5F] hover:border-[#3B82F6]/50", open && "border-[#3B82F6]/50")}
      >
        <div className="w-6 h-6 rounded-full bg-[#3B82F6]/20 flex items-center justify-center">
          <User className="w-3.5 h-3.5 text-[#3B82F6]" />
        </div>
        <span className="text-sm text-[#F1F5F9] hidden sm:block max-w-[80px] truncate">{user.name}</span>
        <ChevronDown className={cn("w-3.5 h-3.5 text-[#94A3B8] transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-56 rounded-xl bg-[#0F1D32] border border-[#1E3A5F] shadow-2xl py-2 z-50">
          <div className="px-4 py-3 border-b border-[#1E3A5F]/50">
            <p className="text-sm font-medium text-[#F1F5F9]">{user.name}</p>
            <p className="text-xs text-[#64748B] mt-0.5 truncate">{user.email}</p>
          </div>
          <div className="py-1">
            <button onClick={handleExport} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1A2A45] transition-colors text-left">
              <Download className="w-4 h-4" />导出数据备份
            </button>
            <a href="#/login" onClick={() => setOpen(false)} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#1A2A45] transition-colors text-left">
              <Users className="w-4 h-4" />切换账号
            </a>
            <div className="my-1 border-t border-[#1E3A5F]/50" />
            <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors text-left">
              <LogOut className="w-4 h-4" />退出登录
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
