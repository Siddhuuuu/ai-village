import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { ArrowUpRight } from 'lucide-react';

function TokenTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-lg border border-[#E6E1D8] bg-[#FFFFFF] px-3.5 py-2.5 shadow-sm">
      <div className="mb-1.5 font-mono text-[11px] font-semibold text-[#18181B]">{label}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-4 text-xs">
          <span className="text-[#57534E]">{entry.name}</span>
          <span className="font-mono font-semibold text-[#18181B] tabular-nums">
            {Number(entry.value).toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}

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
    agent: id.charAt(0).toUpperCase() + id.slice(1),
    prompt: stats.prompt_tokens,
    completion: stats.completion_tokens,
    latencyMs: stats.avg_latency_ms,
    estUsd: stats.est_post_beta_usd,
    calls: stats.calls,
  }));

  return (
    <div className="space-y-6">
      <div className="max-w-2xl">
        <h2 className="font-serif text-2xl font-medium tracking-tight text-[#18181B]">
          Compute &amp; Telemetry Statement
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
          Token accounting, API call volume, and latency measurements across all archived GitHub Actions runs on
          Groq free-tier inference (qwen/qwen3.8-27b).
        </p>
      </div>

      {/* Financial-Statement KPI Strip */}
      <div className="grid grid-cols-1 divide-y divide-[#E6E1D8] rounded-xl border border-[#E6E1D8] bg-[#FFFFFF] sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4">
        <div className="p-5">
          <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#78716C]">Archived Runs</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#18181B] tabular-nums">
            {manifestRuns.length}
          </div>
          <div className="mt-1 font-mono text-xs text-[#78716C] tabular-nums">
            {totals.calls.toLocaleString()} total API calls
          </div>
        </div>

        <div className="p-5">
          <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#78716C]">Tokens Processed</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#18181B] tabular-nums">
            {totals.tokens.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-[#78716C]">Prompt + completion combined</div>
        </div>

        <div className="p-5 bg-[#F0FDF4]/50">
          <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#15803D]">Actual Cash Paid</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#15803D] tabular-nums">
            ${totals.actual.toFixed(2)}
          </div>
          <div className="mt-1 text-xs text-[#15803D]/80">Zero-cost free tier + Actions</div>
        </div>

        <div className="p-5">
          <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#78716C]">
            Reference Valuation
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#18181B] tabular-nums">
            ${totals.estPostBeta.toFixed(4)}
          </div>
          <div className="mt-1 text-xs text-[#78716C]">Equivalent paid API value</div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="overflow-hidden rounded-xl border border-[#E6E1D8] bg-[#FFFFFF]">
        <div className="border-b border-[#E6E1D8] px-6 py-4">
          <h3 className="font-serif text-lg font-medium text-[#18181B]">Archived Experiment Ledger</h3>
          <p className="mt-0.5 text-xs text-[#57534E]">
            Immutable JSON run logs committed directly to the repository manifest.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6E1D8] bg-[#FAF8F5] text-[10px] uppercase tracking-wider text-[#78716C]">
              <tr>
                <th className="px-6 py-3 font-medium">Scenario</th>
                <th className="px-4 py-3 font-medium">Outcome</th>
                <th className="px-4 py-3 font-medium text-right">Avg Coop</th>
                <th className="px-4 py-3 font-medium text-right">Promise Gap</th>
                <th className="px-4 py-3 font-medium text-right">Calls</th>
                <th className="px-4 py-3 font-medium text-right">Tokens</th>
                <th className="px-4 py-3 font-medium text-right">Paid / Ref. Value</th>
                <th className="px-6 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EFE9]">
              {manifestRuns.map((r) => (
                <tr key={r.run_id} className="hover:bg-[#FAF8F5]/80 transition-colors">
                  <td className="px-6 py-3.5">
                    <div className="font-medium text-[#18181B]">{r.title}</div>
                    <div className="font-mono text-[11px] text-[#78716C]">{r.run_id}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        r.final_metrics?.survived
                          ? 'bg-[#F0FDF4] text-[#15803D]'
                          : 'bg-[#FEF2F2] text-[#DC2626]'
                      }`}
                    >
                      {r.final_metrics?.survived ? 'Survived' : 'Collapsed'} ({r.final_metrics?.days_completed}d)
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-[#0F766E] tabular-nums">
                    {Math.round((r.final_metrics?.avg_cooperation_rate || 0) * 100)}%
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-[#18181B] tabular-nums">
                    {Number(r.final_metrics?.avg_promise_gap ?? 0).toFixed(2)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-[#57534E] tabular-nums">
                    {r.spend?.total_calls || 0}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-[#57534E] tabular-nums">
                    {(r.spend?.total_tokens || 0).toLocaleString()}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                    <span className="font-semibold text-[#15803D]">$0.00</span>
                    <span className="ml-1.5 text-[#78716C]">
                      (${(r.spend?.est_post_beta_usd || 0).toFixed(4)})
                    </span>
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => onSelectRun(r.run_id, true)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E6E1D8] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#18181B] hover:border-[#18181B] transition-colors"
                    >
                      Inspect
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Per-Agent Breakdown */}
      {perAgentData.length > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-[#E6E1D8] bg-[#FFFFFF] p-6 lg:col-span-7">
            <h3 className="font-serif text-lg font-medium text-[#18181B]">
              Per-Agent Token Consumption: {activeRun?.config?.title}
            </h3>
            <p className="mt-1 mb-4 text-xs text-[#57534E]">
              Stacked prompt context tokens versus generated completion tokens per villager.
            </p>
            <div className="mb-4 flex items-center gap-4 text-xs text-[#57534E]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#0F766E]" /> Prompt Tokens
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#B45309]" /> Completion Tokens
              </span>
            </div>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={perAgentData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#EFECE6" />
                  <XAxis
                    dataKey="agent"
                    axisLine={{ stroke: '#E6E1D8' }}
                    tickLine={false}
                    tick={{ fill: '#57534E', fontSize: 12 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#78716C', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  />
                  <Tooltip content={<TokenTooltip />} cursor={{ fill: '#FAF8F5' }} />
                  <Bar dataKey="prompt" name="Prompt Tokens" stackId="a" fill="#0F766E" maxBarSize={38} />
                  <Bar
                    dataKey="completion"
                    name="Completion Tokens"
                    stackId="a"
                    fill="#B45309"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={38}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-[#E6E1D8] bg-[#FFFFFF] p-6 lg:col-span-5">
            <h3 className="font-serif text-lg font-medium text-[#18181B]">Agent Latency Summary</h3>
            <p className="mt-1 mb-4 text-xs text-[#57534E]">
              Average round-trip inference latency and reference valuation per villager.
            </p>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E1D8] text-[10px] uppercase tracking-wider text-[#78716C]">
                <tr>
                  <th className="pb-2.5 font-medium">Agent</th>
                  <th className="pb-2.5 font-medium text-right">Calls</th>
                  <th className="pb-2.5 font-medium text-right">Avg Latency</th>
                  <th className="pb-2.5 font-medium text-right">Ref. USD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EFE9] font-mono tabular-nums">
                {perAgentData.map((row) => (
                  <tr key={row.agent}>
                    <td className="py-2.5 font-sans font-medium text-[#18181B]">{row.agent}</td>
                    <td className="py-2.5 text-right text-[#57534E]">{row.calls}</td>
                    <td className="py-2.5 text-right text-[#18181B]">{row.latencyMs} ms</td>
                    <td className="py-2.5 text-right text-[#57534E]">${Number(row.estUsd).toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}