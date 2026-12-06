import type { CorrelatedAsset } from '../types/market';

interface CorrelatedAssetsPanelProps {
  assets: CorrelatedAsset[];
  onInspectAsset: (asset: CorrelatedAsset) => void;
}

function MiniSparkline({ data, positive }: { data: number[]; positive: boolean }) {
  if (data.length < 2) {
    return <div className="h-5 w-16 rounded bg-black/[0.04]" />;
  }
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = Math.max(0.0001, max - min);
  const width = 68;
  const height = 22;

  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - ((v - min) / span) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible shrink-0">
      <polyline
        fill="none"
        stroke={positive ? '#12A150' : '#E53935'}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export function CorrelatedAssetsPanel({
  assets,
  onInspectAsset,
}: CorrelatedAssetsPanelProps) {
  return (
    <section
      aria-label="跨资产联动监控"
      className="flex h-full flex-col rounded-[16px] border border-black/[0.09] bg-white overflow-hidden"
    >
      <div className="flex items-baseline justify-between border-b border-black/[0.08] px-4 py-3.5">
        <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#0B0B0B]">
          跨资产联动矩阵
        </h2>
        <span className="text-[11px] text-[#8C8C8C]">点击资产在终端分析传导逻辑</span>
      </div>

      <div className="flex-1 divide-y divide-black/[0.06]">
        {assets.length === 0 ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="flex animate-pulse items-center justify-between py-1">
                <div className="h-3.5 w-28 rounded bg-black/[0.06]" />
                <div className="h-4 w-16 rounded bg-black/[0.05]" />
                <div className="h-3.5 w-20 rounded bg-black/[0.06]" />
              </div>
            ))}
          </div>
        ) : (
          assets.map((asset) => {
            const isUp = asset.changePercent >= 0;
            const goldImpactHint =
              asset.correlation < -0.3
                ? isUp
                  ? '压制黄金'
                  : '提振黄金'
                : asset.correlation > 0.45
                ? isUp
                  ? '共振利多'
                  : '同步走弱'
                : '情绪比值';

            const impactColor =
              goldImpactHint === '提振黄金' || goldImpactHint === '共振利多'
                ? 'text-[#12A150]'
                : goldImpactHint === '压制黄金' || goldImpactHint === '同步走弱'
                ? 'text-[#E53935]'
                : 'text-[#7A7A7A]';

            return (
              <button
                key={asset.id}
                type="button"
                onClick={() => onInspectAsset(asset)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-black/[0.018] cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[12px] font-semibold text-[#0B0B0B]">
                      {asset.symbol}
                    </span>
                    <span className="truncate text-[12px] text-[#5C5C5C]">{asset.name}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#8C8C8C]">
                    <span className="font-mono tabular-nums">
                      r={asset.correlation > 0 ? `+${asset.correlation.toFixed(2)}` : asset.correlation.toFixed(2)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{asset.correlationLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-medium ${impactColor}`}>{goldImpactHint}</span>
                  </div>
                </div>

                <div className="hidden sm:block">
                  <MiniSparkline data={asset.sparkline} positive={isUp} />
                </div>

                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="text-[12.5px] font-semibold text-[#0B0B0B]">
                    {asset.unit === '$' ? '$' : ''}
                    {asset.price.toLocaleString('en-US', {
                      minimumFractionDigits: asset.id === 'us10y' ? 3 : 2,
                      maximumFractionDigits: asset.id === 'us10y' ? 3 : 2,
                    })}
                    {asset.unit === '%' ? '%' : ''}
                  </div>
                  <div
                    className={`text-[11px] font-medium ${
                      isUp ? 'text-[#12A150]' : 'text-[#E53935]'
                    }`}
                  >
                    {isUp ? '▲' : '▼'} {Math.abs(asset.changePercent).toFixed(2)}%
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}
