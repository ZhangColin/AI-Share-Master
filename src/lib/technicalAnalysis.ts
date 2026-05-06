/**
 * 技术指标计算引擎
 * 基于真实的价格数据计算 MA / MACD / RSI / KDJ / 布林带
 */

export interface KLine {
  date: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

/* ═══ MA 移动平均线 ═══ */
export function calcMA(data: number[], period: number): (number | null)[] {
  const result: (number | null)[] = []
  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      result.push(null)
      continue
    }
    let sum = 0
    for (let j = 0; j < period; j++) {
      sum += data[i - j]
    }
    result.push(sum / period)
  }
  return result
}

/* ═══ EMA 指数移动平均 ═══ */
function calcEMA(data: number[], period: number): number[] {
  const result: number[] = []
  const multiplier = 2 / (period + 1)
  for (let i = 0; i < data.length; i++) {
    if (i === 0) {
      result.push(data[0])
    } else {
      result.push(data[i] * multiplier + result[i - 1] * (1 - multiplier))
    }
  }
  return result
}

/* ═══ MACD ═══ */
export interface MacdResult {
  dif: number[]
  dea: number[]
  histogram: number[]
}

export function calcMACD(closes: number[], fast = 12, slow = 26, signal = 9): MacdResult {
  const emaFast = calcEMA(closes, fast)
  const emaSlow = calcEMA(closes, slow)
  const dif = emaFast.map((v, i) => v - emaSlow[i])
  const dea = calcEMA(dif, signal)
  const histogram = dif.map((v, i) => v - dea[i])
  return { dif, dea, histogram }
}

/* ═══ RSI 相对强弱指数 ═══ */
export function calcRSI(closes: number[], period = 14): (number | null)[] {
  const result: (number | null)[] = []
  const gains: number[] = []
  const losses: number[] = []

  for (let i = 1; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1]
    gains.push(change > 0 ? change : 0)
    losses.push(change < 0 ? -change : 0)
  }

  for (let i = 0; i < closes.length; i++) {
    if (i < period) {
      result.push(null)
      continue
    }
    let avgGain = 0
    let avgLoss = 0
    for (let j = 0; j < period; j++) {
      avgGain += gains[i - period + j]
      avgLoss += losses[i - period + j]
    }
    avgGain /= period
    avgLoss /= period

    if (avgLoss === 0) {
      result.push(100)
    } else {
      const rs = avgGain / avgLoss
      result.push(100 - 100 / (1 + rs))
    }
  }
  return result
}

/* ═══ KDJ ═══ */
export interface KdjResult {
  k: (number | null)[]
  d: (number | null)[]
  j: (number | null)[]
}

export function calcKDJ(klines: KLine[], n = 9, m1 = 3, m2 = 3): KdjResult {
  const k: (number | null)[] = []
  const d: (number | null)[] = []
  const j: (number | null)[] = []

  let prevK = 50
  let prevD = 50

  for (let i = 0; i < klines.length; i++) {
    if (i < n - 1) {
      k.push(null)
      d.push(null)
      j.push(null)
      continue
    }

    let highest = -Infinity
    let lowest = Infinity
    for (let j = 0; j < n; j++) {
      highest = Math.max(highest, klines[i - j].high)
      lowest = Math.min(lowest, klines[i - j].low)
    }

    const close = klines[i].close
    const rsv = highest === lowest ? 50 : ((close - lowest) / (highest - lowest)) * 100

    const currK = (2 * prevK + rsv) / 3
    const currD = (2 * prevD + currK) / 3
    const currJ = 3 * currK - 2 * currD

    k.push(currK)
    d.push(currD)
    j.push(currJ)

    prevK = currK
    prevD = currD
  }

  return { k, d, j }
}

/* ═══ 布林带 Bollinger Bands ═══ */
export interface BollingerResult {
  upper: (number | null)[]
  middle: (number | null)[]
  lower: (number | null)[]
}

export function calcBollinger(closes: number[], period = 20, multiplier = 2): BollingerResult {
  const upper: (number | null)[] = []
  const middle = calcMA(closes, period)
  const lower: (number | null)[] = []

  for (let i = 0; i < closes.length; i++) {
    if (i < period - 1) {
      upper.push(null)
      lower.push(null)
      continue
    }
    let sum = 0
    for (let j = 0; j < period; j++) {
      const diff = closes[i - j] - (middle[i] as number)
      sum += diff * diff
    }
    const stdDev = Math.sqrt(sum / period)
    upper.push((middle[i] as number) + multiplier * stdDev)
    lower.push((middle[i] as number) - multiplier * stdDev)
  }

  return { upper, middle, lower }
}

/* ═══ 成交量均线 ═══ */
export function calcVolMA(volumes: number[], period = 5): (number | null)[] {
  return calcMA(volumes, period)
}

/* ═══ 综合技术指标分析 ═══ */
export interface TechnicalAnalysis {
  trend: 'up' | 'down' | 'sideways'
  strength: number // 0-100
  signals: string[]
  ma5?: number | null
  ma10?: number | null
  ma20?: number | null
  ma60?: number | null
  macd?: MacdResult
  rsi?: (number | null)[]
  kdj?: KdjResult
  bollinger?: BollingerResult
}

