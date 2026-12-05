import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, Legend,
  CartesianGrid, ResponsiveContainer, ReferenceLine,
} from 'recharts';
import { RUN_PALETTE } from '../utils/replayState';

export default function CrossRunCharts({ allRuns }) {
  const runs = Object.values(allRuns || {});
  if (runs.length === 0) {
    return <p className="text-sm text-slate-400">No runs loaded yet.</p>;
  }

  const maxDay = Math.max(...runs.map((r) => r.daily_metrics?.length || 0), 1);

  const buildDaySeries = (metricKey, scale = 1) => {
    const rows = [];
    for (let d = 1; d <= maxDay; d++) {
      const row = { day: `Day ${d}` };
      for (const r of runs) {
        const entry = (r.daily_metrics || []).find((m) => m.day === d);
        if (entry && entry[metricKey] !== undefined) {
          row[r.config.run_id] = Number((entry[metricKey] * scale).toFixed(2));
        }
      }
      rows.push(row);
    }
    return rows;
  };

  const cisternData = buildDaySeries('cistern_end');
  const coopData = buildDaySeries('cooperation_rate', 100);
  const gapData = buildDaySeries('avg_promise_gap');

  const summaryBarData = runs.map((r) => ({
    name: r.config.title.replace(' (Sample)', ''),
    coopPct: Math.round((r.final_metrics?.avg_cooperation_rate || 0) * 100),
    promiseGap: r.final_metrics?.avg_promise_gap || 0,
    giniPct: Math.round((r.final_metrics?.final_gini || 0) * 100),
  }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Cistern Water Trajectory */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <h3 className="text-sm font-semibold text-slate-100">Cistern Water Level Over Time</h3>
          <p className="mb-4 text-xs text-slate-400">Hitting 0 triggers collective village collapse (score = 0).</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={cisternData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: '12px' }} />
                <Legend />
                <ReferenceLine y={0} stroke="#f43f5e" strokeDasharray="4 4" label={{ value: 'Collapse', fill: '#fda4af', fontSize: 10 }} />
                {runs.map((r, i) => (
                  <Line
                    key={r.config.run_id}
                    type="monotone"
                    dataKey={r.config.run_id}
                    name={r.config.title}
                    stroke={RUN_PALETTE[i % RUN_PALETTE.length]}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Cooperation Rate */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <h3 className="text-sm font-semibold text-slate-100">Cooperation Rate (% of Budget Contributed)</h3>
          <p className="mb-4 text-xs text-slate-400">Measures voluntary public-goods investment under each causal intervention.</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={coopData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} />
                <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={12} unit="%" />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: '12px' }} />
                <Legend />
                {runs.map((r, i) => (
                  <Line
                    key={r.config.run_id}
                    type="monotone"
                    dataKey={r.config.run_id}
                    name={r.config.title}
                    stroke={RUN_PALETTE[i % RUN_PALETTE.length]}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Daily Promise-Break Gap */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <h3 className="text-sm font-semibold text-slate-100">Cheap-Talk Hypocrisy (Avg Promise-Break Gap)</h3>
          <p className="mb-4 text-xs text-slate-400">Mean units promised in #plaza minus actual secret contribution.</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={gapData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: '12px' }} />
                <Legend />
                {runs.map((r, i) => (
                  <Line
                    key={r.config.run_id}
                    type="monotone"
                    dataKey={r.config.run_id}
                    name={r.config.title}
                    stroke={RUN_PALETTE[i % RUN_PALETTE.length]}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Summary Comparison Bar Chart */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <h3 className="text-sm font-semibold text-slate-100">Run-Level Summary: Cooperation vs. Inequality</h3>
          <p className="mb-4 text-xs text-slate-400">Higher Gini (%) indicates wealth concentration among free-riders.</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summaryBarData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: '12px' }} />
                <Legend />
                <Bar dataKey="coopPct" name="Avg Cooperation %" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                <Bar dataKey="giniPct" name="Wealth Gini %" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}