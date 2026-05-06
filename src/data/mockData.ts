import type { Stock, WatchlistItem, PortfolioPosition, Signal, MarketIndex, AssetOverview } from '@/types';

export const assetOverview: AssetOverview = {
  totalAssets: 1284600.00,
  todayPnl: 12340.00,
  todayPnlPercent: 0.97,
  availableCash: 156320.50,
  totalReturn: 186400.00,
  totalReturnPercent: 16.98,
  holdingsCount: 12,
  signalCount: 3,
};

export const stocks: Stock[] = [
  { symbol: '600519.SH', name: '贵州茅台', price: 1680.50, change: 20.42, changePercent: 1.23, volume: 2854300, marketCap: 2112000000000, pe: 28.5, pb: 8.2 },
  { symbol: '300750.SZ', name: '宁德时代', price: 198.20, change: -1.12, changePercent: -0.56, volume: 15237800, marketCap: 871500000000, pe: 18.3, pb: 4.5 },
  { symbol: '002594.SZ', name: '比亚迪', price: 268.80, change: 5.67, changePercent: 2.15, volume: 8934200, marketCap: 782300000000, pe: 25.1, pb: 5.8 },
  { symbol: '601318.SH', name: '中国平安', price: 48.60, change: -0.40, changePercent: -0.82, volume: 42156900, marketCap: 888500000000, pe: 8.6, pb: 0.9 },
  { symbol: '600036.SH', name: '招商银行', price: 35.20, change: 0.16, changePercent: 0.45, volume: 18765400, marketCap: 888200000000, pe: 5.2, pb: 0.8 },
  { symbol: '000858.SZ', name: '五粮液', price: 152.30, change: -1.73, changePercent: -1.12, volume: 9852100, marketCap: 591200000000, pe: 16.8, pb: 4.1 },
  { symbol: '000001.SZ', name: '平安银行', price: 11.85, change: 0.08, changePercent: 0.68, volume: 52347800, marketCap: 230100000000, pe: 4.5, pb: 0.5 },
  { symbol: '688981.SH', name: '中芯国际', price: 68.35, change: -0.42, changePercent: -0.61, volume: 12567800, marketCap: 542800000000, pe: 85.2, pb: 3.2 },
  { symbol: '600276.SH', name: '恒瑞医药', price: 44.20, change: 0.62, changePercent: 1.42, volume: 9876500, marketCap: 281900000000, pe: 55.8, pb: 7.1 },
  { symbol: '002475.SZ', name: '立讯精密', price: 32.80, change: -0.28, changePercent: -0.85, volume: 18765400, marketCap: 234500000000, pe: 22.3, pb: 4.8 },
  { symbol: '601012.SH', name: '隆基绿能', price: 22.15, change: 0.35, changePercent: 1.61, volume: 35678900, marketCap: 167800000000, pe: 12.5, pb: 2.1 },
  { symbol: '000568.SZ', name: '泸州老窖', price: 178.60, change: 2.14, changePercent: 1.21, volume: 3214500, marketCap: 261700000000, pe: 20.1, pb: 5.6 },
];

function generateSparkline(basePrice: number, days: number, trend: 'up' | 'down' | 'mixed'): number[] {
  const data: number[] = [];
  let price = basePrice * 0.95;
  for (let i = 0; i < days; i++) {
    const volatility = 0.02;
    const change = (Math.random() - 0.5) * 2 * volatility;
    if (trend === 'up') {
      price *= (1 + change + 0.005);
    } else if (trend === 'down') {
      price *= (1 + change - 0.005);
    } else {
      price *= (1 + change);
    }
    data.push(Number(price.toFixed(2)));
  }
  return data;
}

export const watchlistItems: WatchlistItem[] = [
  { ...stocks[0], sparkline: generateSparkline(stocks[0].price, 10, 'up'), signal: 'opportunity' },
  { ...stocks[1], sparkline: generateSparkline(stocks[1].price, 10, 'mixed'), signal: 'add' },
  { ...stocks[2], sparkline: generateSparkline(stocks[2].price, 10, 'up') },
  { ...stocks[3], sparkline: generateSparkline(stocks[3].price, 10, 'down') },
  { ...stocks[4], sparkline: generateSparkline(stocks[4].price, 10, 'mixed') },
  { ...stocks[5], sparkline: generateSparkline(stocks[5].price, 10, 'down') },
];

