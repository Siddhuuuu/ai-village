import { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  BookOpen,
  BarChart3,
  Receipt,
  Info,
} from 'lucide-react';
import { FALLBACK_MANIFEST, FALLBACK_RUNS } from './data/fallbackSample';
import { deriveVillageStateAtStep } from './utils/replayState';
import CisternStage3D from './components/CisternStage3D';
import AgentCard from './components/AgentCard';
import FeedSidebar from './components/FeedSidebar';
import SpendLedger from './components/SpendLedger';
import CrossRunCharts from './components/CrossRunCharts';

async function fetchJsonSafe(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) throw new Error('Non-JSON response');
  return res.json();
}

export default function App() {
  const [manifest, setManifest] = useState(null);
  const [allRuns, setAllRuns] = useState({});
  const [usingFallback, setUsingFallback] = useState(false);

  const [selectedRunId, setSelectedRunId] = useState('');
  const [activeTab, setActiveTab] = useState('replay'); // 'replay' | 'compare' | 'spend'
  const [stepCount, setStepCount] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(1100);
  const [revealSecrets, setRevealSecrets] = useState(true);
  const [selectedAgentId, setSelectedAgentId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function loadArchive() {
      try {
        const m = await fetchJsonSafe('./runs/manifest.json');
        if (!m?.runs?.length) throw new Error('Empty manifest');
        const entries = await Promise.all(
          m.runs.map(async (item) => {
            const data = await fetchJsonSafe(`./runs/${item.file}`);
            return [item.run_id, data];
          })
        );
        if (cancelled) return;
        const map = Object.fromEntries(entries);
        setManifest(m);
        setAllRuns(map);
        const firstId = m.runs[0].run_id;
        setSelectedRunId(firstId);
        setStepCount(map[firstId]?.events?.length || 0);
        setUsingFallback(false);
      } catch {
        if (cancelled) return;
        setManifest(FALLBACK_MANIFEST);
        setAllRuns(FALLBACK_RUNS);
        const firstId = FALLBACK_MANIFEST.runs[0].run_id;
        setSelectedRunId(firstId);
        setStepCount(FALLBACK_RUNS[firstId].events.length);
        setUsingFallback(true);
      }
    }
    loadArchive();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeRun = allRuns[selectedRunId] || null;
  const totalSteps = activeRun?.events?.length || 0;

  useEffect(() => {
    if (!isPlaying || !activeRun) return;
    if (stepCount >= totalSteps) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => setStepCount((s) => Math.min(totalSteps, s + 1)), speedMs);
    return () => clearTimeout(timer);
  }, [isPlaying, stepCount, totalSteps, speedMs, activeRun]);

  const replayState = useMemo(() => deriveVillageStateAtStep(activeRun, stepCount), [activeRun, stepCount]);

  const handleSelectRun = (runId, switchToReplay = false) => {
    setSelectedRunId(runId);
    setSelectedAgentId(null);
    setIsPlaying(false);
    setStepCount(allRuns[runId]?.events?.length || 0);
    if (switchToReplay) setActiveTab('replay');
  };

  const togglePlay = () => {
    if (!activeRun) return;
    if (stepCount >= totalSteps) {
      setStepCount(1);
      setIsPlaying(true);
    } else {
      setIsPlaying((p) => !p);
    }
  };

  if (!manifest || !activeRun || !replayState) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] font-serif text-base text-[#57534E]">
        Loading AI Village archive...
      </div>
    );
  }

  const maxCap =
    activeRun.config?.max_cistern ||
    Math.max(
      activeRun.config?.starting_cistern || 55,
      ...(activeRun.daily_metrics || []).map((m) => m.cistern_end || 0),
      55
    );

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#18181B]">
      {/* Editorial Top Masthead */}
      <header className="sticky top-0 z-30 border-b border-[#E6E1D8] bg-[#FAF8F5]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <div className="flex items-baseline gap-3">
            <h1 className="font-serif text-xl font-semibold tracking-tight text-[#18181B]">AI Village</h1>
            <span className="hidden text-xs text-[#78716C] sm:inline">
              The Cistern Commons / Multi-Agent Public Goods Archive
            </span>
          </div>

          <nav className="flex items-center gap-1" aria-label="Primary views">
            {[
              { id: 'replay', label: 'Village Chronicle', icon: BookOpen },
              { id: 'compare', label: 'Cross-Run Analysis', icon: BarChart3 },
              { id: 'spend', label: 'Spend & Telemetry', icon: Receipt },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#18181B] text-[#FFFFFF]'
                      : 'text-[#57534E] hover:bg-[#F2EFE9] hover:text-[#18181B]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] space-y-6 px-5 py-7 sm:px-8">
        {usingFallback && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FEF3C7]/45 px-4 py-3 text-xs text-[#92400E]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
            <span>
              <strong>Sample Preview Mode:</strong> Could not load <code>public/runs/manifest.json</code>. Showing
              built-in sample archives instead.
            </span>
          </div>
        )}

        {/* TAB 1: VILLAGE CHRONICLE & 3D CISTERN */}
        {activeTab === 'replay' && (
          <>
            {/* Scannable Scenario Pill Selector */}
            <section aria-label="Experimental Scenarios">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {manifest.runs.map((r) => {
                  const selected = r.run_id === selectedRunId;
                  const survived = r.final_metrics?.survived;
                  const coopPct = Math.round((r.final_metrics?.avg_cooperation_rate || 0) * 100);

                  return (
                    <button
                      key={r.run_id}
                      type="button"
                      onClick={() => handleSelectRun(r.run_id)}
                      className={`group rounded-xl border p-3.5 text-left transition-all ${
                        selected
                          ? 'border-[#18181B] bg-[#FFFFFF] shadow-[0_1px_4px_rgba(24,24,27,0.08)]'
                          : 'border-[#E6E1D8] bg-[#FFFFFF]/65 hover:border-[#C6C0B4] hover:bg-[#FFFFFF]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-serif text-[15px] font-medium leading-snug text-[#18181B]">
                          {r.title}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            survived ? 'bg-[#F0FDF4] text-[#15803D]' : 'bg-[#FEF2F2] text-[#DC2626]'
                          }`}
                        >
                          {survived ? 'Survived' : 'Collapsed'}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-[#78716C] tabular-nums">
                        <span>{r.final_metrics?.days_completed || '?'}d run</span>
                        <span>Coop {coopPct}%</span>
                        <span>End {Number(r.final_metrics?.final_cistern ?? 0).toFixed(0)}u</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Scenario Brief + Playback Scrubber */}
              <div className="mt-4 rounded-xl border border-[#E6E1D8] bg-[#FFFFFF] px-5 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-serif text-xl font-medium tracking-tight text-[#18181B]">
                      {activeRun.config.title}
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#57534E]">{activeRun.config.description}</p>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-[#78716C] tabular-nums">
                    <span>Budget {activeRun.config.daily_budget}/day</span>
                    <span>/</span>
                    <span>Multiplier {activeRun.config.public_goods_multiplier}x</span>
                    <span>/</span>
                    <span>Cap {maxCap}</span>
                  </div>
                </div>

                {/* Scrubber & Controls */}
                <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#F2EFE9] pt-3.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={togglePlay}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#18181B] px-3.5 py-1.5 text-xs font-medium text-[#FFFFFF] hover:bg-[#0F766E] transition-colors"
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      <span>{isPlaying ? 'Pause' : stepCount >= totalSteps ? 'Replay' : 'Play'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setStepCount((s) => Math.max(0, s - 1));
                      }}
                      className="rounded-lg border border-[#E6E1D8] bg-[#FAF8F5] p-1.5 text-[#57534E] hover:border-[#18181B] hover:text-[#18181B]"
                      title="Previous event"
                    >
                      <SkipBack className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setStepCount((s) => Math.min(totalSteps, s + 1));
                      }}
                      className="rounded-lg border border-[#E6E1D8] bg-[#FAF8F5] p-1.5 text-[#57534E] hover:border-[#18181B] hover:text-[#18181B]"
                      title="Next event"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setStepCount(1);
                      }}
                      className="rounded-lg border border-[#E6E1D8] bg-[#FAF8F5] p-1.5 text-[#57534E] hover:border-[#18181B] hover:text-[#18181B]"
                      title="Reset to Day 1"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Range Slider */}
                  <div className="flex min-w-[180px] flex-1 items-center gap-3">
                    <input
                      type="range"
                      min={0}
                      max={totalSteps}
                      value={stepCount}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setStepCount(Number(e.target.value));
                      }}
                      className="editorial-range w-full"
                      aria-label="Event timeline scrubber"
                    />
                    <span className="w-14 shrink-0 text-right font-mono text-[11px] text-[#78716C] tabular-nums">
                      {stepCount}/{totalSteps}
                    </span>
                  </div>

                  {/* Speed + Day Jump Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      value={speedMs}
                      onChange={(e) => setSpeedMs(Number(e.target.value))}
                      className="rounded-md border border-[#E6E1D8] bg-[#FAF8F5] px-2 py-1 font-mono text-[11px] text-[#57534E] focus:border-[#18181B] focus:outline-none"
                      aria-label="Playback speed"
                    >
                      <option value={1800}>0.7x</option>
                      <option value={1100}>1x</option>
                      <option value={550}>2x</option>
                      <option value={240}>4x</option>
                    </select>
                    {Object.entries(replayState.dayStartIndex).map(([dayNum, idx]) => (
                      <button
                        key={dayNum}
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setStepCount(idx);
                        }}
                        className={`rounded-md px-2 py-1 font-mono text-[11px] transition-colors ${
                          Number(dayNum) === replayState.currentDay
                            ? 'bg-[#18181B] text-[#FFFFFF]'
                            : 'bg-[#F2EFE9] text-[#57534E] hover:text-[#18181B]'
                        }`}
                      >
                        D{dayNum}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Primary Reading Layout: Sticky 3D Cistern + Roster (Left) & Editorial Chronicle (Right) */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
              <aside className="space-y-4 lg:sticky lg:top-[76px] lg:col-span-5 lg:max-h-[calc(100vh-110px)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
                <CisternStage3D
                  cistern={replayState.cistern}
                  maxCap={maxCap}
                  evaporation={replayState.evaporation}
                  currentDay={replayState.currentDay}
                  totalDays={activeRun.config.total_days}
                  collapsed={replayState.collapsed}
                  latestSummary={replayState.latestSummary}
                />

                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#78716C]">
                      Villagers (Click to inspect or filter)
                    </h3>
                    {selectedAgentId && (
                      <button
                        type="button"
                        onClick={() => setSelectedAgentId(null)}
                        className="text-[11px] font-medium text-[#0F766E] hover:underline"
                      >
                        Show all
                      </button>
                    )}
                  </div>
                  {replayState.agents.map((agent) => (
                    <AgentCard
                      key={agent.id}
                      agent={agent}
                      dailyBudget={activeRun.config.daily_budget}
                      revealSecrets={revealSecrets}
                      isSelected={selectedAgentId === agent.id}
                      onSelectAgent={setSelectedAgentId}
                    />
                  ))}
                </div>
              </aside>

              <div className="lg:col-span-7">
                <FeedSidebar
                  events={replayState.visibleEvents}
                  agents={activeRun.agents}
                  revealSecrets={revealSecrets}
                  setRevealSecrets={setRevealSecrets}
                  isPlaying={isPlaying}
                  selectedAgentId={selectedAgentId}
                  onClearAgentFilter={() => setSelectedAgentId(null)}
                  dailyBudget={activeRun.config.daily_budget}
                  startingCistern={activeRun.config?.starting_cistern ?? 35}
                />
              </div>
            </div>
          </>
        )}

        {/* TAB 2: CROSS-RUN GAME THEORY ANALYSIS */}
        {activeTab === 'compare' && <CrossRunCharts allRuns={allRuns} />}

        {/* TAB 3: SPEND & TELEMETRY LEDGER */}
        {activeTab === 'spend' && (
          <SpendLedger
            manifestRuns={manifest.runs}
            activeRun={activeRun}
            onSelectRun={handleSelectRun}
          />
        )}
      </main>
    </div>
  );
}