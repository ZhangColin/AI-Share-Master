export interface WatchlistItem {
  id?: number;
  symbol: string;
  name: string;
  addedAt?: string;
}

export interface Position {
  id?: number;
  symbol: string;
  name: string;
  shares: number;
  avgCost: number;
  addedAt?: string;
}

export interface TradeRecord {
  id?: number;
  symbol: string;
  name: string;
  action: "buy" | "sell" | "add";
  price: number;
  shares: number;
  amount: number;
  pnl?: number | null;
  timestamp?: string;
}

export interface SignalRecord {
  id?: number;
  symbol: string;
  name: string;
  type: "buy" | "sell" | "hold" | "add_position" | "opportunity";
  triggerPrice: number;
  confidence: number;
  reasons: string[];
  result: "pending" | "success" | "fail";
  createdAt?: string;
  resolvedAt?: string | null;
  // AI分析完整字段（可选，用于Signals页面持久化展示）
  changePercent?: number;
  trend?: "up" | "down" | "neutral";
  strategies?: { name: string; verdict: string; confidence: number; summary: string; meetsThreshold: boolean }[];
  bestVerdict?: string;
  bestConfidence?: number;
  isFromWatchlist?: boolean;
}

export interface UserSettings {
  id?: number;
  riskLevel: "conservative" | "moderate" | "aggressive";
  minConfidence: number;
  signalPush: number;
  opportunityAlert: number;
  portfolioChange: number;
  priceWarning: number;
  dailySummary: number;
  refreshInterval: number;
  updatedAt?: string;
  notifications?: {
    signalPush: boolean;
    opportunityAlert: boolean;
    portfolioChange: boolean;
    priceWarning: boolean;
    dailySummary: boolean;
  };
  /** 页脚配置（仅管理员可编辑） */
  footerConfig?: FooterConfig;
}

/** 页脚可编辑配置 */
export interface FooterConfig {
  brandName: string;
  brandDescription: string;
  quickLinks: { to: string; label: string }[];
  contactEmail: string;
  showGithub: boolean;
  showTwitter: boolean;
  copyrightText: string;
  showCopyrightYear: boolean;
}

/** 单只股票的单策略分析快照 */
export interface StrategySnapshot {
  name: string;
  verdict: string;
  confidence: number;
  summary: string;
}

/** 每日AI分析报告 - 单只股票 */
export interface DailyReportRecord {
  id?: number;
  date: string;        // YYYY-MM-DD
  symbol: string;
  name: string;
  price: number;
  strategies: StrategySnapshot[];
  bestVerdict: string;
  bestConfidence: number;
  createdAt: string;
}

/** 策略跟踪验证记录 */
export interface StrategyTrackingRecord {
  id?: number;
  userId: string;
  symbol: string;
  name: string;
  analysisDate: string;     // YYYY-MM-DD
  analysisPrice: number;
  targetDate: string;       // 5个交易日后的日期
  strategies: {
    name: string;
    verdict: string;
    confidence: number;
  }[];
  actualPrice?: number;
  actualChangePercent?: number;
  results?: Record<string, {
    hit: boolean;
    expected: string;
    actual: string;
    score: number;
  }>;
  status: 'pending' | 'matured' | 'verified';
  verifiedAt?: string;
  createdAt?: string;
}
