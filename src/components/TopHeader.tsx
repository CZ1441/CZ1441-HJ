import { RefreshCw, SlidersHorizontal } from 'lucide-react';
import type { AiModelId, MarketSnapshot, Timeframe } from '../types/market';

interface TopHeaderProps {
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  snapshot: MarketSnapshot | null;
  priceFlash: 'up' | 'down' | null;
  isRefreshing: boolean;
  onRefreshAll: () => void;
  aiModel: AiModelId;
  apiConnected: boolean;
  onOpenSettings: () => void;
}

const TIMEFRAMES: Timeframe[] = ['M1', 'M5', 'M15', 'H1', 'H4', 'D1'];

export function TopHeader({
  timeframe,
  onTimeframeChange,
  snapshot,
  priceFlash,
  isRefreshing,
  onRefreshAll,
  aiModel,
  apiConnected,
  onOpenSettings,
}: TopHeaderProps) {
  const isUp = (snapshot?.change ?? 0) >= 0;
  const shortModelLabel = aiModel === 'gemini-4-neon' ? '4 Pro' : '4 Flash';

  return (
    <header className="sticky top-0 z-30 border-b border-black/[0.08] bg-[#FCFCFC]/88 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-6 px-5 sm:px-8">
        {/* Zone 1: Minimalist Monochrome Brand Mark (recent.design style) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#0B0B0B] text-white"
            aria-hidden="true"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path
                d="M4.5 17L7.2 10H16.8L19.5 17H4.5Z"
                fill="#FFFFFF"
                stroke="#FFFFFF"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M8.8 8.2L10.2 5H13.8L15.2 8.2H8.8Z"
                fill="#FFFFFF"
                fillOpacity="0.65"
              />
            </svg>
          </div>
          <span className="text-[14px] font-semibold tracking-[-0.02em] text-[#0B0B0B] whitespace-nowrap">
            GoldDesk
          </span>
        </div>

        {/* Zone 2: Hairline Multi-Timeframe Segmented Tabs */}
        <nav
          aria-label="K线周期切换"
          className="flex items-center gap-0.5 rounded-[10px] border border-black/[0.09] bg-black/[0.03] p-0.5"
        >
          {TIMEFRAMES.map((tf) => {
            const active = tf === timeframe;
            return (
              <button
                key={tf}
                type="button"
                onClick={() => onTimeframeChange(tf)}
                className={`px-2.5 py-1 font-mono text-[11.5px] font-medium tabular-nums rounded-[7px] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B0B0B] ${
                  active
                    ? 'bg-white text-[#0B0B0B] shadow-[0_1px_2px_rgba(0,0,0,0.06)] font-semibold'
                    : 'text-[#6E6E6E] hover:text-[#0B0B0B]'
                }`}
              >
                {tf}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quiet Live Quote + Model Settings + Primary Carbon CTA */}
        <div className="flex items-center gap-2.5 shrink-0">
          {snapshot && (
            <div
              className={`hidden items-baseline gap-2 rounded-md px-2 py-1 font-mono tabular-nums lg:flex ${
                priceFlash === 'up'
                  ? 'flash-tick-up'
                  : priceFlash === 'down'
                  ? 'flash-tick-down'
                  : ''
              }`}
            >
              <span className="text-[13px] font-semibold text-[#0B0B0B]">
                ${snapshot.spotPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span
                className={`text-[11px] font-medium ${
                  isUp ? 'text-[#12A150]' : 'text-[#E53935]'
                }`}
              >
                {isUp ? '▲' : '▼'} {Math.abs(snapshot.changePercent).toFixed(2)}%
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-black/[0.11] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#0B0B0B] transition-colors duration-150 hover:border-black/[0.22] hover:bg-black/[0.02] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B0B0B]"
            title="切换 Gemini 推理模型与查看服务端 API 状态"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                apiConnected ? 'bg-[#12A150] animate-live-dot' : 'bg-[#D97706]'
              }`}
              aria-hidden="true"
            />
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#5C5C5C]" />
            <span className="hidden sm:inline">模型</span>
            <span className="font-mono text-[11px] text-[#5C5C5C]">{shortModelLabel}</span>
          </button>

          <button
            type="button"
            onClick={onRefreshAll}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#0B0B0B] px-3 py-1.5 text-[12px] font-medium text-white transition-all duration-150 hover:bg-[#262626] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B0B0B]"
          >
            <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? '研判中' : '刷新研判'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
