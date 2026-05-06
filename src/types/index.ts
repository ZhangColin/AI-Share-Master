export interface Stock {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  marketCap: number;
  pe?: number;
  pb?: number;
}

export interface WatchlistItem extends Stock {
  sparkline: number[];
  signal?: SignalType;
}

export type SignalType = 'buy' | 'sell' | 'hold' | 'opportunity' | 'add';

export interface Signal {
  id: string;
  stockSymbol: string;
  stockName: string;
  type: SignalType;
  suggestion: string;
  confidence: number;
  timestamp: string;
  aiAnalysis?: string;
}

export interface PortfolioPosition {
  symbol: string;
  name: string;
  shares: number;
  avgCost: number;
  currentPrice: number;
  totalValue: number;
  totalCost: number;
  pnl: number;
  pnlPercent: number;
  advice: SignalType;
}

export interface AIAdvice {
  symbol: string;
  action: SignalType;
  reason: string;
  confidence: number;
  targetPrice?: number;
  stopLoss?: number;
}

export interface MarketIndex {
  name: string;
  symbol: string;
  value: number;
  change: number;
  changePercent: number;
}

export interface AssetOverview {
  totalAssets: number;
  todayPnl: number;
  todayPnlPercent: number;
  availableCash: number;
  totalReturn: number;
  totalReturnPercent: number;
  holdingsCount: number;
  signalCount: number;
}

export interface TimeRange {
  label: string;
  value: '1d' | '1w' | '1m' | '1y';
}
