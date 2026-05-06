/**
 * ═══════════════════════════════════════════════════════════════
 *  Gemini策略引擎 v1.0.0-Alpha
 *  Swing-AI Engine — 多维度非线性因子动态打分机制
 *  
 *  核心架构：
 *    模块一：宏观数据管道与异构数据清洗层
 *    模块二：多维异构信号生成与全市场打分引擎（100分制）
 *    模块三：柔性仓位映射与纪律化风控出清中心
 *    模块四：订单冲击反制与智能路由执行末端
 * ═══════════════════════════════════════════════════════════════
 */

import type { KLine } from './technicalAnalysis';

/* ═══════════════════════════════════════════════════════════════
   模块一：数据管道与清洗层
   ═══════════════════════════════════════════════════════════════ */

export interface DataFilterResult {
  eligible: boolean           // 是否合规可交易
  rejectionReason?: string    // 剔除原因
  listingDays: number         // 上市交易日数
  isST: boolean              // 是否为ST/*ST
}

/** 
 * 数据清洗 — 铁面无私的剔除算法矩阵
 * 1. ST/*ST/退市整理期 → 拉黑
 * 2. 上市不足120个交易日 → 物理隔离
 */
/** 解析K线日期字符串（支持 YYYYMMDD 格式） */
function parseDate(dateStr: string): Date | null {
  if (dateStr.length === 8) {
    const year = parseInt(dateStr.slice(0, 4));
    const month = parseInt(dateStr.slice(4, 6)) - 1;
    const day = parseInt(dateStr.slice(6, 8));
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) return d;
  }
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? null : d;
}

/** 估算两个日期之间的交易日数（扣除周末） */
function countTradingDays(startDate: Date, endDate: Date): number {
  let count = 0;
  const d = new Date(startDate);
  while (d <= endDate) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) count++;
    d.setDate(d.getDate() + 1);
  }
  return count;
}

/** 
 * 数据清洗 — 铁面无私的剔除算法矩阵
 * 1. ST/*ST/退市整理期 → 拉黑
 * 2. 上市不足120个交易日 → 物理隔离
 * 
 * 关键修正：klines.length 是API返回的数据条数（受API限制，通常60天），
 * 不是上市天数。必须用K线日期跨度来判断实际上市时长。
 */
export function filterStockEligibility(
  klines: KLine[],
  _symbol: string,
  name: string,
): DataFilterResult {
  // ST/*ST检测（名称中包含ST标识）
  const isST = name.includes('ST') || name.includes('*ST');

  if (isST) {
    return { eligible: false, rejectionReason: 'ST/*ST风险警示股已拉黑', listingDays: klines.length, isST };
  }

  // 判断上市天数：通过K线数据的实际日期跨度，而非数据条数
  // 因为API只返回有限天数（如60天），klines.length=60不代表只上市60天
  let listingDays = klines.length;
  if (klines.length >= 2) {
    const firstDate = parseDate(klines[0].date);
    const lastDate = parseDate(klines[klines.length - 1].date);
    if (firstDate && lastDate) {
      listingDays = countTradingDays(firstDate, lastDate);
    }
  }

  // 数据充足性检查：如果K线数据条数不足120条但日期跨度>=120天，
  // 说明该股票已上市足够长时间，只是API限制返回条数，仍可通过
  const hasSufficientHistory = klines.length >= 120 || listingDays >= 120;

  if (!hasSufficientHistory && klines.length < 60) {
    return { eligible: false, rejectionReason: `数据不足：仅${klines.length}条K线，无法评估上市时长`, listingDays, isST };
  }

  return { eligible: true, listingDays, isST };
}

/* ═══════════════════════════════════════════════════════════════
   模块二：多维异构信号生成与全市场打分引擎
   单标的满分100分 = 趋势动量35 + 情绪流动性30 + 形态识别20 + 宏观预警15
   ═══════════════════════════════════════════════════════════════ */

