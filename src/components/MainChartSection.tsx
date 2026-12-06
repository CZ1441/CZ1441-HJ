import { useState } from 'react';
import { BarChart3, Layers, ShieldAlert } from 'lucide-react';
import type {
  ChartEventMarker,
  ChartSourceSymbol,
  KeyLevel,
  MarketSnapshot,
  Timeframe,
} from '../types/market';
import { TradingViewChart } from './TradingViewChart';
import { QuantOverlayChart } from './QuantOverlayChart';

interface MainChartSectionProps {
  snapshot: MarketSnapshot | null;
  timeframe: Timeframe;
  priceFlash: 'up' | 'down' | null;
  levels: KeyLevel[];
  chartMarkers: ChartEventMarker[];
  aiLongRatio: number | null;
  biasSummary: string | null;
  marketError: string | null;
  onRetryMarket: () => void;
  onMarkerClick: (marker: ChartEventMarker) => void;
}

const SYMBOLS: Array<{ value: ChartSourceSymbol; label: string }> = [
  { value: 'OANDA:XAUUSD', label: 'OANDA:XAUUSD' },
  { value: 'FX_IDC:XAUUSD', label: 'FX_IDC:XAUUSD' },
  { value: 'COMEX:GC1!', label: 'COMEX:GC1!' },
];

