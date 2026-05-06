/**
 * ═══════════════════════════════════════════════════════════════
 *  波段分析引擎 v2.0 — 融合研究成果 + 原有技术指标
 *  基于：支撑位/阻力、量价关系、趋势强度、波段位置、多指标共振
 * ═══════════════════════════════════════════════════════════════
 */

import type { KLine } from './technicalAnalysis';

/* ═══ 支撑位/阻力位计算 ═══ */
export interface SupportResistance {
  supports: number[];      // 支撑价位（从强到弱）
  resistances: number[];   // 阻力价位（从强到弱）
  nearestSupport: number;
  nearestResistance: number;
  bandPosition: 'low' | 'mid-low' | 'mid' | 'mid-high' | 'high'; // 在波段中的位置
}

/** 计算支撑位和阻力位 */
export function calcSupportResistance(klines: KLine[], currentPrice: number): SupportResistance {
  const n = klines.length;
  if (n < 20) {
    return { supports: [], resistances: [], nearestSupport: currentPrice * 0.95, nearestResistance: currentPrice * 1.05, bandPosition: 'mid' };
  }

  const closes = klines.map((k) => k.close);
  const highs = klines.map((k) => k.high);
  const lows = klines.map((k) => k.low);

  // 1. 近期极值点（前高/前低）
  const recentHighs: number[] = [];
  const recentLows: number[] = [];
  for (let i = 2; i < n - 2; i++) {
    if (highs[i] > highs[i - 1] && highs[i] > highs[i - 2] && highs[i] > highs[i + 1] && highs[i] > highs[i + 2]) {
      recentHighs.push(highs[i]);
    }
    if (lows[i] < lows[i - 1] && lows[i] < lows[i - 2] && lows[i] < lows[i + 1] && lows[i] < lows[i + 2]) {
      recentLows.push(lows[i]);
    }
  }

  // 2. 均线作为动态支撑/阻力
  const ma20 = calcSMA(closes, 20);
  const ma60 = calcSMA(closes, 60);

  // 3. 布林带上下轨
  const bbUpper = calcBollingerUpper(closes, 20);
  const bbLower = calcBollingerLower(closes, 20);

  // 聚合所有支撑
  const allSupports = [
    ...recentLows.slice(-3),
    ma20,
    ma60,
    bbLower,
    currentPrice * 0.95,
  ].filter((v) => v > 0 && v < currentPrice);

  // 聚合所有阻力
  const allResistances = [
    ...recentHighs.slice(-3),
    ma20,
    ma60,
    bbUpper,
    currentPrice * 1.05,
  ].filter((v) => v > 0 && v > currentPrice);

  // 去重并排序
  const uniqueSupports = [...new Set(allSupports.map((v) => Math.round(v * 100) / 100))].sort((a, b) => b - a);
  const uniqueResistances = [...new Set(allResistances.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);

  const nearestSupport = uniqueSupports[0] || currentPrice * 0.95;
  const nearestResistance = uniqueResistances[0] || currentPrice * 1.05;

  // 判断在波段中的位置
  const range = nearestResistance - nearestSupport;
  const position = range > 0 ? (currentPrice - nearestSupport) / range : 0.5;
  let bandPosition: SupportResistance['bandPosition'];
  if (position < 0.2) bandPosition = 'low';
  else if (position < 0.4) bandPosition = 'mid-low';
  else if (position < 0.6) bandPosition = 'mid';
  else if (position < 0.8) bandPosition = 'mid-high';
  else bandPosition = 'high';

  return {
    supports: uniqueSupports.slice(0, 4),
    resistances: uniqueResistances.slice(0, 4),
    nearestSupport,
    nearestResistance,
    bandPosition,
  };
}

/* ═══ 量价关系分析 ═══ */
export interface VolumeAnalysis {
  trend: 'healthy' | 'caution' | 'warning' | 'divergence';
  description: string;
  score: number; // -2 ~ +2
}

/** 分析量价关系 */
export function analyzeVolume(klines: KLine[]): VolumeAnalysis {
  const n = klines.length;
  if (n < 10) return { trend: 'caution', description: '数据不足以分析量价关系', score: 0 };

  const recent = klines.slice(-10);
  let upDays = 0;
  let upVolume = 0;
  let downDays = 0;
  let downVolume = 0;
  let divergenceCount = 0;

  for (let i = 1; i < recent.length; i++) {
    const prev = recent[i - 1];
    const curr = recent[i];
    const priceUp = curr.close > prev.close;
    const volUp = curr.volume > prev.volume;

    if (priceUp) { upDays++; upVolume += curr.volume; }
    else { downDays++; downVolume += curr.volume; }

    // 量价背离检测
    if ((priceUp && !volUp) || (!priceUp && volUp)) divergenceCount++;
  }

  const avgVol = recent.reduce((s, k) => s + k.volume, 0) / recent.length;
  const lastVol = recent[recent.length - 1].volume;
  const lastPriceChange = recent[recent.length - 1].close - recent[recent.length - 2]?.close || 0;

  // 最新量价配合判断
  const priceUp = lastPriceChange > 0;
  const volHigh = lastVol > avgVol * 1.3;
  const volLow = lastVol < avgVol * 0.7;

  if (priceUp && volHigh) {
    return { trend: 'healthy', description: '价涨量增：买方力量强劲，趋势健康', score: 2 };
  }
  if (!priceUp && volLow) {
    return { trend: 'healthy', description: '价跌量缩：抛压减轻，空头力量衰竭', score: 1 };
  }
  if (priceUp && volLow) {
    return { trend: 'caution', description: '价涨量缩：上涨动力不足，需警惕回调', score: -1 };
  }
  if (!priceUp && volHigh) {
    return { trend: 'warning', description: '价跌量增：恐慌抛售或主力出货，风险较高', score: -2 };
  }

  // 背离检测
  if (divergenceCount >= 4) {
    return { trend: 'divergence', description: '量价多次背离：多空分歧加大，方向即将选择', score: 0 };
  }

  return { trend: 'caution', description: '量价中性：市场观望情绪较浓', score: 0 };
}

/* ═══ 趋势强度评分（ADX风格） ═══ */
export interface TrendStrength {
  value: number;       // 0-100
  level: 'none' | 'weak' | 'forming' | 'strong' | 'extreme';
  direction: 'up' | 'down' | 'sideways';
  description: string;
}

/** 计算趋势强度 */
export function calcTrendStrength(klines: KLine[]): TrendStrength {
  const n = klines.length;
  if (n < 20) return { value: 0, level: 'none', direction: 'sideways', description: '数据不足' };

  const closes = klines.map((k) => k.close);
  const highs = klines.map((k) => k.high);
  const lows = klines.map((k) => k.low);

  // 计算+DM和-DM
  let plusDM = 0;
  let minusDM = 0;
  let trSum = 0;

  for (let i = 1; i < n; i++) {
    const upMove = highs[i] - highs[i - 1];
    const downMove = lows[i - 1] - lows[i];

    if (upMove > downMove && upMove > 0) plusDM += upMove;
    if (downMove > upMove && downMove > 0) minusDM += downMove;

    const tr = Math.max(
      highs[i] - lows[i],
      Math.abs(highs[i] - closes[i - 1]),
      Math.abs(lows[i] - closes[i - 1])
    );
    trSum += tr;
  }

  const plusDI = trSum > 0 ? (plusDM / trSum) * 100 : 0;
  const minusDI = trSum > 0 ? (minusDM / trSum) * 100 : 0;
  const dx = plusDI + minusDI > 0 ? (Math.abs(plusDI - minusDI) / (plusDI + minusDI)) * 100 : 0;

  // 平滑处理（模拟14期ADX）
  const adx = Math.min(dx * 1.2, 100);

  let level: TrendStrength['level'];
  if (adx < 15) level = 'none';
  else if (adx < 25) level = 'weak';
  else if (adx < 40) level = 'forming';
  else if (adx < 60) level = 'strong';
  else level = 'extreme';

  let direction: TrendStrength['direction'];
  if (plusDI > minusDI * 1.2) direction = 'up';
  else if (minusDI > plusDI * 1.2) direction = 'down';
  else direction = 'sideways';

  const descriptions: Record<string, string> = {
    none: '无明显趋势，市场处于盘整阶段',
    weak: '趋势较弱，可能处于盘整末端',
    forming: '趋势正在形成中，可关注方向选择',
    strong: '趋势较强，适合顺势操作',
    extreme: '趋势极强，注意追高风险',
  };

  return {
    value: Math.round(adx),
    level,
    direction,
    description: descriptions[level],
  };
}

/* ═══ 波段位置与操作建议 ═══ */
export interface BandPosition {
  phase: 'accumulation' | 'rise' | 'distribution' | 'fall' | 'unknown';
  description: string;
  advice: 'buy' | 'add' | 'hold' | 'reduce' | 'sell' | 'wait';
}

/** 判断当前波段阶段 */
export function detectBandPhase(klines: KLine[], sr: SupportResistance, trend: TrendStrength): BandPosition {
  const n = klines.length;
  if (n < 20) return { phase: 'unknown', description: '数据不足', advice: 'wait' };

  const closes = klines.map((k) => k.close);
  const currentPrice = closes[n - 1];
  const ma20 = calcSMA(closes, 20);
  const ma60 = calcSMA(closes, 60);

  // 判断趋势方向
  const isUptrend = ma20 > ma60 && currentPrice > ma20;
  const isDowntrend = ma20 < ma60 && currentPrice < ma20;

  // 结合波段位置
  if (isUptrend) {
    if (sr.bandPosition === 'low' || sr.bandPosition === 'mid-low') {
      if (trend.level === 'forming' || trend.level === 'strong') {
        return { phase: 'rise', description: '上升趋势中处于相对低位，可能是回调买入机会', advice: 'buy' };
      }
      return { phase: 'rise', description: '上升趋势中价格回踩支撑位附近', advice: 'add' };
    }
    if (sr.bandPosition === 'high') {
      return { phase: 'rise', description: '上升趋势中价格接近阻力位，注意获利了结', advice: 'hold' };
    }
    return { phase: 'rise', description: '上升趋势中价格处于合理区间', advice: 'hold' };
  }

  if (isDowntrend) {
    if (sr.bandPosition === 'high' || sr.bandPosition === 'mid-high') {
      return { phase: 'fall', description: '下降趋势中价格处于相对高位，反弹减仓', advice: 'reduce' };
    }
    if (sr.bandPosition === 'low') {
      if (trend.level === 'weak' || trend.level === 'none') {
        return { phase: 'accumulation', description: '下跌末期缩量整理，可能是筑底阶段', advice: 'wait' };
      }
      return { phase: 'fall', description: '下降趋势中价格低位，尚未确认止跌', advice: 'wait' };
    }
    return { phase: 'fall', description: '下降趋势中，宜观望', advice: 'wait' };
  }

  // 无明显趋势（盘整）
  if (sr.bandPosition === 'low') {
    return { phase: 'accumulation', description: '盘整区间下沿，关注支撑有效性', advice: 'buy' };
  }
  if (sr.bandPosition === 'high') {
    return { phase: 'distribution', description: '盘整区间上沿，关注阻力有效性', advice: 'sell' };
  }
  return { phase: 'unknown', description: '震荡整理中，方向不明', advice: 'wait' };
}

/* ═══ 综合波段评分 ═══ */
export interface BandScore {
  total: number;          // 0-100 综合评分
  components: {
    trend: number;        // 趋势评分 0-25
    momentum: number;     // 动量评分 0-20
    volume: number;       // 量价评分 0-15
    supportResistance: number; // 支撑阻力评分 0-15
    bandPosition: number; // 波段位置评分 0-15
    risk: number;         // 风险评分 0-10
  };
  verdict: 'strong-buy' | 'buy' | 'add' | 'hold' | 'reduce' | 'sell' | 'wait';
  confidence: number;     // 0-100 置信度
  reasons: string[];      // 分析理由
}

/** 综合波段评分 */
export function calcBandScore(
  klines: KLine[],
  rsi: (number | null)[],
  macd: { dif: number[]; dea: number[]; histogram: number[] } | undefined,
  trend: TrendStrength,
  volAnalysis: VolumeAnalysis,
  sr: SupportResistance,
  hasPosition: boolean,
): BandScore {
  const n = klines.length;
  const currentPrice = klines[n - 1].close;
  const reasons: string[] = [];

  // 1. 趋势评分 (0-25)
  let trendScore = 0;
  if (trend.direction === 'up') {
    trendScore = trend.level === 'strong' ? 25 : trend.level === 'forming' ? 20 : trend.level === 'weak' ? 15 : 10;
    reasons.push(`上升趋势，强度${trend.level === 'strong' ? '较强' : '一般'}（+${trendScore}分）`);
  } else if (trend.direction === 'down') {
    trendScore = trend.level === 'strong' ? 2 : trend.level === 'forming' ? 5 : 8;
    reasons.push(`下降趋势，强度${trend.level === 'strong' ? '较强' : '一般'}（+${trendScore}分）`);
  } else {
    trendScore = 10;
    reasons.push(`趋势不明，盘整阶段（+10分）`);
  }

  // 2. 动量评分 (0-20)
  let momentumScore = 10;
  const latestRSI = rsi[n - 1];
  if (latestRSI !== null && latestRSI !== undefined) {
    if (latestRSI < 30) { momentumScore = 18; reasons.push(`RSI超卖(${latestRSI.toFixed(1)})，反弹概率大（+18分）`); }
    else if (latestRSI < 45) { momentumScore = 15; reasons.push(`RSI偏低(${latestRSI.toFixed(1)})，有一定反弹空间（+15分）`); }
    else if (latestRSI > 70) { momentumScore = 3; reasons.push(`RSI超买(${latestRSI.toFixed(1)})，注意回调风险（+3分）`); }
    else if (latestRSI > 55) { momentumScore = 6; reasons.push(`RSI偏高(${latestRSI.toFixed(1)})，上涨空间有限（+6分）`); }
    else { momentumScore = 12; reasons.push(`RSI中性(${latestRSI.toFixed(1)})（+12分）`); }
  }

  // MACD加分/扣分
  if (macd) {
    const hist = macd.histogram[n - 1];
    const prevHist = macd.histogram[n - 2];
    if (hist > 0 && prevHist < 0) {
      momentumScore += 2;
      reasons.push('MACD金叉信号（+2分）');
    } else if (hist < 0 && prevHist > 0) {
      momentumScore -= 3;
      reasons.push('MACD死叉信号（-3分）');
    } else if (hist > 0) {
      momentumScore += 1;
      reasons.push('MACD柱状线在零轴上方（+1分）');
    }
  }
  momentumScore = Math.max(0, Math.min(20, momentumScore));

  // 3. 量价评分 (0-15)
  let volumeScore = 7 + volAnalysis.score * 3;
  volumeScore = Math.max(0, Math.min(15, volumeScore));
  reasons.push(`${volAnalysis.description}（+${volumeScore}分）`);

  // 4. 支撑阻力评分 (0-15)
  let srScore = 8;
  if (sr.bandPosition === 'low') { srScore = 15; reasons.push(`价格接近支撑位(${formatPrice(sr.nearestSupport)})，安全边际较高（+15分）`); }
  else if (sr.bandPosition === 'mid-low') { srScore = 12; reasons.push(`价格在支撑位上方，处于相对低位（+12分）`); }
  else if (sr.bandPosition === 'mid') { srScore = 8; reasons.push(`价格处于区间中部，方向待明（+8分）`); }
  else if (sr.bandPosition === 'mid-high') { srScore = 5; reasons.push(`价格接近阻力位，上行空间有限（+5分）`); }
  else if (sr.bandPosition === 'high') { srScore = 2; reasons.push(`价格接近阻力位(${formatPrice(sr.nearestResistance)})，回调风险大（+2分）`); }

  // 5. 波段位置评分 (0-15)
  let positionScore = 8;
  const closes = klines.map((k) => k.close);
  const ma20 = calcSMA(closes, 20);
  if (currentPrice > ma20 * 1.05) { positionScore = 4; reasons.push(`价格远高于MA20，偏离度较大（+4分）`); }
  else if (currentPrice > ma20) { positionScore = 10; reasons.push(`价格在MA20上方，短期趋势向好（+10分）`); }
  else if (currentPrice > ma20 * 0.95) { positionScore = 8; reasons.push(`价格接近MA20，短期方向待明（+8分）`); }
  else { positionScore = 12; reasons.push(`价格在MA20下方，关注是否超跌反弹（+12分）`); }

  // 6. 风险评分 (0-10)
  let riskScore = 5;
  if (trend.level === 'extreme') { riskScore = 3; reasons.push('趋势极强，追高风险大（+3分）'); }
  else if (volAnalysis.trend === 'warning') { riskScore = 2; reasons.push('量价警示信号，风险较高（+2分）'); }
  else if (volAnalysis.trend === 'divergence') { riskScore = 4; reasons.push('量价背离，不确定性增加（+4分）'); }
  else if (trend.level === 'strong' || trend.level === 'forming') { riskScore = 7; reasons.push('趋势健康，风险可控（+7分）'); }
  else { riskScore = 5; reasons.push('盘整阶段，中等风险（+5分）'); }

  // 综合
  const total = trendScore + momentumScore + volumeScore + srScore + positionScore + riskScore;

  // 生成最终建议
  let verdict: BandScore['verdict'];
  if (total >= 80) verdict = 'strong-buy';
  else if (total >= 65) verdict = hasPosition ? 'add' : 'buy';
  else if (total >= 50) verdict = 'hold';
  else if (total >= 35) verdict = hasPosition ? 'reduce' : 'wait';
  else verdict = hasPosition ? 'sell' : 'wait';

  // 置信度 = 总分的标准化
  const confidence = Math.min(95, Math.max(30, total));

  return {
    total: Math.round(total),
    components: {
      trend: trendScore,
      momentum: momentumScore,
      volume: volumeScore,
      supportResistance: srScore,
      bandPosition: positionScore,
      risk: riskScore,
    },
    verdict,
    confidence,
    reasons,
  };
}

/* ═══ 辅助函数 ═══ */
function calcSMA(data: number[], period: number): number {
  if (data.length < period) return 0;
  const sum = data.slice(-period).reduce((a, b) => a + b, 0);
  return sum / period;
}

function calcStdDev(data: number[], period: number): number {
  const ma = calcSMA(data, period);
  const variance = data.slice(-period).reduce((sum, v) => sum + (v - ma) ** 2, 0) / period;
  return Math.sqrt(variance);
}

function calcBollingerUpper(closes: number[], period: number): number {
  const ma = calcSMA(closes, period);
  const std = calcStdDev(closes, period);
  return ma + 2 * std;
}

function calcBollingerLower(closes: number[], period: number): number {
  const ma = calcSMA(closes, period);
  const std = calcStdDev(closes, period);
  return ma - 2 * std;
}

function formatPrice(p: number): string {
  return p >= 1000 ? p.toFixed(0) : p >= 100 ? p.toFixed(1) : p.toFixed(2);
}

/* ═══ 生成完整波段分析报告 ═══ */
export interface BandAnalysisReport {
  supportResistance: SupportResistance;
  volumeAnalysis: VolumeAnalysis;
  trendStrength: TrendStrength;
  bandPhase: BandPosition;
  score: BandScore;
  summary: string;
}

/** 生成完整波段分析报告 */
export function generateBandAnalysis(
  klines: KLine[],
  rsi: (number | null)[],
  macd: { dif: number[]; dea: number[]; histogram: number[] } | undefined,
  hasPosition: boolean,
): BandAnalysisReport {
  const n = klines.length;
  const currentPrice = klines[n - 1].close;

  const sr = calcSupportResistance(klines, currentPrice);
  const volAnalysis = analyzeVolume(klines);
  const trend = calcTrendStrength(klines);
  const bandPhase = detectBandPhase(klines, sr, trend);
  const score = calcBandScore(klines, rsi, macd, trend, volAnalysis, sr, hasPosition);

  // 生成摘要
  const verdictTexts: Record<string, string> = {
    'strong-buy': '强烈建议买入',
    'buy': '建议买入',
    'add': '建议加仓',
    'hold': '建议持有',
    'reduce': '建议减仓',
    'sell': '建议卖出',
    'wait': '建议观望',
  };

  const summary = `${verdictTexts[score.verdict]}（综合评分${score.total}/100，置信度${score.confidence}%）。${bandPhase.description}。${trend.description}。${volAnalysis.description}。`;

  return {
    supportResistance: sr,
    volumeAnalysis: volAnalysis,
    trendStrength: trend,
    bandPhase,
    score,
    summary,
  };
}