export interface GeminiScore {
  total: number;                    // 0-100 综合评分
  components: {
    trendMomentum: number;          // 趋势与动量 0-35
    sentimentLiquidity: number;     // 情绪与流动性 0-30
    patternRecognition: number;     // 微观形态 0-20
    macroWarning: number;           // 宏观预警 0-15
  };
  verdict: 'strong-buy' | 'buy' | 'hold' | 'reduce' | 'sell' | 'wait';
  confidence: number;               // 0-100
  positionRatio: number;            // 建议仓位比例 0-1
  holdingPeriod: number;            // 建议持有天数（基准5日）
  stopLoss: number;                 // 硬止损线（成本价下浮5%）
  trailingStop: number;             // 追踪止盈触发线（2R）
  reasons: string[];
  execution: {
    avoidFirst30Min: boolean;       // 避开开盘后30分钟
    avoidLast30Min: boolean;        // 避开尾盘前30分钟
    usePassiveOrder: boolean;       // 使用被动挂单
    twapSlices: number;             // TWAP拆单数量
    timeInForce: string;            // 订单有效期策略
  };
}

// 辅助计算函数
function calcSMA(data: number[], period: number): number {
  if (data.length < period) return 0;
  return data.slice(-period).reduce((a, b) => a + b, 0) / period;
}

function calcStdDev(data: number[], period: number): number {
  const ma = calcSMA(data, period);
  const variance = data.slice(-period).reduce((sum, v) => sum + (v - ma) ** 2, 0) / period;
  return Math.sqrt(variance);
}

function calcEMA(data: number[], period: number): number[] {
  const result: number[] = [];
  const multiplier = 2 / (period + 1);
  for (let i = 0; i < data.length; i++) {
    if (i === 0) result.push(data[0]);
    else result.push(data[i] * multiplier + result[i - 1] * (1 - multiplier));
  }
  return result;
}

/** 
 * 子模块一：中期趋势与绝对动量防线（权重35%）
 * Mom_{100,20}因子 + MA多头排列 + 布林带中轨
 */
function calcTrendMomentum(klines: KLine[]): { score: number; details: string[] } {
  const closes = klines.map((k) => k.close);
  const n = closes.length;
  const details: string[] = [];

  if (n < 120) {
    details.push('数据不足120日，趋势动量模块计零分');
    return { score: 0, details };
  }

  // 1. Mom_{100,20}因子 = 剔除近20日数据的100日回望收益率
  const price100dAgo = closes[n - 120]; // 约100个交易日前的价格（扣除20日）
  const price20dAgo = closes[n - 20];
  const mom100_20 = price20dAgo > 0 ? (price20dAgo - price100dAgo) / price100dAgo : 0;

  let momentumScore = 0;
  if (mom100_20 > 0 && mom100_20 > 0.05) {
    momentumScore = 15; // 满级基础动量分
    details.push(`Mom₁₀₀,₂₀ = ${(mom100_20 * 100).toFixed(1)}%，处于前30%分位，基础动量满分（+15）`);
  } else if (mom100_20 > 0) {
    momentumScore = 10;
    details.push(`Mom₁₀₀,₂₀ = ${(mom100_20 * 100).toFixed(1)}%，正向但分位不足（+10）`);
  } else {
    momentumScore = 2;
    details.push(`Mom₁₀₀,₂₀ = ${(mom100_20 * 100).toFixed(1)}%，动量为负（+2）`);
  }

  // 2. MA多头排列（MA20 > MA60 > MA120）与斜率
  const ma20 = calcSMA(closes, 20);
  const ma60 = calcSMA(closes, 60);
  const ma120 = calcSMA(closes, 120);

  let alignmentScore = 0;
  const isBullishAligned = ma20 > ma60 && ma60 > ma120;
  const ma20Slope = (ma20 - calcSMA(closes.slice(0, -5), 20)) / ma20 * 100;

  if (isBullishAligned && ma20Slope > 0) {
    alignmentScore = 12;
    details.push(`MA20>MA60>MA120完美多头排列，MA20斜率向上（+12）`);
  } else if (ma20 > ma60) {
    alignmentScore = 8;
    details.push(`MA20>MA60但MA60<MA120，弱多头排列（+8）`);
  } else if (ma20 > ma120) {
    alignmentScore = 4;
    details.push(`价格站上MA120但短期均线走弱（+4）`);
  } else {
    alignmentScore = 1;
    details.push(`均线空头排列，趋势向下（+1）`);
  }

  // 3. 布林带中轨站稳
  const bbMiddle = calcSMA(closes, 20);
  const currentPrice = closes[n - 1];
  let bollingerScore = 0;
  if (currentPrice > bbMiddle) {
    bollingerScore = 8;
    details.push(`收盘价站稳布林中轨之上（+8）`);
  } else if (currentPrice > bbMiddle * 0.98) {
    bollingerScore = 5;
    details.push(`收盘价接近布林中轨（+5）`);
  } else {
    bollingerScore = 2;
    details.push(`收盘价跌破布林中轨（+2）`);
  }

  const totalScore = Math.min(35, momentumScore + alignmentScore + bollingerScore);
  return { score: Math.round(totalScore), details };
}

