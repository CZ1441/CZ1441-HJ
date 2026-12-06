import { ArrowUpRight } from 'lucide-react';
import type { AgentNodeState } from '../types/market';

interface AgentsMatrixProps {
  agents: AgentNodeState[];
  isAnalyzing: boolean;
  activeAgentId: string | null;
  onSelectAgent: (agent: AgentNodeState) => void;
}

const DEFAULT_AGENT_SKELETONS: Array<{
  id: string;
  code: string;
  name: string;
  subtitle: string;
}> = [
  { id: 'agent-01', code: '01', name: '宏观数据监控', subtitle: 'CPI / 非农 / 美联储' },
  { id: 'agent-02', code: '02', name: '美元美债联动', subtitle: 'DXY & US10Y 负相关' },
  { id: 'agent-03', code: '03', name: '多周期共振', subtitle: 'M5 / H1 / H4 MA60' },
  { id: 'agent-04', code: '04', name: '地缘突发爬虫', subtitle: '避险事件实时触发' },
  { id: 'agent-05', code: '05', name: '盘口异动雷达', subtitle: '大单扫盘与流动性' },
  { id: 'agent-06', code: '06', name: '波动率风控', subtitle: 'ATR 止损与对冲' },
  { id: 'agent-07', code: '07', name: '亚欧美盘换手', subtitle: '主力资金时段切换' },
  { id: 'agent-08', code: '08', name: '历史回测匹配', subtitle: '相似形态胜率测算' },
];

export function AgentsMatrix({
  agents,
  isAnalyzing,
  activeAgentId,
  onSelectAgent,
}: AgentsMatrixProps) {
  const displayList: AgentNodeState[] =
    agents.length >= 8
      ? agents.slice(0, 8)
      : DEFAULT_AGENT_SKELETONS.map((def, idx) => {
          const match = agents[idx];
          if (match) return match;
          return {
            ...def,
            status: 'scanning',
            signal: 'neutral',
            signalLabel: isAnalyzing ? '推演中' : '待同步',
            metric: '--',
            summary: '正在拉取实时行情与宏观信号进行多节点并行推理...',
            updatedAt: '--:--:--',
          };
        });

  return (
    <section aria-label="AI 多智能体矩阵状态栏" className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#0B0B0B]">
            多智能体监控矩阵
          </h2>
          <span className="text-[12px] text-[#7A7A7A]">
            8 个并行量化节点 · 点击卡片可在终端深度复核
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#7A7A7A] tabular-nums">
          {isAnalyzing ? 'SYNCING 8 NODES...' : '8 / 8 ACTIVE'}
        </span>
      </div>

      {/* Signature recent.design Architectural Hairline Matrix (2x4 connected grid) */}
      <div className="grid grid-cols-1 gap-[1px] overflow-hidden rounded-[16px] border border-black/[0.09] bg-black/[0.08] sm:grid-cols-2 lg:grid-cols-4">
        {displayList.map((agent, idx) => {
          const isSelected = activeAgentId === agent.id;
          const indexLabel = String(idx + 1).padStart(2, '0');

          const dotColor =
            agent.signal === 'bullish'
              ? 'bg-[#12A150]'
              : agent.signal === 'bearish'
              ? 'bg-[#E53935]'
              : agent.signal === 'warning'
              ? 'bg-[#D97706]'
              : 'bg-[#2962FF]';

          const signalColor =
            agent.signal === 'bullish'
              ? 'text-[#12A150]'
              : agent.signal === 'bearish'
              ? 'text-[#E53935]'
              : agent.signal === 'warning'
              ? 'text-[#B45309]'
              : 'text-[#5C5C5C]';

          return (
            <button
              key={agent.id}
              type="button"
              onClick={() => onSelectAgent(agent)}
              className={`group flex flex-col justify-between p-4 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0B0B0B] ${
                isSelected ? 'bg-[#F5F5F5]' : 'bg-white hover:bg-[#FAFAFA]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor} animate-live-dot`}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[11px] text-[#8C8C8C] tabular-nums shrink-0">
                      {indexLabel}
                    </span>
                    <span className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[#0B0B0B]">
                      {agent.name}
                    </span>
                  </div>

                  <span className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${signalColor}`}>
                    {agent.signalLabel}
                  </span>
                </div>

                <p className="mt-1 truncate text-[11px] text-[#8C8C8C]">{agent.subtitle}</p>

                <p className="mt-2.5 line-clamp-2 text-[12px] leading-[1.5] text-[#404040]">
                  {agent.summary}
                </p>
              </div>

              <div className="mt-3.5 flex items-center justify-between border-t border-black/[0.06] pt-2.5">
                <span className="font-mono text-[11.5px] font-semibold text-[#0B0B0B] tabular-nums truncate">
                  {agent.metric}
                </span>
                <span className="inline-flex items-center gap-0.5 font-mono text-[10.5px] text-[#8C8C8C] tabular-nums shrink-0 group-hover:text-[#0B0B0B] transition-colors">
                  <span>{agent.updatedAt}</span>
                  <ArrowUpRight className="h-3 w-3" />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
