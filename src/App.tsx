import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AgentNodeState,
  AiModelId,
  BreakingNewsItem,
  ChartEventMarker,
  CorrelatedAsset,
  KeyLevel,
  MarketSnapshot,
  QuantAnalysisPayload,
  TerminalLogEntry,
  Timeframe,
} from './types/market';
import { TopHeader } from './components/TopHeader';
import { MainChartSection } from './components/MainChartSection';
import { NewsTickerPanel } from './components/NewsTickerPanel';
import { AgentsMatrix } from './components/AgentsMatrix';
import { CorrelatedAssetsPanel } from './components/CorrelatedAssetsPanel';
import { MacOSTerminal } from './components/MacOSTerminal';
import { ModelSettingsModal } from './components/ModelSettingsModal';

const MODEL_STORAGE_KEY = 'golddesk_ai_model';

function loadSavedModel(): AiModelId {
  if (typeof window === 'undefined') return 'gemini-4-hydrogen';
  const saved = window.localStorage.getItem(MODEL_STORAGE_KEY);
  return saved === 'gemini-4-neon' ? 'gemini-4-neon' : 'gemini-4-hydrogen';
}

function nowClock(): string {
  return new Date().toTimeString().slice(0, 8);
}

function makeLogId(): string {
  return `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [timeframe, setTimeframe] = useState<Timeframe>('M15');
  const [aiModel, setAiModel] = useState<AiModelId>(() => loadSavedModel());
  const [apiConnected, setApiConnected] = useState<boolean>(true);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(null);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [priceFlash, setPriceFlash] = useState<'up' | 'down' | null>(null);

  const [news, setNews] = useState<BreakingNewsItem[]>([]);
  const [newsLoading, setNewsLoading] = useState<boolean>(false);
  const [newsError, setNewsError] = useState<string | null>(null);
  const [onlyHighImpact, setOnlyHighImpact] = useState<boolean>(false);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(false);
  const [selectedNewsId, setSelectedNewsId] = useState<string | null>(null);

  const [agents, setAgents] = useState<AgentNodeState[]>([]);
  const [levels, setLevels] = useState<KeyLevel[]>([]);
  const [chartMarkers, setChartMarkers] = useState<ChartEventMarker[]>([]);
  const [aiLongRatio, setAiLongRatio] = useState<number | null>(null);
  const [biasSummary, setBiasSummary] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null);

  const [terminalQuerying, setTerminalQuerying] = useState<boolean>(false);
  const [logs, setLogs] = useState<TerminalLogEntry[]>([
    {
      id: 'init-1',
      timestamp: nowClock(),
      tag: 'SYS',
      message: 'GoldDesk AI 国际现货黄金（XAU/USD）量化终端已就绪，正在连接实时行情源与 8 节点多智能体引擎...',
      tone: 'accent',
    },
  ]);

  const prevPriceRef = useRef<number | null>(null);
  const spokenIdsRef = useRef<Set<string>>(new Set());
  const hasBootstrappedAiRef = useRef<boolean>(false);
  const snapshotRef = useRef<MarketSnapshot | null>(null);
  const newsRef = useRef<BreakingNewsItem[]>([]);
  const aiModelRef = useRef<AiModelId>(aiModel);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    newsRef.current = news;
  }, [news]);

  useEffect(() => {
    aiModelRef.current = aiModel;
  }, [aiModel]);

  useEffect(() => {
    fetch('/api/ai/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { connected?: boolean } | null) => {
        if (data && typeof data.connected === 'boolean') {
          setApiConnected(data.connected);
        }
      })
      .catch(() => {
        // Keep current status on transient network check
      });
  }, []);

  const appendLogs = useCallback((entries: Omit<TerminalLogEntry, 'id' | 'timestamp'>[]) => {
    const ts = nowClock();
    setLogs((prev) => [
      ...prev.slice(-60),
      ...entries.map((entry) => ({
        ...entry,
        id: makeLogId(),
        timestamp: ts,
      })),
    ]);
  }, []);

  const speakNewsItem = useCallback((item: BreakingNewsItem) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const text = `黄金快讯，${item.impactTag}。${item.headline}。AI 研判：${item.aiLogic}`;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'zh-CN';
      utterance.rate = 1.05;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech API blocked or unavailable in browser
    }
  }, []);

  useEffect(() => {
    if (!voiceEnabled || news.length === 0) return;
    const topHigh = news.find((n) => n.stars === 3 && !spokenIdsRef.current.has(n.id));
    if (topHigh) {
      spokenIdsRef.current.add(topHigh.id);
      speakNewsItem(topHigh);
    }
  }, [voiceEnabled, news, speakNewsItem]);

  const fetchMarket = useCallback(
    async (tf: Timeframe, silent = false): Promise<MarketSnapshot | null> => {
      try {
        const res = await fetch(`/api/market/snapshot?tf=${encodeURIComponent(tf)}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || '行情接口返回异常');
        }
        const snap = data as MarketSnapshot;

        if (prevPriceRef.current !== null && snap.spotPrice !== prevPriceRef.current) {
          setPriceFlash(snap.spotPrice > prevPriceRef.current ? 'up' : 'down');
          window.setTimeout(() => setPriceFlash(null), 650);
        }
        prevPriceRef.current = snap.spotPrice;

        setSnapshot(snap);
        setMarketError(null);

        if (!silent) {
          appendLogs([
            {
              tag: 'SYS',
              message: `实时行情同步完成：XAU/USD $${snap.spotPrice.toFixed(2)} (${snap.change >= 0 ? '+' : ''}${snap.changePercent.toFixed(2)}%) · ${tf} ATR(14)=$${snap.atr14.toFixed(2)} · 来源 ${snap.dataSource}`,
              tone: snap.change >= 0 ? 'bullish' : 'bearish',
            },
          ]);
        }
        return snap;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '行情数据获取失败';
        setMarketError(msg);
        if (!silent) {
          appendLogs([{ tag: 'ERROR', message: msg, tone: 'error' }]);
        }
        return null;
      }
    },
    [appendLogs]
  );

  const fetchBreakingNews = useCallback(
    async (
      snapOverride?: MarketSnapshot | null,
      modelOverride?: AiModelId
    ): Promise<BreakingNewsItem[]> => {
      setNewsLoading(true);
      setNewsError(null);
      const activeSnap = snapOverride ?? snapshotRef.current;
      const activeModel = modelOverride ?? aiModelRef.current;
      const dxy = activeSnap?.correlated.find((a) => a.id === 'dxy');
      const us10y = activeSnap?.correlated.find((a) => a.id === 'us10y');

      try {
        const res = await fetch('/api/ai/news-scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            spotPrice: activeSnap?.spotPrice,
            changePercent: activeSnap?.changePercent,
            dxyPrice: dxy?.price,
            us10yPrice: us10y?.price,
            model: activeModel,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || '实时黄金快讯扫描失败');
        }
        const items = (data.items ?? []) as BreakingNewsItem[];
        setNews(items);
        appendLogs([
          {
            tag: 'MACRO',
            message: `[${activeModel}] 已检索 ${items.length} 条黄金直接相关实时快讯（其中 ★★★ 重大消息 ${items.filter((i) => i.stars === 3).length} 条），情绪与因果链已标注完成。`,
            tone: 'accent',
          },
        ]);
        return items;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '快讯扫描失败';
        setNewsError(msg);
        appendLogs([{ tag: 'ERROR', message: `新闻扫描异常：${msg}`, tone: 'error' }]);
        return [];
      } finally {
        setNewsLoading(false);
      }
    },
    [appendLogs]
  );

  const runAgentsAnalysis = useCallback(
    async (
      snapOverride?: MarketSnapshot | null,
      newsOverride?: BreakingNewsItem[],
      modelOverride?: AiModelId
    ) => {
      const activeSnap = snapOverride ?? snapshotRef.current;
      if (!activeSnap) return;
      const activeModel = modelOverride ?? aiModelRef.current;
      setIsAnalyzing(true);
      try {
        const res = await fetch('/api/ai/agents-analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            snapshot: activeSnap,
            news: newsOverride ?? newsRef.current,
            model: activeModel,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || '多智能体矩阵推演失败');
        }
        const payload = data as QuantAnalysisPayload;
        setAgents(payload.agents);
        setLevels(payload.levels);
        setChartMarkers(payload.chartMarkers);
        setAiLongRatio(payload.longRatio);
        setBiasSummary(payload.biasSummary);

        if (payload.terminalLogs && payload.terminalLogs.length > 0) {
          appendLogs(
            payload.terminalLogs.map((l) => ({
              tag: l.tag,
              message: l.message,
              tone: l.tone,
            }))
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI 量化推理失败';
        appendLogs([{ tag: 'ERROR', message: msg, tone: 'error' }]);
      } finally {
        setIsAnalyzing(false);
      }
    },
    [appendLogs]
  );

  const handleTerminalQuery = useCallback(
    async (query: string) => {
      appendLogs([{ tag: 'USER', message: query, tone: 'warning' }]);
      setTerminalQuerying(true);
      try {
        const res = await fetch('/api/ai/terminal-query', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query,
            snapshot: snapshotRef.current,
            news: newsRef.current,
            model: aiModelRef.current,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || '终端推理响应失败');
        }
        appendLogs([
          {
            tag: 'VERDICT',
            message: data.reply,
            tone: 'accent',
            sources: data.sources,
          },
        ]);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '终端查询失败';
        appendLogs([{ tag: 'ERROR', message: msg, tone: 'error' }]);
      } finally {
        setTerminalQuerying(false);
      }
    },
    [appendLogs]
  );

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      const snap = await fetchMarket(timeframe, false);
      if (cancelled || !snap) return;

      if (!hasBootstrappedAiRef.current) {
        hasBootstrappedAiRef.current = true;
        const fetchedNews = await fetchBreakingNews(snap);
        if (!cancelled) {
          await runAgentsAnalysis(snap, fetchedNews);
        }
      } else {
        await runAgentsAnalysis(snap);
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [timeframe, fetchMarket, fetchBreakingNews, runAgentsAnalysis]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      fetchMarket(timeframe, true);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [timeframe, fetchMarket]);

  const handleRefreshAll = async () => {
    const snap = await fetchMarket(timeframe, false);
    const freshNews = await fetchBreakingNews(snap);
    if (snap) {
      await runAgentsAnalysis(snap, freshNews);
    }
  };

  const handleSaveModelAndRefresh = async (nextModel: AiModelId) => {
    setAiModel(nextModel);
    aiModelRef.current = nextModel;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(MODEL_STORAGE_KEY, nextModel);
    }
    setNewsError(null);
    appendLogs([
      {
        tag: 'SYS',
        message: `AI 引擎已切换至 ${nextModel}，正在清除历史报错并重新抓取实时黄金快讯与多智能体研判...`,
        tone: 'accent',
      },
    ]);
    const activeSnap = snapshotRef.current ?? (await fetchMarket(timeframe, true));
    const freshNews = await fetchBreakingNews(activeSnap, nextModel);
    if (activeSnap) {
      await runAgentsAnalysis(activeSnap, freshNews, nextModel);
    }
  };

  const handleSelectNewsForTerminal = (item: BreakingNewsItem) => {
    setSelectedNewsId(item.id);
    handleTerminalQuery(
      `请深度剖析这条黄金突发消息对 XAU/USD 短线（${timeframe}）的量化冲击与应对策略：[${item.source} · ${item.impactTag}] ${item.headline}`
    );
  };

  const handleSelectAgent = (agent: AgentNodeState) => {
    setActiveAgentId(agent.id);
    handleTerminalQuery(
      `请调取 ${agent.code}（${agent.name} - ${agent.subtitle}）的详细量化诊断：当前信号为「${agent.signalLabel}」，指标「${agent.metric}」，请给出进一步验证条件与失效价位。`
    );
  };

  const handleInspectAsset = (asset: CorrelatedAsset) => {
    handleTerminalQuery(
      `当前 ${asset.symbol}（${asset.name}）报价 ${asset.price}${asset.unit ?? ''}（日内 ${asset.changePercent >= 0 ? '+' : ''}${asset.changePercent}%），与黄金相关性 r=${asset.correlation}。请分析该资产当前异动对 XAU/USD 的具体价格传导逻辑。`
    );
  };

  const handleMarkerClick = (marker: ChartEventMarker) => {
    handleTerminalQuery(
      `图表标注信号「${marker.label}」（参考价 $${marker.price.toFixed(2)}）已触发，请评估该价位附近的多空博弈结构与止损位设置。`
    );
  };

  const handleClearLogs = () => {
    setLogs([
      {
        id: makeLogId(),
        timestamp: nowClock(),
        tag: 'SYS',
        message: '终端输出已清空，等待下一条量化指令...',
        tone: 'neutral',
      },
    ]);
  };

  const isUp = (snapshot?.change ?? 0) >= 0;
  const dxy = snapshot?.correlated.find((a) => a.id === 'dxy');
  const us10y = snapshot?.correlated.find((a) => a.id === 'us10y');

  return (
    <div className="min-h-screen bg-[#FCFCFC] text-[#0B0B0B]">
      {/* Minimalist Top Bar */}
      <TopHeader
        timeframe={timeframe}
        onTimeframeChange={setTimeframe}
        snapshot={snapshot}
        priceFlash={priceFlash}
        isRefreshing={isAnalyzing || newsLoading}
        onRefreshAll={handleRefreshAll}
        aiModel={aiModel}
        apiConnected={apiConnected}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Frosted Glass Model Settings Modal */}
      <ModelSettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        currentModel={aiModel}
        apiConnected={apiConnected}
        onSaveAndRefresh={handleSaveModelAndRefresh}
      />

      {/* Gallery Canvas */}
      <main className="mx-auto max-w-[1440px] space-y-6 px-5 py-7 sm:px-8">
        {/* Signature recent.design Editorial Page Header */}
        <section
          aria-label="现货黄金实时总览"
          className="flex flex-col gap-5 pb-2 md:flex-row md:items-end md:justify-between"
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h1 className="text-[32px] leading-[1.1] font-semibold tracking-[-0.035em] text-[#0B0B0B] sm:text-[38px]">
                Spot Gold
              </h1>
              <div
                className={`inline-flex items-baseline gap-2.5 rounded-lg px-1.5 py-0.5 font-mono tabular-nums ${
                  priceFlash === 'up'
                    ? 'flash-tick-up'
                    : priceFlash === 'down'
                    ? 'flash-tick-down'
                    : ''
                }`}
              >
                <span className="text-[28px] leading-none font-semibold tracking-[-0.03em] text-[#0B0B0B] sm:text-[34px]">
                  {snapshot
                    ? `$${snapshot.spotPrice.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}`
                    : '$--,---.--'}
                </span>
                {snapshot && (
                  <span
                    className={`text-[13px] font-semibold ${
                      isUp ? 'text-[#12A150]' : 'text-[#E53935]'
                    }`}
                  >
                    {isUp ? '▲ +' : '▼ '}
                    {snapshot.change.toFixed(2)} ({isUp ? '+' : ''}
                    {snapshot.changePercent.toFixed(2)}%)
                  </span>
                )}
              </div>
            </div>
            <p className="text-[13px] text-[#6E6E6E]">
              XAU/USD 国际现货黄金实时量化终端 · {snapshot?.session.name ?? '全球跨市场流动性同步'}
            </p>
          </div>

          {/* Right Compact Macro Reference Strip (recent.design sponsor/bar cadence) */}
          <div className="flex flex-wrap items-center gap-2">
            {dxy && (
              <button
                type="button"
                onClick={() => handleInspectAsset(dxy)}
                className="inline-flex items-center gap-2 rounded-[10px] border border-black/[0.09] bg-white px-3 py-2 text-left transition-colors hover:border-black/[0.22] cursor-pointer"
              >
                <span className="text-[11px] font-medium text-[#7A7A7A]">DXY 美元</span>
                <span className="font-mono text-[12px] font-semibold text-[#0B0B0B] tabular-nums">
                  {dxy.price.toFixed(2)}
                </span>
                <span
                  className={`font-mono text-[11px] font-medium tabular-nums ${
                    dxy.changePercent >= 0 ? 'text-[#E53935]' : 'text-[#12A150]'
                  }`}
                >
                  {dxy.changePercent >= 0 ? '▲' : '▼'}
                  {Math.abs(dxy.changePercent).toFixed(2)}%
                </span>
              </button>
            )}

            {us10y && (
              <button
                type="button"
                onClick={() => handleInspectAsset(us10y)}
                className="inline-flex items-center gap-2 rounded-[10px] border border-black/[0.09] bg-white px-3 py-2 text-left transition-colors hover:border-black/[0.22] cursor-pointer"
              >
                <span className="text-[11px] font-medium text-[#7A7A7A]">US10Y 美债</span>
                <span className="font-mono text-[12px] font-semibold text-[#0B0B0B] tabular-nums">
                  {us10y.price.toFixed(3)}%
                </span>
                <span
                  className={`font-mono text-[11px] font-medium tabular-nums ${
                    us10y.changePercent >= 0 ? 'text-[#E53935]' : 'text-[#12A150]'
                  }`}
                >
                  {us10y.changePercent >= 0 ? '▲' : '▼'}
                  {Math.abs(us10y.changePercent).toFixed(2)}%
                </span>
              </button>
            )}
          </div>
        </section>

        {/* Row 1: Main Chart (65%) + Breaking News Timeline (35%) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
          <div className="lg:col-span-8">
            <MainChartSection
              snapshot={snapshot}
              timeframe={timeframe}
              priceFlash={priceFlash}
              levels={levels}
              chartMarkers={chartMarkers}
              aiLongRatio={aiLongRatio}
              biasSummary={biasSummary}
              marketError={marketError}
              onRetryMarket={() => fetchMarket(timeframe, false)}
              onMarkerClick={handleMarkerClick}
            />
          </div>

          <div className="lg:col-span-4">
            <NewsTickerPanel
              news={news}
              isLoading={newsLoading}
              error={newsError}
              onlyHighImpact={onlyHighImpact}
              onToggleHighImpact={() => setOnlyHighImpact((prev) => !prev)}
              voiceEnabled={voiceEnabled}
              onToggleVoice={() => {
                setVoiceEnabled((prev) => {
                  const next = !prev;
                  if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                  }
                  return next;
                });
              }}
              onRefreshNews={() => fetchBreakingNews()}
              onSpeakItem={speakNewsItem}
              onSelectNewsForTerminal={handleSelectNewsForTerminal}
              selectedNewsId={selectedNewsId}
            />
          </div>
        </div>

        {/* Row 2: 2x4 Architectural Hairline Multi-Agent Matrix */}
        <AgentsMatrix
          agents={agents}
          isAnalyzing={isAnalyzing}
          activeAgentId={activeAgentId}
          onSelectAgent={handleSelectAgent}
        />

        {/* Row 3: Cross-Asset Hairline Table + Carbon macOS AI Terminal */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
          <div className="lg:col-span-5">
            <CorrelatedAssetsPanel
              assets={snapshot?.correlated ?? []}
              onInspectAsset={handleInspectAsset}
            />
          </div>
          <div className="lg:col-span-7">
            <MacOSTerminal
              logs={logs}
              isQuerying={terminalQuerying || isAnalyzing}
              onSendQuery={handleTerminalQuery}
              onClearLogs={handleClearLogs}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
