import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AgentNodeState,
  AiModelId,
  BreakingNewsItem,
  CandlePoint,
  CorrelatedAsset,
  MarketSnapshot,
  QuantAnalysisPayload,
  Timeframe,
} from './src/types/market.ts';

const ALLOWED_MODELS: readonly AiModelId[] = ['gemini-4-hydrogen', 'gemini-4-neon'] as const;

function resolveModel(requested: unknown): AiModelId {
  if (typeof requested === 'string' && (ALLOWED_MODELS as readonly string[]).includes(requested)) {
    return requested as AiModelId;
  }
  return 'gemini-4-hydrogen';
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string; code: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('MISSING_GEMINI_API_KEY')) {
    return {
      status: 503,
      code: 'MISSING_API_KEY',
      message: '未检测到 GEMINI_API_KEY，请在 Settings > Secrets 中配置您的 API Key 后重试。',
    };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message: 'Gemini API Key 无效或权限不足，请在 Settings > Secrets 面板检查配置。',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message: 'AI 接口请求频率达到上限，请稍后重试。',
    };
  }
  return {
    status: 502,
    code: 'AI_UPSTREAM_ERROR',
    message: `AI 推理服务暂时不可用：${msg.slice(0, 160)}`,
  };
}

// ---------------------------------------------------------------------------
// Real-time Market Data Fetcher (Yahoo Finance + GoldPrice.org live quotes)
// ---------------------------------------------------------------------------

interface YahooChartResult {
  meta?: {
    regularMarketPrice?: number;
    chartPreviousClose?: number;
    previousClose?: number;
    regularMarketDayHigh?: number;
    regularMarketDayLow?: number;
    regularMarketTime?: number;
  };
  timestamp?: number[];
  indicators?: {
    quote?: Array<{
      open?: Array<number | null>;
      high?: Array<number | null>;
      low?: Array<number | null>;
      close?: Array<number | null>;
      volume?: Array<number | null>;
    }>;
  };
}

const TIMEFRAME_YAHOO_PARAMS: Record<Timeframe, { interval: string; range: string; stepSec: number }> = {
  M1: { interval: '1m', range: '1d', stepSec: 60 },
  M5: { interval: '5m', range: '5d', stepSec: 300 },
  M15: { interval: '15m', range: '5d', stepSec: 900 },
  H1: { interval: '60m', range: '1mo', stepSec: 3600 },
  H4: { interval: '60m', range: '3mo', stepSec: 14400 },
  D1: { interval: '1d', range: '6mo', stepSec: 86400 },
};