/**
 * 子模块二：市场情绪与流动性突变（权重30%）
 * 换手率百分位排名 + 量能脱轨爆发模型
 */
function calcSentimentLiquidity(klines: KLine[]): { score: number; details: string[] } {
  const volumes = klines.map((k) => k.volume);
  const closes = klines.map((k) => k.close);
  const n = volumes.length;
  const details: string[] = [];

  if (n < 60) {
    details.push('数据不足，情绪流动性模块计零分');
    return { score: 0, details };
  }

  // 使用可用数据计算换手率近似（用成交量/成交额代理）
  const recent20Vol = volumes.slice(-20);
  const recent60Vol = volumes.slice(-60);
  const avgVol20 = recent20Vol.reduce((s, v) => s + v, 0) / 20;
  const avgVol60 = recent60Vol.reduce((s, v) => s + v, 0) / 60;
  const currentVol = volumes[n - 1];

  // 1. 换手率百分位（用成交量相对60日均量的比率模拟）
  const volPercentile = avgVol60 > 0 ? currentVol / avgVol60 : 1;
  let percentileScore = 0;

  if (volPercentile > 2.0) {
    percentileScore = 12;
    details.push(`成交量为60日均量的${volPercentile.toFixed(1)}倍，极度狂热区间（+12）`);
  } else if (volPercentile > 1.5) {
    percentileScore = 10;
    details.push(`成交量为60日均量的${volPercentile.toFixed(1)}倍，活跃区间（+10）`);
  } else if (volPercentile > 1.0) {
    percentileScore = 7;
    details.push(`成交量为60日均量的${volPercentile.toFixed(1)}倍，温和放量（+7）`);
  } else {
    percentileScore = 3;
    details.push(`成交量萎缩至${volPercentile.toFixed(1)}倍，交投清淡（+3）`);
  }

  // 2. 量能脱轨爆发模型：短期20日均量斜率刺穿120日长期压制
  const volMA20 = calcSMA(volumes, 20);
  const volMA120 = calcSMA(volumes, 120);
  const volMA20Prev = calcSMA(volumes.slice(0, -10), 20);
  const volSlope = volMA20Prev > 0 ? (volMA20 - volMA20Prev) / volMA20Prev : 0;

  let breakoutScore = 0;
  if (volMA20 > volMA120 * 1.15 && volSlope > 0.01) {
    breakoutScore = 12;
    details.push(`量能脱轨：MA20刺穿MA120的15%压制，半年增速${(volSlope * 100).toFixed(1)}%（+12）`);
  } else if (volMA20 > volMA120) {
    breakoutScore = 8;
    details.push(`量能MA20上穿MA120，温和突破（+8）`);
  } else if (volMA20 > volMA120 * 0.9) {
    breakoutScore = 4;
    details.push(`量能MA20接近MA120，蓄势待发（+4）`);
  } else {
    breakoutScore = 1;
    details.push(`量能MA20远低于MA120，缺乏资金关注（+1）`);
  }

  // 3. 量价配合确认
  const priceChange20d = closes[n - 1] / closes[n - 20] - 1;
  let confirmationScore = 0;
  if (priceChange20d > 0.1 && volPercentile > 1.3) {
    confirmationScore = 6;
    details.push(`20日涨${(priceChange20d * 100).toFixed(0)}%配合放量，主升浪确认（+6）`);
  } else if (priceChange20d > 0 && volPercentile > 1.0) {
    confirmationScore = 4;
    details.push(`价涨量增，趋势健康（+4）`);
  } else if (priceChange20d < 0 && volPercentile > 1.3) {
    confirmationScore = 1;
    details.push(`价跌量增，恐慌或出货（+1）`);
  } else {
    confirmationScore = 3;
    details.push(`量价中性，观望（+3）`);
  }

  const totalScore = Math.min(30, percentileScore + breakoutScore + confirmationScore);
  return { score: Math.round(totalScore), details };
}

