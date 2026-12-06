import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CornerDownLeft, ExternalLink, Loader2, Trash2 } from 'lucide-react';
import type { TerminalLogEntry } from '../types/market';

interface MacOSTerminalProps {
  logs: TerminalLogEntry[];
  isQuerying: boolean;
  onSendQuery: (query: string) => void;
  onClearLogs: () => void;
}

const QUICK_COMMANDS = [
  { label: '/全面研判', prompt: '基于当前 XAU/USD 实时行情、DXY 与 US10Y 联动，给出短线 1-4 小时多空策略与核心观察点。' },
  { label: '/关键点位', prompt: '请列出当前现货黄金最重要的上方阻力位与下方支撑位，并说明突破或跌破后的应对方案。' },
  { label: '/美联储动向', prompt: '结合最新美联储官员表态与美国宏观数据预期，评估未来一周对国际现货黄金的核心驱动力。' },
  { label: '/ATR风控', prompt: '结合当前 ATR(14) 波动率，给出日内交易的合理止损距离、盈亏比与仓位风控建议。' },
];

const TAG_STYLES: Record<TerminalLogEntry['tag'], string> = {
  SYS: 'text-neutral-400',
  MACRO: 'text-sky-400',
  CORR: 'text-violet-400',
  TECH: 'text-cyan-400',
  GEO: 'text-amber-400',
  FLOW: 'text-emerald-400',
  RISK: 'text-rose-400',
  SESSION: 'text-blue-400',
  BACKTEST: 'text-indigo-400',
  VERDICT: 'text-emerald-300 font-semibold',
  USER: 'text-amber-300 font-semibold',
  ERROR: 'text-red-400 font-semibold',
};

export function MacOSTerminal({
  logs,
  isQuerying,
  onSendQuery,
  onClearLogs,
}: MacOSTerminalProps) {
  const [inputValue, setInputValue] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, isQuerying]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed || isQuerying) return;
    setInputValue('');
    onSendQuery(trimmed);
  };

  return (
    <section
      aria-label="macOS 风格 AI 量化推理终端"
      className="flex h-[396px] flex-col rounded-[16px] border border-black/[0.14] bg-[#0B0B0B] text-neutral-100 overflow-hidden"
    >
      {/* Pure Carbon macOS Titlebar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.09] bg-[#121212] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F56]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#FFBD2E]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#27C93F]" />
          </div>
          <span className="font-mono text-[11.5px] font-medium tracking-wide text-neutral-400">
            golddesk — xauusd-quant-reasoning
          </span>
        </div>

        {/* Crisp Monochrome Quick Command Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_COMMANDS.map((cmd) => (
            <button
              key={cmd.label}
              type="button"
              disabled={isQuerying}
              onClick={() => onSendQuery(cmd.prompt)}
              className="rounded-[6px] border border-white/[0.10] bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-neutral-300 transition-colors hover:border-white/[0.26] hover:bg-white/[0.10] hover:text-white disabled:opacity-45 cursor-pointer"
            >
              {cmd.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onClearLogs}
            className="inline-flex items-center gap-1 rounded-[6px] border border-white/[0.10] bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-neutral-400 transition-colors hover:bg-white/[0.10] hover:text-white cursor-pointer"
            title="清空终端记录"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Scrollable Reasoning Trace */}
      <div
        ref={scrollRef}
        className="terminal-scroll flex-1 space-y-2.5 overflow-y-auto px-4 py-3.5 font-mono text-[12px] leading-[1.6] tracking-[0.01em]"
      >
        {logs.map((entry) => {
          const messageColor =
            entry.tone === 'bullish'
              ? 'text-emerald-300'
              : entry.tone === 'bearish'
              ? 'text-rose-300'
              : entry.tone === 'accent'
              ? 'text-neutral-100'
              : entry.tone === 'warning'
              ? 'text-amber-200'
              : entry.tone === 'error'
              ? 'text-red-300'
              : 'text-neutral-300';

          return (
            <div key={entry.id} className="flex flex-col gap-1">
              <div className="flex items-start gap-2.5">
                <span className="shrink-0 text-[11px] text-neutral-500 tabular-nums select-none">
                  {entry.timestamp}
                </span>
                <span className={`shrink-0 text-[11px] ${TAG_STYLES[entry.tag]}`}>
                  [{entry.tag}]
                </span>
                <p className={`whitespace-pre-wrap break-words ${messageColor}`}>
                  {entry.message}
                </p>
              </div>
              {entry.sources && entry.sources.length > 0 && (
                <div className="ml-[108px] flex flex-wrap items-center gap-2 text-[11px] text-neutral-500">
                  <span>信源:</span>
                  {entry.sources.map((src, idx) => (
                    <a
                      key={`${entry.id}-src-${idx}`}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-neutral-300 hover:text-white hover:underline"
                    >
                      <span className="max-w-[180px] truncate">{src.title}</span>
                      <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {isQuerying && (
          <div className="flex items-center gap-2 text-[11.5px] text-neutral-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
            <span>正在调取多智能体推理链与实时宏观检索...</span>
          </div>
        )}
      </div>

      {/* Minimalist Carbon Command Line */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-white/[0.09] bg-[#121212] px-4 py-2.5"
      >
        <span className="font-mono text-[11.5px] font-semibold text-emerald-400 select-none shrink-0">
          golddesk@xauusd %
        </span>
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          disabled={isQuerying}
          placeholder="输入量化指令或询问黄金走势（如：今晚非农怎么影响XAU/USD？）"
          className="flex-1 bg-transparent font-mono text-[12px] text-white placeholder:text-neutral-500 focus:outline-none disabled:opacity-55"
        />
        <button
          type="submit"
          disabled={isQuerying || !inputValue.trim()}
          className="inline-flex items-center gap-1 rounded-[7px] bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#0B0B0B] transition-colors hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer shrink-0"
        >
          <span>执行</span>
          <CornerDownLeft className="h-3 w-3" />
        </button>
      </form>
    </section>
  );
}
