import { useState, useEffect, useCallback } from 'react'
import { fetchRealtimeQuotes, fetchKlines, type RealtimeQuote } from '@/services/stockApi'
import { analyzeTechnicals, generateAdvice, type TechnicalAnalysis } from '@/lib/technicalAnalysis'
import { generateBandAnalysis, type BandAnalysisReport } from '@/lib/bandAnalysis'
import { analyzeGeminiStrategy, type GeminiStrategyReport } from '@/lib/geminiStrategy'
import { analyzeClaudeStrategy, type ClaudeStrategyResult } from '@/lib/claudeStrategy'
import type { KLine } from '@/lib/technicalAnalysis'

export interface StockAnalysis {
  quote: RealtimeQuote | null
  klines: KLine[]
  technical: TechnicalAnalysis | null
  bandAnalysis: BandAnalysisReport | null
  advice: ReturnType<typeof generateAdvice> | null
  gemini: GeminiStrategyReport | null
  claude: ClaudeStrategyResult | null
  isLoading: boolean
}

/**
 * Hook: 获取股票的完整分析（实时行情 + 历史K线 + 技术指标 + AI建议）
 */
export function useStockAnalysis(symbol: string, hasPosition: boolean, riskLevel: string, minConfidence: number) {
  const [analysis, setAnalysis] = useState<StockAnalysis>({
    quote: null,
    klines: [],
    technical: null,
    bandAnalysis: null,
    advice: null,
    gemini: null,
    claude: null,
    isLoading: true,
  })

  const doAnalyze = useCallback(async () => {
    setAnalysis((prev) => ({ ...prev, isLoading: true }))

    try {
      // 1. 获取实时行情
      const quotes = await fetchRealtimeQuotes([symbol])
      const quote = quotes[symbol] || null

      // 2. 获取历史K线
      let klines = await fetchKlines(symbol, 60)
      if (klines.length < 60 && quote) {
        klines = generateMockKlines(quote.price, 60)
      }

      // 3. 计算技术指标
      const technical = analyzeTechnicals(klines)

      // 4. 波段分析（融合量价+支撑阻力+趋势强度+波段位置）
      const bandAnalysis = technical
        ? generateBandAnalysis(klines, technical.rsi || [], technical.macd, hasPosition)
        : null

      // 5. 生成AI建议（结合技术指标+波段分析）
      const advice = technical
        ? generateAdvice(technical, hasPosition, { riskLevel, minConfidence }, bandAnalysis)
        : null

      // 6. Gemini策略分析（四维打分+仓位风控+智能执行）
      const gemini = klines.length >= 30
        ? analyzeGeminiStrategy(klines, symbol, quote?.name || '', quote?.price || 0)
        : null

      // 7. Claude策略分析（A股中线波段多方法加权组合策略）
      const claude = klines.length >= 30
        ? analyzeClaudeStrategy(klines, symbol, quote?.name || '', quote?.price || 0, technical)
        : null

      setAnalysis({ quote, klines, technical, bandAnalysis, advice, gemini, claude, isLoading: false })
    } catch {
      setAnalysis((prev) => ({ ...prev, isLoading: false }))
    }
  }, [symbol, hasPosition, riskLevel, minConfidence])

  useEffect(() => {
    doAnalyze()
    const timer = setInterval(doAnalyze, 30000)
    return () => clearInterval(timer)
  }, [doAnalyze])

  return { ...analysis, refresh: doAnalyze }
}

function generateMockKlines(basePrice: number, days = 60): KLine[] {
  const klines: KLine[] = []
  let price = basePrice
  const now = new Date()

  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now)
    date.setDate(date.getDate() - i)
    const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '')

    const change = (Math.random() - 0.5) * price * 0.03
    const open = price
    const close = price + change
    const high = Math.max(open, close) + Math.random() * price * 0.01
    const low = Math.min(open, close) - Math.random() * price * 0.01
    const volume = Math.floor(Math.random() * 1000000 + 500000)

    klines.push({
      date: dateStr,
      open: Math.round(open * 100) / 100,
      close: Math.round(close * 100) / 100,
      low: Math.round(low * 100) / 100,
      high: Math.round(high * 100) / 100,
      volume,
    })

    price = close
  }

  return klines
}