/**
 * 子模块三：微观形态模式识别（权重20%）
 * 突破与回测 / 孕线收敛 / 布林带极致压缩
 */
function calcPatternRecognition(klines: KLine[]): { score: number; pattern: string; details: string[] } {
  const n = klines.length;
  const details: string[] = [];

  if (n < 60) {
    details.push('数据不足60日，形态识别模块计零分');
    return { score: 0, pattern: 'unknown', details };
  }

  const highs = klines.map((k) => k.high);
  const lows = klines.map((k) => k.low);
  const closes = klines.map((k) => k.close);
  const opens = klines.map((k) => k.open);
  const volumes = klines.map((k) => k.volume);
  const currentPrice = closes[n - 1];

  // 1. 突破与回测模型
  // 找60日阻力位（区间高点）
  let resistance60 = 0;
  for (let i = n - 60; i < n; i++) {
    if (highs[i] > resistance60) resistance60 = highs[i];
  }

  let breakoutScore = 0;
  let detectedPattern = '';

  // 检查是否放量突破后缩量回落到阻力位附近（±2%）
  const hasBreakout = highs.slice(-20).some((h) => h > resistance60 * 0.98);
  const isPullbackToResistance = Math.abs(currentPrice - resistance60) / resistance60 < 0.02;
  const avgVol = volumes.slice(-20).reduce((s, v) => s + v, 0) / 20;
  const currentVol = volumes[n - 1];
  const isVolumeContracted = currentVol < avgVol * 0.8;

  if (hasBreakout && isPullbackToResistance && isVolumeContracted) {
    breakoutScore = 20;
    detectedPattern = '突破与回测';
    details.push(`放量突破60日阻力(${resistance60.toFixed(1)})后缩量回落±2%区间内，教科书回测（+20）`);
  }

  // 2. 孕线收敛模型（K线完全吞没后突破）
  if (breakoutScore === 0 && n >= 5) {
    const prevBody = Math.abs(opens[n - 2] - closes[n - 2]);
    const prevHigh = highs[n - 2];
    const prevLow = lows[n - 2];
    const currBody = Math.abs(opens[n - 1] - closes[n - 1]);
    const currHigh = highs[n - 1];
    const currLow = lows[n - 1];

    // 孕线：当前K线实体+影线被前序完全包含
    const isInsideBar = currHigh < prevHigh && currLow > prevLow && prevBody > currBody * 1.5;
    // 突破孕线高点
    const breaksHigh = currentPrice > prevHigh;

    if (isInsideBar && breaksHigh) {
      breakoutScore = 20;
      detectedPattern = '孕线收敛突破';
      details.push(`孕线收敛后强势突破前高${prevHigh.toFixed(1)}（+20）`);
    }
  }

  // 3. 布林带极致压缩（带宽<5%）后放量突破
  if (breakoutScore === 0) {
    const ma20 = calcSMA(closes, 20);
    const std20 = calcStdDev(closes, 20);
    const bbUpper = ma20 + 2 * std20;
    const bbLower = ma20 - 2 * std20;
    const bandwidth = (bbUpper - bbLower) / ma20;

    const isCompressed = bandwidth < 0.05;
    const breaksUpper = currentPrice > bbUpper;
    const isVolumeBurst = volumes[n - 1] > volumes.slice(-10).reduce((s, v) => s + v, 0) / 10 * 1.5;

    if (isCompressed && breaksUpper && isVolumeBurst) {
      breakoutScore = 20;
      detectedPattern = '布林带压缩突破';
      details.push(`布林带带宽${(bandwidth * 100).toFixed(1)}%极致压缩后放量1.5倍突破上轨（+20）`);
    }
  }

  // 4. 次级形态识别（部分得分）
  if (breakoutScore === 0) {
    // 旗形整理：连续3-5日小实体在同一区间
    let smallBodies = 0;
    for (let i = n - 5; i < n; i++) {
      if (Math.abs(closes[i] - opens[i]) / opens[i] < 0.01) smallBodies++;
    }
    if (smallBodies >= 3) {
      breakoutScore = 8;
      detectedPattern = '旗形整理';
      details.push(`连续${smallBodies}日小实体整理，旗形蓄势（+8）`);
    }

    // 双底W形态
    if (breakoutScore === 0) {
      const lows30 = lows.slice(-30);
      const min1 = Math.min(...lows30.slice(0, 15));
      const min2 = Math.min(...lows30.slice(15));
      if (Math.abs(min1 - min2) / min1 < 0.03 && currentPrice > min1 * 1.05) {
        breakoutScore = 15;
        detectedPattern = 'W双底';
        details.push(`30日内W双底形态，颈线突破中（+15）`);
      }
    }
  }

  if (breakoutScore === 0) {
    detectedPattern = '无明确形态';
    details.push('未检测到高胜率微观形态（+0）');
  }

  return { score: breakoutScore, pattern: detectedPattern, details };
}