export function analyzeTechnicals(klines: KLine[]): TechnicalAnalysis {
  if (klines.length < 60) {
    return { trend: 'sideways', strength: 50, signals: ['数据不足，无法分析'] }
  }

  const closes = klines.map((k) => k.close)
  const volumes = klines.map((k) => k.volume)

  const ma5 = calcMA(closes, 5)
  const ma10 = calcMA(closes, 10)
  const ma20 = calcMA(closes, 20)
  const ma60 = calcMA(closes, 60)
  const macd = calcMACD(closes)
  const rsi = calcRSI(closes)
  const kdj = calcKDJ(klines)
  const bollinger = calcBollinger(closes)

  const latest = closes.length - 1
  const signals: string[] = []

  /* MA 分析 */
  const ma5v = ma5[latest]
  const ma10v = ma10[latest]
  const ma20v = ma20[latest]
  const ma60v = ma60[latest]

  if (ma5v && ma10v && ma5v > ma10v) signals.push('MA5上穿MA10，短期趋势向好')
  if (ma5v && ma10v && ma5v < ma10v) signals.push('MA5下穿MA10，短期趋势转弱')
  if (ma20v && ma60v && ma20v > ma60v) signals.push('MA20在MA60之上，中期多头排列')
  if (ma20v && ma60v && ma20v < ma60v) signals.push('MA20在MA60之下，中期空头排列')

  /* MACD 分析 */
  const dif = macd.dif[latest]
  const dea = macd.dea[latest]
  const hist = macd.histogram[latest]
  const prevHist = macd.histogram[latest - 1]

  if (dif > dea && prevHist < 0 && hist > 0) signals.push('MACD金叉，买入信号')
  if (dif < dea && prevHist > 0 && hist < 0) signals.push('MACD死叉，卖出信号')
  if (hist > 0) signals.push('MACD柱状线在零轴上方，多头市场')
  if (hist < 0) signals.push('MACD柱状线在零轴下方，空头市场')

  /* RSI 分析 */
  const rsiVal = rsi[latest]
  if (rsiVal !== null) {
    if (rsiVal > 70) signals.push(`RSI=${rsiVal.toFixed(1)}，超买区域，注意回调风险`)
    else if (rsiVal < 30) signals.push(`RSI=${rsiVal.toFixed(1)}，超卖区域，可能出现反弹`)
    else signals.push(`RSI=${rsiVal.toFixed(1)}，处于正常区间`)
  }

  /* KDJ 分析 */
  const kv = kdj.k[latest]
  const dv = kdj.d[latest]
  const jv = kdj.j[latest]
  if (kv !== null && dv !== null) {
    if (kv > 80 && dv > 80) signals.push('KDJ高位，短期可能调整')
    else if (kv < 20 && dv < 20) signals.push('KDJ低位，短期可能反弹')
    if (kv > dv) signals.push('K线在D线上方，动能偏强')
    else signals.push('K线在D线下方，动能偏弱')
  }

  /* 布林带 分析 */
  const upper = bollinger.upper[latest]
  const middle = bollinger.middle[latest]
  const lower = bollinger.lower[latest]
  const currentPrice = closes[latest]

  if (upper && lower) {
    const bandwidth = (upper - lower) / (middle || 1)
    if (currentPrice > upper) signals.push('价格突破布林带上轨，强势但注意回落')
    else if (currentPrice < lower) signals.push('价格跌破布林带下轨，超卖可能反弹')
    else if (bandwidth < 0.05) signals.push('布林带收口，可能即将选择方向')
    else signals.push('价格在布林带中轨运行，趋势稳定')
  }

  /* 趋势判断 */
  let trend: 'up' | 'down' | 'sideways' = 'sideways'
  let strength = 50

  if (ma20v && ma60v) {
    const maDiff = ((ma20v - ma60v) / ma60v) * 100
    if (maDiff > 2) { trend = 'up'; strength = Math.min(50 + maDiff * 5, 95) }
    else if (maDiff < -2) { trend = 'down'; strength = Math.min(50 - maDiff * 5, 95) }
    else { trend = 'sideways'; strength = 50 + Math.abs(maDiff) * 10 }
  }

  return {
    trend,
    strength: Math.round(strength),
    signals,
    ma5: ma5[latest],
    ma10: ma10[latest],
    ma20: ma20[latest],
    ma60: ma60[latest],
    macd,
    rsi,
    kdj,
    bollinger,
  }
}

import type { BandAnalysisReport } from './bandAnalysis'

