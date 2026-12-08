# AI Village: The Cistern Commons

AI Village is a multi-agent public-goods simulation and interactive replay web app. Five autonomous LLM agents with distinct personalities negotiate in public, plot in private whispers, and make secret resource decisions to keep a shared village water cistern from running dry.

---

## The Game and Rules

Five villagers share a single water cistern over a 6-day simulation:

- **Sol (The Steward):** Focuses on fair quotas and collective survival.
- **Nyx (The Strategist):** Optimizes personal wealth near the survival margin.
- **Kora (The Auditor):** Tracks public promises against actual outcomes.
- **Milo (The Diplomat):** Mediates disputes and builds consensus coalitions.
- **Vera (The Risk-Taker):** Tests unenforced rules and shifts strategy opportunistically.

### Core Mechanics

- **Starting State:** The cistern starts at `35.0` units with a maximum capacity of `55.0` units. Each agent starts with `10.0` personal wealth.
- **Daily Budget:** Every day, each agent receives `10` units and secretly decides how many units (`0` to `10`) to contribute to the cistern. Any uncontributed units are added to their personal wealth.
- **Public-Goods Multiplier:** Total daily contributions from all five agents are multiplied by `1.4x` and added to the cistern (any excess above `55.0` overflows and is wasted).
- **Daily Evaporation:** `32.0` units evaporate from the cistern at the end of every day (`44.0` units per day during a drought shock).
- **Win and Collapse Condition:** If the cistern drops to `0.0` on any day, the village collapses and every agent finishes with a final score of `0`. If the village survives through the final day, each agent keeps their accumulated personal wealth.

### Daily Turn Structure

1. **Morning Briefing:** The system announces the current cistern level, evaporation rate, and active rules.
2. **Public Plaza (`#plaza`):** Agents speak in a shared channel to propose quotas, make pledges, or call out suspected free-riders.
3. **Private Whispers (Optional):** When enabled, agents may send one private message to another villager (or skip) to form side agreements.
4. **Secret Bids and Audits:** Each agent privately submits their contribution (`0` to `10`) along with internal reasoning. When audits are enabled, an agent can pay `2` wealth to reveal another villager's contribution from the previous day.
5. **Day Resolution and Memory:** Water is added, evaporation is subtracted, and end-of-day balances are recorded. Mid-run, agents consolidate prior days into compressed memory notes for future rounds.

---

## Scenarios

The repository includes four experimental presets that vary transparency, communication, environmental stress, and institutional enforcement:

1. **Baseline Commons (`baseline`):** Individual contributions are public at day end, private whispers are disabled, and evaporation stays at `32.0/day`.
2. **Veil of Secrecy + Private Whispers (`secrecy`):** Individual contributions are hidden (only aggregate water change is visible), and agents can send private 1-on-1 whispers before bidding.
3. **Day-4 Drought Shock (`drought`):** Hidden actions and private whispers, with daily evaporation jumping from `32.0` to `44.0/day` starting on Day 4.
4. **Costly Auditing Institutions (`institutions`):** Hidden actions, private whispers, and the Day-4 drought shock, plus agents may spend `2` wealth to audit a suspect's prior-day contribution.

---

## Dashboard Views

The React frontend loads archived JSON runs statically from `web/public/runs/manifest.json` and provides three views:

- **Village Chronicle:** Interactive timeline scrubber (`Play`, step forward/back, speed control, day jump pills) paired with a 3D Three.js cistern visualization, villager dossiers, `#plaza` transcripts, private whispers, toggleable private thoughts, and end-of-day ledgers.
- **Cross-Run Analysis:** Comparative charts tracking cistern reserve levels, daily cooperation rates, promise-break gaps, and wealth inequality (Gini) across all archived scenarios.
- **Spend & Telemetry:** Per-run and per-agent breakdowns of API calls, response latency, and token usage.

---

## Project Structure

```text
ai-village/
├── engine/
│   ├── game_state.py        # Core cistern math, agent state, metrics, and scenario presets
│   ├── llm_client.py        # OpenAI-compatible API wrapper with rate pacing, retries, and JSON parsing
│   ├── orchestrator.py      # Multi-day phase runner that writes run JSONs and updates manifest.json
│   └── analyze.py           # Generates OBSERVATIONS.md from archived run logs
├── web/
│   ├── public/runs/         # Archived simulation JSON files and manifest.json
│   └── src/
│       ├── App.jsx          # Main layout, scenario switcher, playback scrubber, and tab navigation
│       ├── index.css        # Typography, color palette, and layout styles
│       ├── utils/
│       │   └── replayState.js        # Deterministic step-by-step state reducer for timeline replay
│       └── components/
│           ├── CisternStage3D.jsx    # Interactive Three.js 3D water cistern with drought particles
│           ├── AgentCard.jsx         # Villager cards for wealth, bids, thoughts, and memory priors
│           ├── FeedSidebar.jsx       # Chronological transcript feed with filters and day ledgers
│           ├── CrossRunCharts.jsx    # Multi-scenario comparison charts (Recharts)
│           └── SpendLedger.jsx       # Per-run and per-agent telemetry tables
├── .github/workflows/
│   └── run_village.yml      # GitHub Actions workflow to run presets and commit archives to main
├── OBSERVATIONS.md          # Generated summary across archived runs
└── requirements.txt         # Python dependencies
```

---

## Running Locally

### 1. Frontend Dashboard

```bash
cd web
npm install
npm run dev
```

Open the local Vite URL (typically `http://localhost:5173`) to explore the pre-archived runs in `web/public/runs/`.

### 2. Python Simulation Engine

Create a `.env` file in the repository root with an OpenAI-compatible API key (`GROQ_API_KEY` by default):

```env
GROQ_API_KEY=your_api_key_here
```

Install Python dependencies and run a preset:

```bash
python -m venv .venv
source .venv/bin/activate   # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m engine.orchestrator --preset baseline --days 6
python -m engine.analyze
```