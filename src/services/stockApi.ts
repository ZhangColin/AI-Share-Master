import { searchStocks } from "../data/stockSearchData";
import type { KLine } from '@/lib/technicalAnalysis';

/**
 * 腾讯股票实时行情 API 服务层
 * 接口: https://qt.gtimg.cn/q=sh600519,sz000001
 * 返回格式: v_sh600519="1~贵州茅台~600519~1419.00~1409.50~..."
 *
 * 字段映射（按 ~ 分隔）:
 * [1]  股票名称
 * [2]  股票代码(纯数字)
 * [3]  当前价格
 * [4]  昨收
 * [5]  今开
 * [6]  成交量(手)
 * [31] 涨跌额
 * [32] 涨跌幅(%)
 * [33] 最高价
 * [34] 最低价
 * [37] 成交额(万元)
 * [38] 换手率(%)
 * [39] 市盈率(动态)
 */

export interface RealtimeQuote {
  symbol: string;       // 如 sh600519
  name: string;
  price: number;
  previousClose: number;
  open: number;
  high: number;
  low: number;
  volume: number;       // 股数
  turnover: number;     // 万元
  change: number;
  changePercent: number;
  turnoverRate: number;
  pe: number;
  outerDisk: number;    // 外盘（主动买入，单位：手）
  innerDisk: number;    // 内盘（主动卖出，单位：手）
}

/** 将内部 symbol (600519.SH) 转为腾讯格式 (sh600519) */
export function toTencentsymbol(symbol: string): string {
  const parts = symbol.split('.');
  if (parts.length === 2) {
    const [code, exchange] = parts;
    const prefix = exchange.toLowerCase() === 'sh' ? 'sh' : 'sz';
    return `${prefix}${code}`;
  }
  return symbol.toLowerCase();
}

/** 将腾讯 symbol (sh600519) 转为内部格式 (600519.SH) */
export function fromTencentSymbol(tencentsymbol: string): string {
  if (tencentsymbol.startsWith('sh')) {
    return `${tencentsymbol.slice(2)}.SH`;
  }
  if (tencentsymbol.startsWith('sz')) {
    return `${tencentsymbol.slice(2)}.SZ`;
  }
  return tencentsymbol;
}

/** 解析单条腾讯行情数据 */
function parseQuoteLine(line: string): RealtimeQuote | null {
  const match = line.match(/^v_(\w+)="(.*)";?$/);
  if (!match) return null;

  const tencentsymbol = match[1];
  const dataStr = match[2];
  const parts = dataStr.split('~');

  if (parts.length < 40) return null;

  const price = parseFloat(parts[3]) || 0;
  const previousClose = parseFloat(parts[4]) || 0;
  const open = parseFloat(parts[5]) || 0;
  const volumeHand = parseFloat(parts[6]) || 0;
  const outerDisk = parseFloat(parts[7]) || 0;   // 外盘（主动买入手数）
  const innerDisk = parseFloat(parts[8]) || 0;   // 内盘（主动卖出手数）
  const change = parseFloat(parts[31]) || 0;
  const changePercent = parseFloat(parts[32]) || 0;
  const high = parseFloat(parts[33]) || 0;
  const low = parseFloat(parts[34]) || 0;
  const turnoverWan = parseFloat(parts[37]) || 0;
  const turnoverRate = parseFloat(parts[38]) || 0;
  const pe = parseFloat(parts[39]) || 0;

  return {
    symbol: fromTencentSymbol(tencentsymbol),
    name: parts[1] || '',
    price,
    previousClose,
    open,
    high,
    low,
    volume: Math.round(volumeHand * 100),
    turnover: turnoverWan,
    change,
    changePercent,
    turnoverRate,
    pe,
    outerDisk,
    innerDisk,
  };
}

