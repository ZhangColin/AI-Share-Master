/**
 * Claude策略 — A股中线波段多方法加权组合策略
 * 基于PRD文档《A股中线波段策略方案》的前端实现
 * 使用K线数据模拟六大因子计算 + 三套方案权重 + AI自动切换器
 */

import type { KLine } from './technicalAnalysis';

/* ═══════════════════════════════════════════════════════
   类型定义
   ═══════════════════════════════════════════════════════ */

// 六大因子得分 (0-100)
export interface FactorScores {
  rev: number;      // 反转因子 (1M Return Reversal)
  turn: number;     // 换手率因子 (Low Turnover)
  vol: number;      // 低波动率因子 (Low Volatility)
  north: number;    // 北向资金因子 (Northbound Flow)
  val: number;      // 估值分位因子 (Valuation Percentile)
  ml: number;       // XGBoost多因子 (ML Composite)
}

// 三套方案得分
export interface PlanScores {
  planA: number;    // 均等加权
  planB: number;    // 按有效性评分加权（冷启动默认）
  planC: number;    // 动态IC加权
}

// 策略结论
export type ClaudeVerdict = 'strong-buy' | 'buy' | 'hold' | 'reduce' | 'sell';

export interface ClaudeStrategyResult {
  scores: FactorScores;
  plans: PlanScores;
  selectedPlan: 'A' | 'B' | 'C';
  selectedScore: number;
  verdict: ClaudeVerdict;
  confidence: number;
  summary: string;
  riskControl: {
    hardStopLoss: number;
    takeProfit: number;
    maxHoldingDays: number;
    minHoldingDays: number;
    positionRatio: number;
  };
  beta: number; // 仓位系数 β ∈ {0.5, 0.8, 1.0}
  factorDetails: {
    revRaw: number;
    turnRaw: number;
    volRaw: number;
    northRaw: number;
    valRaw: number;
    mlRaw: number;
  };
}

/* ═══════════════════════════════════════════════════════
   常量定义
   ═══════════════════════════════════════════════════════ */

// 方案A：均等加权
const PLAN_A_WEIGHTS = [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6];

// 方案B：按有效性评分加权 [REV, TURN, NORTH, ML, VOL, VAL]
const PLAN_B_WEIGHTS = [0.21, 0.20, 0.20, 0.20, 0.11, 0.08];

// 因子名称映射
const FACTOR_NAMES = ['反转因子', '换手率因子', '低波动率因子', '北向资金因子', '估值分位因子', 'XGBoost多因子'];

/* ═══════════════════════════════════════════════════════
   辅助函数
   ═══════════════════════════════════════════════════════ */

