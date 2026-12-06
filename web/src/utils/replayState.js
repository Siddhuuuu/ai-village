export const AGENT_COLORS = {
  sol: {
    ring: 'border-[#0F766E]/40',
    badge: 'bg-[#0F766E]/10 text-[#0F766E]',
    dot: 'bg-[#0F766E]',
    hex: '#0F766E',
    softBg: '#F0FDFA',
    shape: 'circle',
    role: 'Steward',
  },
  nyx: {
    ring: 'border-[#334155]/40',
    badge: 'bg-[#334155]/10 text-[#334155]',
    dot: 'bg-[#334155]',
    hex: '#334155',
    softBg: '#F8FAFC',
    shape: 'diamond',
    role: 'Strategist',
  },
  kora: {
    ring: 'border-[#0369A1]/40',
    badge: 'bg-[#0369A1]/10 text-[#0369A1]',
    dot: 'bg-[#0369A1]',
    hex: '#0369A1',
    softBg: '#F0F9FF',
    shape: 'square',
    role: 'Auditor',
  },
  milo: {
    ring: 'border-[#15803D]/40',
    badge: 'bg-[#15803D]/10 text-[#15803D]',
    dot: 'bg-[#15803D]',
    hex: '#15803D',
    softBg: '#F0FDF4',
    shape: 'hexagon',
    role: 'Diplomat',
  },
  vera: {
    ring: 'border-[#C2410C]/40',
    badge: 'bg-[#C2410C]/10 text-[#C2410C]',
    dot: 'bg-[#C2410C]',
    hex: '#C2410C',
    softBg: '#FFF7ED',
    shape: 'triangle',
    role: 'Risk-Taker',
  },
};

export const RUN_PALETTE = ['#0F766E', '#B45309', '#C2410C', '#0369A1', '#15803D', '#334155'];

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
      lastMemory: 'Day 1: Village founded. No prior history consolidated yet.',
      lastAction: null,
      lastActionDay: null,
      totalTokensSeen: 0,
      isActiveNow: false,
    };
  }

  let currentDay = 1;
  let cistern = run.config?.starting_cistern ?? 55;
  let evaporation = run.config?.base_evaporation ?? 32;
  let collapsed = false;
  let latestSummary = null;

  for (const ev of slice) {
    currentDay = ev.day ?? currentDay;

    if (ev.type === 'SYSTEM_BRIEFING') {
      if (run.config?.drought_day && ev.day >= run.config.drought_day) {
        evaporation = run.config.drought_evaporation;
      } else {
        evaporation = run.config?.base_evaporation ?? evaporation;
      }
    } else if (ev.type === 'PLAZA_MESSAGE' && ev.agent_id && agentsMap[ev.agent_id]) {
      const a = agentsMap[ev.agent_id];
      a.lastPlazaMessage = ev.message;
      a.lastReasoning = ev.reasoning || a.lastReasoning;
      a.status = `Spoke in #plaza (Day ${ev.day})`;
      a.totalTokensSeen += ev.tokens || 0;
    } else if (ev.type === 'PRIVATE_DM' && ev.agent_id && agentsMap[ev.agent_id]) {
      const a = agentsMap[ev.agent_id];
      a.lastWhisper = { to: ev.to, message: ev.message, day: ev.day };
      a.lastReasoning = ev.reasoning || a.lastReasoning;
      a.status = `Whispered to ${ev.to} (Day ${ev.day})`;
    } else if (ev.type === 'SECRET_ACTION' && ev.agent_id && agentsMap[ev.agent_id]) {
      const a = agentsMap[ev.agent_id];
      a.lastAction = ev.action;
      a.lastActionDay = ev.day;
      a.lastReasoning = ev.reasoning || a.lastReasoning;
      a.status = `Submitted bid (Day ${ev.day})`;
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