/* ═══ 基于技术指标+波段分析生成AI建议 ═══ */
export function generateAdvice(
  analysis: TechnicalAnalysis,
  hasPosition: boolean,
  settings: { riskLevel: string; minConfidence: number },
  bandAnalysis?: BandAnalysisReport | null
): {
  verdict: 'buy' | 'sell' | 'hold' | 'add_position' | 'wait'
  confidence: number
  reasons: string[]
  targetPrice: { low: number; base: number; high: number }
  riskLevel: 'low' | 'medium' | 'high'
} {
  const reasons: string[] = [...analysis.signals.slice(0, 3)]

  // 融合波段分析理由
  if (bandAnalysis) {
    reasons.push(`【波段分析】${bandAnalysis.summary}`)
    if (bandAnalysis.volumeAnalysis.score !== 0) {
      reasons.push(`【量价】${bandAnalysis.volumeAnalysis.description}`)
    }
    if (bandAnalysis.supportResistance.supports.length > 0) {
      const s = bandAnalysis.supportResistance
      reasons.push(`【支撑阻力】支撑位${s.supports[0]?.toFixed(2) || '--'} / 阻力位${s.resistances[0]?.toFixed(2) || '--'}，当前处于${s.bandPosition === 'low' ? '相对低位' : s.bandPosition === 'high' ? '相对高位' : '中位'}`)
    }
  }
  let score = 0
  let buyPoints = 0
  let sellPoints = 0

  const latest = analysis.macd?.dif.length || 0
  if (latest === 0) {
    return {
      verdict: 'wait',
      confidence: 0,
      reasons: ['数据不足，无法生成建议'],
      targetPrice: { low: 0, base: 0, high: 0 },
      riskLevel: 'medium',
    }
  }

  /* MACD 评分 */
  const dif = analysis.macd?.dif[latest - 1] || 0
  const dea = analysis.macd?.dea[latest - 1] || 0
  const hist = analysis.macd?.histogram[latest - 1] || 0
  if (dif > dea && hist > 0) buyPoints += 2
  if (dif < dea && hist < 0) sellPoints += 2

  /* RSI 评分 */
  const rsiVal = analysis.rsi?.[latest - 1]
  if (rsiVal !== null && rsiVal !== undefined) {
    if (rsiVal < 30) buyPoints += 2
    if (rsiVal > 70) sellPoints += 2
    if (rsiVal >= 30 && rsiVal <= 70) score += 1
  }

  /* KDJ 评分 */
  const kv = analysis.kdj?.k[latest - 1]
  if (kv !== null && kv !== undefined) {
    if (kv < 20) buyPoints += 1
    if (kv > 80) sellPoints += 1
  }

  /* MA 评分 */
  const ma5v = analysis.ma5
  const ma20v = analysis.ma20
  if (ma5v && ma20v) {
    if (ma5v > ma20v) buyPoints += 1
    if (ma5v < ma20v) sellPoints += 1
  }

  /* 趋势评分 */
  if (analysis.trend === 'up') buyPoints += 1
  if (analysis.trend === 'down') sellPoints += 1

  let verdict: 'buy' | 'sell' | 'hold' | 'add_position' | 'wait'
  let confidence = 0

  if (hasPosition) {
    /* 已有持仓 */
    if (sellPoints >= 3) {
      verdict = 'sell'
      confidence = Math.min(50 + sellPoints * 10, 90)
    } else if (buyPoints >= 3 && analysis.trend === 'up') {
      verdict = 'add_position'
      confidence = Math.min(50 + buyPoints * 8, 85)
    } else {
      verdict = 'hold'
      confidence = Math.min(60 + Math.abs(buyPoints - sellPoints) * 5, 80)
    }
  } else {
    /* 未持仓 */
    if (buyPoints >= 3 && analysis.trend !== 'down') {
      verdict = 'buy'
      confidence = Math.min(50 + buyPoints * 10, 90)
    } else if (sellPoints >= 3) {
      verdict = 'wait'
      confidence = Math.min(50 + sellPoints * 8, 80)
    } else {
      verdict = 'wait'
      confidence = 50
    }
  }

  /* 风险偏好调整 */
  if (settings.riskLevel === 'conservative') {
    confidence = Math.max(confidence - 15, 30)
    if (verdict === 'buy' || verdict === 'add_position') {
      if (confidence < settings.minConfidence) verdict = 'wait'
    }
  } else if (settings.riskLevel === 'aggressive') {
    confidence = Math.min(confidence + 5, 95)
  }

  /* 目标价估算 */
  const currentPrice = analysis.ma5 || 0
  const volatility = analysis.bollinger?.upper[latest - 1] && analysis.bollinger?.lower[latest - 1]
    ? ((analysis.bollinger.upper[latest - 1] as number) - (analysis.bollinger.lower[latest - 1] as number)) / currentPrice
    : 0.05

  const targetPrice = {
    low: currentPrice * (1 - volatility * 0.5),
    base: currentPrice * (1 + (verdict === 'buy' ? 0.05 : verdict === 'sell' ? -0.05 : 0)),
    high: currentPrice * (1 + volatility),
  }

  /* 风险等级 */
  let riskLevel: 'low' | 'medium' | 'high' = 'medium'
  if (analysis.rsi?.[latest - 1] !== null && analysis.rsi?.[latest - 1] !== undefined) {
    const r = analysis.rsi[latest - 1] as number
    if (r > 75 || r < 25) riskLevel = 'high'
    else if (r > 60 || r < 40) riskLevel = 'medium'
    else riskLevel = 'low'
  }

  return {
    verdict,
    confidence,
    reasons,
    targetPrice,
    riskLevel,
  }
}