export const portfolioPositions: PortfolioPosition[] = [
  { symbol: '600519.SH', name: '贵州茅台', shares: 100, avgCost: 1550.00, currentPrice: 1680.50, totalValue: 168050.00, totalCost: 155000.00, pnl: 13050.00, pnlPercent: 8.42, advice: 'hold' },
  { symbol: '300750.SZ', name: '宁德时代', shares: 200, avgCost: 210.00, currentPrice: 198.20, totalValue: 39640.00, totalCost: 42000.00, pnl: -2360.00, pnlPercent: -5.62, advice: 'add' },
  { symbol: '002594.SZ', name: '比亚迪', shares: 150, avgCost: 250.00, currentPrice: 268.80, totalValue: 40320.00, totalCost: 37500.00, pnl: 2820.00, pnlPercent: 7.52, advice: 'hold' },
  { symbol: '688981.SH', name: '中芯国际', shares: 500, avgCost: 72.00, currentPrice: 68.35, totalValue: 34175.00, totalCost: 36000.00, pnl: -1825.00, pnlPercent: -5.07, advice: 'hold' },
  { symbol: '600036.SH', name: '招商银行', shares: 300, avgCost: 34.00, currentPrice: 35.20, totalValue: 10560.00, totalCost: 10200.00, pnl: 360.00, pnlPercent: 3.53, advice: 'hold' },
  { symbol: '601318.SH', name: '中国平安', shares: 200, avgCost: 49.50, currentPrice: 48.60, totalValue: 9720.00, totalCost: 9900.00, pnl: -180.00, pnlPercent: -1.82, advice: 'hold' },
  { symbol: '600276.SH', name: '恒瑞医药', shares: 400, avgCost: 42.80, currentPrice: 44.20, totalValue: 17680.00, totalCost: 17120.00, pnl: 560.00, pnlPercent: 3.27, advice: 'hold' },
  { symbol: '601012.SH', name: '隆基绿能', shares: 800, avgCost: 23.50, currentPrice: 22.15, totalValue: 17720.00, totalCost: 18800.00, pnl: -1080.00, pnlPercent: -5.74, advice: 'add' },
];

export const signals: Signal[] = [
  {
    id: 'sig-001',
    stockSymbol: '600519.SH',
    stockName: '贵州茅台',
    type: 'opportunity',
    suggestion: '技术指标金叉形成，MACD柱状线翻红，建议关注建仓机会',
    confidence: 87,
    timestamp: new Date(Date.now() - 2 * 3600000).toISOString(),
    aiAnalysis: '日线级别MACD金叉，成交量温和放大，主力净流入1.2亿元',
  },
  {
    id: 'sig-002',
    stockSymbol: '002594.SZ',
    stockName: '比亚迪',
    type: 'sell',
    suggestion: '股价触及前期高点压力位，建议部分止盈锁定收益',
    confidence: 92,
    timestamp: new Date(Date.now() - 4 * 3600000).toISOString(),
    aiAnalysis: 'RSI超买区钝化，前高272元附近存在较强阻力',
  },
  {
    id: 'sig-003',
    stockSymbol: '300750.SZ',
    stockName: '宁德时代',
    type: 'add',
    suggestion: '回调至关键支撑位195元附近，建议分批加仓',
    confidence: 78,
    timestamp: new Date(Date.now() - 6 * 3600000).toISOString(),
    aiAnalysis: '触及60日均线支撑，量价缩量整理，中期趋势仍向上',
  },
  {
    id: 'sig-004',
    stockSymbol: '601012.SH',
    stockName: '隆基绿能',
    type: 'opportunity',
    suggestion: '光伏板块资金回流，底部放量反弹迹象明显',
    confidence: 72,
    timestamp: new Date(Date.now() - 8 * 3600000).toISOString(),
    aiAnalysis: '底部双底形态初现，北向资金连续3日净流入',
  },
  {
    id: 'sig-005',
    stockSymbol: '688981.SH',
    stockName: '中芯国际',
    type: 'hold',
    suggestion: '短期震荡整理，半导体周期复苏预期仍在',
    confidence: 65,
    timestamp: new Date(Date.now() - 12 * 3600000).toISOString(),
    aiAnalysis: '等待业绩催化，建议持有观察',
  },
];

export const marketIndices: MarketIndex[] = [
  { name: '上证指数', symbol: '000001', value: 3245.60, change: 14.52, changePercent: 0.45 },
  { name: '深证成指', symbol: '399001', value: 10892.30, change: 84.32, changePercent: 0.78 },
  { name: '创业板指', symbol: '399006', value: 2156.80, change: -5.42, changePercent: -0.25 },
  { name: '科创50', symbol: '000688', value: 1023.45, change: 12.18, changePercent: 1.20 },
  { name: '北证50', symbol: '899050', value: 1256.30, change: -8.76, changePercent: -0.69 },
];

export const portfolioChartData = [
  { date: '01-02', value: 1205000 },
  { date: '01-03', value: 1212000 },
  { date: '01-04', value: 1208000 },
  { date: '01-05', value: 1221000 },
  { date: '01-08', value: 1235000 },
  { date: '01-09', value: 1229000 },
  { date: '01-10', value: 1243000 },
  { date: '01-11', value: 1251000 },
  { date: '01-12', value: 1248000 },
  { date: '01-15', value: 1262000 },
  { date: '01-16', value: 1258000 },
  { date: '01-17', value: 1271000 },
  { date: '01-18', value: 1275000 },
  { date: '01-19', value: 1268000 },
  { date: '01-22', value: 1281000 },
  { date: '01-23', value: 1289000 },
  { date: '01-24', value: 1284600 },
];

export const assetTrendData = [
  { time: '09:30', value: 1272260 },
  { time: '10:00', value: 1275500 },
  { time: '10:30', value: 1278200 },
  { time: '11:00', value: 1280500 },
  { time: '11:30', value: 1281800 },
  { time: '13:00', value: 1281200 },
  { time: '13:30', value: 1283100 },
  { time: '14:00', value: 1284200 },
  { time: '14:30', value: 1283800 },
  { time: '15:00', value: 1284600 },
];
