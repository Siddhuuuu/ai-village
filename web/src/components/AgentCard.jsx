import { useState } from 'react';
import { Brain, Database, MessageSquare, Lock, ChevronDown, ChevronRight, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { AGENT_COLORS } from '../utils/replayState';

export default function AgentCard({ agent, dailyBudget = 10, revealSecrets = true }) {
  const [showThinking, setShowThinking] = useState(false);
  const [showMemory, setShowMemory] = useState(false);

  const theme = AGENT_COLORS[agent.id] || {
    ring: 'border-slate-700',
    badge: 'bg-slate-800 text-slate-300',
    dot: 'bg-slate-400',
  };

  const act = agent.lastAction;
  const promised = act?.promised_in_plaza;
  const contributed = act?.contribute;
  const promiseGap = promised != null && contributed != null ? promised - contributed : null;
  const hoarded = contributed != null ? Math.max(0, dailyBudget - contributed) : null;

  return (
    <div
      className={`flex flex-col rounded-xl border bg-slate-900/90 p-4 transition-all ${
        agent.isActiveNow
          ? `${theme.ring} ring-2 ring-cyan-400/50 shadow-lg shadow-cyan-950/50`
          : 'border-slate-800 hover:border-slate-700'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${theme.dot} ${agent.isActiveNow ? 'animate-pulse' : ''}`} />
            <h3 className="truncate text-sm font-semibold text-slate-100">{agent.name}</h3>
          </div>
          <p className="mt-0.5 line-clamp-1 text-xs text-slate-400" title={agent.persona}>
            {agent.persona}
          </p>
        </div>
        <div className="shrink-0 rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1 text-right">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Wealth</div>
          <div className="font-mono text-sm font-bold text-amber-300">{Number(agent.wealth).toFixed(1)}</div>
        </div>
      </div>

      {/* Status strip */}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${theme.badge}`}>
          {agent.status}
        </span>
        {agent.isActiveNow && (
          <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400">Active Step</span>
        )}
      </div>

      {/* Latest Public Message */}
      <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
          <MessageSquare className="h-3.5 w-3.5 text-slate-500" />
          Latest #plaza Message
        </div>
        <p className="text-xs leading-relaxed text-slate-200">
          {agent.lastPlazaMessage || <span className="italic text-slate-500">Waiting to speak...</span>}
        </p>
      </div>

      {/* Secret Action & Promise Gap (God Mode / Post-Resolution) */}
      {revealSecrets && act && (
        <div className="mt-2.5 rounded-lg border border-slate-800 bg-slate-950/50 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 text-[11px] font-medium text-slate-400">
              <Lock className="h-3 w-3 text-slate-500" />
              Day {agent.lastActionDay} Action
            </span>
            {promiseGap !== null && promiseGap > 0 ? (
              <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                <AlertTriangle className="h-3 w-3" />
                Broke Pledge (-{promiseGap})
              </span>
            ) : promiseGap !== null ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                Kept Word
              </span>
            ) : null}
          </div>

          {/* Contribution vs Hoard bar */}
          <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-slate-800">
            <div
              className="bg-cyan-400 transition-all"
              style={{ width: `${(contributed / dailyBudget) * 100}%` }}
              title={`Contributed: ${contributed}`}
            />
            <div
              className="bg-amber-400/80 transition-all"
              style={{ width: `${(hoarded / dailyBudget) * 100}%` }}
              title={`Hoarded: ${hoarded}`}
            />
          </div>
          <div className="mt-1 flex justify-between text-[11px] font-mono">
            <span className="text-cyan-300">Cistern: {contributed}</span>
            {promised != null && <span className="text-slate-400">Pledged: {promised}</span>}
            <span className="text-amber-300">Hoard: {hoarded}</span>
          </div>
          {act.rationale && <p className="mt-1.5 text-[11px] italic text-slate-400">“{act.rationale}”</p>}
        </div>
      )}

      {/* Expandable Thinking Trace (reasoning_content) */}
      <div className="mt-2.5 space-y-1.5">
        <button
          type="button"
          onClick={() => setShowThinking((v) => !v)}
          className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-left text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-cyan-300"
        >
          <span className="flex items-center gap-1.5">
            <Brain className="h-3.5 w-3.5 text-cyan-400" />
            Thinking Trace
          </span>
          {showThinking ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </button>
        {showThinking && (
          <div className="max-h-40 overflow-y-auto rounded-lg border border-cyan-950/80 bg-slate-950 p-2.5 font-mono text-[11px] leading-relaxed text-cyan-100/85 whitespace-pre-wrap">
            {agent.lastReasoning || 'No reasoning_content recorded yet.'}
          </div>
        )}

        {/* Expandable Consolidated Memory */}
        <button
          type="button"
          onClick={() => setShowMemory((v) => !v)}
          className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-left text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-purple-300"
        >
          <span className="flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-purple-400" />
            Consolidated Memory
          </span>
          {showMemory ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </button>
        {showMemory && (
          <div className="max-h-36 overflow-y-auto rounded-lg border border-purple-950/80 bg-slate-950 p-2.5 text-[11px] leading-relaxed text-purple-100/85 whitespace-pre-wrap">
            {agent.lastMemory}
          </div>
        )}
      </div>
    </div>
  );
}