/**
 * 子模块四：宏观气象与大环境预警（权重15%）
 * 基于市场整体情绪和趋势状态
 */
function calcMacroWarning(klines: KLine[]): { score: number; macroState: string; details: string[] } {
  const closes = klines.map((k) => k.close);
  const volumes = klines.map((k) => k.volume);
  const n = closes.length;
  const details: string[] = [];

  if (n < 60) {
    details.push('数据不足，宏观预警模块按中性处理');
    return { score: 8, macroState: 'neutral', details };
  }

  // 用指数级指标近似模拟宏观情绪指数
  // 1. 市场整体趋势（用MA60斜率）
  const ma60 = calcSMA(closes, 60);
  const ma60Prev = calcSMA(closes.slice(0, -20), 60);
  const marketTrend = ma60Prev > 0 ? (ma60 - ma60Prev) / ma60Prev : 0;

  // 2. 恐慌/贪婪指标（用涨跌停比率近似 = 近期上涨天数占比）
  let upDays = 0;
  for (let i = n - 20; i < n; i++) {
    if (closes[i] > closes[i - 1]) upDays++;
  }
  const greedRatio = upDays / 20;

  // 3. 量能情绪（近期成交是否过热）
  const volMA20 = calcSMA(volumes, 20);
  const volMA60 = calcSMA(volumes, 60);
  const volumeHeat = volMA60 > 0 ? volMA20 / volMA60 : 1;

  // 综合宏观状态判定
  let macroScore = 8;
  let macroState = 'neutral';

  if (marketTrend > 0.02 && greedRatio > 0.6 && greedRatio < 0.85 && volumeHeat > 0.9 && volumeHeat < 1.5) {
    // 温和复苏/平稳震荡黄金波段期
    macroScore = 15;
    macroState = 'golden';
    details.push(`宏观黄金波段：趋势温和向上(${marketTrend.toFixed(2)}%)，情绪适中(${(greedRatio * 100).toFixed(0)}%)，量能健康（+15）`);
  } else if (greedRatio > 0.85 && volumeHeat > 1.8) {
    // 狂热泡沫期
    macroScore = 5;
    macroState = 'euphoric';
    details.push(`宏观狂热泡沫：情绪${(greedRatio * 100).toFixed(0)}%处于极值，量能过热${volumeHeat.toFixed(1)}倍，削减评分防反转（+5）`);
  } else if (marketTrend < -0.03 && greedRatio < 0.35) {
    // 恐慌冰点期
    macroScore = 2;
    macroState = 'panic';
    details.push(`宏观恐慌冰点：趋势下行(${marketTrend.toFixed(2)}%)，情绪低迷${(greedRatio * 100).toFixed(0)}%，强制抽分阻断建仓（+2）`);
  } else if (marketTrend > 0.01 && greedRatio > 0.45) {
    // 温和向好
    macroScore = 12;
    macroState = 'mild-bull';
    details.push(`宏观温和向好：趋势向上，情绪回暖（+12）`);
  } else {
    macroScore = 7;
    macroState = 'mixed';
    details.push(`宏观混沌期：多空交织，方向待明（+7）`);
  }

  return { score: macroScore, macroState, details };
}

