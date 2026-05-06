import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/useAuth";
import { LogIn, UserPlus, Mail, Lock, Eye, EyeOff, ArrowRight, AlertCircle } from "lucide-react";

export default function Login() {
  const { register, login } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setError("");
    if (!email.trim() || !password) { setError("请填写邮箱和密码"); return; }
    setLoading(true);
    const result = await login(email.trim(), password);
    setLoading(false);
    if (result.success) {
      // 先切到首页hash再reload，避免reload后还是#/login导致路由混乱
      window.location.hash = "/";
      window.location.reload();
    } else {
      setError(result.error || "登录失败");
    }
  };

  const handleRegister = async () => {
    setError("");
    if (!email.trim() || !password || !name.trim()) { setError("请填写所有字段"); return; }
    if (password.length < 6) { setError("密码至少6位"); return; }
    setLoading(true);
    const result = await register(email.trim(), password, name.trim());
    if (result.success) {
      // 注册后自动尝试登录（邮箱确认关闭后直接登录成功）
      await new Promise((r) => setTimeout(r, 500)); // 给Supabase处理时间
      const loginResult = await login(email.trim(), password);
      if (loginResult.success) {
        window.location.hash = "/";
        window.location.reload();
      } else if (loginResult.error?.includes("Email not confirmed")) {
        setError("注册成功！请查收邮箱确认邮件，或联系管理员关闭邮箱确认");
        setMode("login");
      } else {
        setError("注册成功，请登录");
        setMode("login");
      }
    } else {
      setError(result.error || "注册失败");
    }
    setLoading(false);
  };

  const isRegister = mode === "register";

  return (
    <div className="flex min-h-[calc(100vh-80px)] items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10 text-primary">
            {isRegister ? <UserPlus className="w-7 h-7" /> : <LogIn className="w-7 h-7" />}
          </div>
          <h1 className="text-2xl font-bold">{isRegister ? "创建账号" : "账号登录"}</h1>
          <p className="text-sm text-muted-foreground">
            {isRegister ? "注册后数据自动同步到云端" : "登录后恢复您的所有数据"}
          </p>
        </div>

        <div className="bg-card border rounded-2xl p-6 space-y-4 shadow-sm">
          {error && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {/* 昵称（仅注册） */}
          {isRegister && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium">昵称</label>
              <div className="relative">
                <UserPlus className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input placeholder="您的昵称" value={name} onChange={(e) => setName(e.target.value)} className="pl-10 h-11" />
              </div>
            </div>
          )}

          {/* 邮箱 */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">邮箱</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="email"
                placeholder="your@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (isRegister ? handleRegister() : handleLogin())}
                className="pl-10 h-11"
              />
            </div>
          </div>

          {/* 密码 */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{isRegister ? "设置密码" : "密码"}</label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type={showPassword ? "text" : "password"}
                placeholder={isRegister ? "至少6位" : "输入密码"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (isRegister ? handleRegister() : handleLogin())}
                className="pl-10 pr-10 h-11"
              />
              <button onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <Button className="w-full h-11 text-base font-medium" size="lg" onClick={isRegister ? handleRegister : handleLogin} disabled={loading}>
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                处理中...
              </span>
            ) : (
              <span className="flex items-center gap-2">{isRegister ? "创建账号" : "登录"}<ArrowRight className="w-4 h-4" /></span>
            )}
          </Button>
        </div>

        <div className="text-center space-y-2">
          {isRegister ? (
            <button onClick={() => { setMode("login"); setError(""); }} className="text-sm text-primary hover:underline">已有账号？直接登录</button>
          ) : (
            <button onClick={() => { setMode("register"); setError(""); }} className="text-sm text-primary hover:underline">没有账号？立即注册</button>
          )}
        </div>

        <div className="text-center text-xs text-muted-foreground">
          数据存储在云端，换设备登录自动同步
        </div>
      </div>
    </div>
  );
}
