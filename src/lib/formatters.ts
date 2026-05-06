export function formatPrice(value: number): string {
  return `¥${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatPriceNoSymbol(value: number): string {
  return value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatChange(value: number): string {
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatPercent(value: number): string {
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString('zh-CN');
}

export function formatVolume(value: number): string {
  if (value >= 1e8) {
    return `${(value / 1e8).toFixed(2)}亿`;
  }
  if (value >= 1e4) {
    return `${(value / 1e4).toFixed(2)}万`;
  }
  return value.toLocaleString('zh-CN');
}

export function formatMarketCap(value: number): string {
  if (value >= 1e12) {
    return `${(value / 1e12).toFixed(2)}万亿`;
  }
  if (value >= 1e8) {
    return `${(value / 1e8).toFixed(2)}亿`;
  }
  return value.toLocaleString('zh-CN');
}

export function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return '刚刚';
  if (diffMins < 60) return `${diffMins} 分钟前`;
  if (diffHours < 24) return `${diffHours} 小时前`;
  if (diffDays < 7) return `${diffDays} 天前`;
  return formatDate(dateStr);
}

export function getSignalColor(type: string): string {
  switch (type) {
    case 'buy':
    case 'opportunity':
      return 'text-profit bg-profit/15';
    case 'sell':
      return 'text-loss bg-loss/15';
    case 'hold':
      return 'text-hold bg-hold/15';
    case 'add':
      return 'text-ai bg-ai/15';
    default:
      return 'text-text-muted bg-text-muted/15';
  }
}

export function getSignalBorderColor(type: string): string {
  switch (type) {
    case 'buy':
    case 'opportunity':
      return 'border-profit/30';
    case 'sell':
      return 'border-loss/30';
    case 'hold':
      return 'border-hold/30';
    case 'add':
      return 'border-ai/30';
    default:
      return 'border-text-muted/30';
  }
}

export function getSignalLabel(type: string): string {
  switch (type) {
    case 'buy': return '买入';
    case 'sell': return '卖出';
    case 'hold': return '持有';
    case 'opportunity': return '购入机会';
    case 'add': return '补仓';
    default: return '未知';
  }
}

export function getChangeColor(value: number): string {
  return value >= 0 ? 'text-profit' : 'text-loss';
}

export function getChangeBgColor(value: number): string {
  return value >= 0 ? 'bg-profit/15' : 'bg-loss/15';
}