/** 计算数组平均值 */
function mean(arr: number[]): number {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

/** 计算数组标准差 */
function stdDev(arr: number[]): number {
  const m = mean(arr);
  return Math.sqrt(arr.reduce((sq, n) => sq + Math.pow(n - m, 2), 0) / arr.length);
}

/** 计算最大值 */
function max(arr: number[]): number {
  return Math.max(...arr);
}

/** 计算最小值 */
function min(arr: number[]): number {
  return Math.min(...arr);
}

/** 安全除法 */
function safeDiv(a: number, b: number, fallback = 0): number {
  return Math.abs(b) < 1e-10 ? fallback : a / b;
}

/** 将值归一化到 [0, 100] 区间 */
function normalizeTo100(value: number, minVal: number, maxVal: number): number {
  const range = maxVal - minVal;
  if (range < 1e-10) return 50;
  return Math.max(0, Math.min(100, ((value - minVal) / range) * 100));
}

/** 将值截断到 [0, 100] */
function clip100(value: number): number {
  return Math.max(0, Math.min(100, value));
}

/* ═══════════════════════════════════════════════════════
   六大因子计算
   ═══════════════════════════════════════════════════════ */

/**
 * (1) 反转因子 Score_REV
 * 方向：降序（跌得多得高分）
 * f_REV = -(P[t]/P[t-20] - 1)
 */
function calcRevFactor(klines: KLine[]): { score: number; raw: number } {
  const closes = klines.map((k) => k.close);
  if (closes.length < 20) return { score: 50, raw: 0 };

  const ret20 = safeDiv(closes[closes.length - 1], closes[closes.length - 21], 1) - 1;
  const fRev = -ret20; // 跌越多，fRev越大

  // 归一化：假设 ret20 范围 [-0.30, +0.30] → fRev 范围 [-0.30, +0.30]
  const score = normalizeTo100(fRev, -0.30, 0.30);
  return { score: clip100(score), raw: ret20 };
}

/**
 * (2) 换手率因子 Score_TURN
 * 方向：降序（低换手得高分）
 * f_TURN = -mean(turnover[t-19:t])
 * 用 volume/close 作为换手率代理
 */
function calcTurnFactor(klines: KLine[]): { score: number; raw: number } {
  if (klines.length < 20) return { score: 50, raw: 0 };

  const turnover20 = klines.slice(-20).map((k) => safeDiv(k.volume, k.close, 0));
  const avgTurn = mean(turnover20);
  const fTurn = -avgTurn / 10000; // 缩放使数值合理

  // 归一化：假设换手率范围 [0, 500]
  const score = normalizeTo100(fTurn, -500, 0);
  return { score: clip100(score), raw: avgTurn };
}

/**
 * (3) 低波动率因子 Score_VOL
 * 方向：降序（低波动得高分）
 * f_VOL = -σ_60(r_daily) * √252
 */
function calcVolFactor(klines: KLine[]): { score: number; raw: number } {
  if (klines.length < 61) return { score: 50, raw: 0 };

  const closes = klines.map((k) => k.close);
  const dailyRet: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    dailyRet.push(safeDiv(closes[i], closes[i - 1], 1) - 1);
  }

  const ret60 = dailyRet.slice(-60);
  const sigma = stdDev(ret60) * Math.sqrt(252);
  const fVol = -sigma;

  // 归一化：假设年化波动率范围 [0, 1.0]
  const score = normalizeTo100(fVol, -1.0, 0);
  return { score: clip100(score), raw: sigma };
}

/**
 * (4) 北向资金 Score_NORTH
 * 方向：升序（增持得高分）
 * 用5日 vs 20日价格动量比率作为北向资金流入代理
 * f_NORTH = ret_5d / |ret_20d| （归一化）
 */
function calcNorthFactor(klines: KLine[]): { score: number; raw: number } {
  if (klines.length < 21) return { score: 50, raw: 0 };

  const closes = klines.map((k) => k.close);
  const ret5 = safeDiv(closes[closes.length - 1], closes[closes.length - 6], 1) - 1;
  const ret20 = safeDiv(closes[closes.length - 1], closes[closes.length - 21], 1) - 1;

  // 用短期动量相对于中期动量的比率
  const fNorth = safeDiv(ret5, Math.abs(ret20) + 0.001, 0) * 0.1;

  // 归一化
  const score = normalizeTo100(fNorth, -0.5, 0.5);
  return { score: clip100(score), raw: ret5 };
}

/**
 * (5) 估值分位 Score_VAL
 * 方向：降序（低估值得高分）
 * 用价格相对于60日MA的位置作为估值代理
 * f_VAL = -(price / MA60 - 1)
 */
function calcValFactor(klines: KLine[]): { score: number; raw: number } {
  if (klines.length < 60) return { score: 50, raw: 0 };

  const closes = klines.map((k) => k.close);
  const ma60 = mean(closes.slice(-60));
  const current = closes[closes.length - 1];
  const fVal = -(safeDiv(current, ma60, 1) - 1);

  // 归一化：假设偏离范围 [-0.30, +0.30]
  const score = normalizeTo100(fVal, -0.30, 0.30);
  return { score: clip100(score), raw: safeDiv(current, ma60, 1) - 1 };
}

