import { useEffect, useState } from 'react';
import { Check, Cpu, ShieldCheck, X, Zap } from 'lucide-react';
import type { AiModelId } from '../types/market';

interface ModelSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentModel: AiModelId;
  apiConnected: boolean;
  onSaveAndRefresh: (model: AiModelId) => void;
}

const MODEL_OPTIONS: Array<{
  id: AiModelId;
  name: string;
  label: string;
  badge: string;
  description: string;
}> = [
  {
    id: 'gemini-4-hydrogen',
    name: 'gemini-4-hydrogen',
    label: 'Gemini 4 Flash',
    badge: '高速低成本 · 默认',
    description: '极速响应与高吞吐，适合高频抓取全球黄金突发快讯与 8 节点实时盯盘。',
  },
  {
    id: 'gemini-4-neon',
    name: 'gemini-4-neon',
    label: 'Gemini 4 Pro',
    badge: '深度量化研判',
    description: '更强的宏观因果推理与跨资产传导分析能力，适合深度策略复盘与关键点位推演。',
  },
];

export function ModelSettingsModal({
  isOpen,
  onClose,
  currentModel,
  apiConnected,
  onSaveAndRefresh,
}: ModelSettingsModalProps) {
  const [selectedModel, setSelectedModel] = useState<AiModelId>(currentModel);

  useEffect(() => {
    if (isOpen) {
      setSelectedModel(currentModel);
    }
  }, [isOpen, currentModel]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/28 p-4 backdrop-blur-md transition-opacity"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[448px] rounded-[18px] border border-black/[0.11] bg-white/96 p-6 shadow-[0_24px_64px_rgba(0,0,0,0.14)] backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="model-settings-title"
              className="text-[16px] font-semibold tracking-[-0.02em] text-[#0B0B0B]"
            >
              AI 引擎与模型设置
            </h2>
            <p className="mt-1 text-[12px] text-[#6E6E6E]">
              选择实时新闻抓取、多智能体矩阵与终端对话使用的 Gemini 模型
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置弹窗"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-transparent text-[#6E6E6E] transition-colors hover:border-black/[0.08] hover:bg-black/[0.03] hover:text-[#0B0B0B] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Server-side Managed API Status */}
        <div className="mt-5 rounded-[12px] border border-black/[0.08] bg-[#FAFAFA] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className={`h-4 w-4 ${apiConnected ? 'text-[#12A150]' : 'text-[#D97706]'}`}
              />
              <span className="text-[12px] font-semibold text-[#0B0B0B]">
                服务端 API 凭证状态
              </span>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium ${
                apiConnected ? 'text-[#12A150]' : 'text-[#B45309]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiConnected ? 'bg-[#12A150] animate-live-dot' : 'bg-[#D97706]'
                }`}
                aria-hidden="true"
              />
              <span>{apiConnected ? '已连接付费 API' : '等待服务端配置'}</span>
            </span>
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#6E6E6E]">
            API Key 由服务端环境变量安全托管，绝不存储于浏览器本地。如需变更配额，请前往右上角{' '}
            <strong className="font-semibold text-[#0B0B0B]">Settings &gt; Secrets</strong>。
          </p>
        </div>

        {/* Model Selector Dropdown */}
        <div className="mt-4">
          <label
            htmlFor="ai-model-select"
            className="block text-[12px] font-medium text-[#0B0B0B]"
          >
            模型切换
          </label>
          <select
            id="ai-model-select"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value as AiModelId)}
            className="mt-1.5 w-full rounded-[10px] border border-black/[0.14] bg-white px-3 py-2 font-mono text-[12px] font-medium text-[#0B0B0B] transition-colors focus:border-[#0B0B0B] focus:outline-none cursor-pointer"
          >
            <option value="gemini-4-hydrogen">Gemini 4 Flash (gemini-4-hydrogen) · 高速高频快讯</option>
            <option value="gemini-4-neon">Gemini 4 Pro (gemini-4-neon) · 深度量化研判</option>
          </select>
        </div>

        {/* Crisp Monochrome Option Cards */}
        <div className="mt-3 space-y-2">
          {MODEL_OPTIONS.map((opt) => {
            const active = selectedModel === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedModel(opt.id)}
                className={`flex w-full items-start gap-3 rounded-[12px] border p-3 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-[#0B0B0B] bg-black/[0.025]'
                    : 'border-black/[0.09] bg-white hover:border-black/[0.20] hover:bg-black/[0.015]'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border ${
                    active
                      ? 'border-[#0B0B0B] bg-[#0B0B0B] text-white'
                      : 'border-black/[0.09] bg-[#FAFAFA] text-[#5C5C5C]'
                  }`}
                >
                  {opt.id === 'gemini-4-hydrogen' ? (
                    <Zap className="h-3.5 w-3.5" />
                  ) : (
                    <Cpu className="h-3.5 w-3.5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-[#0B0B0B]">
                      {opt.label}{' '}
                      <span className="font-mono text-[11px] font-normal text-[#7A7A7A]">
                        {opt.name}
                      </span>
                    </span>
                    <span className="text-[11px] text-[#7A7A7A] shrink-0">{opt.badge}</span>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[#5C5C5C]">
                    {opt.description}
                  </p>
                </div>
                {active && (
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0B0B0B]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Actions */}
        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[9px] border border-black/[0.11] bg-white px-3.5 py-2 text-[12px] font-medium text-[#5C5C5C] transition-colors hover:bg-black/[0.03] hover:text-[#0B0B0B] cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveAndRefresh(selectedModel);
              onClose();
            }}
            className="rounded-[9px] bg-[#0B0B0B] px-4 py-2 text-[12px] font-medium text-white transition-all hover:bg-[#262626] active:scale-[0.98] cursor-pointer"
          >
            保存并刷新快讯
          </button>
        </div>
      </div>
    </div>
  );
}
