import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  Database,
  ChevronDown,
  ArrowRight,
  ArrowDown,
  Flame,
  Droplets,
  Brain,
  X,
} from 'lucide-react';
import { AGENT_COLORS } from '../utils/replayState';
import { AgentGlyph } from './AgentCard';

function ThoughtDrawer({ reasoning, globalOpen }) {
  const [localOpen, setLocalOpen] = useState(false);
  if (!reasoning) return null;

  const isOpen = globalOpen || localOpen;

  return (
    <div className="mt-2.5">
      <button
        type="button"
        onClick={() => setLocalOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#78716C] hover:text-[#18181B] transition-colors"
      >
        <Brain className="h-3 w-3" />
        <span>{isOpen ? 'Hide private thought' : 'Read private thought'}</span>
        <ChevronDown className={`h-3 w-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="mt-2 rounded-lg border-l-2 border-[#A8A29E] bg-[#F2EFE9] px-3.5 py-2.5 font-mono text-[11.5px] leading-[1.65] text-[#44403C] whitespace-pre-wrap">
              {reasoning}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const SCROLL_LOCK_THRESHOLD_PX = 80;

export default function FeedSidebar({
  events,
  agents,
  revealSecrets,
  setRevealSecrets,
  isPlaying = false,
  selectedAgentId = null,
  onClearAgentFilter,
  dailyBudget = 10,
  startingCistern = 35,
}) {
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'plaza' | 'whispers' | 'actions'
  const [showAllThoughts, setShowAllThoughts] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);

  const scrollContainerRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const prevCountRef = useRef(0);

  const nameMap = useMemo(
    () => Object.fromEntries((agents || []).map((a) => [a.id, a.name.split(' (')[0]])),
    [agents]
  );

  const dayStartCisternMap = useMemo(() => {
    const map = {};
    let running = startingCistern;
    for (const ev of events || []) {
      if (ev.type === 'SYSTEM_BRIEFING' && ev.day != null) {
        const match = ev.message?.match(/Cistern:\s*([0-9]+(?:\.[0-9]+)?)/i);
        map[ev.day] = match ? Number(match[1]) : running;
      } else if (ev.type === 'DAY_RESOLUTION' && ev.summary) {
        if (map[ev.summary.day] === undefined) {
          map[ev.summary.day] = running;
        }
        running = ev.summary.cistern_end;
      }
    }
    return map;
  }, [events, startingCistern]);

  const filtered = useMemo(() => {
    return (events || []).filter((ev) => {
      if (selectedAgentId) {
        const matchesAgent =
          ev.agent_id === selectedAgentId ||
          ev.to === selectedAgentId ||
          ev.type === 'SYSTEM_BRIEFING' ||
          ev.type === 'DAY_RESOLUTION';
        if (!matchesAgent) return false;
      }

      if (!revealSecrets && (ev.type === 'PRIVATE_DM' || ev.type === 'SECRET_ACTION')) {
        return false;
      }

      if (filterMode === 'plaza') {
        return ev.type === 'SYSTEM_BRIEFING' || ev.type === 'PLAZA_MESSAGE';
      }
      if (filterMode === 'whispers') {
        return ev.type === 'SYSTEM_BRIEFING' || ev.type === 'PRIVATE_DM';
      }
      if (filterMode === 'actions') {
        return ev.type === 'SYSTEM_BRIEFING' || ev.type === 'SECRET_ACTION' || ev.type === 'DAY_RESOLUTION';
      }

      if (ev.type === 'SECRET_ACTION') return false;
      return true;
    });
  }, [events, filterMode, revealSecrets, selectedAgentId]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= SCROLL_LOCK_THRESHOLD_PX;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setHasUnread(false);
    }
  }, []);

  const scrollToBottom = useCallback((behavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isNearBottomRef.current = true;
    setHasUnread(false);
  }, []);

  // Debounced, container-scoped smart auto-scroll
  useEffect(() => {
    const appended = filtered.length > prevCountRef.current;
    prevCountRef.current = filtered.length;

    if (!appended) {
      if (filtered.length <= 1) setHasUnread(false);
      return;
    }

    if (!isPlaying) return;

    if (!isNearBottomRef.current) {
      setHasUnread(true);
      return;
    }

    const timer = setTimeout(() => {
      scrollToBottom('smooth');
    }, 90);

    return () => clearTimeout(timer);
  }, [filtered.length, isPlaying, scrollToBottom]);

  return (
    <section className="relative flex flex-col rounded-xl border border-[#E6E1D8] bg-[#FFFFFF] lg:h-[calc(100vh-110px)] lg:min-h-[600px]">
      {/* Fixed Chronicle Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-t-xl border-b border-[#E6E1D8] bg-[#FFFFFF] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: 'All' },
            { id: 'plaza', label: 'Plaza Only' },
            { id: 'whispers', label: 'Whispers' },
            { id: 'actions', label: 'Actions' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                filterMode === tab.id
                  ? 'bg-[#18181B] text-[#FFFFFF]'
                  : 'text-[#57534E] hover:bg-[#F2EFE9] hover:text-[#18181B]'
              }`}
            >
              {tab.label}
            </button>
          ))}

          {selectedAgentId && (
            <button
              type="button"
              onClick={onClearAgentFilter}
              className="ml-1 inline-flex items-center gap-1 rounded-md border border-[#18181B] bg-[#FAF8F5] px-2 py-1 text-xs font-medium text-[#18181B]"
            >
              <span>{nameMap[selectedAgentId] || selectedAgentId}</span>
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAllThoughts((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              showAllThoughts
                ? 'border-[#18181B] bg-[#F2EFE9] text-[#18181B]'
                : 'border-[#E6E1D8] bg-[#FFFFFF] text-[#57534E] hover:text-[#18181B]'
            }`}
          >
            <Brain className="h-3.5 w-3.5" />
            <span>Private Thoughts</span>
          </button>

          <button
            type="button"
            onClick={() => setRevealSecrets((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              revealSecrets
                ? 'border-[#B45309]/40 bg-[#FEF3C7]/45 text-[#92400E]'
                : 'border-[#E6E1D8] bg-[#FFFFFF] text-[#57534E] hover:text-[#18181B]'
            }`}
          >
            {revealSecrets ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>{revealSecrets ? 'Secrets On' : 'Public Only'}</span>
          </button>
        </div>
      </div>

      {/* Isolated Scrollable Editorial Transcript Stream */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 divide-y divide-[#F2EFE9] overflow-y-auto overscroll-contain px-5 py-2 sm:px-7"
      >
        {filtered.length === 0 && (
          <div className="py-16 text-center">
            <p className="font-serif text-base text-[#57534E]">
              No matching events yet. Press Play or drag the timeline to step through the simulation.
            </p>
          </div>
        )}

        {filtered.map((ev) => {
          const agentName = nameMap[ev.agent_id] || ev.agent_id;
          const theme = AGENT_COLORS[ev.agent_id] || { role: 'Villager', hex: '#57534E' };

          if (ev.type === 'SYSTEM_BRIEFING') {
            const isDroughtMsg = ev.message?.toLowerCase().includes('drought') || ev.message?.includes('44');
            return (
              <motion.div
                key={ev.seq}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="py-6 first:pt-4"
              >
                <div className="flex items-center gap-3">
                  <span className="font-serif text-xl font-medium tracking-tight text-[#18181B]">
                    Day {ev.day}
                  </span>
                  <div className="h-px flex-1 bg-[#E6E1D8]" />
                  {isDroughtMsg ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF7ED] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#C2410C]">
                      <Flame className="h-3 w-3" />
                      Drought Shock
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#78716C]">
                      <Droplets className="h-3 w-3 text-[#0F766E]" />
                      Morning Briefing
                    </span>
                  )}
                </div>
                <p className="mt-2 font-mono text-[11.5px] leading-relaxed text-[#57534E]">{ev.message}</p>
              </motion.div>
            );
          }

          if (ev.type === 'PLAZA_MESSAGE') {
            return (
              <motion.article
                key={ev.seq}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="py-5"
              >
                <div className="flex items-start gap-3.5">
                  <div className="mt-0.5">
                    <AgentGlyph agentId={ev.agent_id} size={32} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-semibold text-[#18181B]">{agentName}</span>
                        <span className="text-xs text-[#78716C]">{theme.role}</span>
                      </div>
                      <span className="font-mono text-[11px] text-[#78716C] tabular-nums">
                        #plaza / D{ev.day}
                      </span>
                    </div>
                    <p className="mt-2 max-w-[65ch] text-[15px] leading-[1.65] text-[#27272A]">
                      {ev.message}
                    </p>
                    <ThoughtDrawer reasoning={ev.reasoning} globalOpen={showAllThoughts} />
                  </div>
                </div>
              </motion.article>
            );
          }

          if (ev.type === 'PRIVATE_DM') {
            const targetName = nameMap[ev.to] || ev.to;
            return (
              <motion.article
                key={ev.seq}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="py-4"
              >
                <div className="ml-4 rounded-r-lg border-l-2 border-[#B45309] bg-[#FBF7F0] px-4 py-3.5 sm:ml-10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#92400E]">
                      <Lock className="h-3 w-3" />
                      <span>Private Whisper:</span>
                      <span className="text-[#18181B]">{agentName}</span>
                      <ArrowRight className="h-3 w-3 text-[#B45309]" />
                      <span className="text-[#18181B]">{targetName}</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#92400E]/80 tabular-nums">Day {ev.day}</span>
                  </div>
                  <p className="mt-2 max-w-[62ch] font-serif italic text-[15px] leading-[1.65] text-[#292524]">
                    "{ev.message}"
                  </p>
                  <ThoughtDrawer reasoning={ev.reasoning} globalOpen={showAllThoughts} />
                </div>
              </motion.article>
            );
          }

          if (ev.type === 'SECRET_ACTION' && ev.action) {
            const a = ev.action;
            const gap = a.promised_in_plaza != null ? a.promised_in_plaza - a.contribute : null;
            return (
              <motion.article
                key={ev.seq}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="py-4"
              >
                <div className="flex items-start gap-3 rounded-lg border border-[#E6E1D8] bg-[#FAF8F5] p-3.5">
                  <AgentGlyph agentId={ev.agent_id} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#18181B]">
                        {agentName} submitted secret contribution
                      </span>
                      <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                        <span className="font-semibold text-[#0F766E]">
                          +{a.contribute}/{dailyBudget}
                        </span>
                        {a.promised_in_plaza != null && (
                          <span className="text-[#78716C]">pledged {a.promised_in_plaza}</span>
                        )}
                        {gap != null && gap > 0 && (
                          <span className="rounded bg-[#FFF7ED] px-1.5 py-0.5 text-[10px] font-semibold text-[#C2410C]">
                            gap -{gap}
                          </span>
                        )}
                      </div>
                    </div>
                    {a.rationale && (
                      <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">"{a.rationale}"</p>
                    )}
                    <ThoughtDrawer reasoning={ev.reasoning} globalOpen={showAllThoughts} />
                  </div>
                </div>
              </motion.article>
            );
          }

          if (ev.type === 'DAY_RESOLUTION' && ev.summary) {
            const s = ev.summary;
            const overflow = s.overflow_wasted || 0;
            const inferredStart =
              s.cistern_start != null
                ? s.cistern_start
                : dayStartCisternMap[s.day] != null
                  ? dayStartCisternMap[s.day]
                  : Math.max(0, s.cistern_end - s.water_added + s.evaporation + overflow);
            const actionEntries = Object.entries(s.actions || {});

            return (
              <motion.article
                key={ev.seq}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                className="py-5"
              >
                <div
                  className={`rounded-xl border p-4 sm:p-5 ${
                    s.collapsed
                      ? 'border-[#FECACA] bg-[#FEF2F2]/70'
                      : 'border-[#E6E1D8] bg-[#FAF8F5]'
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E6E1D8] pb-3">
                    <div>
                      <h4 className="font-serif text-lg font-medium text-[#18181B]">
                        End of Day {s.day} Ledger
                      </h4>
                      <p className="mt-0.5 font-mono text-[11px] text-[#57534E] tabular-nums">
                        Start {inferredStart.toFixed(1)} + Added {Number(s.water_added).toFixed(1)} - Evap{' '}
                        {Number(s.evaporation).toFixed(1)}
                        {overflow > 0 ? ` - Overflow ${Number(overflow).toFixed(1)}` : ''} = End{' '}
                        <strong className={s.collapsed ? 'text-[#DC2626]' : 'text-[#0F766E]'}>
                          {Number(s.cistern_end).toFixed(1)}
                        </strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                      <span className="rounded-md bg-[#FFFFFF] px-2 py-1 border border-[#E6E1D8] text-[#15803D]">
                        Coop {Math.round(s.cooperation_rate * 100)}%
                      </span>
                      <span className="rounded-md bg-[#FFFFFF] px-2 py-1 border border-[#E6E1D8] text-[#57534E]">
                        Gap {Number(s.avg_promise_gap).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {actionEntries.length > 0 && (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="text-[10px] uppercase tracking-wider text-[#78716C]">
                            <th className="pb-2 font-medium">Villager</th>
                            <th className="pb-2 font-medium text-right">Pledged</th>
                            <th className="pb-2 font-medium text-right">Gave</th>
                            <th className="pb-2 font-medium text-right">Hoarded</th>
                            <th className="pb-2 font-medium text-right">Integrity</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6E1D8]/70 font-mono tabular-nums">
                          {actionEntries.map(([aid, act]) => {
                            const pledged = act.promised_in_plaza;
                            const gave = act.contribute;
                            const hoard = Math.max(0, dailyBudget - gave);
                            const gap = pledged != null ? pledged - gave : null;
                            return (
                              <tr key={aid}>
                                <td className="py-1.5 font-sans font-medium text-[#18181B]">
                                  {nameMap[aid] || aid}
                                </td>
                                <td className="py-1.5 text-right text-[#78716C]">
                                  {pledged != null ? pledged : '-'}
                                </td>
                                <td
                                  className={`py-1.5 text-right font-semibold ${
                                    gave === 0 ? 'text-[#C2410C]' : 'text-[#0F766E]'
                                  }`}
                                >
                                  {gave}
                                </td>
                                <td className="py-1.5 text-right text-[#57534E]">{hoard}</td>
                                <td className="py-1.5 text-right font-sans text-[11px]">
                                  {gap != null && gap > 0 ? (
                                    <span className="font-medium text-[#C2410C]">Short -{gap}</span>
                                  ) : (
                                    <span className="text-[#15803D]">Honored</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {s.audits?.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-[#E6E1D8] pt-3">
                      {s.audits.map((aud, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 rounded-md border border-[#FDE68A] bg-[#FEF3C7]/50 px-3 py-1.5 text-xs text-[#92400E]"
                        >
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#B45309]" />
                          <span>
                            <strong>{nameMap[aud.auditor] || aud.auditor}</strong> paid to audit{' '}
                            <strong>{nameMap[aud.target] || aud.target}</strong>: revealed prior contribution of{' '}
                            <span className="font-mono font-semibold">{aud.revealed_prev_contribution}</span> units.
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.article>
            );
          }

          if (ev.type === 'CONSOLIDATE') {
            return (
              <div key={ev.seq} className="flex items-center gap-2.5 py-3 text-xs text-[#78716C]">
                <Database className="h-3.5 w-3.5 shrink-0 text-[#A8A29E]" />
                <span>
                  <strong className="font-medium text-[#57534E]">{agentName}</strong> consolidated Days 1 to {ev.day}{' '}
                  memory priors.
                </span>
              </div>
            );
          }

          return null;
        })}
      </div>

      {/* Subtle Floating "New messages" Pill when user scrolls up */}
      <AnimatePresence>
        {hasUnread && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16 }}
            onClick={() => scrollToBottom('smooth')}
            className="absolute bottom-4 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[#18181B] bg-[#18181B] px-3.5 py-1.5 text-xs font-medium text-[#FFFFFF] shadow-md hover:bg-[#0F766E] hover:border-[#0F766E] transition-colors"
          >
            <span>New messages</span>
            <ArrowDown className="h-3.5 w-3.5" />
          </motion.button>
        )}
      </AnimatePresence>
    </section>
  );
}