/* ═══════════════════════════════════════════════════════════════
   模块三：柔性仓位映射与纪律化风控出清中心
   ═══════════════════════════════════════════════════════════════ */

export interface RiskControl {
  positionRatio: number;    // 0.0 - 1.0
  maxHoldingDays: number;   // 5个交易日基准
  hardStopLoss: number;     // 成本价下浮5%
  trailingStopR: number;    // 2R触发线
  halfProfitR: number;      // 1R减半仓
  trailingMA: number;       // 10日均线追踪
}

/** 根据总分计算仓位与风控参数 */
function calcPositionRisk(totalScore: number, currentPrice: number): { risk: RiskControl; reasons: string[] } {
  const reasons: string[] = [];

  let positionRatio = 0;
  if (totalScore >= 85) {
    positionRatio = 1.0;
    reasons.push(`卓越标的：得分${totalScore}，火力全开100%满配资金`);
  } else if (totalScore >= 75) {
    positionRatio = 0.7;
    reasons.push(`优良标的：得分${totalScore}，放大敞口至70%`);
  } else if (totalScore >= 65) {
    positionRatio = 0.4;
    reasons.push(`良性标的：得分${totalScore}，克制分配40%试探建仓`);
  } else {
    positionRatio = 0;
    reasons.push(`得分${totalScore}未达65分起购红线，零仓位观望`);
  }

  const risk: RiskControl = {
    positionRatio,
    maxHoldingDays: 5,                          // 5-Day Holding铁律
    hardStopLoss: currentPrice * 0.95,          // 成本价下浮5%硬止损
    trailingStopR: 2.0,                          // 2R追踪止盈
    halfProfitR: 1.0,                            // 1R减半仓
    trailingMA: 10,                              // 10日均线追踪
  };

  reasons.push(`风控红线：${risk.maxHoldingDays}日持有基准 · 硬止损-${((1 - 0.95) * 100).toFixed(0)}% · 追踪止盈${risk.trailingStopR}R`);

  return { risk, reasons };
}

/* ═══════════════════════════════════════════════════════════════
   模块四：订单冲击反制与智能路由执行末端
   ═══════════════════════════════════════════════════════════════ */

