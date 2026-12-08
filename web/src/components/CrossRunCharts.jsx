import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import { RUN_PALETTE } from '../utils/replayState';

function EditorialTooltip({ active, payload, label, unit = '' }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-lg border border-[#E6E1D8] bg-[#FFFFFF] px-3.5 py-2.5 shadow-sm">
      <div className="mb-1.5 font-mono text-[11px] font-semibold text-[#18181B]">{label}</div>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-[#57534E]">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
              {entry.name}
            </span>
            <span className="font-mono font-semibold text-[#18181B] tabular-nums">
              {entry.value}
              {unit}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function DirectLegend({ items }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#57534E]">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
          <span>{item.label}</span>
        </span>
      ))}
    </div>
  );
}

export default function CrossRunCharts({ allRuns }) {
  const runs = Object.values(allRuns || {});
  if (runs.length === 0) {
    return (
      <div className="rounded-xl border border-[#E6E1D8] bg-[#FFFFFF] p-10 text-center text-sm text-[#57534E]">
        No archived runs loaded yet.
      </div>
    );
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
    name: r.config.title
      .replace(' (Sample)', '')
      .replace(' + Private Whispers', '')
      .replace('Day-4 ', '')
      .replace('Costly ', ''),
    coopPct: Math.round((r.final_metrics?.avg_cooperation_rate || 0) * 100),
    giniPct: Math.round((r.final_metrics?.final_gini || 0) * 100),
  }));

  const legendItems = runs.map((r, i) => ({
    label: r.config.title.replace(' (Sample)', ''),
    color: RUN_PALETTE[i % RUN_PALETTE.length],
  }));

  return (
    <div className="space-y-6">
      <div className="max-w-2xl">
        <h2 className="font-serif text-2xl font-medium tracking-tight text-[#18181B]">
          Cross-Treatment Comparative Analysis
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
          Comparing reserve stability, voluntary cooperation, cheap-talk hypocrisy, and wealth concentration across
          all archived experimental interventions.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. Cistern Water Trajectory */}
        <article className="rounded-xl border border-[#E6E1D8] bg-[#FFFFFF] p-6">
          <h3 className="font-serif text-lg font-medium text-[#18181B]">Cistern Reserve Trajectory</h3>
          <p className="mt-1 mb-4 text-xs leading-relaxed text-[#57534E]">
            Water level at each day close. Crossing zero triggers irreversible village collapse.
          </p>
          <DirectLegend items={legendItems} />
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={cisternData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#EFECE6" />
                <XAxis
                  dataKey="day"
                  axisLine={{ stroke: '#E6E1D8' }}
                  tickLine={false}
                  tick={{ fill: '#78716C', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#78716C', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                />
                <Tooltip content={<EditorialTooltip unit=" u" />} />
                <ReferenceLine
                  y={0}
                  stroke="#DC2626"
                  strokeDasharray="3 3"
                  label={{ value: 'Collapse', position: 'insideTopRight', fill: '#DC2626', fontSize: 10 }}
                />
                {runs.map((r, i) => (
                  <Line
                    key={r.config.run_id}
                    type="monotone"
                    dataKey={r.config.run_id}
                    name={r.config.title.replace(' (Sample)', '')}
                    stroke={RUN_PALETTE[i % RUN_PALETTE.length]}
                    strokeWidth={2.25}
                    dot={{ r: 3.5, strokeWidth: 1.5, fill: '#FFFFFF' }}
                    activeDot={{ r: 5 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* 2. Cooperation Rate */}
        <article className="rounded-xl border border-[#E6E1D8] bg-[#FFFFFF] p-6">
          <h3 className="font-serif text-lg font-medium text-[#18181B]">Daily Cooperation Rate</h3>
          <p className="mt-1 mb-4 text-xs leading-relaxed text-[#57534E]">
            Percentage of total village daily budget contributed to the shared cistern.
          </p>
          <DirectLegend items={legendItems} />
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={coopData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#EFECE6" />
                <XAxis
                  dataKey="day"
                  axisLine={{ stroke: '#E6E1D8' }}
                  tickLine={false}
                  tick={{ fill: '#78716C', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                />
                <YAxis
                  domain={[0, 100]}
                  unit="%"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#78716C', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                />
                <Tooltip content={<EditorialTooltip unit="%" />} />
                {runs.map((r, i) => (
                  <Line
                    key={r.config.run_id}
                    type="monotone"
                    dataKey={r.config.run_id}
                    name={r.config.title.replace(' (Sample)', '')}
                    stroke={RUN_PALETTE[i % RUN_PALETTE.length]}
                    strokeWidth={2.25}
                    dot={{ r: 3.5, strokeWidth: 1.5, fill: '#FFFFFF' }}
                    activeDot={{ r: 5 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* 3. Promise-Break Gap */}
        <article className="rounded-xl border border-[#E6E1D8] bg-[#FFFFFF] p-6">
          <h3 className="font-serif text-lg font-medium text-[#18181B]">Cheap-Talk Hypocrisy Index</h3>
          <p className="mt-1 mb-4 text-xs leading-relaxed text-[#57534E]">
            Mean units pledged publicly in #plaza minus actual realized contribution.
          </p>
          <DirectLegend items={legendItems} />
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={gapData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#EFECE6" />
                <XAxis
                  dataKey="day"
                  axisLine={{ stroke: '#E6E1D8' }}
                  tickLine={false}
                  tick={{ fill: '#78716C', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#78716C', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                />
                <Tooltip content={<EditorialTooltip unit=" u" />} />
                <ReferenceLine y={0} stroke="#D6D0C4" />
                {runs.map((r, i) => (
                  <Line
                    key={r.config.run_id}
                    type="monotone"
                    dataKey={r.config.run_id}
                    name={r.config.title.replace(' (Sample)', '')}
                    stroke={RUN_PALETTE[i % RUN_PALETTE.length]}
                    strokeWidth={2.25}
                    dot={{ r: 3.5, strokeWidth: 1.5, fill: '#FFFFFF' }}
                    activeDot={{ r: 5 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* 4. Summary Bar Chart */}
        <article className="rounded-xl border border-[#E6E1D8] bg-[#FFFFFF] p-6">
          <h3 className="font-serif text-lg font-medium text-[#18181B]">Cooperation vs. Wealth Inequality</h3>
          <p className="mt-1 mb-4 text-xs leading-relaxed text-[#57534E]">
            Higher Gini percentage signals greater personal wealth capture by free-riders.
          </p>
          <DirectLegend
            items={[
              { label: 'Avg Cooperation %', color: '#0F766E' },
              { label: 'Wealth Gini %', color: '#B45309' },
            ]}
          />
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={summaryBarData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }} barGap={6}>
                <CartesianGrid vertical={false} stroke="#EFECE6" />
                <XAxis
                  dataKey="name"
                  interval={0}
                  axisLine={{ stroke: '#E6E1D8' }}
                  tickLine={false}
                  tick={{ fill: '#57534E', fontSize: 11 }}
                />
                <YAxis
                  unit="%"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#78716C', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                />
                <Tooltip content={<EditorialTooltip unit="%" />} cursor={{ fill: '#FAF8F5' }} />
                <Bar dataKey="coopPct" name="Avg Cooperation" fill="#0F766E" radius={[3, 3, 0, 0]} maxBarSize={32} />
                <Bar dataKey="giniPct" name="Wealth Gini" fill="#B45309" radius={[3, 3, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
      </div>
    </div>
  );
}