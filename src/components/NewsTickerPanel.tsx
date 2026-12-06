import {
  AlertCircle,
  ExternalLink,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { BreakingNewsItem } from '../types/market';

interface NewsTickerPanelProps {
  news: BreakingNewsItem[];
  isLoading: boolean;
  error: string | null;
  onlyHighImpact: boolean;
  onToggleHighImpact: () => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  onRefreshNews: () => void;
  onSpeakItem: (item: BreakingNewsItem) => void;
  onSelectNewsForTerminal: (item: BreakingNewsItem) => void;
  selectedNewsId: string | null;
}

const CATEGORY_LABELS: Record<BreakingNewsItem['category'], string> = {
  FED: '美联储',
  MACRO: '宏观数据',
  GEOPOLITICS: '地缘局势',
  CENTRAL_BANK: '央行与ETF',
  USD_YIELD: '美元美债',
};

function renderStars(count: 1 | 2 | 3) {
  return (
    <span className="font-mono text-[10.5px] tracking-tighter text-[#C58B00]" aria-label={`影响级别 ${count} 星`}>
      {'★'.repeat(count)}
      <span className="text-black/[0.15]">{'★'.repeat(3 - count)}</span>
    </span>
  );
}

export function NewsTickerPanel({
  news,
  isLoading,
  error,
  onlyHighImpact,
  onToggleHighImpact,
  voiceEnabled,
  onToggleVoice,
  onRefreshNews,
  onSpeakItem,
  onSelectNewsForTerminal,
  selectedNewsId,
}: NewsTickerPanelProps) {
  const filteredNews = onlyHighImpact ? news.filter((item) => item.stars === 3) : news;

  return (
    <section
      aria-label="突发黄金新闻与 AI 情绪流"
      className="flex h-[670px] flex-col rounded-[16px] border border-black/[0.09] bg-white overflow-hidden lg:h-full"
    >
      {/* Editorial Panel Header */}
      <div className="border-b border-black/[0.08] px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#0B0B0B]">
              突发黄金快讯
            </h2>
            <p className="mt-0.5 text-[11px] text-[#7A7A7A]">
              美联储 · 非农/CPI · 地缘局势 · 央行购金 · 美债异动
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshNews}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-black/[0.11] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#0B0B0B] transition-colors hover:border-black/[0.22] hover:bg-black/[0.02] disabled:opacity-55 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 text-[#5C5C5C] ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? '抓取中' : '实时抓取'}</span>
          </button>
        </div>

        {/* Crisp Monochrome Interactive Toggles */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={onlyHighImpact}
            onClick={onToggleHighImpact}
            className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              onlyHighImpact
                ? 'border-[#0B0B0B] bg-[#0B0B0B] text-white'
                : 'border-black/[0.10] bg-[#FAFAFA] text-[#5C5C5C] hover:border-black/[0.20] hover:text-[#0B0B0B]'
            }`}
          >
            <span>仅看重大 (★★★)</span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={voiceEnabled}
            onClick={onToggleVoice}
            className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              voiceEnabled
                ? 'border-[#0B0B0B] bg-[#0B0B0B] text-white'
                : 'border-black/[0.10] bg-[#FAFAFA] text-[#5C5C5C] hover:border-black/[0.20] hover:text-[#0B0B0B]'
            }`}
          >
            {voiceEnabled ? (
              <Volume2 className="h-3 w-3" />
            ) : (
              <VolumeX className="h-3 w-3" />
            )}
            <span>{voiceEnabled ? '语音播报 · 开' : '语音播报 · 关'}</span>
          </button>
        </div>
      </div>

      {/* Scrollable Swiss Editorial Timeline */}
      <div className="quant-scroll flex-1 overflow-y-auto divide-y divide-black/[0.06]">
        {error && (
          <div className="m-3 rounded-[10px] border border-[#FECACA] bg-[#FEF5F5] p-3 text-[11.5px] text-[#991B1B]">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div className="flex-1">
                <p className="font-semibold">实时快讯抓取受阻</p>
                <p className="mt-0.5 leading-relaxed opacity-90">{error}</p>
                <button
                  type="button"
                  onClick={onRefreshNews}
                  className="mt-2 rounded-[7px] border border-[#FECACA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
                >
                  重新抓取
                </button>
              </div>
            </div>
          </div>
        )}

        {isLoading && news.length === 0 ? (
          <div className="space-y-4 p-4">
            {[1, 2, 3, 4].map((skeleton) => (
              <div key={skeleton} className="animate-pulse space-y-2">
                <div className="flex items-center justify-between">
                  <div className="h-3 w-28 rounded bg-black/[0.06]" />
                  <div className="h-3.5 w-16 rounded bg-black/[0.06]" />
                </div>
                <div className="h-4 w-full rounded bg-black/[0.06]" />
                <div className="h-3 w-5/6 rounded bg-black/[0.05]" />
              </div>
            ))}
          </div>
        ) : filteredNews.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <p className="text-[13px] font-semibold text-[#0B0B0B]">
              {onlyHighImpact ? '暂无三星级重大突发消息' : '暂无黄金相关快讯'}
            </p>
            <p className="mt-1 text-[12px] text-[#7A7A7A]">
              {onlyHighImpact
                ? '可关闭「仅看重大」查看全部实时宏观与地缘动态。'
                : '点击上方「实时抓取」检索全球最新黄金基本面快讯。'}
            </p>
            {onlyHighImpact && (
              <button
                type="button"
                onClick={onToggleHighImpact}
                className="mt-3 rounded-[8px] border border-black/[0.12] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#0B0B0B] hover:bg-black/[0.03] cursor-pointer"
              >
                显示全部消息
              </button>
            )}
          </div>
        ) : (
          filteredNews.map((item) => {
            const isSelected = selectedNewsId === item.id;
            const impactClasses =
              item.sentiment === 'bullish'
                ? 'bg-[#F3FBF6] text-[#12A150] border-[#12A150]/20'
                : item.sentiment === 'bearish'
                ? 'bg-[#FEF5F5] text-[#E53935] border-[#E53935]/20'
                : 'bg-black/[0.04] text-[#5C5C5C] border-black/[0.08]';

            const impactPrefix =
              item.sentiment === 'bullish'
                ? '▲'
                : item.sentiment === 'bearish'
                ? '▼'
                : '◆';

            return (
              <article
                key={item.id}
                onClick={() => onSelectNewsForTerminal(item)}
                className={`group cursor-pointer px-4 py-3.5 transition-colors duration-150 ${
                  isSelected ? 'bg-black/[0.035]' : 'hover:bg-black/[0.018]'
                }`}
              >
                {/* Unboxed Metadata + Surgical OKLCH Impact Tag */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#7A7A7A]">
                    <time className="font-mono font-medium text-[#0B0B0B] tabular-nums">
                      {item.timestamp}
                    </time>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#404040]">{item.source}</span>
                    <span aria-hidden="true">·</span>
                    <span>{CATEGORY_LABELS[item.category]}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[10.5px] font-medium ${impactClasses}`}
                    >
                      <span>{impactPrefix}</span>
                      <span>{item.impactTag}</span>
                    </span>
                    {renderStars(item.stars)}
                  </div>
                </div>

                {/* Tight Editorial Headline */}
                <h3 className="mt-1.5 text-[13px] leading-[1.45] font-semibold tracking-[-0.01em] text-[#0B0B0B] group-hover:underline decoration-black/25 underline-offset-2">
                  {item.headline}
                </h3>

                {/* Quiet Recessed AI Causal Note */}
                <p className="mt-2 rounded-[8px] bg-[#F6F6F6] px-2.5 py-1.5 text-[11.5px] leading-relaxed text-[#404040]">
                  <span className="font-semibold text-[#0B0B0B]">AI 逻辑 · </span>
                  {item.aiLogic}
                </p>

                {/* Subtle Footer Utilities */}
                <div className="mt-2 flex items-center justify-between text-[11px] text-[#8C8C8C]">
                  <span>{item.publishedLabel}</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSpeakItem(item);
                      }}
                      className="inline-flex items-center gap-1 text-[#7A7A7A] hover:text-[#0B0B0B] cursor-pointer"
                      title="语音播报本条快讯"
                    >
                      <Volume2 className="h-3 w-3" />
                      <span>播报</span>
                    </button>
                    {item.sourceUrl && (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-[#5C5C5C] hover:text-[#0B0B0B] hover:underline"
                      >
                        <span>信源</span>
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
