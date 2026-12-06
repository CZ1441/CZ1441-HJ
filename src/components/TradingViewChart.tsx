import { useEffect, useRef } from 'react';
import type { ChartSourceSymbol, Timeframe } from '../types/market';

interface TradingViewChartProps {
  symbol: ChartSourceSymbol;
  timeframe: Timeframe;
}

const TV_INTERVAL_MAP: Record<Timeframe, string> = {
  M1: '1',
  M5: '5',
  M15: '15',
  H1: '60',
  H4: '240',
  D1: 'D',
};

export function TradingViewChart({ symbol, timeframe }: TradingViewChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = '';

    const widgetContainer = document.createElement('div');
    widgetContainer.className = 'tradingview-widget-container__widget h-full w-full';
    container.appendChild(widgetContainer);

    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.type = 'text/javascript';
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol,
      interval: TV_INTERVAL_MAP[timeframe],
      timezone: 'Asia/Shanghai',
      theme: 'light',
      style: '1',
      locale: 'zh_CN',
      backgroundColor: '#FFFFFF',
      gridColor: 'rgba(229, 231, 235, 0.6)',
      allow_symbol_change: true,
      calendar: false,
      hide_side_toolbar: false,
      hide_top_toolbar: false,
      save_image: false,
      studies: [
        {
          id: 'MASimple@tv-basicstudies',
          inputs: { length: 60 },
        },
        'VWAP@tv-basicstudies',
      ],
      support_host: 'https://www.tradingview.com',
    });

    container.appendChild(script);

    return () => {
      container.innerHTML = '';
    };
  }, [symbol, timeframe]);

  return (
    <div
      ref={containerRef}
      className="tradingview-widget-container h-full w-full overflow-hidden rounded-[12px] bg-white"
    />
  );
}