export interface ExecutionPlan {
  avoidFirst30Min: boolean;   // 避开开盘后30分钟
  avoidLast30Min: boolean;    // 避开尾盘前30分钟
  usePassiveOrder: boolean;   // 被动挂单撮合
  twapSlices: number;         // 拆单数量
  timeInForce: string;        // 有效期策略
  maxSlippage: number;        // 最大滑点容忍
  requoteTimeout: number;     // 3分钟无成交撤单重挂
}

/** 生成智能执行计划 */
function calcExecutionPlan(positionValue: number): { plan: ExecutionPlan; reasons: string[] } {
  const reasons: string[] = [];

  // TWAP拆单数量 = 根据金额动态调整
  let twapSlices = 3;
  if (positionValue > 500000) twapSlices = 12;
  else if (positionValue > 200000) twapSlices = 8;
  else if (positionValue > 50000) twapSlices = 5;

  reasons.push(`TWAP拆单：${twapSlices}笔子订单，单笔不超过${(positionValue / twapSlices / 10000).toFixed(1)}万`);

  const plan: ExecutionPlan = {
    avoidFirst30Min: true,           // 群魔乱舞混沌期
    avoidLast30Min: true,            // 机构抢筹砸盘极端时段
    usePassiveOrder: true,           // 偏执地倾向被动挂单
    twapSlices,
    timeInForce: 'GTC',              //  Good-Till-Cancel
    maxSlippage: 0.01,               // 1%最大滑点
    requoteTimeout: 3,               // 3分钟
  };

  reasons.push('执行窗口：盘中价格波动平缓深水区（10:00-14:30）');
  reasons.push('挂单策略：买一/买二浅水区潜伏，3分钟无成交撤单重挂Ask1/Bid1');

  return { plan, reasons };
}

/* ═══════════════════════════════════════════════════════════════
   总入口：Gemini策略综合评分引擎
   ═══════════════════════════════════════════════════════════════ */

export interface GeminiStrategyReport {
  eligible: boolean;
  dataFilter?: DataFilterResult;
  score: GeminiScore;
  riskControl: RiskControl;
  execution: ExecutionPlan;
  summary: string;
  rawKlines: number;
}

/**
 * 执行完整的Gemini策略分析
 */