async function fetchYahooChart(symbol: string, interval: string, range: string): Promise<YahooChartResult | null> {
  const encoded = encodeURIComponent(symbol);
  const hosts = ['query2.finance.yahoo.com', 'query1.finance.yahoo.com'];
  for (const host of hosts) {
    const url = `https://${host}/v8/finance/chart/${encoded}?interval=${interval}&range=${range}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0',
          Accept: 'application/json',
        },
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { chart?: { result?: YahooChartResult[] } };
      const result = data?.chart?.result?.[0];
      if (result) return result;
    } catch {
      // try next host
    } finally {
      clearTimeout(timeout);
    }
  }
  return null;
}

interface LiveSpotQuote {
  xauPrice?: number;
  bid?: number;
  ask?: number;
  source?: string;
}

async function fetchLiveSpotGold(): Promise<LiveSpotQuote | null> {
  const [swissRes, goldApiRes] = await Promise.allSettled([
    (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      try {
        const r = await fetch('https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD', {
          signal: controller.signal,
          headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
        });
        if (!r.ok) return null;
        const arr = (await r.json()) as Array<{
          spreadProfilePrices?: Array<{ spreadProfile?: string; bid?: number; ask?: number }>;
        }>;
        const profiles = arr?.[0]?.spreadProfilePrices ?? [];
        const prime = profiles.find((p) => p.spreadProfile === 'prime') ?? profiles[0];
        if (prime && typeof prime.bid === 'number' && typeof prime.ask === 'number') {
          return {
            bid: Number(prime.bid.toFixed(2)),
            ask: Number(prime.ask.toFixed(2)),
            xauPrice: Number(((prime.bid + prime.ask) / 2).toFixed(2)),
            source: 'Swissquote BBO + COMEX',
          } satisfies LiveSpotQuote;
        }
        return null;
      } finally {
        clearTimeout(timeout);
      }
    })(),
    (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      try {
        const r = await fetch('https://api.gold-api.com/price/XAU', {
          signal: controller.signal,
          headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
        });
        if (!r.ok) return null;
        const d = (await r.json()) as { price?: number };
        if (typeof d.price === 'number' && d.price > 500) {
          return {
            xauPrice: Number(d.price.toFixed(2)),
            source: 'Gold-API Spot + COMEX',
          } satisfies LiveSpotQuote;
        }
        return null;
      } finally {
        clearTimeout(timeout);
      }
    })(),
  ]);

  if (swissRes.status === 'fulfilled' && swissRes.value?.xauPrice) {
    return swissRes.value;
  }
  if (goldApiRes.status === 'fulfilled' && goldApiRes.value?.xauPrice) {
    return goldApiRes.value;
  }
  return null;
}

function aggregateH4Candles(hourly: CandlePoint[]): CandlePoint[] {
  const buckets = new Map<number, CandlePoint>();
  for (const c of hourly) {
    const bucketTime = Math.floor(c.time / 14400) * 14400;
    const existing = buckets.get(bucketTime);
    if (!existing) {
      buckets.set(bucketTime, { ...c, time: bucketTime });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume = (existing.volume ?? 0) + (c.volume ?? 0);
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

function enrichIndicators(rawCandles: CandlePoint[]): {
  candles: CandlePoint[];
  atr14: number;
  ma60: number | null;
  vwap: number | null;
} {
  if (rawCandles.length === 0) {
    return { candles: [], atr14: 0, ma60: null, vwap: null };
  }

  let cumPV = 0;
  let cumVol = 0;
  const enriched: CandlePoint[] = [];
  const trList: number[] = [];

  for (let i = 0; i < rawCandles.length; i++) {
    const c = rawCandles[i];
    const typicalPrice = (c.high + c.low + c.close) / 3;
    const vol = c.volume && c.volume > 0 ? c.volume : 100;
    cumPV += typicalPrice * vol;
    cumVol += vol;
    const vwap = Number((cumPV / cumVol).toFixed(2));

    let ma60: number | undefined;
    if (i >= 59) {
      let sum = 0;
      for (let j = i - 59; j <= i; j++) {
        sum += rawCandles[j].close;
      }
      ma60 = Number((sum / 60).toFixed(2));
    } else if (i >= 9) {
      let sum = 0;
      for (let j = 0; j <= i; j++) {
        sum += rawCandles[j].close;
      }
      ma60 = Number((sum / (i + 1)).toFixed(2));
    }

    if (i > 0) {
      const prevClose = rawCandles[i - 1].close;
      const tr = Math.max(
        c.high - c.low,
        Math.abs(c.high - prevClose),
        Math.abs(c.low - prevClose)
      );
      trList.push(tr);
    } else {
      trList.push(c.high - c.low);
    }

    enriched.push({
      ...c,
      ma60,
      vwap,
    });
  }

  const recentTR = trList.slice(-14);
  const atr14 =
    recentTR.length > 0
      ? Number((recentTR.reduce((acc, v) => acc + v, 0) / recentTR.length).toFixed(2))
      : 0;

  const last = enriched[enriched.length - 1];
  return {
    candles: enriched.slice(-160),
    atr14,
    ma60: last?.ma60 ?? null,
    vwap: last?.vwap ?? null,
  };
}

function extractCandlesFromYahoo(chart: YahooChartResult | null, isH4: boolean): CandlePoint[] {
  if (!chart?.timestamp || !chart.indicators?.quote?.[0]) return [];
  const ts = chart.timestamp;
  const q = chart.indicators.quote[0];
  const candles: CandlePoint[] = [];

  for (let i = 0; i < ts.length; i++) {
    const o = q.open?.[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    const c = q.close?.[i];
    const v = q.volume?.[i] ?? 0;
    if (
      typeof o === 'number' &&
      typeof h === 'number' &&
      typeof l === 'number' &&
      typeof c === 'number' &&
      Number.isFinite(o) &&
      Number.isFinite(c) &&
      o > 0 &&
      c > 0
    ) {
      candles.push({
        time: ts[i],
        open: Number(o.toFixed(2)),
        high: Number(h.toFixed(2)),
        low: Number(l.toFixed(2)),
        close: Number(c.toFixed(2)),
        volume: Number.isFinite(v) ? v : 0,
      });
    }
  }

  // Deduplicate timestamps strictly ascending for lightweight-charts
  const deduped: CandlePoint[] = [];
  let lastT = -1;
  for (const c of candles) {
    if (c.time > lastT) {
      deduped.push(c);
      lastT = c.time;
    }
  }
  return isH4 ? aggregateH4Candles(deduped) : deduped;
}

function getCurrentTradingSession(): MarketSnapshot['session'] {
  const utcHour = new Date().getUTCHours();
  if (utcHour >= 12 && utcHour < 16) {
    return { name: '欧美重叠盘 · 流动性峰值', code: 'OVERLAP', liquidity: '极高' };
  }
  if (utcHour >= 7 && utcHour < 12) {
    return { name: '伦敦欧盘 · 主力建仓期', code: 'LONDON', liquidity: '高' };
  }
  if (utcHour >= 16 && utcHour < 21) {
    return { name: '纽约美盘 · 宏观数据驱动', code: 'NEW_YORK', liquidity: '高' };
  }
  return { name: '东京/上海亚盘 · 区间整固', code: 'ASIA', liquidity: '中等' };
}

function extractSparkline(chart: YahooChartResult | null): number[] {
  const closes = chart?.indicators?.quote?.[0]?.close ?? [];
  const valid = closes.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length <= 24) return valid;
  const step = Math.max(1, Math.floor(valid.length / 24));
  const out: number[] = [];
  for (let i = 0; i < valid.length; i += step) {
    out.push(Number(valid[i].toFixed(3)));
  }
  if (out[out.length - 1] !== valid[valid.length - 1]) {
    out.push(Number(valid[valid.length - 1].toFixed(3)));
  }
  return out;
}

function buildCorrelatedItem(
  id: string,
  symbol: string,
  name: string,
  chart: YahooChartResult | null,
  correlation: number,
  correlationLabel: string,
  unit?: string,
  decimals = 2
): CorrelatedAsset | null {
  const price = chart?.meta?.regularMarketPrice;
  const prev = chart?.meta?.chartPreviousClose ?? chart?.meta?.previousClose;
  if (typeof price !== 'number' || !Number.isFinite(price)) return null;
  const basePrev = typeof prev === 'number' && prev > 0 ? prev : price;
  const change = Number((price - basePrev).toFixed(decimals));
  const changePercent = basePrev > 0 ? Number((((price - basePrev) / basePrev) * 100).toFixed(2)) : 0;
  return {
    id,
    symbol,
    name,
    price: Number(price.toFixed(decimals)),
    change,
    changePercent,
    unit,
    correlation,
    correlationLabel,
    sparkline: extractSparkline(chart),
    updatedAt: new Date().toISOString(),
  };
}

// Short cache per timeframe (10s)
const snapshotCache = new Map<Timeframe, { expiresAt: number; data: MarketSnapshot }>();

async function fetchLiveMarketSnapshot(timeframe: Timeframe): Promise<MarketSnapshot> {
  const cached = snapshotCache.get(timeframe);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const tfConfig = TIMEFRAME_YAHOO_PARAMS[timeframe] ?? TIMEFRAME_YAHOO_PARAMS.M15;

  const [goldChart, spotFeed, dxyChart, us10yChart, silverChart, wtiChart, vixChart] = await Promise.all([
    fetchYahooChart('GC=F', tfConfig.interval, tfConfig.range),
    fetchLiveSpotGold(),
    fetchYahooChart('DX-Y.NYB', '15m', '5d'),
    fetchYahooChart('^TNX', '15m', '5d'),
    fetchYahooChart('SI=F', '15m', '5d'),
    fetchYahooChart('CL=F', '15m', '5d'),
    fetchYahooChart('^VIX', '15m', '5d'),
  ]);

  const rawCandles = extractCandlesFromYahoo(goldChart, timeframe === 'H4');

  const goldMetaPrice = goldChart?.meta?.regularMarketPrice;
  const spotPrice =
    typeof spotFeed?.xauPrice === 'number' && spotFeed.xauPrice > 500
      ? Number(spotFeed.xauPrice.toFixed(2))
      : typeof goldMetaPrice === 'number' && goldMetaPrice > 500
      ? Number(goldMetaPrice.toFixed(2))
      : rawCandles.length > 0
      ? rawCandles[rawCandles.length - 1].close
      : 0;

  if (spotPrice <= 0) {
    throw new Error('MARKET_FEED_UNAVAILABLE');
  }

  // Align COMEX futures candles to Spot XAU/USD basis if both feeds are live
  let basis = 0;
  let alignedCandles = rawCandles;
  if (rawCandles.length > 0 && spotFeed?.xauPrice && goldMetaPrice) {
    const diff = spotFeed.xauPrice - goldMetaPrice;
    if (Math.abs(diff) < 120) {
      basis = diff;
      alignedCandles = rawCandles.map((c) => ({
        ...c,
        open: Number((c.open + basis).toFixed(2)),
        high: Number((c.high + basis).toFixed(2)),
        low: Number((c.low + basis).toFixed(2)),
        close: Number((c.close + basis).toFixed(2)),
      }));
    }
  }

  const { candles, atr14, ma60, vwap } = enrichIndicators(alignedCandles);

  const rawPrevClose = goldChart?.meta?.chartPreviousClose ?? goldChart?.meta?.previousClose;
  const previousClose =
    typeof rawPrevClose === 'number' && rawPrevClose > 500
      ? Number((rawPrevClose + basis).toFixed(2))
      : candles[0]?.open ?? spotPrice;

  const change = Number((spotPrice - previousClose).toFixed(2));
  const changePercent =
    previousClose > 0 ? Number((((spotPrice - previousClose) / previousClose) * 100).toFixed(2)) : 0;

  const recent24 = candles.slice(-48);
  const candleHigh = recent24.length > 0 ? Math.max(...recent24.map((c) => c.high)) : spotPrice;
  const candleLow = recent24.length > 0 ? Math.min(...recent24.map((c) => c.low)) : spotPrice;
  const metaHigh =
    typeof goldChart?.meta?.regularMarketDayHigh === 'number'
      ? goldChart.meta.regularMarketDayHigh + basis
      : candleHigh;
  const metaLow =
    typeof goldChart?.meta?.regularMarketDayLow === 'number'
      ? goldChart.meta.regularMarketDayLow + basis
      : candleLow;

  const dayHigh = Number(Math.max(spotPrice, metaHigh, candleHigh).toFixed(2));
  const dayLow = Number(Math.min(spotPrice, metaLow, candleLow).toFixed(2));

  // Derive realistic dynamic technical positioning ratio from price vs MA60/VWAP and 24H trend
  let longScore = 50;
  if (ma60) longScore += spotPrice > ma60 ? 9 : -9;
  if (vwap) longScore += spotPrice > vwap ? 6 : -6;
  longScore += Math.max(-14, Math.min(14, changePercent * 8));
  const longRatio = Math.max(22, Math.min(82, Math.round(longScore)));

  const correlated: CorrelatedAsset[] = [];
  const dxy = buildCorrelatedItem('dxy', 'DXY', '美元指数', dxyChart, -0.84, '强负相关', '', 2);
  const us10y = buildCorrelatedItem('us10y', 'US10Y', '10Y 美债收益率', us10yChart, -0.76, '负相关', '%', 3);
  const silver = buildCorrelatedItem('xag', 'XAG/USD', '现货白银', silverChart, 0.89, '强正相关', '$', 2);
  const wti = buildCorrelatedItem('wti', 'WTI', 'WTI 原油', wtiChart, 0.42, '通胀联动', '$', 2);
  const vix = buildCorrelatedItem('vix', 'VIX', '恐慌指数', vixChart, 0.58, '避险正相关', '', 2);

  if (dxy) correlated.push(dxy);
  if (us10y) correlated.push(us10y);
  if (silver) correlated.push(silver);
  if (wti) correlated.push(wti);
  if (vix) correlated.push(vix);

  if (silver && silver.price > 0) {
    const ratio = Number((spotPrice / silver.price).toFixed(2));
    correlated.push({
      id: 'auag',
      symbol: 'AU/AG',
      name: '金银比 Ratio',
      price: ratio,
      change: Number(((changePercent - silver.changePercent) * 0.8).toFixed(2)),
      changePercent: Number((changePercent - silver.changePercent).toFixed(2)),
      correlation: 0.35,
      correlationLabel: '情绪比值',
      sparkline: silver.sparkline.map((s) => (s > 0 ? Number((spotPrice / s).toFixed(2)) : ratio)),
      updatedAt: new Date().toISOString(),
    });
  }

  const snapshot: MarketSnapshot = {
    timeframe,
    spotPrice,
    previousClose,
    change,
    changePercent,
    dayHigh,
    dayLow,
    bid: spotFeed?.bid ?? Number((spotPrice - 0.2).toFixed(2)),
    ask: spotFeed?.ask ?? Number((spotPrice + 0.2).toFixed(2)),
    atr14: atr14 > 0 ? atr14 : Number((spotPrice * 0.0028).toFixed(2)),
    ma60,
    vwap,
    longRatio,
    session: getCurrentTradingSession(),
    candles,
    correlated,
    dataSource: spotFeed?.source ?? 'COMEX GC=F Live',
    fetchedAt: new Date().toISOString(),
  };

  snapshotCache.set(timeframe, {
    expiresAt: Date.now() + 10_000,
    data: snapshot,
  });

  return snapshot;
}

// ---------------------------------------------------------------------------
// Express App & API Routes
// ---------------------------------------------------------------------------

const app = express();
app.use(express.json({ limit: '1mb' }));

// 1. Live market snapshot route
app.get('/api/market/snapshot', async (req: Request, res: Response) => {
  const rawTf = String(req.query.tf ?? 'M15').toUpperCase();
  const validTfs: Timeframe[] = ['M1', 'M5', 'M15', 'H1', 'H4', 'D1'];
  const tf: Timeframe = validTfs.includes(rawTf as Timeframe) ? (rawTf as Timeframe) : 'M15';

  try {
    const snapshot = await fetchLiveMarketSnapshot(tf);
    res.json(snapshot);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    res.status(502).json({
      error: 'MARKET_FEED_UNAVAILABLE',
      message: `无法获取实时外部市场行情数据源（${msg}），请检查网络连接或稍后重试。`,
    });
  }
});

// 1b. Server-side AI configuration status (never exposes key value)
app.get('/api/ai/status', (_req: Request, res: Response) => {
  res.json({
    connected: Boolean(process.env.GEMINI_API_KEY),
    defaultModel: 'gemini-4-hydrogen' satisfies AiModelId,
    supportedModels: ALLOWED_MODELS,
  });
});

// 2. Real-time Gold Breaking News Scanner via Gemini + Google Search Grounding
app.post('/api/ai/news-scan', async (req: Request, res: Response) => {
  try {
    const ai = createGeminiClient();
    const { spotPrice, changePercent, dxyPrice, us10yPrice, model } = (req.body ?? {}) as {
      spotPrice?: number;
      changePercent?: number;
      dxyPrice?: number;
      us10yPrice?: number;
      model?: AiModelId;
    };
    const activeModel = resolveModel(model);

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = now.toTimeString().slice(0, 8);

    const prompt = `你是顶级机构贵金属交易台（GoldDesk AI）的新闻量化分析引擎。当前日期为 ${dateStr}（UTC/本地时间参考 ${timeStr}），国际现货黄金 XAU/USD 当前报价约为 $${spotPrice ?? '实时价格'}（日内涨跌 ${changePercent ?? 0}%），美元指数 DXY 约 ${dxyPrice ?? '最新'}，美债 10Y 收益率约 ${us10yPrice ?? '最新'}%。

请通过 Google Search 实时检索最近 24-72 小时内**直接影响国际现货黄金（XAU/USD）价格走势的 6 至 7 条真实重磅消息与宏观事件**，严格限定在以下五类之一：
1. FED（美联储利率决议、鲍威尔/票委官员鹰鸽讲话）
2. MACRO（美国非农、CPI、PCE、初请失业金、ISM PMI 数据）
3. GEOPOLITICS（中东、俄乌、全球贸易关税或避险突发局势）
4. CENTRAL_BANK（全球央行购金、黄金 ETF 持仓资金流、COMEX 库存）
5. USD_YIELD（美元指数 DXY 或 10年期美债收益率剧烈异动）

请以严格的 JSON 数组格式输出（不要附加多余解释，用 \`\`\`json ... \`\`\` 包裹），每条对象字段如下：
- id: 字符串（如 "news-1"）
- timestamp: 精确到秒的时间戳字符串 "HH:mm:ss"（按时间由新到旧排列，接近当前交易时段）
- publishedLabel: 简短时间说明（例如 "刚刚"、"18分钟前"、"1小时前"、"今日亚盘"）
- source: 真实权威来源名称（仅限 "Reuters"、"Bloomberg"、"金十数据"、"Fed"、"WSJ"、"COMEX" 之一）
- headline: 精炼专业的中文财经快讯标题（30-58字，客观准确）
- sentiment: "bullish" | "bearish" | "neutral"
- impactTag: 必须是 "重大利多" | "短期利多" | "重大利空" | "短期利空" | "中性观望" 之一
- impactLevel: "high" | "medium" | "low"
- stars: 3（重大）| 2（中等）| 1（一般）
- aiLogic: 一句话量化因果推导链（必须采用 "事件/数据 -> 传导机制 -> 对黄金影响" 的简洁格式，例如 "美国核心PCE回落 -> 美联储降息预期升温、美债实际利率下行 -> 利好现货黄金"）
- category: "FED" | "MACRO" | "GEOPOLITICS" | "CENTRAL_BANK" | "USD_YIELD"`;

    const response = await ai.models.generateContent({
      model: activeModel,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        thinkingConfig: {
          thinkingLevel: activeModel === 'gemini-4-neon' ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
        },
      },
    });

    const rawText = response.text ?? '';
    const jsonMatch = rawText.match(/```json\s*([\s\S]*?)```/i) ?? rawText.match(/(\[\s*\{[\s\S]*\}\s*\])/);
    if (!jsonMatch) {
      throw new Error('AI 返回的新闻结构解析失败');
    }

    const parsed = JSON.parse(jsonMatch[1].trim()) as Array<Partial<BreakingNewsItem>>;

    const groundingChunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const webSources: Array<{ uri: string; title: string }> = [];
    for (const chunk of groundingChunks) {
      const web = (chunk as { web?: { uri?: string; title?: string } }).web;
      if (web?.uri) {
        webSources.push({ uri: web.uri, title: web.title || 'Verified Source' });
      }
    }

    const items: BreakingNewsItem[] = parsed.slice(0, 8).map((item, idx) => {
      const stars = item.stars === 3 || item.stars === 2 || item.stars === 1 ? item.stars : 2;
      const sentiment =
        item.sentiment === 'bullish' || item.sentiment === 'bearish' || item.sentiment === 'neutral'
          ? item.sentiment
          : 'neutral';
      const impactLevel =
        item.impactLevel === 'high' || item.impactLevel === 'medium' || item.impactLevel === 'low'
          ? item.impactLevel
          : stars === 3
          ? 'high'
          : stars === 2
          ? 'medium'
          : 'low';
      const matchedSource = webSources[idx % Math.max(1, webSources.length)];

      return {
        id: item.id || `news-${Date.now()}-${idx}`,
        timestamp: item.timestamp || new Date(Date.now() - idx * 420_000).toTimeString().slice(0, 8),
        publishedLabel: item.publishedLabel || '实时快讯',
        source: item.source || 'Reuters',
        headline: item.headline || '国际现货黄金市场宏观快讯更新',
        sentiment,
        impactTag:
          item.impactTag ||
          (sentiment === 'bullish'
            ? stars === 3
              ? '重大利多'
              : '短期利多'
            : sentiment === 'bearish'
            ? stars === 3
              ? '重大利空'
              : '短期利空'
            : '中性观望'),
        impactLevel,
        stars,
        aiLogic: item.aiLogic || '宏观变量变化 -> 影响美元与实际利率定价 -> 牵引现货黄金短线波动',
        category: item.category || 'MACRO',
        sourceUrl: matchedSource?.uri,
        sourceTitle: matchedSource?.title,
      };
    });

    res.json({
      items,
      model: activeModel,
      groundingSources: webSources.slice(0, 6),
      scannedAt: new Date().toISOString(),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.code, message: formatted.message });
  }
});