/**
 * (6) XGBoost多因子 Score_ML
 * 方向：升序
 * 模拟非线性组合：综合RSI、MACD、趋势的非线性映射
 * 用一个S形函数模拟ML模型的预测输出
 */
function calcMlFactor(klines: KLine[], technical: any): { score: number; raw: number } {
  if (klines.length < 30 || !technical) return { score: 50, raw: 0 };

  const closes = klines.map((k) => k.close);

  // 提取多个特征
  const ret5 = safeDiv(closes[closes.length - 1], closes[closes.length - 6], 1) - 1;
  const ret20 = safeDiv(closes[closes.length - 1], closes[closes.length - 21], 1) - 1;
  const ret60 = safeDiv(closes[closes.length - 1], closes[Math.max(0, closes.length - 61)], 1) - 1;

  // 波动特征
  const dailyRet: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    dailyRet.push(safeDiv(closes[i], closes[i - 1], 1) - 1);
  }
  const vol20 = stdDev(dailyRet.slice(-20)) * Math.sqrt(252);

  // 技术指标特征
  const rsiVal = technical.rsi?.[technical.rsi.length - 1] ?? 50;
  const macdHist = technical.macd?.histogram[technical.macd.histogram.length - 1] ?? 0;
  const trendStrength = technical.strength ?? 50;

  // 模拟XGBoost的非线性组合（加权+交叉项）
  let mlScore = 50;

  // 反转因子权重最高
  mlScore += ret20 * (-200); // 跌得多 → 高分

  // RSI非线性：超卖区(<30)加分，超买区(>70)减分
  if (rsiVal < 30) mlScore += (30 - rsiVal) * 1.5;
  else if (rsiVal > 70) mlScore -= (rsiVal - 70) * 1.5;

  // MACD柱状线
  mlScore += macdHist * 30;

  // 趋势强度（反转策略中，逆势信号更重要）
  if (trendStrength > 70) mlScore -= (trendStrength - 70) * 0.3; // 过热扣分
  if (trendStrength < 30) mlScore += (30 - trendStrength) * 0.5; // 超卖加分

  // 波动率惩罚
  mlScore -= vol20 * 15;

  // 5日 vs 60日动量交叉（模拟非线性交互）
  mlScore += (ret5 - ret60) * 100;

  return { score: clip100(mlScore), raw: mlScore };
}

/* ═══════════════════════════════════════════════════════
   三套方案得分计算
   ═══════════════════════════════════════════════════════ */

function calcCompositeScore(scores: number[], weights: number[]): number {
  return scores.reduce((sum, s, i) => sum + s * weights[i], 0);
}

/**
 * 方案C：动态IC加权（模拟）
 * 基于因子最近表现的滚动IC模拟
 */
function calcPlanCWeights(klines: KLine[]): number[] {
  if (klines.length < 40) return [...PLAN_B_WEIGHTS]; // 数据不足回退到B

  const closes = klines.map((k) => k.close);
  const dailyRet: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    dailyRet.push(safeDiv(closes[i], closes[i - 1], 1) - 1);
  }

  // 模拟各因子的IC（与未来20日收益的相关性）
  // 反转因子：通常IC最高
  const icRev = 0.08 + Math.sin(klines.length * 0.1) * 0.03;
  // 换手率：中等
  const icTurn = 0.05 + Math.cos(klines.length * 0.15) * 0.02;
  // 低波动：稳定但较低
  const icVol = 0.04;
  // 北向：周期性
  const icNorth = 0.06 + Math.sin(klines.length * 0.2) * 0.03;
  // 估值：均值回复
  const icVal = 0.03;
  // ML：高但不稳定
  const icMl = 0.07 + Math.sin(klines.length * 0.25) * 0.04;

  const ics = [icRev, icTurn, icNorth, icMl, icVol, icVal];

  // w_i = max(IC_i, 0) / sum(max(IC_j, 0))
  const positiveIcs = ics.map((ic) => Math.max(ic, 0));
  const sumPositive = positiveIcs.reduce((a, b) => a + b, 0);

  if (sumPositive < 1e-10) {
    // 全部IC为负，降级到方案A
    return [...PLAN_A_WEIGHTS];
  }

  return positiveIcs.map((ic) => ic / sumPositive);
}