export function MainChartSection({
  snapshot,
  timeframe,
  levels,
  chartMarkers,
  aiLongRatio,
  biasSummary,
  marketError,
  onRetryMarket,
  onMarkerClick,
}: MainChartSectionProps) {
  const [chartMode, setChartMode] = useState<'tradingview' | 'ai-overlay'>('tradingview');
  const [tvSymbol, setTvSymbol] = useState<ChartSourceSymbol>('OANDA:XAUUSD');

  const longPct = aiLongRatio ?? snapshot?.longRatio ?? 54;
  const shortPct = 100 - longPct;

  const rangeSpan = snapshot ? Math.max(0.01, snapshot.dayHigh - snapshot.dayLow) : 1;
  const rangePct = snapshot
    ? Math.max(2, Math.min(98, ((snapshot.spotPrice - snapshot.dayLow) / rangeSpan) * 100))
    : 50;

  return (
    <section
      aria-label="主视觉行情与多源数据看板"
      className="flex flex-col rounded-[16px] border border-black/[0.09] bg-white overflow-hidden"
    >
      {/* Error Banner if Market Feed Unavailable */}
      {marketError && !snapshot && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.08] bg-[#FEF5F5] px-5 py-3 text-[12px] text-[#B91C1C]">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{marketError}</span>
          </div>
          <button
            type="button"
            onClick={onRetryMarket}
            className="rounded-[8px] border border-[#FECACA] bg-white px-3 py-1 text-[11.5px] font-medium text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
          >
            重新连接
          </button>
        </div>
      )}

      {/* Architectural Hairline Telemetry Strip (4 equal gallery cells) */}
      <div className="grid grid-cols-2 divide-x divide-y divide-black/[0.07] border-b border-black/[0.08] bg-[#FAFAFA]/60 sm:grid-cols-4 sm:divide-y-0">
        {/* Cell 1: Bid / Ask */}
        <div className="px-4 py-3">
          <div className="text-[11px] text-[#7A7A7A]">盘口报价 Bid / Ask</div>
          <div className="mt-1 flex items-baseline gap-1.5 font-mono text-[13px] font-semibold text-[#0B0B0B] tabular-nums">
            <span>{snapshot ? snapshot.bid.toFixed(2) : '--'}</span>
            <span className="text-[#BDBDBD]">/</span>
            <span>{snapshot ? snapshot.ask.toFixed(2) : '--'}</span>
          </div>
          <div className="mt-0.5 truncate text-[11px] text-[#8C8C8C]">
            {snapshot?.dataSource ?? '实时行情同步中'}
          </div>
        </div>

        {/* Cell 2: Intraday High / Low */}
        <div className="px-4 py-3">
          <div className="flex items-center justify-between text-[11px] text-[#7A7A7A]">
            <span>日内高低区间</span>
            <span className="font-mono text-[#0B0B0B] tabular-nums">
              {snapshot ? `$${(snapshot.dayHigh - snapshot.dayLow).toFixed(1)}` : '--'}
            </span>
          </div>
          <div className="my-2 relative h-[3px] w-full rounded-full bg-black/[0.08]">
            <div
              className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-white bg-[#0B0B0B] transition-all duration-300"
              style={{ left: `${rangePct}%` }}
            />
          </div>
          <div className="flex items-center justify-between font-mono text-[11px] text-[#5C5C5C] tabular-nums">
            <span>L {snapshot ? snapshot.dayLow.toFixed(1) : '--'}</span>
            <span>H {snapshot ? snapshot.dayHigh.toFixed(1) : '--'}</span>
          </div>
        </div>

        {/* Cell 3: ATR(14) & MA60/VWAP */}
        <div className="px-4 py-3">
          <div className="flex items-center justify-between text-[11px] text-[#7A7A7A]">
            <span>波动率 ATR(14)</span>
            <span className="font-mono text-[#8C8C8C]">{timeframe}</span>
          </div>
          <div className="mt-1 font-mono text-[13.5px] font-semibold text-[#0B0B0B] tabular-nums">
            {snapshot ? `$${snapshot.atr14.toFixed(2)}` : '--'}
          </div>
          <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-[#6E6E6E] tabular-nums">
            <span>MA60 {snapshot?.ma60 ? snapshot.ma60.toFixed(0) : '--'}</span>
            <span aria-hidden="true">·</span>
            <span>VWAP {snapshot?.vwap ? snapshot.vwap.toFixed(0) : '--'}</span>
          </div>
        </div>

        {/* Cell 4: Long / Short Sentiment */}
        <div className="px-4 py-3">
          <div className="flex items-center justify-between text-[11px] text-[#7A7A7A]">
            <span>多空持仓情绪</span>
            <span className="font-medium text-[#0B0B0B]">
              {longPct >= 55 ? '多头占优' : longPct <= 45 ? '空头占优' : '多空均衡'}
            </span>
          </div>
          <div className="my-2 flex h-[4px] w-full overflow-hidden rounded-full bg-black/[0.06]">
            <div
              className="h-full bg-[#12A150] transition-all duration-300"
              style={{ width: `${longPct}%` }}
            />
            <div
              className="h-full bg-[#E53935] transition-all duration-300"
              style={{ width: `${shortPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between font-mono text-[11px] font-medium tabular-nums">
            <span className="text-[#12A150]">多 {longPct}%</span>
            <span className="text-[#E53935]">空 {shortPct}%</span>
          </div>
        </div>
      </div>

      {/* Chart Mode Switcher & AI Key Levels Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-black/[0.08] bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-[8px] border border-black/[0.09] bg-black/[0.03] p-0.5">
            <button
              type="button"
              onClick={() => setChartMode('tradingview')}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                chartMode === 'tradingview'
                  ? 'bg-white text-[#0B0B0B] shadow-[0_1px_2px_rgba(0,0,0,0.06)] font-semibold'
                  : 'text-[#6E6E6E] hover:text-[#0B0B0B]'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>TradingView 实时图</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('ai-overlay')}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                chartMode === 'ai-overlay'
                  ? 'bg-[#0B0B0B] text-white font-semibold'
                  : 'text-[#6E6E6E] hover:text-[#0B0B0B]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>AI 支撑/阻力叠加</span>
            </button>
          </div>

          {chartMode === 'tradingview' && (
            <div className="flex items-center gap-0.5 rounded-[8px] border border-black/[0.09] bg-white p-0.5">
              {SYMBOLS.map((sym) => (
                <button
                  key={sym.value}
                  type="button"
                  onClick={() => setTvSymbol(sym.value)}
                  className={`rounded-[6px] px-2 py-1 font-mono text-[11px] transition-colors whitespace-nowrap cursor-pointer ${
                    tvSymbol === sym.value
                      ? 'bg-black/[0.06] text-[#0B0B0B] font-semibold'
                      : 'text-[#7A7A7A] hover:text-[#0B0B0B]'
                  }`}
                >
                  {sym.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Crisp Unboxed AI Key Levels */}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 font-mono text-[11.5px] tabular-nums">
          {levels.length > 0 ? (
            levels.map((lvl) => (
              <div key={lvl.label} className="flex items-center gap-1" title={lvl.note}>
                <span
                  className={`font-semibold ${
                    lvl.type === 'resistance' ? 'text-[#E53935]' : 'text-[#12A150]'
                  }`}
                >
                  {lvl.label}
                </span>
                <span className="font-medium text-[#0B0B0B]">${lvl.price.toFixed(2)}</span>
              </div>
            ))
          ) : (
            <span className="text-[#8C8C8C]">AI 关键位计算中...</span>
          )}
        </div>
      </div>

      {/* Quiet Editorial AI Trend Anchor & Clickable Chart Markers */}
      {(biasSummary || chartMarkers.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] bg-[#FAFAFA] px-4 py-2">
          {biasSummary ? (
            <div className="min-w-0 flex-1 truncate text-[12px] text-[#404040]">
              <span className="font-semibold text-[#0B0B0B]">AI 趋势锚点 · </span>
              <span>{biasSummary}</span>
            </div>
          ) : (
            <div />
          )}

          {chartMarkers.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {chartMarkers.map((mk) => (
                <button
                  key={mk.id}
                  type="button"
                  onClick={() => onMarkerClick(mk)}
                  className="inline-flex items-center gap-1.5 rounded-[7px] border border-black/[0.10] bg-white px-2 py-0.5 text-[11px] font-medium text-[#0B0B0B] transition-colors hover:border-black/[0.24] hover:bg-black/[0.02] cursor-pointer"
                >
                  <span
                    className={
                      mk.sentiment === 'bullish'
                        ? 'text-[#12A150]'
                        : mk.sentiment === 'bearish'
                        ? 'text-[#E53935]'
                        : 'text-[#7A7A7A]'
                    }
                  >
                    {mk.sentiment === 'bullish' ? '▲' : mk.sentiment === 'bearish' ? '▼' : '●'}
                  </span>
                  <span className="whitespace-nowrap">{mk.label}</span>
                  <span className="font-mono text-[#5C5C5C] tabular-nums">
                    ${mk.price.toFixed(1)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Chart Viewport */}
      <div className="relative h-[475px] w-full bg-white sm:h-[525px]">
        <div className="h-full w-full p-2">
          {chartMode === 'tradingview' ? (
            <TradingViewChart symbol={tvSymbol} timeframe={timeframe} />
          ) : (
            <QuantOverlayChart
              candles={snapshot?.candles ?? []}
              levels={levels}
              timeframe={timeframe}
            />
          )}
        </div>
      </div>
    </section>
  );
}
