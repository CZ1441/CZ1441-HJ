import { useEffect, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  createChart,
  type Time,
} from 'lightweight-charts';
import type { CandlePoint, KeyLevel } from '../types/market';

interface QuantOverlayChartProps {
  candles: CandlePoint[];
  levels: KeyLevel[];
  timeframe: string;
}

export function QuantOverlayChart({ candles, levels, timeframe }: QuantOverlayChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    open: number;
    high: number;
    low: number;
    close: number;
    ma60?: number;
    vwap?: number;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || candles.length === 0) return;

    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: '#FFFFFF' },
        textColor: '#5C5C5C',
        fontFamily: '"JetBrains Mono", ui-monospace, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(0, 0, 0, 0.045)' },
        horzLines: { color: 'rgba(0, 0, 0, 0.045)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: 'rgba(0, 0, 0, 0.25)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#0B0B0B',
        },
        horzLine: {
          color: 'rgba(0, 0, 0, 0.25)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#0B0B0B',
        },
      },
      rightPriceScale: {
        borderColor: 'rgba(0, 0, 0, 0.09)',
      },
      timeScale: {
        borderColor: 'rgba(0, 0, 0, 0.09)',
        timeVisible: true,
        secondsVisible: false,
      },
      width: container.clientWidth,
      height: container.clientHeight,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#12A150',
      downColor: '#E53935',
      borderUpColor: '#12A150',
      borderDownColor: '#E53935',
      wickUpColor: '#12A150',
      wickDownColor: '#E53935',
    });

    const formattedCandles = candles.map((c) => ({
      time: c.time as Time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));
    candleSeries.setData(formattedCandles);

    // MA60 line
    const ma60Points = candles
      .filter((c) => typeof c.ma60 === 'number')
      .map((c) => ({ time: c.time as Time, value: c.ma60 as number }));
    if (ma60Points.length > 0) {
      const maSeries = chart.addSeries(LineSeries, {
        color: '#2962FF',
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
        title: 'MA60',
      });
      maSeries.setData(ma60Points);
    }

    // VWAP line
    const vwapPoints = candles
      .filter((c) => typeof c.vwap === 'number')
      .map((c) => ({ time: c.time as Time, value: c.vwap as number }));
    if (vwapPoints.length > 0) {
      const vwapSeries = chart.addSeries(LineSeries, {
        color: '#0B0B0B',
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        priceLineVisible: false,
        lastValueVisible: true,
        title: 'VWAP',
      });
      vwapSeries.setData(vwapPoints);
    }

    // AI Support & Resistance Horizontal Lines
    for (const lvl of levels) {
      candleSeries.createPriceLine({
        price: lvl.price,
        color: lvl.type === 'resistance' ? '#E53935' : '#12A150',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: `AI ${lvl.label} · ${lvl.note}`,
      });
    }

    const candleMap = new Map<number, CandlePoint>();
    for (const c of candles) candleMap.set(c.time, c);

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== 'number') {
        setHoverInfo(null);
        return;
      }
      const match = candleMap.get(param.time);
      if (match) {
        setHoverInfo({
          open: match.open,
          high: match.high,
          low: match.low,
          close: match.close,
          ma60: match.ma60,
          vwap: match.vwap,
        });
      }
    });

    chart.timeScale().fitContent();

    const resizeObserver = new ResizeObserver(() => {
      if (containerRef.current) {
        chart.applyOptions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
    };
  }, [candles, levels]);

  const latest = hoverInfo ?? candles[candles.length - 1];

  return (
    <div className="relative h-full w-full overflow-hidden rounded-[10px] bg-white">
      {latest && (
        <div className="pointer-events-none absolute top-2.5 left-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[8px] border border-black/[0.09] bg-white/94 px-2.5 py-1 font-mono text-[11px] tabular-nums backdrop-blur-xs">
          <span className="font-semibold text-[#0B0B0B]">XAU/USD · {timeframe}</span>
          <span className="text-[#7A7A7A]">
            O <strong className="text-[#0B0B0B]">{latest.open.toFixed(2)}</strong>
          </span>
          <span className="text-[#7A7A7A]">
            H <strong className="text-[#12A150]">{latest.high.toFixed(2)}</strong>
          </span>
          <span className="text-[#7A7A7A]">
            L <strong className="text-[#E53935]">{latest.low.toFixed(2)}</strong>
          </span>
          <span className="text-[#7A7A7A]">
            C <strong className="text-[#0B0B0B]">{latest.close.toFixed(2)}</strong>
          </span>
          {latest.ma60 && (
            <span className="text-[#2962FF]">MA60 {latest.ma60.toFixed(2)}</span>
          )}
          {latest.vwap && (
            <span className="text-[#0B0B0B]">VWAP {latest.vwap.toFixed(2)}</span>
          )}
        </div>
      )}

      {candles.length === 0 ? (
        <div className="flex h-full items-center justify-center text-sm text-[#6B7280]">
          正在加载实时 K 线与 AI 支撑/阻力叠加数据...
        </div>
      ) : (
        <div ref={containerRef} className="h-full w-full" />
      )}
    </div>
  );
}
