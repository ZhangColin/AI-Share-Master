import { useState, useEffect, useRef } from 'react';
import { fetchRealtimeQuotes, type RealtimeQuote } from '@/services/stockApi';

/**
 * Hook: 定时获取股票实时行情
 * @param symbols 股票代码列表 (如 ['600519.SH', '000001.SZ'])
 * @param intervalMs 刷新间隔，默认30秒
 */
export function useRealtimeQuotes(symbols: string[], intervalMs = 30000) {
  const [quotes, setQuotes] = useState<Record<string, RealtimeQuote>>({});
  const [isLoading, setIsLoading] = useState(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (symbols.length === 0) {
      setIsLoading(false);
      return;
    }

    let mounted = true;
    setIsLoading(true);

    const fetchData = async () => {
      const data = await fetchRealtimeQuotes(symbols);
      if (mounted) {
        if (Object.keys(data).length > 0) {
          setQuotes(data);
        }
        setIsLoading(false);
      }
    };

    fetchData();
    timerRef.current = setInterval(fetchData, intervalMs);

    return () => {
      mounted = false;
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [symbols.join(','), intervalMs]);

  return { quotes, isLoading };
}

/**
 * Hook: 获取指数实时行情
 */
export function useIndexQuotes(intervalMs = 30000) {
  const indexSymbols = ['000001.SH', '399001.SZ', '399006.SZ', '000688.SH'];
  return useRealtimeQuotes(indexSymbols, intervalMs);
}