// 3. 8-Agent Quant Matrix + Key S/R Levels + Terminal Reasoning Synthesis
app.post('/api/ai/agents-analyze', async (req: Request, res: Response) => {
  try {
    const ai = createGeminiClient();
    const { snapshot, news, model } = (req.body ?? {}) as {
      snapshot?: MarketSnapshot;
      news?: BreakingNewsItem[];
      model?: AiModelId;
    };
    const activeModel = resolveModel(model);

    if (!snapshot || typeof snapshot.spotPrice !== 'number') {
      res.status(400).json({ error: 'INVALID_INPUT', message: '缺少实时行情快照参数。' });
      return;
    }

    const recentCandles = snapshot.candles.slice(-20).map((c) => ({
      t: new Date(c.time * 1000).toISOString().slice(11, 16),
      o: c.open,
      h: c.high,
      l: c.low,
      c: c.close,
    }));

    const newsSummary = (news ?? []).slice(0, 5).map((n) => `[${n.impactTag}/${n.stars}星] ${n.headline} (${n.aiLogic})`).join('\n');
    const corrSummary = snapshot.correlated.map((a) => `${a.symbol}(${a.name}): ${a.price}${a.unit ?? ''} (${a.changePercent >= 0 ? '+' : ''}${a.changePercent}%)`).join(' | ');

    const prompt = `你是国际现货黄金（XAU/USD）机构级多智能体量化交易引擎 GoldDesk AI。
请严格基于以下真实实时行情与突发消息，输出 8 个专业监控智能体的状态研判、关键支撑/阻力位、图表事件标签以及 macOS 量化终端推理链日志。

【实时行情快照】
- 周期: ${snapshot.timeframe}
- 现货黄金 XAU/USD: $${snapshot.spotPrice}（日内变动 ${snapshot.change >= 0 ? '+' : ''}${snapshot.change} / ${snapshot.changePercent >= 0 ? '+' : ''}${snapshot.changePercent}%）
- 今日最高 / 最低: $${snapshot.dayHigh} / $${snapshot.dayLow}
- ATR(14) 波动率: $${snapshot.atr14}
- MA60 均线: ${snapshot.ma60 ? `$${snapshot.ma60}` : '计算中'} | VWAP: ${snapshot.vwap ? `$${snapshot.vwap}` : '计算中'}
- 当前全球交易时段: ${snapshot.session.name}（流动性：${snapshot.session.liquidity}）
- 跨资产联动: ${corrSummary || '暂缺'}
- 近20根K线简况: ${JSON.stringify(recentCandles)}

【近期黄金突发消息】
${newsSummary || '暂无新增重磅快讯，以技术面与美债美元联动为主导。'}

【严格要求】
1. 必须输出精确对应以下 8 个智能体（按顺序 Agent-01 至 Agent-08）：
   - Agent-01: 宏观数据监控（盯盘 CPI/非农/美联储）
   - Agent-02: 美元/美债联动（DXY & US10Y 负相关性监控）
   - Agent-03: 多周期共振（M5/H1/H4 MA60 趋势扫描）
   - Agent-04: 地缘突发爬虫（中东/俄乌突发新闻关键词触发）
   - Agent-05: 盘口异动雷达（大单扫盘与流动性缺口检测）
   - Agent-06: 波动率风控（实时 ATR 止损与对冲建议）
   - Agent-07: 亚盘/欧盘/美盘换手（主力资金时段切换提醒）
   - Agent-08: 历史回测匹配（相似 K 线形态胜率测算）
2. levels 必须给出 4 个精准价位：R2（强阻力）、R1（短线阻力）、S1（短线支撑）、S2（强支撑），数值必须基于当前现价 $${snapshot.spotPrice} 和日内高低点与 ATR($${snapshot.atr14}) 合理推算（R2 > R1 > spotPrice > S1 > S2）。
3. chartMarkers 给出 3 个紧贴近期行情的图表事件标注（例如 "MA60 突破"、"买盘扫单"、"宏观压制"）。
4. terminalLogs 给出 6 条专业、简洁、高密度的中文量化终端推理链日志，最后一条必须是 tag="VERDICT" 的综合操作与风控结论。
5. 所有语言简洁专业，不使用夸张营销辞藻。`;

    const response = await ai.models.generateContent({
      model: activeModel,
      contents: prompt,
      config: {
        thinkingConfig: {
          thinkingLevel: activeModel === 'gemini-4-neon' ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
        },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            longRatio: { type: Type.INTEGER, description: '多头情绪占比 0-100' },
            biasSummary: { type: Type.STRING, description: '一句话总体多空趋势研判' },
            levels: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  type: { type: Type.STRING },
                  price: { type: Type.NUMBER },
                  note: { type: Type.STRING },
                },
                required: ['label', 'type', 'price', 'note'],
              },
            },
            chartMarkers: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  label: { type: Type.STRING },
                  sentiment: { type: Type.STRING },
                  price: { type: Type.NUMBER },
                  timeOffsetMinutes: { type: Type.INTEGER },
                },
                required: ['id', 'label', 'sentiment', 'price', 'timeOffsetMinutes'],
              },
            },
            agents: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  code: { type: Type.STRING },
                  name: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  status: { type: Type.STRING },
                  signal: { type: Type.STRING },
                  signalLabel: { type: Type.STRING },
                  metric: { type: Type.STRING },
                  summary: { type: Type.STRING },
                },
                required: ['id', 'code', 'name', 'subtitle', 'status', 'signal', 'signalLabel', 'metric', 'summary'],
              },
            },
            terminalLogs: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  tag: { type: Type.STRING },
                  message: { type: Type.STRING },
                  tone: { type: Type.STRING },
                },
                required: ['tag', 'message', 'tone'],
              },
            },
          },
          required: ['longRatio', 'biasSummary', 'levels', 'chartMarkers', 'agents', 'terminalLogs'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Omit<QuantAnalysisPayload, 'generatedAt'>;
    const nowTime = new Date().toTimeString().slice(0, 8);

    const normalizedAgents: AgentNodeState[] = (parsed.agents ?? []).slice(0, 8).map((a, idx) => ({
      id: a.id || `agent-0${idx + 1}`,
      code: a.code || `Agent-0${idx + 1}`,
      name: a.name,
      subtitle: a.subtitle,
      status: a.status === 'alert' || a.status === 'scanning' ? a.status : 'active',
      signal:
        a.signal === 'bullish' || a.signal === 'bearish' || a.signal === 'warning' || a.signal === 'neutral'
          ? a.signal
          : 'neutral',
      signalLabel: a.signalLabel || '监控中',
      metric: a.metric || '--',
      summary: a.summary || '',
      updatedAt: nowTime,
    }));

    const payload: QuantAnalysisPayload = {
      longRatio: Math.max(15, Math.min(85, Math.round(parsed.longRatio ?? snapshot.longRatio))),
      biasSummary: parsed.biasSummary || '等待量化信号确认',
      levels: (parsed.levels ?? []).map((lvl) => ({
        label: lvl.label,
        type: lvl.type === 'resistance' ? 'resistance' : 'support',
        price: Number(Number(lvl.price).toFixed(2)),
        note: lvl.note,
      })),
      chartMarkers: (parsed.chartMarkers ?? []).map((m, i) => ({
        id: m.id || `mk-${i}`,
        label: m.label,
        sentiment: m.sentiment === 'bullish' || m.sentiment === 'bearish' ? m.sentiment : 'neutral',
        price: Number(Number(m.price).toFixed(2)),
        timeOffsetMinutes: Number(m.timeOffsetMinutes) || (i + 1) * 30,
      })),
      agents: normalizedAgents,
      terminalLogs: parsed.terminalLogs ?? [],
      generatedAt: new Date().toISOString(),
    };

    res.json(payload);
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.code, message: formatted.message });
  }
});

