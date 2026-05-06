import type { SignalType } from '@/types';

export interface WatchlistStock {
  symbol: string;
  name: string;
  industry: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  marketCap: number;
  sparkline: number[];
  signal?: SignalType;
  signalConfidence?: number;
  signalSummary?: string;
}

export interface AISignal {
  date: string;
  type: 'buy' | 'sell' | 'hold' | 'opportunity';
  price: number;
  result?: number;
  summary: string;
}

export interface AIAnalysis {
  verdict: 'buy' | 'hold' | 'sell';
  verdictLabel: string;
  confidence: number;
  reasons: string[];
  targetPriceLow: number;
  targetPriceBase: number;
  targetPriceHigh: number;
  riskLevel: 'low' | 'medium' | 'high';
  lastUpdated: string;
}

export interface TechnicalIndicator {
  name: string;
  value: string;
  signal: 'up' | 'down' | 'neutral';
  detail?: string;
}

export interface CandleData {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/* Extended watchlist with 12 stocks */
export const myWatchlist: WatchlistStock[] = [
  {
    symbol: '600519.SH',
    name: '贵州茅台',
    industry: '白酒',
    price: 1680.50,
    change: 20.42,
    changePercent: 1.23,
    volume: 2854300,
    marketCap: 2112000000000,
    sparkline: [1620, 1635, 1610, 1645, 1660, 1655, 1670, 1660, 1675, 1680.50],
    signal: 'opportunity',
    signalConfidence: 87,
    signalSummary: 'MACD金叉形成，建议关注建仓',
  },
  {
    symbol: '300750.SZ',
    name: '宁德时代',
    industry: '新能源',
    price: 198.20,
    change: -1.12,
    changePercent: -0.56,
    volume: 15237800,
    marketCap: 871500000000,
    sparkline: [205, 202, 200, 198, 196, 199, 197, 195, 196.5, 198.20],
    signal: 'add',
    signalConfidence: 78,
    signalSummary: '回调至支撑位，建议分批加仓',
  },
  {
    symbol: '002594.SZ',
    name: '比亚迪',
    industry: '汽车',
    price: 268.80,
    change: 5.67,
    changePercent: 2.15,
    volume: 8934200,
    marketCap: 782300000000,
    sparkline: [252, 255, 258, 256, 260, 262, 261, 265, 267, 268.80],
  },
  {
    symbol: '601318.SH',
    name: '中国平安',
    industry: '保险',
    price: 48.60,
    change: -0.40,
    changePercent: -0.82,
    volume: 42156900,
    marketCap: 888500000000,
    sparkline: [49.8, 49.5, 49.2, 49.0, 48.8, 48.7, 48.5, 48.4, 48.5, 48.60],
  },
  {
    symbol: '600036.SH',
    name: '招商银行',
    industry: '银行',
    price: 35.20,
    change: 0.16,
    changePercent: 0.45,
    volume: 18765400,
    marketCap: 888200000000,
    sparkline: [34.8, 34.9, 35.0, 34.95, 35.05, 35.1, 35.0, 35.05, 35.15, 35.20],
  },
  {
    symbol: '000858.SZ',
    name: '五粮液',
    industry: '白酒',
    price: 152.30,
    change: -1.73,
    changePercent: -1.12,
    volume: 9852100,
    marketCap: 591200000000,
    sparkline: [158, 156.5, 155, 156, 154.5, 153.5, 154, 153, 152.8, 152.30],
  },
  {
    symbol: '688981.SH',
    name: '中芯国际',
    industry: '半导体',
    price: 68.50,
    change: 0.62,
    changePercent: 0.92,
    volume: 12567800,
    marketCap: 542800000000,
    sparkline: [65, 65.8, 66.2, 66.5, 67, 67.2, 67.5, 67.8, 68.2, 68.50],
    signal: 'opportunity',
    signalConfidence: 72,
    signalSummary: '底部放量反弹，资金回流',
  },
  {
    symbol: '000333.SZ',
    name: '美的集团',
    industry: '家电',
    price: 62.80,
    change: -0.20,
    changePercent: -0.32,
    volume: 8234500,
    marketCap: 441000000000,
    sparkline: [63.2, 63.0, 62.9, 63.1, 62.7, 62.6, 62.5, 62.7, 62.85, 62.80],
  },
  {
    symbol: '002415.SZ',
    name: '海康威视',
    industry: '电子',
    price: 32.40,
    change: 0.50,
    changePercent: 1.56,
    volume: 15678900,
    marketCap: 302000000000,
    sparkline: [31.2, 31.5, 31.8, 31.6, 31.9, 32.0, 31.95, 32.1, 32.25, 32.40],
    signal: 'opportunity',
    signalConfidence: 65,
    signalSummary: 'AI概念催化，突破前期平台',
  },
  {
    symbol: '603259.SH',
    name: '药明康德',
    industry: '医药',
    price: 78.90,
    change: -1.69,
    changePercent: -2.10,
    volume: 9876500,
    marketCap: 234000000000,
    sparkline: [82, 81.2, 80.5, 80, 79.5, 79.2, 79.5, 79, 79.2, 78.90],
  },
  {
    symbol: '002475.SZ',
    name: '立讯精密',
    industry: '电子',
    price: 28.60,
    change: 0.22,
    changePercent: 0.78,
    volume: 14567800,
    marketCap: 202000000000,
    sparkline: [28.0, 28.15, 28.3, 28.2, 28.35, 28.4, 28.35, 28.45, 28.55, 28.60],
  },
  {
    symbol: '601012.SH',
    name: '隆基绿能',
    industry: '新能源',
    price: 22.30,
    change: -0.33,
    changePercent: -1.45,
    volume: 35678900,
    marketCap: 167800000000,
    sparkline: [23.2, 22.9, 22.7, 22.5, 22.6, 22.4, 22.35, 22.2, 22.25, 22.30],
    signal: 'opportunity',
    signalConfidence: 65,
    signalSummary: '光伏板块回暖，底部信号',
  },
];

/* 20+ popular A-share stocks for add-stock modal */
export const popularStocks: WatchlistStock[] = [
  { symbol: '600519.SH', name: '贵州茅台', industry: '白酒', price: 1680.50, change: 20.42, changePercent: 1.23, volume: 2854300, marketCap: 2112000000000, sparkline: [] },
  { symbol: '300750.SZ', name: '宁德时代', industry: '新能源', price: 198.20, change: -1.12, changePercent: -0.56, volume: 15237800, marketCap: 871500000000, sparkline: [] },
  { symbol: '002594.SZ', name: '比亚迪', industry: '汽车', price: 268.80, change: 5.67, changePercent: 2.15, volume: 8934200, marketCap: 782300000000, sparkline: [] },
  { symbol: '601318.SH', name: '中国平安', industry: '保险', price: 48.60, change: -0.40, changePercent: -0.82, volume: 42156900, marketCap: 888500000000, sparkline: [] },
  { symbol: '600036.SH', name: '招商银行', industry: '银行', price: 35.20, change: 0.16, changePercent: 0.45, volume: 18765400, marketCap: 888200000000, sparkline: [] },
  { symbol: '000858.SZ', name: '五粮液', industry: '白酒', price: 152.30, change: -1.73, changePercent: -1.12, volume: 9852100, marketCap: 591200000000, sparkline: [] },
  { symbol: '688981.SH', name: '中芯国际', industry: '半导体', price: 68.50, change: 0.62, changePercent: 0.92, volume: 12567800, marketCap: 542800000000, sparkline: [] },
  { symbol: '000333.SZ', name: '美的集团', industry: '家电', price: 62.80, change: -0.20, changePercent: -0.32, volume: 8234500, marketCap: 441000000000, sparkline: [] },
  { symbol: '002415.SZ', name: '海康威视', industry: '电子', price: 32.40, change: 0.50, changePercent: 1.56, volume: 15678900, marketCap: 302000000000, sparkline: [] },
  { symbol: '603259.SH', name: '药明康德', industry: '医药', price: 78.90, change: -1.69, changePercent: -2.10, volume: 9876500, marketCap: 234000000000, sparkline: [] },
  { symbol: '002475.SZ', name: '立讯精密', industry: '电子', price: 28.60, change: 0.22, changePercent: 0.78, volume: 14567800, marketCap: 202000000000, sparkline: [] },
  { symbol: '601012.SH', name: '隆基绿能', industry: '新能源', price: 22.30, change: -0.33, changePercent: -1.45, volume: 35678900, marketCap: 167800000000, sparkline: [] },
  { symbol: '000001.SZ', name: '平安银行', industry: '银行', price: 11.85, change: 0.08, changePercent: 0.68, volume: 52347800, marketCap: 230100000000, sparkline: [] },
  { symbol: '600276.SH', name: '恒瑞医药', industry: '医药', price: 44.20, change: 0.62, changePercent: 1.42, volume: 9876500, marketCap: 281900000000, sparkline: [] },
  { symbol: '000568.SZ', name: '泸州老窖', industry: '白酒', price: 178.60, change: 2.14, changePercent: 1.21, volume: 3214500, marketCap: 261700000000, sparkline: [] },
  { symbol: '300059.SZ', name: '东方财富', industry: '金融', price: 15.82, change: 0.28, changePercent: 1.80, volume: 98563200, marketCap: 250100000000, sparkline: [] },
  { symbol: '600900.SH', name: '长江电力', industry: '电力', price: 23.45, change: 0.12, changePercent: 0.51, volume: 12345600, marketCap: 568200000000, sparkline: [] },
  { symbol: '002714.SZ', name: '牧原股份', industry: '农业', price: 42.35, change: -0.58, changePercent: -1.35, volume: 8765400, marketCap: 231500000000, sparkline: [] },
  { symbol: '601888.SH', name: '中国中免', industry: '消费', price: 85.60, change: 1.25, changePercent: 1.48, volume: 6543200, marketCap: 177200000000, sparkline: [] },
  { symbol: '688111.SH', name: '金山办公', industry: '软件', price: 295.50, change: 5.80, changePercent: 2.00, volume: 1234500, marketCap: 136200000000, sparkline: [] },
  { symbol: '000002.SZ', name: '万科A', industry: '地产', price: 14.25, change: -0.15, changePercent: -1.04, volume: 23456700, marketCap: 165800000000, sparkline: [] },
  { symbol: '603288.SH', name: '海天味业', industry: '食品', price: 38.90, change: -0.42, changePercent: -1.07, volume: 7654300, marketCap: 216300000000, sparkline: [] },
];

/* Candlestick data generator */
function generateCandleData(days: number, basePrice: number, volatility: number = 0.02): CandleData[] {
  const data: CandleData[] = [];
  let price = basePrice * 0.92;
  const now = new Date();
  for (let i = days; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    const change = (Math.random() - 0.48) * price * volatility;
    const open = price;
    const close = price + change;
    const high = Math.max(open, close) + Math.random() * price * volatility * 0.5;
    const low = Math.min(open, close) - Math.random() * price * volatility * 0.5;
    const volume = Math.floor(1000000 + Math.random() * 5000000);
    data.push({
      date: date.toISOString().split('T')[0],
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(close.toFixed(2)),
      volume,
    });
    price = close;
  }
  return data;
}

/* Time-range chart data */
export const chartDataByRange: Record<string, CandleData[]> = {
  '1d': generateCandleData(30, 1680, 0.015),
  '5d': generateCandleData(5, 1680, 0.02),
  '1m': generateCandleData(30, 1680, 0.018),
  '3m': generateCandleData(90, 1600, 0.022),
  '6m': generateCandleData(180, 1550, 0.025),
  '1y': generateCandleData(365, 1450, 0.028),
  ytd: generateCandleData(20, 1620, 0.02),
};

/* Technical indicators */
export const technicalIndicators: TechnicalIndicator[] = [
  { name: 'MA5', value: '1,665.20', signal: 'up', detail: '5日均线' },
  { name: 'MA10', value: '1,648.50', signal: 'up', detail: '10日均线' },
  { name: 'MA20', value: '1,620.80', signal: 'up', detail: '20日均线' },
  { name: 'MA60', value: '1,585.30', signal: 'up', detail: '60日均线' },
  { name: 'MACD', value: '12.35', signal: 'up', detail: 'DIF上穿DEA' },
  { name: 'RSI(14)', value: '62.5', signal: 'neutral', detail: '中性偏强' },
  { name: 'KDJ', value: 'K:78 D:65', signal: 'up', detail: '金叉形成' },
  { name: '布林带', value: '中轨1660', signal: 'up', detail: '价格上轨附近' },
  { name: 'VOL', value: '285万手', signal: 'up', detail: '放量' },
];

/* Right panel real-time data */
export const realtimeData = [
  { label: '最新价', value: '¥1,680.50', color: '' },
  { label: '今开', value: '¥1,662.00', color: '' },
  { label: '最高', value: '¥1,695.00', color: 'profit' },
  { label: '最低', value: '¥1,655.00', color: 'loss' },
  { label: '成交量', value: '12.5万手', color: '' },
  { label: '成交额', value: '¥21.0亿', color: '' },
  { label: '市盈率', value: '28.5', color: '' },
  { label: '市净率', value: '8.2', color: '' },
  { label: '总市值', value: '2.11万亿', color: '' },
  { label: '换手率', value: '0.10%', color: '' },
  { label: '振幅', value: '2.41%', color: '' },
  { label: '量比', value: '1.35', color: 'hold' },
];

/* AI Analysis for stock detail */
export const aiAnalysisData: AIAnalysis = {
  verdict: 'buy',
  verdictLabel: '建议买入',
  confidence: 87,
  reasons: [
    '日线级别MACD金叉已形成，成交量温和放大',
    '价格突破MA20均线，短期上升趋势确立',
    '主力资金连续3日净流入，北向资金加仓',
    '白酒板块季节性走强，消费复苏预期增强',
    '当前估值处于历史中低位，具备安全边际',
  ],
  targetPriceLow: 1750,
  targetPriceBase: 1820,
  targetPriceHigh: 1950,
  riskLevel: 'medium',
  lastUpdated: '2024-01-15 14:30:00',
};

/* AI trend, technical, operation cards */
export const aiAnalysisCards = [
  {
    label: '趋势判断',
    result: '短期上升趋势',
    resultColor: 'profit',
    detail: '价格突破MA20均线，短期动能偏强。成交量配合放大，上涨动力充足。',
    confidence: 85,
  },
  {
    label: '技术信号',
    result: 'MACD金叉',
    resultColor: 'profit',
    detail: 'MACD线在零轴上方形成金叉，多头信号增强。RSI(14)位于62，未进入超买区。',
    confidence: 78,
  },
  {
    label: 'AI操作建议',
    result: '关注购入机会',
    resultColor: 'alert',
    detail: '当前处于突破后的回踩阶段，若回踩MA5(¥1,665)附近企稳，可考虑建仓。止损位设于MA20(¥1,620)。',
    confidence: 87,
  },
];

/* Trading history / AI signal timeline */
export const tradingHistory: AISignal[] = [
  { date: '2024-01-10', type: 'buy', price: 1650.00, summary: 'AI提示购入机会后建仓' },
  { date: '2024-01-05', type: 'opportunity', price: 1645.00, summary: 'MACD金叉，建议关注' },
  { date: '2023-12-20', type: 'hold', price: 1605.00, summary: '趋势良好，继续持有' },
  { date: '2023-12-01', type: 'buy', price: 1580.00, result: 2870, summary: '首次建仓' },
  { date: '2023-11-15', type: 'opportunity', price: 1555.00, summary: '底部企稳信号出现' },
  { date: '2023-11-01', type: 'hold', price: 1590.00, summary: '短期震荡，等待方向' },
];

/* Signal color helper */
export function getSignalBadgeColor(type: SignalType | undefined): string {
  switch (type) {
    case 'opportunity':
      return 'bg-[#F97316]/15 text-[#F97316] border-[#F97316]/30';
    case 'buy':
      return 'bg-[#EF4444]/15 text-[#EF4444] border-[#10B981]/30';
    case 'sell':
      return 'bg-[#10B981]/15 text-[#10B981] border-[#EF4444]/30';
    case 'hold':
      return 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30';
    case 'add':
      return 'bg-[#8B5CF6]/15 text-[#8B5CF6] border-[#8B5CF6]/30';
    default:
      return '';
  }
}

export function getSignalBadgeText(type: SignalType | undefined): string {
  switch (type) {
    case 'opportunity': return '购入机会';
    case 'buy': return '买入';
    case 'sell': return '卖出';
    case 'hold': return '持有';
    case 'add': return '补仓建议';
    default: return '';
  }
}

export function getVerdictColor(verdict: string): string {
  switch (verdict) {
    case 'buy': return 'bg-[#EF4444]/20 text-[#EF4444] border-[#10B981]/40';
    case 'hold': return 'bg-[#F59E0B]/20 text-[#F59E0B] border-[#F59E0B]/40';
    case 'sell': return 'bg-[#10B981]/20 text-[#10B981] border-[#EF4444]/40';
    default: return '';
  }
}

export function getRiskColor(level: string): string {
  switch (level) {
    case 'low': return 'text-[#EF4444]';
    case 'medium': return 'text-[#F59E0B]';
    case 'high': return 'text-[#10B981]';
    default: return '';
  }
}

export function getRiskLabel(level: string): string {
  switch (level) {
    case 'low': return '低风险';
    case 'medium': return '中等风险';
    case 'high': return '高风险';
    default: return '';
  }
}
