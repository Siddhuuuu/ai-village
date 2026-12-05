import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { DollarSign, Cpu, Clock, Layers, Play } from 'lucide-react';

export default function SpendLedger({ manifestRuns, activeRun, onSelectRun }) {
  const totals = (manifestRuns || []).reduce(
    (acc, r) => ({
      calls: acc.calls + (r.spend?.total_calls || 0),
      tokens: acc.tokens + (r.spend?.total_tokens || 0),
      actual: acc.actual + (r.spend?.actual_paid_usd || 0),
      estPostBeta: acc.estPostBeta + (r.spend?.est_post_beta_usd || 0),
    }),
    { calls: 0, tokens: 0, actual: 0, estPostBeta: 0 }
  );

  const perAgentData = Object.entries(activeRun?.spend?.by_agent || {}).map(([id, stats]) => ({
    agent: id.toUpperCase(),
    prompt: stats.prompt_tokens,
    completion: stats.completion_tokens,
    latencyMs: stats.avg_latency_ms,
    estUsd: stats.est_post_beta_usd,
    calls: stats.calls,
  }));

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Archived Runs</span>
            <Layers className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">{manifestRuns.length}</div>
          <div className="mt-1 text-xs text-slate-500">{totals.calls.toLocaleString()} total LLM calls</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Tokens Processed</span>
            <Cpu className="h-4 w-4 text-purple-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-100">{totals.tokens.toLocaleString()}</div>
          <div className="mt-1 text-xs text-slate-500">Model: deepseek-v4.1-flash-1017</div>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4">
          <div className="flex items-center justify-between text-xs text-emerald-300">
            <span>Actual Cash Spent</span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-300">${totals.actual.toFixed(2)}</div>
          <div className="mt-1 text-xs text-emerald-200/70">100% Free-Tier Beta + GitHub Actions</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Est. Post-Beta Equivalent</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-amber-300">${totals.estPostBeta.toFixed(4)}</div>
          <div className="mt-1 text-xs text-slate-500">At $0.05/1M in · $0.42/1M out</div>
        </div>
      </div>

      {/* Past Runs Ledger Table */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/90">
        <div className="border-b border-slate-800 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-100">Experiment Run Ledger (manifest.json)</h3>
          <p className="text-xs text-slate-400">Immutable JSON runs committed automatically via GitHub Actions.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Run</th>
                <th className="px-4 py-3">Outcome</th>
                <th className="px-4 py-3">Avg Coop</th>
                <th className="px-4 py-3">Promise Gap</th>
                <th className="px-4 py-3">API Calls</th>
                <th className="px-4 py-3">Tokens</th>
                <th className="px-4 py-3">Paid / Post-Beta Est.</th>
                <th className="px-4 py-3 text-right">Replay</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {manifestRuns.map((r) => (
                <tr key={r.run_id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-100">{r.title}</div>
                    <div className="font-mono text-[11px] text-slate-500">{r.run_id}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        r.final_metrics?.survived
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {r.final_metrics?.survived ? 'Survived' : 'Collapsed'} ({r.final_metrics?.days_completed}d)
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-cyan-300">
                    {Math.round((r.final_metrics?.avg_cooperation_rate || 0) * 100)}%
                  </td>
                  <td className="px-4 py-3 font-mono text-rose-300">{r.final_metrics?.avg_promise_gap ?? 0}</td>
                  <td className="px-4 py-3 font-mono">{r.spend?.total_calls || 0}</td>
                  <td className="px-4 py-3 font-mono">{(r.spend?.total_tokens || 0).toLocaleString()}</td>
                  <td className="px-4 py-3 font-mono">
                    <span className="text-emerald-400">$0.00</span>{' '}
                    <span className="text-slate-500">(${(r.spend?.est_post_beta_usd || 0).toFixed(4)})</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onSelectRun(r.run_id, true)}
                      className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 px-2.5 py-1 font-medium text-cyan-300 hover:bg-cyan-500/25"
                    >
                      <Play className="h-3 w-3" /> Open
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Per-Agent Token Breakdown for Active Run */}
      {perAgentData.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <h3 className="text-sm font-semibold text-slate-100">
            Per-Agent Token Consumption — {activeRun?.config?.title}
          </h3>
          <p className="mb-4 text-xs text-slate-400">
            Tracked individually via dedicated cheapllm.shop API keys per villager.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={perAgentData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="agent" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: '12px' }}
                />
                <Legend />
                <Bar dataKey="prompt" name="Prompt Tokens" stackId="a" fill="#22d3ee" radius={[0, 0, 0, 0]} />
                <Bar dataKey="completion" name="Completion + Reasoning Tokens" stackId="a" fill="#a855f7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}