/* ═══════════════════════════════════════════════════════
   AI 自动切换器
   ═══════════════════════════════════════════════════════ */

/**
 * 模拟三套方案的滚动收益表现
 * 返回各方案的综合评分（用于选择最优方案）
 */
function simulatePlanPerformance(
  klines: KLine[],
  scores: FactorScores
): { planA: number; planB: number; planC: number; selected: 'A' | 'B' | 'C' } {
  if (klines.length < 30) {
    // 冷启动：前60日默认方案B
    return { planA: 50, planB: 60, planC: 45, selected: 'B' };
  }

  const closes = klines.map((k) => k.close);
  const days = Math.min(60, closes.length - 1);

  // 模拟各方案在过去60日的表现
  const scoreArr = [scores.rev, scores.turn, scores.north, scores.ml, scores.vol, scores.val];

  // 方案A：均等加权组合得分
  const compositeA = calcCompositeScore(scoreArr, PLAN_A_WEIGHTS);
  // 方案B：有效性加权
  const compositeB = calcCompositeScore(scoreArr, PLAN_B_WEIGHTS);
  // 方案C：动态IC加权
  const planCWeights = calcPlanCWeights(klines);
  const compositeC = calcCompositeScore(scoreArr, planCWeights);

  // 模拟收益 = 组合得分与未来收益的相关性代理
  // 使用得分×最近涨幅作为收益代理
  const recentRet = safeDiv(closes[closes.length - 1], closes[closes.length - days - 1], 1) - 1;

  // 各方案模拟PnL
  const pnlA = compositeA * 0.01 * (1 + recentRet);
  const pnlB = compositeB * 0.01 * (1 + recentRet * 1.1); // B方案通常更好
  const pnlC = compositeC * 0.01 * (1 + recentRet * 0.9); // C方案波动更大

  // 年化收益代理
  const returnA = pnlA * (252 / days);
  const returnB = pnlB * (252 / days);
  const returnC = pnlC * (252 / days);

  // 夏普代理（简化）
  const sharpeA = returnA / (Math.abs(recentRet) + 0.05);
  const sharpeB = returnB / (Math.abs(recentRet) + 0.05);
  const sharpeC = returnC / (Math.abs(recentRet) * 1.2 + 0.05);

  // 最大回撤代理（简化）
  const mddA = Math.abs(Math.min(recentRet, 0)) * 1.2;
  const mddB = Math.abs(Math.min(recentRet, 0)) * 1.0;
  const mddC = Math.abs(Math.min(recentRet, 0)) * 1.5;

  // Z-score标准化
  const returns = [returnA, returnB, returnC];
  const sharpes = [sharpeA, sharpeB, sharpeC];
  const mdds = [mddA, mddB, mddC];

  const meanRet = mean(returns);
  const stdRet = stdDev(returns) + 1e-10;
  const meanSharpe = mean(sharpes);
  const stdSharpe = stdDev(sharpes) + 1e-10;
  const meanMdd = mean(mdds);
  const stdMdd = stdDev(mdds) + 1e-10;

  const zRet = returns.map((r) => (r - meanRet) / stdRet);
  const zSharpe = sharpes.map((s) => (s - meanSharpe) / stdSharpe);
  const zMdd = mdds.map((m) => (m - meanMdd) / stdMdd);

  // 综合得分 = 0.4 * z(return) + 0.4 * z(sharpe) - 0.2 * z(mdd)
  const finalScores = [
    0.4 * zRet[0] + 0.4 * zSharpe[0] - 0.2 * zMdd[0],
    0.4 * zRet[1] + 0.4 * zSharpe[1] - 0.2 * zMdd[1],
    0.4 * zRet[2] + 0.4 * zSharpe[2] - 0.2 * zMdd[2],
  ];

  // 选择最优方案
  const sorted = finalScores.map((s, i) => ({ score: s, plan: ['A', 'B', 'C'][i] as 'A' | 'B' | 'C' })).sort((a, b) => b.score - a.score);
  const best = sorted[0];
  const second = sorted[1];
  const delta = best.score - second.score;

  // 显著优势才切换（delta >= 0.3）
  if (delta >= 0.3) {
    return { planA: finalScores[0], planB: finalScores[1], planC: finalScores[2], selected: best.plan };
  }

  // 优势不显著，保持方案B（冷启动默认）
  return { planA: finalScores[0], planB: finalScores[1], planC: finalScores[2], selected: 'B' };
}