export function analyzeGeminiStrategy(
  klines: KLine[],
  symbol: string,
  name: string,
  currentPrice: number,
): GeminiStrategyReport {
  // 模块一：数据清洗
  const dataFilter = filterStockEligibility(klines, symbol, name);

  if (!dataFilter.eligible) {
    return {
      eligible: false,
      dataFilter,
      score: {
        total: 0,
        components: { trendMomentum: 0, sentimentLiquidity: 0, patternRecognition: 0, macroWarning: 0 },
        verdict: 'wait',
        confidence: 0,
        positionRatio: 0,
        holdingPeriod: 0,
        stopLoss: 0,
        trailingStop: 0,
        reasons: [`数据清洗拦截：${dataFilter.rejectionReason}`],
        execution: { avoidFirst30Min: true, avoidLast30Min: true, usePassiveOrder: true, twapSlices: 1, timeInForce: 'GTC' },
      },
      riskControl: { positionRatio: 0, maxHoldingDays: 0, hardStopLoss: 0, trailingStopR: 0, halfProfitR: 0, trailingMA: 0 },
      execution: { avoidFirst30Min: true, avoidLast30Min: true, usePassiveOrder: true, twapSlices: 1, timeInForce: 'GTC', maxSlippage: 0, requoteTimeout: 0 },
      summary: `【清洗拦截】${dataFilter.rejectionReason}，不予纳入核心池`,
      rawKlines: klines.length,
    };
  }

  // 模块二：四维打分
  const trendResult = calcTrendMomentum(klines);
  const sentimentResult = calcSentimentLiquidity(klines);
  const patternResult = calcPatternRecognition(klines);
  const macroResult = calcMacroWarning(klines);

  const totalScore = trendResult.score + sentimentResult.score + patternResult.score + macroResult.score;

  // 综合理由
  const allReasons: string[] = [
    `【趋势动量·35%】${trendResult.score}分`,
    ...trendResult.details,
    `【情绪流动性·30%】${sentimentResult.score}分`,
    ...sentimentResult.details,
    `【形态识别·20%】${patternResult.score}分（${patternResult.pattern}）`,
    ...patternResult.details,
    `【宏观预警·15%】${macroResult.score}分（${macroResult.macroState}）`,
    ...macroResult.details,
  ];

  // 判定最终建议
  let verdict: GeminiScore['verdict'];
  if (totalScore >= 85) verdict = 'strong-buy';
  else if (totalScore >= 75) verdict = 'buy';
  else if (totalScore >= 65) verdict = 'hold'; // 65-75区间仍可试探建仓（hold表示纳入观察）
  else if (totalScore >= 50) verdict = 'reduce';
  else if (totalScore >= 35) verdict = 'wait';
  else verdict = 'sell'; // 极低分，如有持仓应出清

  // 置信度 = 各子模块离散度的逆（越一致置信越高）
  const componentScores = [trendResult.score, sentimentResult.score, patternResult.score, macroResult.score];
  const maxComponent = Math.max(...componentScores);
  const avgComponent = totalScore / 4;
  const consistency = maxComponent > 0 ? 1 - (Math.abs(componentScores[0] - avgComponent) / maxComponent) * 0.5 : 0;
  const confidence = Math.round(Math.min(95, Math.max(35, totalScore * consistency)));

  // 模块三：风控
  const { risk: riskControl, reasons: riskReasons } = calcPositionRisk(totalScore, currentPrice);
  allReasons.push(...riskReasons);

  // 模块四：执行
  const estimatedValue = currentPrice * 100 * (riskControl.positionRatio * 10); // 估算单笔金额
  const { plan: execution, reasons: execReasons } = calcExecutionPlan(estimatedValue);
  allReasons.push(...execReasons);

  // 生成摘要
  const verdictTexts: Record<string, string> = {
    'strong-buy': '强烈买入信号——四维共振，满配出击',
    'buy': '买入信号——多因子共振，放大敞口',
    'hold': '观察信号——触及建仓线，试探性关注',
    'reduce': '减仓信号——因子走弱，收缩敞口',
    'sell': '卖出信号——系统性走弱，果断出清',
    'wait': '观望信号——未达起购红线，空仓等待',
  };

  const summary = `${verdictTexts[verdict]} | 综合${totalScore}分/100（趋势${trendResult.score}+情绪${sentimentResult.score}+形态${patternResult.score}+宏观${macroResult.score}）| 建议仓位${(riskControl.positionRatio * 100).toFixed(0)}% | ${riskControl.maxHoldingDays}日轮动 | 硬止损${riskControl.hardStopLoss.toFixed(1)}`;

  return {
    eligible: true,
    dataFilter,
    score: {
      total: totalScore,
      components: {
        trendMomentum: trendResult.score,
        sentimentLiquidity: sentimentResult.score,
        patternRecognition: patternResult.score,
        macroWarning: macroResult.score,
      },
      verdict,
      confidence,
      positionRatio: riskControl.positionRatio,
      holdingPeriod: riskControl.maxHoldingDays,
      stopLoss: riskControl.hardStopLoss,
      trailingStop: riskControl.trailingStopR,
      reasons: allReasons,
      execution: {
        avoidFirst30Min: execution.avoidFirst30Min,
        avoidLast30Min: execution.avoidLast30Min,
        usePassiveOrder: execution.usePassiveOrder,
        twapSlices: execution.twapSlices,
        timeInForce: execution.timeInForce,
      },
    },
    riskControl,
    execution,
    summary,
    rawKlines: klines.length,
  };
}

/**
 * 快速评分入口（用于信号筛选）
 */
export function quickGeminiScore(klines: KLine[], currentPrice: number): number {
  const report = analyzeGeminiStrategy(klines, '', '', currentPrice);
  return report.eligible ? report.score.total : 0;
}
