export type PlanTier = 'free' | 'pro' | 'elite';

export interface User {
  id: string;
  email: string;
  name: string;
  plan: PlanTier;
  createdAt: string;
}

export interface AuthSession {
  user: User;
  token: string;
}

export interface UsageQuota {
  agentSuggestionsUsed: number;
  indicatorsUsed: number;
  agentSuggestionsLimit: number;
  indicatorsLimit: number;
}

export interface TickerSnapshot {
  symbol: string;
  price: number;
  openPrice: number;
  priceChangePercent: number;
  highPrice: number;
  lowPrice: number;
  volume: number;
  quoteVolume: number;
}

export interface LiveTradeTick {
  symbol: string;
  price: number;
  quantity: number;
  time: number;
  isBuyerMaker: boolean;
}

export interface MarketPair {
  symbol: string;
  base: string;
  quote: string;
  label: string;
}

export interface CandleBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type ChartViewMode = 'candles' | 'line' | 'area' | 'volume' | 'heikin';
export type ChartInterval = '1m' | '5m' | '15m' | '1h' | '4h' | '1d';

export type AiProvider = 'claude' | 'ollama';

export interface IndicatorResult {
  rsi: number;
  sma20: number;
  sma50: number;
  ema12: number;
  ema26: number;
  macd: number;
  macdSignal: number;
  macdHistogram: number;
  trend: 'bullish' | 'bearish' | 'neutral';
  signal: 'buy' | 'sell' | 'hold';
  summary: string;
}

export interface AgentAnalysis {
  provider: AiProvider;
  model: string;
  content: string;
  createdAt: string;
}

export interface PricingPlan {
  id: PlanTier;
  name: string;
  price: string;
  period: string;
  description: string;
  features: string[];
  highlighted?: boolean;
  cta: string;
}
