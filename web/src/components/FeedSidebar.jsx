import { useEffect, useRef } from 'react';
import { Eye, EyeOff, Radio, Lock, ShieldAlert, Database, Waves } from 'lucide-react';
import { AGENT_COLORS } from '../utils/replayState';

export default function FeedSidebar({ events, agents, revealSecrets, setRevealSecrets }) {
  const bottomRef = useRef(null);
  const nameMap = Object.fromEntries((agents || []).map((a) => [a.id, a.name]));

  const filtered = (events || []).filter((ev) => {
    if (!revealSecrets && (ev.type === 'PRIVATE_DM' || ev.type === 'SECRET_ACTION')) return false;
    // Skip raw SECRET_ACTION rows in chat feed because they show on Agent Cards + Day Resolution
    if (ev.type === 'SECRET_ACTION') return false;
    return true;
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [filtered.length]);

  return (
    <aside className="flex h-[680px] flex-col rounded-xl border border-slate-800 bg-slate-900/80">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-semibold text-slate-100">#plaza &amp; Event Log</h2>
        </div>
        <button
          type="button"
          onClick={() => setRevealSecrets((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
            revealSecrets
              ? 'border-purple-500/40 bg-purple-500/15 text-purple-200'
              : 'border-slate-700 bg-slate-800 text-slate-300'
          }`}
        >
          {revealSecrets ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          {revealSecrets ? 'God Mode ON' : 'Public View'}
        </button>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {filtered.length === 0 && (
          <p className="py-12 text-center text-xs text-slate-500">Scrub or press Play to watch the village unfold.</p>
        )}

        {filtered.map((ev) => {
          const color = AGENT_COLORS[ev.agent_id];

          if (ev.type === 'SYSTEM_BRIEFING') {
            return (
              <div key={ev.seq} className="rounded-lg border border-cyan-500/30 bg-cyan-950/30 px-3 py-2 text-xs text-cyan-200">
                <div className="flex items-center gap-1.5 font-semibold text-cyan-300">
                  <Waves className="h-3.5 w-3.5" />
                  Day {ev.day} Briefing
                </div>
                <p className="mt-1 font-mono text-[11px] leading-relaxed">{ev.message}</p>
              </div>
            );
          }

          if (ev.type === 'PLAZA_MESSAGE') {
            return (
              <div key={ev.seq} className="rounded-lg border border-slate-800 bg-slate-950/75 p-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <span className={`h-2 w-2 rounded-full ${color?.dot || 'bg-slate-400'}`} />
                    {nameMap[ev.agent_id] || ev.agent_id}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">Day {ev.day} · #{ev.seq}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{ev.message}</p>
              </div>
            );
          }

          if (ev.type === 'PRIVATE_DM') {
            return (
              <div key={ev.seq} className="rounded-lg border border-dashed border-purple-500/45 bg-purple-950/25 p-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1 font-semibold text-purple-300">
                    <Lock className="h-3 w-3" />
                    Whisper: {ev.agent_id} → {ev.to}
                  </span>
                  <span className="font-mono text-[10px] text-purple-400/70">Day {ev.day}</span>
                </div>
                <p className="mt-1 text-xs italic leading-relaxed text-purple-100/90">“{ev.message}”</p>
              </div>
            );
          }

          if (ev.type === 'DAY_RESOLUTION' && ev.summary) {
            const s = ev.summary;
            return (
              <div
                key={ev.seq}
                className={`rounded-lg border p-2.5 text-xs ${
                  s.collapsed
                    ? 'border-rose-500/50 bg-rose-950/40 text-rose-200'
                    : 'border-emerald-500/30 bg-emerald-950/20 text-emerald-100'
                }`}
              >
                <div className="flex items-center justify-between font-semibold">
                  <span>End of Day {s.day} Resolution</span>
                  <span className="font-mono">Cistern: {s.cistern_end}</span>
                </div>
                <div className="mt-1 grid grid-cols-3 gap-1 font-mono text-[11px] text-slate-300">
                  <span>Contrib: {s.total_contributed}</span>
                  <span>Coop: {Math.round(s.cooperation_rate * 100)}%</span>
                  <span>Gap: {s.avg_promise_gap}</span>
                </div>
                {s.audits?.length > 0 && (
                  <div className="mt-2 space-y-1 border-t border-slate-700/60 pt-1.5">
                    {s.audits.map((aud, i) => (
                      <div key={i} className="flex items-center gap-1.5 text-[11px] text-amber-300">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          <b>{aud.auditor}</b> audited <b>{aud.target}</b>: contributed {aud.revealed_prev_contribution}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          }

          if (ev.type === 'CONSOLIDATE') {
            return (
              <div key={ev.seq} className="flex items-center gap-2 rounded-md border border-slate-800/80 bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-400">
                <Database className="h-3.5 w-3.5 shrink-0 text-purple-400" />
                <span>
                  <b className="text-slate-200">{nameMap[ev.agent_id] || ev.agent_id}</b> consolidated memory (Day {ev.day})
                </span>
              </div>
            );
          }

          return null;
        })}
        <div ref={bottomRef} />
      </div>
    </aside>
  );
}