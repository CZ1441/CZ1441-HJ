export type Timeframe = 'M1' | 'M5' | 'M15' | 'H1' | 'H4' | 'D1';

export type AiModelId = 'gemini-4-hydrogen' | 'gemini-4-neon';

export type ChartSourceSymbol = 'OANDA:XAUUSD' | 'FX_IDC:XAUUSD' | 'COMEX:GC1!';

export type ImpactLevel = 'high' | 'medium' | 'low';

export type SentimentDirection = 'bullish' | 'bearish' | 'neutral';

export interface CandlePoint {
  time: number; // unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
  ma60?: number;
  vwap?: number;
}

export interface CorrelatedAsset {
  id: string;
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  unit?: string;
  correlation: number; // -1 to 1
  correlationLabel: string;
  sparkline: number[];
  updatedAt: string;
}

export interface MarketSnapshot {
  timeframe: Timeframe;
  spotPrice: number;
  previousClose: number;
  change: number;
  changePercent: number;
  dayHigh: number;
  dayLow: number;
  bid: number;
  ask: number;
  atr14: number;
  ma60: number | null;
  vwap: number | null;
  longRatio: number; // 0-100
  session: {
    name: string;
    code: 'ASIA' | 'LONDON' | 'NEW_YORK' | 'OVERLAP';
    liquidity: string;
  };
  candles: CandlePoint[];
  correlated: CorrelatedAsset[];
  dataSource: string;
  fetchedAt: string;
}

export interface BreakingNewsItem {
  id: string;
  timestamp: string; // HH:mm:ss
  publishedLabel: string;
  source: string;
  headline: string;
  sentiment: SentimentDirection;
  impactTag: string; // e.g. '重大利多', '短期利空', '中性观望'
  impactLevel: ImpactLevel;
  stars: 1 | 2 | 3;
  aiLogic: string;
  category: 'FED' | 'MACRO' | 'GEOPOLITICS' | 'CENTRAL_BANK' | 'USD_YIELD';
  sourceUrl?: string;
  sourceTitle?: string;
}

export interface KeyLevel {
  label: string; // R2, R1, S1, S2
  type: 'resistance' | 'support';
  price: number;
  note: string;
}

export interface ChartEventMarker {
  id: string;
  label: string;
  sentiment: SentimentDirection;
  price: number;
  timeOffsetMinutes: number;
}

export interface AgentNodeState {
  id: string; // Agent-01 .. Agent-08
  code: string;
  name: string;
  subtitle: string;
  status: 'active' | 'alert' | 'scanning';
  signal: 'bullish' | 'bearish' | 'warning' | 'neutral';
  signalLabel: string;
  metric: string;
  summary: string;
  updatedAt: string;
}

export interface TerminalLogEntry {
  id: string;
  timestamp: string;
  tag: 'SYS' | 'MACRO' | 'CORR' | 'TECH' | 'GEO' | 'FLOW' | 'RISK' | 'SESSION' | 'BACKTEST' | 'VERDICT' | 'USER' | 'ERROR';
  message: string;
  tone?: 'neutral' | 'bullish' | 'bearish' | 'accent' | 'warning' | 'error';
  sources?: Array<{ title: string; uri: string }>;
}

export interface QuantAnalysisPayload {
  longRatio: number;
  biasSummary: string;
  levels: KeyLevel[];
  chartMarkers: ChartEventMarker[];
  agents: AgentNodeState[];
  terminalLogs: Array<{
    tag: TerminalLogEntry['tag'];
    message: string;
    tone: NonNullable<TerminalLogEntry['tone']>;
  }>;
  generatedAt: string;
}
