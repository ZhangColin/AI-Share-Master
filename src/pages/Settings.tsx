import { useAuth } from "@/hooks/useAuth";
import { useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  Settings as SettingsIcon, Shield, Bell, Database, Info, RotateCcw, Trash2, AlertTriangle, RefreshCw,
  Calendar, FileText, Loader2, LayoutTemplate, Plus, X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useDailyReport } from '@/hooks/useDailyReport';
import type { FooterConfig } from '@/lib/db-types';

type RiskLevel = 'conservative' | 'moderate' | 'aggressive';

const fadeUp = { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 } };
const easeSmooth = [0.16, 1, 0.3, 1] as [number, number, number, number];

/* ═══════════════════════════════════════════════════════════
   设置页面 — 全部功能真实可用，状态持久化到 Replit PostgreSQL 云端数据库
   AI信号阈值默认80%，数据刷新间隔30秒
   ═══════════════════════════════════════════════════════════ */

export default function Settings() {
  const { user } = useAuth();
  const userId = user?.id || "";
  const settings = useAppStore((s) => s.settings);
  const updateStoreSettings = useAppStore((s) => s.updateStoreSettings);
  const resetAll = useAppStore((s) => s.resetAll);
  const watchlistCount = useAppStore((s) => s.watchlist.length);
  const positionCount = useAppStore((s) => s.positions.length);
  const tradeCount = useAppStore((s) => s.trades.length);
  const signalsCount = useAppStore((s) => s.signals.length);

  const [saved, setSaved] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [error, setError] = useState('');

  // ─── 每日报告补跑（起止日期时间段） ───
  const { generateReport } = useDailyReport(false);
  const [bfStart, setBfStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [bfEnd, setBfEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [bfStatus, setBfStatus] = useState<'idle'|'running'|'done'|'error'>('idle');
  const [bfResult, setBfResult] = useState<{ generated: number; skipped: number; total: number } | null>(null);
  const [bfProgress, setBfProgress] = useState({ done: 0, total: 0 });
  const [bfLogs, setBfLogs] = useState<string[]>([]);

  // 本地工具：获取交易日列表（去除周末）
  const getLocalTradingDays = useCallback((start: string, end: string): string[] => {
    const days: string[] = [];
    const cur = new Date(start + "T12:00:00");
    const last = new Date(end + "T12:00:00");
    while (cur <= last) {
      const day = cur.getDay();
      if (day !== 0 && day !== 6) {
        const y = cur.getFullYear();
        const m = String(cur.getMonth() + 1).padStart(2, "0");
        const d = String(cur.getDate()).padStart(2, "0");
        days.push(`${y}-${m}-${d}`);
      }
      cur.setDate(cur.getDate() + 1);
    }
    return days;
  }, []);

  const handleBackfill = useCallback(async () => {
    if (!userId) { setBfLogs(['错误: userId 为空']); return; }
    if (bfStatus === 'running') { setBfLogs(['错误: 已在运行中']); return; }

    setBfStatus('running');
    setBfResult(null);
    setBfProgress({ done: 0, total: 0 });
    // 直接读取 store 状态
    const state = useAppStore.getState();
    const wl = state.watchlist;
    const sig = state.signals;
    setBfLogs([`store: wl=${wl.length}, sig=${sig.length}, userId=${!!state.user?.id}`]);

    try {
      const tradingDays = getLocalTradingDays(bfStart, bfEnd);
      setBfLogs((prev) => [...prev, `交易日: ${tradingDays.length} 天`]);

      if (tradingDays.length === 0) {
        setBfResult({ generated: 0, skipped: 0, total: 0 });
        setBfStatus('error');
        setTimeout(() => setBfStatus('idle'), 3000);
        return;
      }

      let generated = 0;
      let skipped = 0;

      for (let i = 0; i < tradingDays.length; i++) {
        const dateStr = tradingDays[i];
        setBfProgress({ done: i + 1, total: tradingDays.length });
        setBfLogs((prev) => [...prev, `[${dateStr}] 调用 generateReport...`]);

        // 关键：直接传入 userId 和 watchlist，绕开 useDailyReport 闭包陷阱
        const result = await generateReport(dateStr, { userId, stockList: wl });
        setBfLogs((prev) => [...prev, `[${dateStr}] saved=${result.saved}, skipped=${result.skipped}, ${result.debug || ''}`]);

        if (result.skipped) {
          skipped++;
        } else if (result.saved > 0) {
          generated++;
        }
      }

      setBfLogs((prev) => [...prev, `总计: 生成${generated}天 跳过${skipped}天`]);
      setBfResult({ generated, skipped, total: tradingDays.length });
      setBfStatus(generated > 0 ? 'done' : 'error');
    } catch (e: any) {
      setBfLogs((prev) => [...prev, `异常: ${e?.message || String(e)}`]);
      setBfStatus('error');
    }
    setTimeout(() => setBfStatus('idle'), 5000);
  }, [userId, bfStart, bfEnd, bfStatus, generateReport, getLocalTradingDays, watchlistCount, signalsCount]);

  // 安全解构 settings（防止 undefined）
  const riskLevel = settings?.riskLevel ?? 'moderate';
  const minConfidence = settings?.minConfidence ?? 80;
  const refreshInterval = settings?.refreshInterval ?? 30;
  const notifications = settings?.notifications ?? {
    signalPush: true, opportunityAlert: true, portfolioChange: true,
    priceWarning: false, dailySummary: true,
  };

  const handleSave = useCallback(() => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }, []);

  const handleClearAll = useCallback(async () => {
    try {
      if (userId) await resetAll(userId);
      setCleared(true);
      setShowClearConfirm(false);
      setTimeout(() => setCleared(false), 2000);
    } catch (e) {
      setError('操作失败: ' + String(e));
    }
  }, [resetAll]);

  const handleResetSettings = useCallback(async () => {
    try {
      if (userId) await updateStoreSettings(userId, {
        riskLevel: 'moderate',
        minConfidence: 80,
        notifications: {
          signalPush: true, opportunityAlert: true, portfolioChange: true,
          priceWarning: false, dailySummary: true,
        },
        refreshInterval: 30,
      });
      setShowResetConfirm(false);
      handleSave();
    } catch (e) {
      setError('重置失败: ' + String(e));
    }
  }, [updateStoreSettings, handleSave]);

  // ─── 管理员：页脚管理 ───
  const isAdmin = user?.email === 'siounex@qq.com';

  const defaultFooterConfig: FooterConfig = {
    brandName: '智投助手',
    brandDescription: '智能股票跟踪与交易信号系统，基于AI技术为您的投资决策提供数据支持。',
    quickLinks: [
      { to: '/', label: 'Dashboard' },
      { to: '/watchlist', label: '自选股管理' },
      { to: '/portfolio', label: '持仓管理' },
      { to: '/signals', label: 'AI信号中心' },
    ],
    contactEmail: 'support@zhitouzhushou.com',
    showGithub: true,
    showTwitter: true,
    copyrightText: '. All rights reserved. 本应用仅供学习交流，不构成投资建议。',
    showCopyrightYear: true,
  };

  const [footerCfg, setFooterCfg] = useState<FooterConfig>(() => {
    const saved = settings?.footerConfig;
    return saved ? { ...defaultFooterConfig, ...saved } : { ...defaultFooterConfig };
  });

  const handleSaveFooter = useCallback(async () => {
    try {
      await updateStoreSettings(userId, { footerConfig: footerCfg });
      handleSave();
    } catch (e) {
      setError('页脚保存失败: ' + String(e));
    }
  }, [userId, footerCfg, updateStoreSettings, handleSave]);

  const handleResetFooter = useCallback(async () => {
    setFooterCfg({ ...defaultFooterConfig });
    await updateStoreSettings(userId, { footerConfig: defaultFooterConfig });
    handleSave();
  }, [userId, updateStoreSettings, handleSave]);

  const riskOptions: { level: RiskLevel; label: string; desc: string }[] = [
    { level: 'conservative', label: '保守型', desc: '优先保本，低仓位' },
    { level: 'moderate', label: '稳健型', desc: '平衡收益与风险' },
    { level: 'aggressive', label: '激进型', desc: '追求高收益' },
  ];

  const notifItems = [
    { key: 'signalPush' as const, label: 'AI信号推送', desc: '新AI信号到达时Dashboard顶部提醒' },
    { key: 'opportunityAlert' as const, label: '机会提醒', desc: '自选股涨幅超5%时Dashboard提醒' },
    { key: 'portfolioChange' as const, label: '持仓异动', desc: '持仓盈亏较上次变动超5%时提醒' },
    { key: 'priceWarning' as const, label: '价格预警', desc: '个股涨跌幅绝对值超7%时提醒' },
    { key: 'dailySummary' as const, label: '每日摘要', desc: '每日首次打开时显示持仓概况' },
  ];

  return (
    <motion.div initial={fadeUp.initial} animate={fadeUp.animate} transition={{ duration: 0.5, ease: easeSmooth }}
      className="w-full max-w-3xl mx-auto pb-24">

      {/* ─── 页面头部 ─── */}
      <div className="mb-5 flex items-center gap-3">
        <SettingsIcon className="w-5 h-5 text-[#3B82F6]" />
        <h1 className="text-xl font-bold text-[#F1F5F9]">系统设置</h1>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#EF4444] text-sm">{error}</div>
      )}
      {saved && (
        <div className="mb-4 p-3 rounded-lg bg-[#10B981]/10 border border-[#10B981]/30 text-[#10B981] text-sm">✓ 设置已保存</div>
      )}
      {cleared && (
        <div className="mb-4 p-3 rounded-lg bg-[#10B981]/10 border border-[#10B981]/30 text-[#10B981] text-sm">✓ 所有数据已清除</div>
      )}

      {/* ─── 风险偏好 ─── */}
      <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 md:p-5 card-glow mb-5">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="w-4 h-4 text-[#3B82F6]" />
          <h2 className="text-base md:text-lg font-semibold text-[#F1F5F9]">风险偏好</h2>
        </div>
        <p className="text-xs text-[#94A3B8] mb-3">AI将根据您的风险偏好调整分析策略和买卖建议</p>
        <div className="grid grid-cols-3 gap-2">
          {riskOptions.map((opt) => (
            <button key={opt.level} onClick={() => { updateStoreSettings(userId, { riskLevel: opt.level }); handleSave(); }}
              className={cn('p-3 rounded-lg border text-center transition-all',
                riskLevel === opt.level
                  ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F1F5F9]'
                  : 'border-[#1E3A5F] bg-[#0A1628] text-[#94A3B8] hover:border-[#3B82F6]/50')}>
              <p className="text-sm font-medium">{opt.label}</p>
              <p className="text-[10px] mt-0.5">{opt.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* ─── AI信号阈值 ─── */}
      <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 md:p-5 card-glow mb-5">
        <div className="flex items-center gap-2 mb-4">
          <SettingsIcon className="w-4 h-4 text-[#A78BFA]" />
          <h2 className="text-base md:text-lg font-semibold text-[#F1F5F9]">AI信号阈值</h2>
        </div>
        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm text-[#94A3B8]">最低置信度</label>
              <span className="text-sm font-mono text-[#3B82F6]">{minConfidence}%</span>
            </div>
            <input type="range" min={30} max={95} step={5} value={minConfidence}
              onChange={(e) => { updateStoreSettings(userId, { minConfidence: Number(e.target.value) }); handleSave(); }}
              className="w-full h-2 bg-[#0A1628] rounded-lg appearance-none cursor-pointer accent-[#3B82F6]" />
            <div className="flex justify-between text-[10px] text-[#475569] mt-1">
              <span>30%（宽松）</span><span>95%（严格）</span>
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm text-[#94A3B8]">数据刷新间隔</label>
              <span className="text-sm font-mono text-[#3B82F6]">{refreshInterval}秒</span>
            </div>
            <input type="range" min={10} max={120} step={10} value={refreshInterval}
              onChange={(e) => { updateStoreSettings(userId, { refreshInterval: Number(e.target.value) }); handleSave(); }}
              className="w-full h-2 bg-[#0A1628] rounded-lg appearance-none cursor-pointer accent-[#3B82F6]" />
            <div className="flex justify-between text-[10px] text-[#475569] mt-1">
              <span>10秒</span><span>120秒</span>
            </div>
          </div>
        </div>
      </div>

      {/* ─── 通知设置 ─── */}
      <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 md:p-5 card-glow mb-5">
        <div className="flex items-center gap-2 mb-4">
          <Bell className="w-4 h-4 text-[#F59E0B]" />
          <h2 className="text-base md:text-lg font-semibold text-[#F1F5F9]">通知设置</h2>
        </div>
        <div className="space-y-1">
          {notifItems.map((item) => {
            const checked = notifications[item.key] ?? false;
            return (
              <label key={item.key}
                className="flex items-center justify-between px-3 py-3 rounded-lg hover:bg-[#0A1628] cursor-pointer transition-colors"
                onClick={() => {
                  updateStoreSettings(userId, {
                    notifications: { ...notifications, [item.key]: !checked },
                  });
                  handleSave();
                }}>
                <div>
                  <p className="text-sm font-medium text-[#F1F5F9]">{item.label}</p>
                  <p className="text-xs text-[#475569]">{item.desc}</p>
                </div>
                <div className={cn('w-11 h-6 rounded-full relative transition-colors shrink-0',
                  checked ? 'bg-[#3B82F6]' : 'bg-[#1E3A5F]')}>
                  <div className={cn('absolute top-0.5 w-5 h-5 rounded-full bg-white transition-transform',
                    checked ? 'translate-x-[22px]' : 'translate-x-0.5')} />
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {/* ─── 数据管理 ─── */}
      <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 md:p-5 card-glow mb-5">
        <div className="flex items-center gap-2 mb-4">
          <Database className="w-4 h-4 text-[#EF4444]" />
          <h2 className="text-base md:text-lg font-semibold text-[#EF4444]">危险区域</h2>
        </div>
        <p className="text-xs text-[#94A3B8] mb-3">以下操作不可撤销，请谨慎操作</p>
        <div className="space-y-2">
          {/* 清除所有数据 */}
          <div className="flex items-center justify-between p-3 rounded-lg bg-[#0A1628] border border-[#1E3A5F]">
            <div>
              <p className="text-sm font-medium text-[#F1F5F9]">清除所有数据</p>
              <p className="text-xs text-[#475569]">删除自选股、持仓、交易记录和AI信号（共{watchlistCount + positionCount + tradeCount + signalsCount}条）</p>
            </div>
            {!showClearConfirm ? (
              <button onClick={() => setShowClearConfirm(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EF4444]/15 text-[#EF4444] text-xs font-medium hover:bg-[#EF4444]/25 transition-colors shrink-0">
                <Trash2 className="w-3.5 h-3.5" />清除
              </button>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <button onClick={() => setShowClearConfirm(false)}
                  className="px-3 py-1.5 rounded-lg border border-[#1E3A5F] text-xs text-[#94A3B8] hover:bg-[#1A2A45]">取消</button>
                <button onClick={handleClearAll}
                  className="px-3 py-1.5 rounded-lg bg-[#EF4444] text-white text-xs font-medium hover:bg-[#EF4444]/90">
                  确认删除
                </button>
              </div>
            )}
          </div>
          {/* 重置设置 */}
          <div className="flex items-center justify-between p-3 rounded-lg bg-[#0A1628] border border-[#1E3A5F]">
            <div>
              <p className="text-sm font-medium text-[#F1F5F9]">恢复默认设置</p>
              <p className="text-xs text-[#475569]">将风险偏好、通知设置等恢复为默认值</p>
            </div>
            {!showResetConfirm ? (
              <button onClick={() => setShowResetConfirm(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EF4444]/15 text-[#EF4444] text-xs font-medium hover:bg-[#EF4444]/25 transition-colors shrink-0">
                <RefreshCw className="w-3.5 h-3.5" />重置
              </button>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <button onClick={() => setShowResetConfirm(false)}
                  className="px-3 py-1.5 rounded-lg border border-[#1E3A5F] text-xs text-[#94A3B8] hover:bg-[#1A2A45]">取消</button>
                <button onClick={handleResetSettings}
                  className="px-3 py-1.5 rounded-lg bg-[#EF4444] text-white text-xs font-medium hover:bg-[#EF4444]/90">
                  确认重置
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ─── 每日报告补跑 ─── */}
      <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 md:p-5 card-glow">
        <div className="flex items-center gap-2 mb-4">
          <Calendar className="w-4 h-4 text-[#475569]" />
          <h2 className="text-base md:text-lg font-semibold text-[#F1F5F9]">每日报告补跑</h2>
        </div>
        <p className="text-xs text-[#94A3B8] mb-4 leading-relaxed">
          每日报告正常情况下会在16点后自动生成。如遇异常未生成，可选择起止日期进行批量补跑。
          补跑会自动跳过已有报告的日期和非交易日（周末）。
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[10px] text-[#475569] mb-1">起始日期</label>
            <input
              type="date"
              value={bfStart}
              onChange={(e) => setBfStart(e.target.value)}
              className="bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-sm text-[#94A3B8] focus:outline-none focus:border-[#3B82F6]/50"
            />
          </div>
          <div>
            <label className="block text-[10px] text-[#475569] mb-1">结束日期</label>
            <input
              type="date"
              value={bfEnd}
              onChange={(e) => setBfEnd(e.target.value)}
              className="bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-sm text-[#94A3B8] focus:outline-none focus:border-[#3B82F6]/50"
            />
          </div>
          <button
            onClick={handleBackfill}
            disabled={bfStatus === 'running'}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
              bfStatus === 'done' ? 'bg-[#10B981]/20 text-[#10B981]' :
              bfStatus === 'error' ? 'bg-[#EF4444]/20 text-[#EF4444]' :
              'bg-[#3B82F6] text-white hover:bg-[#60A5FA]',
              bfStatus === 'running' && 'opacity-60 cursor-not-allowed'
            )}
          >
            {bfStatus === 'running' ? (
              <><Loader2 className="w-4 h-4 animate-spin" />{bfProgress.done}/{bfProgress.total}...</>
            ) : bfStatus === 'done' ? (
              <><FileText className="w-4 h-4" />完成</>
            ) : bfStatus === 'error' ? (
              <><AlertTriangle className="w-4 h-4" />无缺失</>
            ) : (
              <><Calendar className="w-4 h-4" />批量补跑</>
            )}
          </button>
        </div>
        {bfResult && (
          <div className="mt-3 flex flex-wrap gap-3 text-xs">
            <span className="text-[#94A3B8]">
              交易日<span className="text-[#F1F5F9] font-mono ml-1">{bfResult.total}</span>天
            </span>
            <span className="text-[#10B981]">
              新生成<span className="font-mono ml-1">{bfResult.generated}</span>天
            </span>
            <span className="text-[#475569]">
              已存在跳过<span className="font-mono ml-1">{bfResult.skipped}</span>天
            </span>
          </div>
        )}
        {bfLogs.length > 0 && (
          <div className="mt-3 bg-[#0A1628] rounded-lg p-3 max-h-48 overflow-y-auto">
            <p className="text-[10px] text-[#475569] mb-1 font-semibold">执行日志</p>
            {bfLogs.map((log, i) => (
              <p key={i} className="text-[10px] text-[#94A3B8] font-mono leading-relaxed">{log}</p>
            ))}
          </div>
        )}
      </div>

      {/* ─── 管理员：页脚管理 ─── */}
      {isAdmin && (
        <div className="bg-[#111D32] rounded-xl border border-[#F59E0B]/30 p-4 md:p-5 card-glow mb-5">
          <div className="flex items-center gap-2 mb-4">
            <LayoutTemplate className="w-4 h-4 text-[#F59E0B]" />
            <h2 className="text-base md:text-lg font-semibold text-[#F1F5F9]">页脚管理</h2>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#F59E0B]/10 text-[#F59E0B] border border-[#F59E0B]/20">管理员</span>
          </div>
          <p className="text-xs text-[#475569] mb-4">仅管理员可编辑全站页脚内容，修改后即时生效。</p>

          <div className="space-y-3">
            {/* 品牌名称 */}
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">品牌名称</label>
              <input
                type="text"
                value={footerCfg.brandName}
                onChange={(e) => setFooterCfg({ ...footerCfg, brandName: e.target.value })}
                className="w-full bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]/50"
              />
            </div>

            {/* 品牌描述 */}
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">品牌描述</label>
              <textarea
                rows={2}
                value={footerCfg.brandDescription}
                onChange={(e) => setFooterCfg({ ...footerCfg, brandDescription: e.target.value })}
                className="w-full bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]/50 resize-none"
              />
            </div>

            {/* 快速链接 */}
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">快速链接</label>
              <div className="space-y-2">
                {footerCfg.quickLinks.map((link, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="路径，如 /watchlist"
                      value={link.to}
                      onChange={(e) => {
                        const next = [...footerCfg.quickLinks];
                        next[i] = { ...next[i], to: e.target.value };
                        setFooterCfg({ ...footerCfg, quickLinks: next });
                      }}
                      className="flex-1 min-w-0 bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-1.5 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]/50"
                    />
                    <input
                      type="text"
                      placeholder="显示名称"
                      value={link.label}
                      onChange={(e) => {
                        const next = [...footerCfg.quickLinks];
                        next[i] = { ...next[i], label: e.target.value };
                        setFooterCfg({ ...footerCfg, quickLinks: next });
                      }}
                      className="flex-1 min-w-0 bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-1.5 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]/50"
                    />
                    <button
                      onClick={() => {
                        const next = footerCfg.quickLinks.filter((_, idx) => idx !== i);
                        setFooterCfg({ ...footerCfg, quickLinks: next });
                      }}
                      className="p-1.5 rounded hover:bg-[#EF4444]/10 text-[#475569] hover:text-[#EF4444] transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => setFooterCfg({ ...footerCfg, quickLinks: [...footerCfg.quickLinks, { to: '', label: '' }] })}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-[#94A3B8] hover:text-[#F1F5F9] border border-dashed border-[#1E3A5F] hover:border-[#F59E0B]/50 transition-colors"
                >
                  <Plus className="w-3 h-3" />添加链接
                </button>
              </div>
            </div>

            {/* 联系邮箱 */}
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">联系邮箱</label>
              <input
                type="text"
                value={footerCfg.contactEmail}
                onChange={(e) => setFooterCfg({ ...footerCfg, contactEmail: e.target.value })}
                className="w-full bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]/50"
              />
            </div>

            {/* 社交图标 */}
            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2 cursor-pointer text-sm text-[#94A3B8]">
                <input
                  type="checkbox"
                  checked={footerCfg.showGithub}
                  onChange={(e) => setFooterCfg({ ...footerCfg, showGithub: e.target.checked })}
                  className="accent-[#F59E0B]"
                />
                显示 GitHub 图标
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-sm text-[#94A3B8]">
                <input
                  type="checkbox"
                  checked={footerCfg.showTwitter}
                  onChange={(e) => setFooterCfg({ ...footerCfg, showTwitter: e.target.checked })}
                  className="accent-[#F59E0B]"
                />
                显示 Twitter 图标
              </label>
            </div>

            {/* 版权文字 */}
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">版权后缀文字</label>
              <input
                type="text"
                value={footerCfg.copyrightText}
                onChange={(e) => setFooterCfg({ ...footerCfg, copyrightText: e.target.value })}
                className="w-full bg-[#0A1628] border border-[#1E3A5F] rounded-lg px-3 py-2 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#F59E0B]/50"
              />
              <label className="flex items-center gap-2 mt-2 cursor-pointer text-sm text-[#94A3B8]">
                <input
                  type="checkbox"
                  checked={footerCfg.showCopyrightYear}
                  onChange={(e) => setFooterCfg({ ...footerCfg, showCopyrightYear: e.target.checked })}
                  className="accent-[#F59E0B]"
                />
                显示年份
              </label>
            </div>
          </div>

          <div className="flex items-center gap-3 mt-5 pt-4 border-t border-[#1E3A5F]">
            <button
              onClick={handleSaveFooter}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#F59E0B] text-[#0A1628] hover:bg-[#FBBF24] transition-colors"
            >
              保存页脚设置
            </button>
            <button
              onClick={handleResetFooter}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#1E3A5F] text-[#94A3B8] hover:text-[#F1F5F9] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />恢复默认
            </button>
          </div>
        </div>
      )}

      {/* ─── 关于 ─── */}
      <div className="bg-[#111D32] rounded-xl border border-[#1E3A5F] p-4 md:p-5 card-glow">
        <div className="flex items-center gap-2 mb-4">
          <Info className="w-4 h-4 text-[#475569]" />
          <h2 className="text-base md:text-lg font-semibold text-[#F1F5F9]">关于</h2>
        </div>
        <div className="space-y-2 text-sm">
          {(() => {
            const buildDate = '2026-05-03';
            return [
              { label: '版本', value: `v5.0 (${buildDate})` },
              { label: 'AI引擎', value: '波段策略 / Claude策略 / Gemini策略' },
              { label: '信号策略', value: '多策略加权：任一AI策略置信度达标即展示' },
              { label: '每日报告', value: '每日16点自选股AI自动分析 + 时间段批量补跑' },
              { label: '策略跟踪', value: '5日到期验证：策略预言 vs 实际走势命中判定' },
              { label: '数据同步', value: '实时行情 + 云端持久化（Replit PostgreSQL）' },
              { label: '智能提醒', value: 'AI信号 / 机会 / 持仓异动 / 价格预警 / 每日摘要' },
            ].map((item) => (
              <div key={item.label} className="flex justify-between py-1.5 border-b border-[#0D1525] last:border-0">
                <span className="text-[#475569]">{item.label}</span>
                <span className="text-[#94A3B8]">{item.value}</span>
              </div>
            ));
          })()}
        </div>
        <p className="text-xs text-[#94A3B8] leading-relaxed mt-4">
          智投助手是一款面向个人投资者的A股跟踪分析工具。融合波段交易策略、Claude中线波段策略（六大因子加权+三套AI切换方案+仓位系数β）、Gemini策略引擎，提供三维深度分析与买入/持有/卖出操作建议。支持自选股AI多策略分析、每日AI报告、板块机会追踪、实时行情与持仓盈亏走势。数据云端持久化，升级不丢失。本应用仅供参考，不构成投资建议。股市有风险，投资需谨慎。
        </p>
      </div>
    </motion.div>
  );
}
