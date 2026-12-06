import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Brain, Database, AlertTriangle, Check } from 'lucide-react';
import { AGENT_COLORS } from '../utils/replayState';

export function AgentGlyph({ agentId, size = 28 }) {
  const theme = AGENT_COLORS[agentId] || { hex: '#57534E', softBg: '#F2EFE9', shape: 'circle' };
  const s = size;
  const cx = s / 2;
  const cy = s / 2;

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-md border border-[#E6E1D8]"
      style={{ width: s, height: s, backgroundColor: theme.softBg }}
      aria-hidden="true"
    >
      <svg width={s * 0.56} height={s * 0.56} viewBox="0 0 16 16" fill="none">
        {theme.shape === 'circle' && (
          <>
            <circle cx="8" cy="8" r="6" stroke={theme.hex} strokeWidth="1.6" />
            <circle cx="8" cy="8" r="2.2" fill={theme.hex} />
          </>
        )}
        {theme.shape === 'diamond' && (
          <polygon points="8,1.5 14.5,8 8,14.5 1.5,8" stroke={theme.hex} strokeWidth="1.6" fill="none" />
        )}
        {theme.shape === 'square' && (
          <>
            <rect x="2.2" y="2.2" width="11.6" height="11.6" stroke={theme.hex} strokeWidth="1.5" />
            <line x1="8" y1="2.2" x2="8" y2="13.8" stroke={theme.hex} strokeWidth="1.2" />
            <line x1="2.2" y1="8" x2="13.8" y2="8" stroke={theme.hex} strokeWidth="1.2" />
          </>
        )}
        {theme.shape === 'hexagon' && (
          <polygon
            points="8,1.5 13.6,4.75 13.6,11.25 8,14.5 2.4,11.25 2.4,4.75"
            stroke={theme.hex}
            strokeWidth="1.6"
            fill="none"
          />
        )}
        {theme.shape === 'triangle' && (
          <polygon points="8,2 14.2,13.2 1.8,13.2" stroke={theme.hex} strokeWidth="1.6" fill="none" />
        )}
      </svg>
    </span>
  );
}