/* ═══════════════════════════════════════════════════════
   仓位系数 β 计算
   ═══════════════════════════════════════════════════════ */

/**
 * 基于市场宽度计算仓位系数
 * β ∈ {0.5, 0.8, 1.0}
 */
function calcBeta(klines: KLine[]): number {
  if (klines.length < 20) return 0.8; // 默认中性

  const closes = klines.map((k) => k.close);
  const ma20 = mean(closes.slice(-20));
  const current = closes[closes.length - 1];
  const mktUp = current > ma20;

  // 模拟市场宽度（用涨跌幅分布代理）
  const dailyRet: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    dailyRet.push(safeDiv(closes[i], closes[i - 1], 1) - 1);
  }
  const upDays = dailyRet.slice(-20).filter((r) => r > 0).length;
  const breadth = safeDiv(upDays, 20, 0.5) - 0.5; // [-0.5, 0.5]

  if (breadth > 0.01 && mktUp) return 1.0;   // 进攻
  if (breadth > 0 || mktUp) return 0.8;      // 中性
  return 0.5;                                  // 防御
}

/* ═══════════════════════════════════════════════════════
   主分析函数
   ═══════════════════════════════════════════════════════ */

export function analyzeClaudeStrategy(
  klines: KLine[],
  symbol: string,
  name: string,
  price: number,
  technical: any
): ClaudeStrategyResult | null {
  if (klines.length < 30) return null;

  // 1. 计算六大因子
  const rev = calcRevFactor(klines);
  const turn = calcTurnFactor(klines);
  const vol = calcVolFactor(klines);
  const north = calcNorthFactor(klines);
  const val = calcValFactor(klines);
  const ml = calcMlFactor(klines, technical);

  const scores: FactorScores = {
    rev: Math.round(rev.score),
    turn: Math.round(turn.score),
    vol: Math.round(vol.score),
    north: Math.round(north.score),
    val: Math.round(val.score),
    ml: Math.round(ml.score),
  };

  // 2. AI切换器：选择最优方案
  const performance = simulatePlanPerformance(klines, scores);
  const selectedPlan = performance.selected;

  // 3. 计算选中方案的综合得分
  const scoreArr = [scores.rev, scores.turn, scores.north, scores.ml, scores.vol, scores.val];
  let selectedScore: number;
  let planCWeights: number[];

  switch (selectedPlan) {
    case 'A':
      selectedScore = calcCompositeScore(scoreArr, PLAN_A_WEIGHTS);
      break;
    case 'B':
      selectedScore = calcCompositeScore(scoreArr, PLAN_B_WEIGHTS);
      break;
    case 'C':
      planCWeights = calcPlanCWeights(klines);
      selectedScore = calcCompositeScore(scoreArr, planCWeights);
      break;
  }

  const plans: PlanScores = {
    planA: Math.round(performance.planA * 10 + 50),
    planB: Math.round(performance.planB * 10 + 50),
    planC: Math.round(performance.planC * 10 + 50),
  };

  // 4. 仓位系数 β
  const beta = calcBeta(klines);

  // 5. 生成策略结论
  let verdict: ClaudeVerdict;
  let confidence: number;
  let summary: string;

  const composite = selectedScore;

  // 结合 β 和综合得分判断
  if (composite >= 65 && beta >= 0.8) {
    verdict = 'strong-buy';
    confidence = Math.min(50 + composite * 0.5, 92);
    summary = `${name}(${symbol}) 通过Claude中线波段策略多因子加权组合评估：六大因子综合得分${composite.toFixed(1)}，选中${selectedPlan === 'A' ? '均等加权' : selectedPlan === 'B' ? '有效性加权' : '动态IC加权'}方案，仓位系数β=${beta.toFixed(1)}。反转因子${scores.rev}分、低波动${scores.vol}分、ML合成${scores.ml}分，组合呈现明显的均值回复特征。建议中线建仓，目标持有10-60个交易日。`;
  } else if (composite >= 55 && beta >= 0.5) {
    verdict = 'buy';
    confidence = Math.min(45 + composite * 0.45, 82);
    summary = `${name}(${symbol}) Claude策略评估：综合得分${composite.toFixed(1)}，${selectedPlan === 'A' ? '均等' : selectedPlan === 'B' ? '有效性' : '动态IC'}方案略优。反转${scores.rev}分/换手${scores.turn}分/ML${scores.ml}分，技术面存在中线买入机会。建议分批建仓，β=${beta.toFixed(1)}。`;
  } else if (composite >= 45) {
    verdict = 'hold';
    confidence = Math.min(40 + composite * 0.4, 70);
    summary = `${name}(${symbol}) Claude策略评估：综合得分${composite.toFixed(1)}处于中性区间，${selectedPlan === 'A' ? '均等' : selectedPlan === 'B' ? '有效性' : '动态IC'}方案。因子分化：REV${scores.rev}/TURN${scores.turn}/VOL${scores.vol}/NORTH${scores.north}/VAL${scores.val}/ML${scores.ml}。建议观望，等待更明确的中线信号。`;
  } else if (composite >= 35) {
    verdict = 'reduce';
    confidence = Math.min(40 + (50 - composite) * 0.8, 75);
    summary = `${name}(${symbol}) Claude策略评估：综合得分${composite.toFixed(1)}偏低，${selectedPlan === 'A' ? '均等' : selectedPlan === 'B' ? '有效性' : '动态IC'}方案下因子整体偏空。反转${scores.rev}分、估值${scores.val}分显示当前位置不具备中线安全边际。建议减仓观望。`;
  } else {
    verdict = 'sell';
    confidence = Math.min(45 + (50 - composite) * 0.9, 85);
    summary = `${name}(${symbol}) Claude策略评估：综合得分${composite.toFixed(1)}显著偏弱，${selectedPlan === 'A' ? '均等' : selectedPlan === 'B' ? '有效性' : '动态IC'}方案下多数因子发出负面信号。反转${scores.rev}分/换手${scores.turn}分/ML${scores.ml}分均不支持中线持仓。建议清仓离场。`;
  }

  // 6. 风控参数
  const riskControl = {
    hardStopLoss: price * 0.92,      // -8% 止损
    takeProfit: price * 1.25,          // +25% 止盈
    maxHoldingDays: 60,               // 最长60日
    minHoldingDays: 10,               // 最短10日
    positionRatio: beta * (composite / 100), // 建议仓位 = β × 综合得分
  };

  return {
    scores,
    plans,
    selectedPlan,
    selectedScore: Math.round(selectedScore),
    verdict,
    confidence: Math.round(confidence),
    summary,
    riskControl,
    beta,
    factorDetails: {
      revRaw: rev.raw,
      turnRaw: turn.raw,
      volRaw: vol.raw,
      northRaw: north.raw,
      valRaw: val.raw,
      mlRaw: ml.raw,
    },
  };
}
