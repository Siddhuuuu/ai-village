import { useEffect, useMemo, useState } from 'react';
import {
  Play, Pause, SkipBack, SkipForward, RotateCcw,
  Droplets, BarChart3, Receipt, Users, Sparkles,
} from 'lucide-react';
import { FALLBACK_MANIFEST, FALLBACK_RUNS } from './data/fallbackSample';
import { deriveVillageStateAtStep } from './utils/replayState';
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
  const [speedMs, setSpeedMs] = useState(1200);
  const [revealSecrets, setRevealSecrets] = useState(true);

  // Load manifest.json + all archived runs on mount
  useEffect(() => {
    let cancelled = false;
    async function loadArchive() {
      try {
        const m = await fetchJsonSafe('/runs/manifest.json');
        if (!m?.runs?.length) throw new Error('Empty manifest');
        const entries = await Promise.all(
          m.runs.map(async (item) => {
            const data = await fetchJsonSafe(`/runs/${item.file}`);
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

  // Auto-advance timer when playing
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
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        Loading AI Village Archive...
      </div>
    );
  }

  const maxCap = activeRun.config.max_cistern || 55;
  const cisternPct = Math.max(0, Math.min(100, (replayState.cistern / maxCap) * 100));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30">
              <Droplets className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-100">AI Village</h1>
              <p className="text-xs text-slate-400">Multi-Agent Game Theory Village · Archive &amp; Telemetry</p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('replay')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                activeTab === 'replay' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Users className="h-3.5 w-3.5" /> Village Replay
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('compare')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                activeTab === 'compare' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" /> Cross-Run Analysis
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('spend')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                activeTab === 'spend' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Receipt className="h-3.5 w-3.5" /> Spend Ledger
            </button>
          </nav>

          {/* Run Picker */}
          <div className="flex items-center gap-2">
            <select
              value={selectedRunId}
              onChange={(e) => handleSelectRun(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              {manifest.runs.map((r) => (
                <option key={r.run_id} value={r.run_id}>
                  {r.title} ({r.final_metrics?.survived ? 'Survived' : 'Collapsed'})
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5">
        {usingFallback && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-950/25 px-4 py-2.5 text-xs text-amber-200">
            <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              <b>Sample Preview Mode:</b> No <code>public/runs/manifest.json</code> detected yet. Trigger your GitHub Actions
              workflow (or run <code>python -m engine.orchestrator</code>) to automatically populate real archives here.
            </span>
          </div>
        )}

        {/* TAB 1: VILLAGE REPLAY */}
        {activeTab === 'replay' && (
          <>
            {/* Scenario Banner + Cistern Gauge + Playback Scrubber */}
            <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-slate-100">{activeRun.config.title}</h2>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                      Day {replayState.currentDay} / {activeRun.config.total_days}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                      Evap: {replayState.evaporation}/day
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{activeRun.config.description}</p>
                </div>

                {/* Cistern Meter */}
                <div className="w-full sm:w-64">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-cyan-300">Shared Cistern</span>
                    <span className={replayState.collapsed ? 'font-bold text-rose-400' : 'font-bold text-slate-100'}>
                      {replayState.cistern.toFixed(1)} / {maxCap} units {replayState.collapsed ? '(COLLAPSED)' : ''}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full transition-all duration-300 ${
                        replayState.cistern < 35 ? 'bg-rose-500' : replayState.cistern < 70 ? 'bg-amber-400' : 'bg-cyan-400'
                      }`}
                      style={{ width: `${cisternPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Scrubber Controls */}
              <div className="flex flex-wrap items-center gap-3 border-t border-slate-800 pt-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {isPlaying ? 'Pause' : stepCount >= totalSteps ? 'Replay' : 'Play'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setIsPlaying(false); setStepCount((s) => Math.max(0, s - 1)); }}
                    className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white"
                    title="Previous Event"
                  >
                    <SkipBack className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { setIsPlaying(false); setStepCount((s) => Math.min(totalSteps, s + 1)); }}
                    className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white"
                    title="Next Event"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { setIsPlaying(false); setStepCount(1); }}
                    className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white"
                    title="Reset to Day 1"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Timeline Range Slider */}
                <div className="flex flex-1 items-center gap-2 min-w-[200px]">
                  <input
                    type="range"
                    min={0}
                    max={totalSteps}
                    value={stepCount}
                    onChange={(e) => { setIsPlaying(false); setStepCount(Number(e.target.value)); }}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                  <span className="w-16 shrink-0 text-right font-mono text-xs text-slate-400">
                    {stepCount}/{totalSteps}
                  </span>
                </div>

                {/* Speed + Day Jump Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={speedMs}
                    onChange={(e) => setSpeedMs(Number(e.target.value))}
                    className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-300"
                  >
                    <option value={1800}>0.7x</option>
                    <option value={1200}>1x</option>
                    <option value={600}>2x</option>
                    <option value={250}>4x</option>
                  </select>
                  {Object.entries(replayState.dayStartIndex).map(([dayNum, idx]) => (
                    <button
                      key={dayNum}
                      type="button"
                      onClick={() => { setIsPlaying(false); setStepCount(idx); }}
                      className={`rounded-md px-2 py-1 font-mono text-[11px] transition ${
                        Number(dayNum) === replayState.currentDay
                          ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40'
                          : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      D{dayNum}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Main Grid: 5 Agent Cards (Left/Center) + #plaza Feed (Right) */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:col-span-8">
                {replayState.agents.map((agent) => (
                  <AgentCard
                    key={agent.id}
                    agent={agent}
                    dailyBudget={activeRun.config.daily_budget}
                    revealSecrets={revealSecrets}
                  />
                ))}
              </div>
              <div className="lg:col-span-4">
                <FeedSidebar
                  events={replayState.visibleEvents}
                  agents={activeRun.agents}
                  revealSecrets={revealSecrets}
                  setRevealSecrets={setRevealSecrets}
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