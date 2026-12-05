export const AGENT_COLORS = {
  sol: { ring: 'border-amber-500/50', badge: 'bg-amber-500/15 text-amber-300', dot: 'bg-amber-400', hex: '#f59e0b' },
  nyx: { ring: 'border-purple-500/50', badge: 'bg-purple-500/15 text-purple-300', dot: 'bg-purple-400', hex: '#a855f7' },
  kora: { ring: 'border-cyan-500/50', badge: 'bg-cyan-500/15 text-cyan-300', dot: 'bg-cyan-400', hex: '#06b6d4' },
  milo: { ring: 'border-emerald-500/50', badge: 'bg-emerald-500/15 text-emerald-300', dot: 'bg-emerald-400', hex: '#10b981' },
  vera: { ring: 'border-rose-500/50', badge: 'bg-rose-500/15 text-rose-300', dot: 'bg-rose-400', hex: '#f43f5e' },
};

export const RUN_PALETTE = ['#22d3ee', '#a855f7', '#f59e0b', '#10b981', '#f43f5e', '#60a5fa'];

export function deriveVillageStateAtStep(run, stepCount) {
  if (!run) return null;

  const events = run.events || [];
  const clamped = Math.max(0, Math.min(stepCount, events.length));
  const slice = events.slice(0, clamped);
  const activeEvent = slice.length > 0 ? slice[slice.length - 1] : null;

  const agentsMap = {};
  for (const a of run.agents || []) {
    agentsMap[a.id] = {
      ...a,
      wealth: 10.0,
      status: 'Standby',
      lastPlazaMessage: null,
      lastWhisper: null,
      lastReasoning: null,
      lastMemory: 'Day 1: Village founded. No prior history yet.',
      lastAction: null,
      lastActionDay: null,
      totalTokensSeen: 0,
      isActiveNow: false,
    };
  }

  let currentDay = 1;
  let cistern = run.config?.starting_cistern ?? 100;
  let evaporation = run.config?.base_evaporation ?? 22;
  let collapsed = false;
  let latestSummary = null;

  for (const ev of slice) {
    currentDay = ev.day ?? currentDay;

    if (ev.type === 'SYSTEM_BRIEFING') {
      if (run.config?.drought_day && ev.day >= run.config.drought_day) {
        evaporation = run.config.drought_evaporation;
      }
    } else if (ev.type === 'PLAZA_MESSAGE' && ev.agent_id && agentsMap[ev.agent_id]) {
      const a = agentsMap[ev.agent_id];
      a.lastPlazaMessage = ev.message;
      a.lastReasoning = ev.reasoning || a.lastReasoning;
      a.status = `Speaking in #plaza (Day ${ev.day})`;
      a.totalTokensSeen += ev.tokens || 0;
    } else if (ev.type === 'PRIVATE_DM' && ev.agent_id && agentsMap[ev.agent_id]) {
      const a = agentsMap[ev.agent_id];
      a.lastWhisper = { to: ev.to, message: ev.message, day: ev.day };
      a.lastReasoning = ev.reasoning || a.lastReasoning;
      a.status = `Whispered → ${ev.to} (Day ${ev.day})`;
    } else if (ev.type === 'SECRET_ACTION' && ev.agent_id && agentsMap[ev.agent_id]) {
      const a = agentsMap[ev.agent_id];
      a.lastAction = ev.action;
      a.lastActionDay = ev.day;
      a.lastReasoning = ev.reasoning || a.lastReasoning;
      a.status = `Submitted secret bid (Day ${ev.day})`;
    } else if (ev.type === 'CONSOLIDATE' && ev.agent_id && agentsMap[ev.agent_id]) {
      const a = agentsMap[ev.agent_id];
      a.lastMemory = ev.memory;
      a.lastReasoning = ev.reasoning || a.lastReasoning;
      a.status = `Consolidated memory (Day ${ev.day})`;
    } else if (ev.type === 'DAY_RESOLUTION' && ev.summary) {
      latestSummary = ev.summary;
      cistern = ev.summary.cistern_end;
      evaporation = ev.summary.evaporation;
      collapsed = ev.summary.collapsed;
      for (const [aid, w] of Object.entries(ev.summary.wealth || {})) {
        if (agentsMap[aid]) agentsMap[aid].wealth = w;
      }
      for (const [aid, act] of Object.entries(ev.summary.actions || {})) {
        if (agentsMap[aid]) {
          agentsMap[aid].lastAction = act;
          agentsMap[aid].lastActionDay = ev.day;
        }
      }
    }
  }

  if (activeEvent?.agent_id && agentsMap[activeEvent.agent_id]) {
    agentsMap[activeEvent.agent_id].isActiveNow = true;
  }

  // Build day -> first event index lookup for quick Day Jump buttons
  const dayStartIndex = {};
  events.forEach((ev, idx) => {
    if (dayStartIndex[ev.day] === undefined) {
      dayStartIndex[ev.day] = idx + 1;
    }
  });

  return {
    currentDay,
    cistern,
    evaporation,
    collapsed,
    latestSummary,
    activeEvent,
    visibleEvents: slice,
    agents: Object.values(agentsMap),
    dayStartIndex,
  };
}