/** 安全地获取GBK编码的文本（腾讯API返回GBK，fetch默认UTF-8会乱码） */
async function fetchGbkText(response: Response): Promise<string> {
  const buf = await response.arrayBuffer()
  try {
    // 现代浏览器支持 gbk 解码
    return new TextDecoder('gbk').decode(buf)
  } catch {
    // 回退：尝试 gb18030（更通用的别名）
    try {
      return new TextDecoder('gb18030').decode(buf)
    } catch {
      // 最后回退到 UTF-8（可能仍有乱码，但不会抛错）
      return new TextDecoder('utf-8').decode(buf)
    }
  }
}
export async function fetchRealtimeQuotes(symbols: string[]): Promise<Record<string, RealtimeQuote>> {
  if (symbols.length === 0) return {};

  const tencentSymbols = symbols.map(toTencentsymbol).join(',');
  const url = `https://qt.gtimg.cn/q=${tencentSymbols}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { 'Accept': 'text/plain' },
    });

    if (!response.ok) {
      console.warn('[stockApi] fetch failed:', response.status);
      return {};
    }

    const text = await fetchGbkText(response);
    const lines = text.trim().split('\n');
    const result: Record<string, RealtimeQuote> = {};

    for (const line of lines) {
      const quote = parseQuoteLine(line.trim());
      if (quote) {
        result[quote.symbol] = quote;
      }
    }

    return result;
  } catch (err) {
    console.warn('[stockApi] network error:', err);
    return {};
  }
}

/** 获取单只股票实时行情 */
export async function fetchSingleQuote(symbol: string): Promise<RealtimeQuote | null> {
  const result = await fetchRealtimeQuotes([symbol]);
  return result[symbol] || null;
}

/** 指数代码映射 */
export const INDEX_CODES = {
  '000001.SH': 'sh000001',
  '399001.SZ': 'sz399001',
  '399006.SZ': 'sz399006',
  '000688.SH': 'sh000688',
};

/** 获取指数行情 */
export async function fetchIndexQuotes(): Promise<Record<string, RealtimeQuote>> {
  const symbols = Object.keys(INDEX_CODES);
  return fetchRealtimeQuotes(symbols);
}

/* ─── Hook: 定时刷新 ─── */
let refreshTimer: ReturnType<typeof setInterval> | null = null;
let subscribers: Set<(data: Record<string, RealtimeQuote>) => void> = new Set();
let lastData: Record<string, RealtimeQuote> = {};
let activeSymbols: string[] = [];

function notify() {
  subscribers.forEach((cb) => cb({ ...lastData }));
}

async function doFetch() {
  if (activeSymbols.length === 0) return;
  const data = await fetchRealtimeQuotes(activeSymbols);
  if (Object.keys(data).length > 0) {
    lastData = { ...lastData, ...data };
    notify();
  }
}

/** 启动定时刷新（默认30秒） */
export function startRealtimeRefresh(symbols: string[], intervalMs = 30000) {
  activeSymbols = [...new Set([...activeSymbols, ...symbols])];

  // 立即获取一次
  doFetch();

  if (!refreshTimer) {
    refreshTimer = setInterval(doFetch, intervalMs);
  }
}

/** 停止定时刷新 */
export function stopRealtimeRefresh() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
}

/** 订阅实时数据更新 */
export function subscribeRealtime(callback: (data: Record<string, RealtimeQuote>) => void) {
  subscribers.add(callback);
  // 立即推送最新数据
  if (Object.keys(lastData).length > 0) {
    callback({ ...lastData });
  }
  return () => {
    subscribers.delete(callback);
  };
}

/* ═══ 股票搜索 ═══ */

/** A股完整代码池（Top 300 活跃股票，用于名称搜索） */
const A_SHARE_POOL: { code: string; name: string; exchange: 'SH' | 'SZ' }[] = [
  { code: '600519', name: '贵州茅台', exchange: 'SH' },
  { code: '300750', name: '宁德时代', exchange: 'SZ' },
  { code: '002594', name: '比亚迪', exchange: 'SZ' },
  { code: '601318', name: '中国平安', exchange: 'SH' },
  { code: '600036', name: '招商银行', exchange: 'SH' },
  { code: '000858', name: '五粮液', exchange: 'SZ' },
  { code: '000001', name: '平安银行', exchange: 'SZ' },
  { code: '688981', name: '中芯国际', exchange: 'SH' },
  { code: '600276', name: '恒瑞医药', exchange: 'SH' },
  { code: '002475', name: '立讯精密', exchange: 'SZ' },
  { code: '601012', name: '隆基绿能', exchange: 'SH' },
  { code: '000568', name: '泸州老窖', exchange: 'SZ' },
  { code: '600900', name: '长江电力', exchange: 'SH' },
  { code: '000333', name: '美的集团', exchange: 'SZ' },
  { code: '600809', name: '山西汾酒', exchange: 'SH' },
  { code: '601888', name: '中国中免', exchange: 'SH' },
  { code: '002714', name: '牧原股份', exchange: 'SZ' },
  { code: '300059', name: '东方财富', exchange: 'SZ' },
  { code: '600030', name: '中信证券', exchange: 'SH' },
  { code: '601398', name: '工商银行', exchange: 'SH' },
  { code: '000002', name: '万科A', exchange: 'SZ' },
  { code: '002230', name: '科大讯飞', exchange: 'SZ' },
  { code: '600887', name: '伊利股份', exchange: 'SH' },
  { code: '601166', name: '兴业银行', exchange: 'SH' },
  { code: '300760', name: '迈瑞医疗', exchange: 'SZ' },
  { code: '600309', name: '万华化学', exchange: 'SH' },
  { code: '002271', name: '东方雨虹', exchange: 'SZ' },
  { code: '601899', name: '紫金矿业', exchange: 'SH' },
  { code: '000651', name: '格力电器', exchange: 'SZ' },
  { code: '600703', name: '三安光电', exchange: 'SH' },
  { code: '002352', name: '顺丰控股', exchange: 'SZ' },
  { code: '300124', name: '汇川技术', exchange: 'SZ' },
  { code: '600438', name: '通威股份', exchange: 'SH' },
  { code: '002049', name: '紫光国微', exchange: 'SZ' },
  { code: '601668', name: '中国建筑', exchange: 'SH' },
  { code: '002142', name: '宁波银行', exchange: 'SZ' },
  { code: '300015', name: '爱尔眼科', exchange: 'SZ' },
  { code: '600588', name: '用友网络', exchange: 'SH' },
  { code: '000725', name: '京东方A', exchange: 'SZ' },
  { code: '601688', name: '华泰证券', exchange: 'SH' },
  { code: '002129', name: '中环股份', exchange: 'SZ' },
  { code: '600000', name: '浦发银行', exchange: 'SH' },
  { code: '300408', name: '三环集团', exchange: 'SZ' },
  { code: '002027', name: '分众传媒', exchange: 'SZ' },
  { code: '601601', name: '中国太保', exchange: 'SH' },
  { code: '600048', name: '保利发展', exchange: 'SH' },
  { code: '000538', name: '云南白药', exchange: 'SZ' },
  { code: '600031', name: '三一重工', exchange: 'SH' },
  { code: '002311', name: '海大集团', exchange: 'SZ' },
  { code: '300274', name: '阳光电源', exchange: 'SZ' },
  { code: '601816', name: '京沪高铁', exchange: 'SH' },
  { code: '002460', name: '赣锋锂业', exchange: 'SZ' },
  { code: '600585', name: '海螺水泥', exchange: 'SH' },
  { code: '000063', name: '中兴通讯', exchange: 'SZ' },
  { code: '002415', name: '海康威视', exchange: 'SZ' },
  { code: '601857', name: '中国石油', exchange: 'SH' },
  { code: '600016', name: '民生银行', exchange: 'SH' },
  { code: '300782', name: '卓胜微', exchange: 'SZ' },
  { code: '601633', name: '长城汽车', exchange: 'SH' },
  { code: '002241', name: '歌尔股份', exchange: 'SZ' },
  { code: '600893', name: '航发动力', exchange: 'SH' },
  { code: '000768', name: '中航西飞', exchange: 'SZ' },
  { code: '601728', name: '中国电信', exchange: 'SH' },
  { code: '300122', name: '智飞生物', exchange: 'SZ' },
  { code: '002074', name: '国轩高科', exchange: 'SZ' },
  { code: '600050', name: '中国联通', exchange: 'SH' },
  { code: '601225', name: '陕西煤业', exchange: 'SH' },
  { code: '600426', name: '华鲁恒升', exchange: 'SH' },
  { code: '002304', name: '洋河股份', exchange: 'SZ' },
  { code: '601088', name: '中国神华', exchange: 'SH' },
  { code: '300014', name: '亿纬锂能', exchange: 'SZ' },
  { code: '002179', name: '中航光电', exchange: 'SZ' },
  { code: '600660', name: '福耀玻璃', exchange: 'SH' },
  { code: '002001', name: '新和成', exchange: 'SZ' },
  { code: '601939', name: '建设银行', exchange: 'SH' },
  { code: '300496', name: '中科创达', exchange: 'SZ' },
  { code: '600570', name: '恒生电子', exchange: 'SH' },
  { code: '002236', name: '大华股份', exchange: 'SZ' },
  { code: '000538', name: '云南白药', exchange: 'SZ' },
  { code: '002493', name: '荣盛石化', exchange: 'SZ' },
  { code: '600690', name: '海尔智家', exchange: 'SH' },
  { code: '000100', name: 'TCL科技', exchange: 'SZ' },
];

/** 
 * 本地三维搜索：代码 / 名称 / 拼音首字母 / 全拼
 * 支持：600519, 茅台, gzmt, guizhou 等多种输入方式
 */
function searchLocalByName(query: string): { symbol: string; name: string }[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];

  // 使用带拼音的股票搜索数据（静态导入）
  const localResults = searchStocks(q);

  return localResults.map((s) => ({ symbol: s.symbol, name: s.name }));
}

/** 通过股票代码联网查询（支持6位数字代码） */
export async function searchStockByCode(code: string): Promise<RealtimeQuote | null> {
  const trimmed = code.trim();
  if (!/^\d{6}$/.test(trimmed)) return null;

  // 6位代码：0/3开头=深圳，6开头=上海，9开头=深圳
  let tencentSymbols: string[] = [];
  if (trimmed.startsWith('6')) {
    tencentSymbols = [`sh${trimmed}`];
  } else if (trimmed.startsWith('0') || trimmed.startsWith('3') || trimmed.startsWith('9')) {
    tencentSymbols = [`sz${trimmed}`];
  } else {
    tencentSymbols = [`sh${trimmed}`, `sz${trimmed}`];
  }

  try {
    const url = `https://qt.gtimg.cn/q=${tencentSymbols.join(',')}`;
    const response = await fetch(url, { headers: { 'Accept': 'text/plain' } });
    if (!response.ok) return null;

    const text = await fetchGbkText(response);
    const lines = text.trim().split('\n');

    for (const line of lines) {
      const quote = parseQuoteLine(line.trim());
      if (quote && quote.name && quote.price > 0) {
        return quote;
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** 综合搜索：本地名称/代码/拼音匹配，API失败时返回骨架数据 */
export async function searchStock(query: string): Promise<RealtimeQuote[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  // 如果是6位数字，直接联网查询
  if (/^\d{6}$/.test(trimmed)) {
    const result = await searchStockByCode(trimmed);
    return result ? [result] : [];
  }

  // 文字搜索：本地名称匹配
  const localResults = searchLocalByName(trimmed);
  if (localResults.length === 0) return [];

  // 获取匹配股票的实时行情（API失败时不阻塞，返回骨架数据）
  const symbols = localResults.map((r) => r.symbol);
  let quotes: Record<string, RealtimeQuote> = {};
  try {
    quotes = await fetchRealtimeQuotes(symbols);
  } catch {
    quotes = {};
  }

  // 合并本地名称数据（防止 API 名称乱码/失败）
  return localResults.map((r) => {
    const apiQuote = quotes[r.symbol];
    if (apiQuote && apiQuote.price > 0) {
      return { ...apiQuote, name: r.name };
    }
    // API 无数据时返回骨架数据
    return {
      symbol: r.symbol,
      name: r.name,
      price: 0,
      previousClose: 0,
      open: 0,
      high: 0,
      low: 0,
      volume: 0,
      turnover: 0,
      change: 0,
      changePercent: 0,
      turnoverRate: 0,
      pe: 0,
      outerDisk: 0,
      innerDisk: 0,
    };
  });
}

/** 取消所有订阅并停止刷新 */
export function cleanupRealtime() {
  stopRealtimeRefresh();
  subscribers.clear();
  lastData = {};
  activeSymbols = [];
}

/* ═══════════════════════════════════════════════════════
   历史持仓市值计算 — 基于真实K线+交易记录
   ═══════════════════════════════════════════════════════ */

export interface DailyValue {
  date: string;    // YYYY-MM-DD
  value: number;   // 当日持仓市值
}

/**
 * 计算最近 N 天的每日持仓市值（基于真实K线数据）
 * @param positions 当前持仓
 * @param trades 交易记录（用于回溯持仓变化）
 * @param days 回溯天数（默认30）
 */
export async function calcHistoricalPortfolioValue(
  positions: { symbol: string; shares: number; avgCost: number }[],
  trades: { symbol: string; action: string; shares: number; price: number; timestamp?: string }[],
  days = 30
): Promise<DailyValue[]> {
  if (positions.length === 0) {
    // 无持仓：返回零基线
    const data: DailyValue[] = [];
    for (let i = days; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      data.push({ date: d.toISOString().slice(0, 10), value: 0 });
    }
    return data;
  }

  // 1. 生成日期列表（最近 days 个日历日）
  const dates: string[] = [];
  for (let i = days; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }

  // 2. 并行获取所有持仓股票的 K 线数据
  const symbols = positions.map((p) => p.symbol);
  const klineMap: Record<string, Record<string, number>> = {}; // symbol -> {date: closePrice}

  await Promise.all(
    symbols.map(async (sym) => {
      try {
        const klines = await fetchKlines(sym, days + 5);
        klineMap[sym] = {};
        klines.forEach((k) => {
          // k.date 格式为 "20240101"，转为 "2024-01-01"
          const formatted = `${k.date.slice(0, 4)}-${k.date.slice(4, 6)}-${k.date.slice(6, 8)}`;
          klineMap[sym][formatted] = k.close;
        });
      } catch {
        klineMap[sym] = {};
      }
    })
  );

  // 3. 对每只股票，回溯每一天的持仓股数
  // 构建每只股票的交易记录（按时间正序）
  const stockTrades: Record<string, typeof trades> = {};
  symbols.forEach((sym) => {
    stockTrades[sym] = trades
      .filter((t) => t.symbol === sym)
      .sort((a, b) => {
        const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
        const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
        return ta - tb;
      });
  });

  // 4. 计算每一天的持仓市值
  const result: DailyValue[] = [];

  for (const date of dates) {
    let dayValue = 0;

    for (const pos of positions) {
      // 回溯到 date 当天的持仓股数
      let sharesOnDate = pos.shares;

      // 从当前持仓倒推：对于 date 之后的交易，反向操作
      for (let i = stockTrades[pos.symbol]?.length - 1; i >= 0; i--) {
        const t = stockTrades[pos.symbol][i];
        const tradeDate = t.timestamp ? t.timestamp.slice(0, 10) : '';
        if (tradeDate > date) {
          // 这笔交易在 date 之后，需要反向操作来倒推
          if (t.action === 'buy' || t.action === 'add') {
            sharesOnDate -= t.shares;
          } else if (t.action === 'sell') {
            sharesOnDate += t.shares;
          }
        }
      }

      if (sharesOnDate <= 0) continue;

      // 获取该日收盘价：优先用K线，无数据则回退到最近已知价格
      let closePrice = klineMap[pos.symbol]?.[date];
      if (!closePrice || closePrice <= 0) {
        // 回退：向前查找最近的有效收盘价
        const idx = dates.indexOf(date);
        for (let k = idx - 1; k >= 0; k--) {
          closePrice = klineMap[pos.symbol]?.[dates[k]];
          if (closePrice && closePrice > 0) break;
        }
        // 如果仍然没有，用当前持仓成本价作为最后回退
        if (!closePrice || closePrice <= 0) {
          closePrice = pos.avgCost;
        }
      }

      dayValue += closePrice * sharesOnDate;
    }

    result.push({ date, value: Math.round(dayValue) });
  }

  return result;
}

/* ═══════════════════════════════════════════════════════
   迷你走势 Sparkline 数据 — 获取最近N日收盘价
   ═══════════════════════════════════════════════════════ */

/** 获取单只股票最近N日收盘价（用于Sparkline） */
export async function fetchSparklineData(symbol: string, days = 10): Promise<number[]> {
  try {
    const klines = await fetchKlines(symbol, days + 2);
    if (!klines || klines.length === 0) return [];
    // 取最近 days 个交易日的收盘价
    return klines.slice(-days).map((k) => k.close);
  } catch {
    return [];
  }
}

/** 批量获取多只股票Sparkline数据 */
export async function fetchBatchSparklineData(
  symbols: string[],
  days = 10
): Promise<Record<string, number[]>> {
  const result: Record<string, number[]> = {};
  await Promise.all(
    symbols.map(async (sym) => {
      result[sym] = await fetchSparklineData(sym, days);
    })
  );
  return result;
}

/** 获取日K线数据 */
export async function fetchKlines(symbol: string, days = 60): Promise<KLine[]> {
  const tencentsymbol = toTencentsymbol(symbol);
  const url = `https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=${tencentsymbol},day,,,${days},qfq`;

  try {
    const response = await fetch(url);
    if (!response.ok) return [];

    const data = await response.json();
    const key = tencentsymbol;
    const klineData = data?.data?.[key]?.day || data?.data?.[key]?.qfqday || [];

    if (!Array.isArray(klineData) || klineData.length === 0) return [];

    // 腾讯K线格式: [date, open, close, low, high, volume]
    const klines: KLine[] = klineData.map((item: string[]) => ({
      date: item[0],
      open: parseFloat(item[1]) || 0,
      close: parseFloat(item[2]) || 0,
      low: parseFloat(item[3]) || 0,
      high: parseFloat(item[4]) || 0,
      volume: parseInt(item[5]) || 0,
    }));

    return klines;
  } catch (err) {
    console.warn('[stockApi] kline fetch error:', err);
    return [];
  }
}

/** 生成模拟K线（当API不可用时） */
export function generateMockKlines(basePrice: number, days = 60): KLine[] {
  const klines: KLine[] = [];
  let price = basePrice;
  const now = new Date();

  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');

    const change = (Math.random() - 0.5) * price * 0.03;
    const open = price;
    const close = price + change;
    const high = Math.max(open, close) + Math.random() * price * 0.01;
    const low = Math.min(open, close) - Math.random() * price * 0.01;
    const volume = Math.floor(Math.random() * 1000000 + 500000);

    klines.push({
      date: dateStr,
      open: Math.round(open * 100) / 100,
      close: Math.round(close * 100) / 100,
      low: Math.round(low * 100) / 100,
      high: Math.round(high * 100) / 100,
      volume,
    });

    price = close;
  }

  return klines;
}