export default function AgentCard({
  agent,
  dailyBudget = 10,
  revealSecrets = true,
  isSelected = false,
  onSelectAgent,
}) {
  const [expanded, setExpanded] = useState(false);
  const [subTab, setSubTab] = useState('thinking'); // 'thinking' | 'memory'

  const theme = AGENT_COLORS[agent.id] || {
    hex: '#57534E',
    badge: 'bg-[#F2EFE9] text-[#57534E]',
    role: 'Villager',
  };

  const act = agent.lastAction;
  const promised = act?.promised_in_plaza;
  const contributed = act?.contribute;
  const promiseGap = promised != null && contributed != null ? promised - contributed : null;
  const hoarded = contributed != null ? Math.max(0, dailyBudget - contributed) : null;
  const shortName = agent.name.split(' (')[0];

  return (
    <div
      className={`rounded-xl border transition-colors ${
        agent.isActiveNow
          ? 'border-[#0F766E] bg-[#FFFFFF] shadow-[0_1px_6px_rgba(15,118,110,0.10)]'
          : isSelected
            ? 'border-[#18181B] bg-[#FFFFFF]'
            : 'border-[#E6E1D8] bg-[#FFFFFF] hover:border-[#D6D0C4]'
      }`}
    >
      {/* Compact Scannable Header Row */}
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <AgentGlyph agentId={agent.id} size={30} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold text-[#18181B]">{shortName}</span>
              <span className="text-[11px] text-[#78716C]">{theme.role}</span>
              {agent.isActiveNow && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDFA] px-1.5 py-0.5 text-[10px] font-medium text-[#0F766E]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E] animate-pulse" />
                  Active
                </span>
              )}
            </div>
            <div className="mt-0.5 truncate text-xs text-[#57534E]">{agent.status}</div>
          </div>
        </button>

        {/* Live Contribution + Wealth Counters */}
        <div className="flex shrink-0 items-center gap-3">
          {revealSecrets && contributed != null && (
            <div className="hidden sm:block text-right">
              <div className="text-[10px] uppercase tracking-wider text-[#78716C]">
                D{agent.lastActionDay} Bid
              </div>
              <div className="flex items-center justify-end gap-1 font-mono text-xs font-medium tabular-nums">
                <span className={contributed === 0 ? 'text-[#C2410C]' : 'text-[#0F766E]'}>
                  {contributed}/{dailyBudget}
                </span>
                {promiseGap !== null && promiseGap > 0 && (
                  <span className="text-[10px] text-[#C2410C]" title={`Broke pledge by ${promiseGap}`}>
                    (-{promiseGap})
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="min-w-[54px] rounded-lg border border-[#E6E1D8] bg-[#FAF8F5] px-2.5 py-1 text-right">
            <div className="text-[9px] uppercase tracking-wider text-[#78716C]">Wealth</div>
            <div className="font-mono text-xs font-semibold text-[#18181B] tabular-nums">
              {Number(agent.wealth).toFixed(1)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded-md p-1 text-[#78716C] hover:bg-[#F2EFE9] hover:text-[#18181B]"
            aria-label={`Toggle details for ${shortName}`}
          >
            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {/* Subtle Contribution Bar */}
      {revealSecrets && contributed != null && (
        <div className="px-4 pb-3">
          <div className="flex h-1.5 overflow-hidden rounded-full bg-[#F2EFE9]">
            <motion.div
              className="bg-[#0F766E]"
              initial={false}
              animate={{ width: `${(contributed / dailyBudget) * 100}%` }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
            />
            <motion.div
              className="bg-[#D6D0C4]"
              initial={false}
              animate={{ width: `${(hoarded / dailyBudget) * 100}%` }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
            />
          </div>
        </div>
      )}

      {/* Expandable Dossier */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeInOut' }}
            className="overflow-hidden border-t border-[#E6E1D8] bg-[#FAF8F5]/70"
          >
            <div className="space-y-3 p-4 text-xs">
              <div className="flex items-start justify-between gap-2">
                <p className="leading-relaxed text-[#57534E]">{agent.persona}</p>
                {onSelectAgent && (
                  <button
                    type="button"
                    onClick={() => onSelectAgent(isSelected ? null : agent.id)}
                    className={`shrink-0 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                      isSelected
                        ? 'border-[#18181B] bg-[#18181B] text-[#FFFFFF]'
                        : 'border-[#E6E1D8] bg-[#FFFFFF] text-[#57534E] hover:text-[#18181B]'
                    }`}
                  >
                    {isSelected ? 'Filtered' : 'Filter Feed'}
                  </button>
                )}
              </div>

              {revealSecrets && act && (
                <div className="rounded-lg border border-[#E6E1D8] bg-[#FFFFFF] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#57534E] tabular-nums">
                      Day {agent.lastActionDay}: Contributed {contributed} / Pledged {promised ?? 'n/a'} / Hoarded{' '}
                      {hoarded}
                    </span>
                    {promiseGap !== null && promiseGap > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded bg-[#FFF7ED] px-1.5 py-0.5 text-[10px] font-medium text-[#C2410C]">
                        <AlertTriangle className="h-3 w-3" />
                        Short by {promiseGap}
                      </span>
                    ) : promiseGap !== null ? (
                      <span className="inline-flex items-center gap-1 rounded bg-[#F0FDF4] px-1.5 py-0.5 text-[10px] font-medium text-[#15803D]">
                        <Check className="h-3 w-3" />
                        Kept Word
                      </span>
                    ) : null}
                  </div>
                  {act.rationale && (
                    <p className="mt-1.5 font-serif italic text-[13px] leading-relaxed text-[#57534E]">
                      "{act.rationale}"
                    </p>
                  )}
                </div>
              )}

              {/* Sub-tabs: Latest Thought vs Consolidated Memory */}
              <div>
                <div className="flex items-center gap-1 border-b border-[#E6E1D8]">
                  <button
                    type="button"
                    onClick={() => setSubTab('thinking')}
                    className={`inline-flex items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-[11px] font-medium transition ${
                      subTab === 'thinking'
                        ? 'border-[#18181B] text-[#18181B]'
                        : 'border-transparent text-[#78716C] hover:text-[#18181B]'
                    }`}
                  >
                    <Brain className="h-3.5 w-3.5" />
                    Private Thought
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubTab('memory')}
                    className={`inline-flex items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-[11px] font-medium transition ${
                      subTab === 'memory'
                        ? 'border-[#18181B] text-[#18181B]'
                        : 'border-transparent text-[#78716C] hover:text-[#18181B]'
                    }`}
                  >
                    <Database className="h-3.5 w-3.5" />
                    Consolidated Memory
                  </button>
                </div>

                <div className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-[#E6E1D8] bg-[#F2EFE9] p-3 font-mono text-[11px] leading-[1.6] text-[#3F3F46] whitespace-pre-wrap">
                  {subTab === 'thinking'
                    ? agent.lastReasoning || 'No private thought recorded at this step.'
                    : agent.lastMemory}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}