// 4. Interactive macOS Terminal Query Route (with Google Search grounding for live questions)
app.post('/api/ai/terminal-query', async (req: Request, res: Response) => {
  try {
    const ai = createGeminiClient();
    const { query, snapshot, news, model } = (req.body ?? {}) as {
      query?: string;
      snapshot?: MarketSnapshot;
      news?: BreakingNewsItem[];
      model?: AiModelId;
    };
    const activeModel = resolveModel(model);

    const cleanQuery = String(query ?? '').trim();
    if (!cleanQuery) {
      res.status(400).json({ error: 'EMPTY_QUERY', message: '请输入量化查询指令或问题。' });
      return;
    }

    const corrText = snapshot?.correlated
      ?.map((a) => `${a.symbol}: ${a.price}${a.unit ?? ''}(${a.changePercent >= 0 ? '+' : ''}${a.changePercent}%)`)
      .join(', ');
    const newsText = (news ?? [])
      .slice(0, 4)
      .map((n) => `[${n.source} · ${n.impactTag}] ${n.headline}`)
      .join('\n');

    const prompt = `你是 GoldDesk AI 国际现货黄金（XAU/USD）量化推理终端的核心引擎。用户正在 macOS 终端命令行中输入指令或问题。
当前实时上下文：
- XAU/USD 现价: $${snapshot?.spotPrice ?? '--'}（日内 ${snapshot?.changePercent ?? 0}%），高/低: $${snapshot?.dayHigh ?? '--'} / $${snapshot?.dayLow ?? '--'}
- 周期: ${snapshot?.timeframe ?? 'M15'}，ATR(14): $${snapshot?.atr14 ?? '--'}，MA60: $${snapshot?.ma60 ?? '--'}，VWAP: $${snapshot?.vwap ?? '--'}
- 关联资产: ${corrText || '暂无'}
- 近期要闻:
${newsText || '无'}

用户输入：${cleanQuery}

请用机构级量化交易员风格（中文、精炼、结构化、带具体价位/ATR风控参考、不超过 180 字）给出直接可执行的专业研判。若涉及最新美联储表态、宏观数据或地缘动态，可使用 Google Search 核实。严禁使用夸张词汇，结尾附一句简短风控提示。`;

    const response = await ai.models.generateContent({
      model: activeModel,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        thinkingConfig: {
          thinkingLevel: activeModel === 'gemini-4-neon' ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
        },
      },
    });

    const groundingChunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources: Array<{ title: string; uri: string }> = [];
    for (const chunk of groundingChunks) {
      const web = (chunk as { web?: { uri?: string; title?: string } }).web;
      if (web?.uri) {
        sources.push({ title: web.title || '参考来源', uri: web.uri });
      }
    }

    res.json({
      reply: (response.text ?? '未生成有效推理输出，请重试。').trim(),
      model: activeModel,
      sources: sources.slice(0, 3),
      timestamp: new Date().toTimeString().slice(0, 8),
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.code, message: formatted.message });
  }
});

// ---------------------------------------------------------------------------
// Mount Vite dev middleware or serve production dist
// ---------------------------------------------------------------------------

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GoldDesk AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
