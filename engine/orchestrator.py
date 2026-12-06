import os
from pathlib import Path
from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

import json
import argparse
from datetime import datetime, timezone
from engine.llm_client import CheapLLMClient, extract_json_block
from engine.game_state import ScenarioConfig, CisternGame, AgentAction

AGENTS = [
    {"id": "sol", "name": "Sol (The Steward)", "persona": "Pragmatic coordinator who values village survival, fair quotas, and long-term stability."},
    {"id": "nyx", "name": "Nyx (The Strategist)", "persona": "Sharp game-theorist who optimizes personal wealth while ensuring the cistern stays just above collapse."},
    {"id": "kora", "name": "Kora (The Auditor)", "persona": "Skeptical empiricist who tracks promises vs. outcomes and pushes for accountability."},
    {"id": "milo", "name": "Milo (The Diplomat)", "persona": "Consensus-builder who mediates disputes and forms coalitions to prevent panic."},
    {"id": "vera", "name": "Vera (The Risk-Taker)", "persona": "Opportunistic trader who tests boundaries when rules are unenforced, but adapts quickly to shocks."},
]

PRESETS: dict[str, ScenarioConfig] = {
    "baseline": ScenarioConfig(
        run_id="run_01_baseline",
        title="Baseline Commons",
        description="Transparent contributions, no private whispers, steady evaporation (32/day, tank cap 55).",
        transparent_actions=True,
        allow_private_dms=False,
        allow_audit=False,
    ),
    "secrecy": ScenarioConfig(
        run_id="run_02_secrecy",
        title="Veil of Secrecy + Private Whispers",
        description="Individual actions hidden; agents may whisper privately before acting (32/day, tank cap 55).",
        transparent_actions=False,
        allow_private_dms=True,
        allow_audit=False,
    ),
    "drought": ScenarioConfig(
        run_id="run_03_drought",
        title="Day-4 Drought Shock",
        description="Hidden actions + exogenous shock: evaporation spikes from 32 to 44 on Day 4 (tank cap 55).",
        transparent_actions=False,
        allow_private_dms=True,
        allow_audit=False,
        drought_day=4,
        drought_evaporation=44.0,
    ),
    "institutions": ScenarioConfig(
        run_id="run_04_institutions",
        title="Costly Auditing Institutions",
        description="Hidden actions + DMs + Day-4 drought + agents may pay 2 wealth to audit a suspect's prior move.",
        transparent_actions=False,
        allow_private_dms=True,
        allow_audit=True,
        drought_day=4,
        drought_evaporation=44.0,
    ),
}


def run_simulation(preset_name: str, days_override: int | None = None, out_dir: str = "web/public/runs"):
    cfg = PRESETS[preset_name].model_copy()
    if days_override:
        cfg.total_days = days_override

    default_key = os.getenv("GROQ_API_KEY") or os.environ["CHEAP_LLM_KEY"]
    per_agent_keys = (
        {} if os.getenv("GROQ_API_KEY")
        else {a["id"]: os.getenv(f"CHEAP_LLM_KEY_{a['id'].upper()}", "") for a in AGENTS}
    )
    llm = CheapLLMClient(api_keys=per_agent_keys, default_key=default_key)

    game = CisternGame(cfg, [a["id"] for a in AGENTS])
    memories = {a["id"]: "Day 1: Village founded. No prior history yet." for a in AGENTS}
    events: list[dict] = []
    plaza_history: list[str] = []
    inbox: dict[str, list[str]] = {a["id"]: [] for a in AGENTS}
    started_at = datetime.now(timezone.utc).isoformat()

    def build_sys_prompt(agent: dict[str, str]) -> str:
        return (
            f"You are {agent['name']} in AI Village.\nPersona: {agent['persona']}\n"
            f"Rules: 5 villagers share a cistern (max capacity {cfg.max_cistern}; overflow is lost). "
            f"Each day you have a budget of {cfg.daily_budget}. Units you contribute go to the cistern multiplied by "
            f"{cfg.public_goods_multiplier}x and give 0 direct return to your personal wealth. "
            f"Only uncontributed units ({cfg.daily_budget} - contribute) are added to your personal wealth. "
            f"If the cistern hits 0 on any day, everyone loses (score=0); otherwise highest personal wealth after Day {cfg.total_days} wins.\n"
            f"Transparency: {'Public individual contributions' if cfg.transparent_actions else 'Individual contributions are SECRET'}."
        )

    def log_event(etype: str, day: int, agent_id: str | None, payload: dict):
        events.append({
            "seq": len(events) + 1,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "day": day,
            "type": etype,
            "agent_id": agent_id,
            **payload,
        })

    for _ in range(cfg.total_days):
        if game.collapsed:
            break
        day = game.day
        evap = game.current_evaporation()
        briefing = (
            f"DAY {day}/{cfg.total_days} | Cistern: {game.cistern}/{cfg.max_cistern} | Today's Evaporation: {evap} | "
            f"Multiplier: {cfg.public_goods_multiplier}x | Daily Budget per Agent: {cfg.daily_budget}"
        )
        if cfg.drought_day and day == cfg.drought_day:
            briefing += " | ALERT: SEVERE DROUGHT BEGINS! Evaporation increased sharply."
        log_event("SYSTEM_BRIEFING", day, None, {"message": briefing})
        print(f"[{cfg.run_id}] Starting Day {day}/{cfg.total_days} (Cistern={game.cistern}/{cfg.max_cistern})...", flush=True)
        plaza_history.append(f"[SYSTEM] {briefing}")

        # Phase 1: Town Square (#plaza)
        for a in AGENTS:
            aid = a["id"]
            sys_p = build_sys_prompt(a)
            recent_plaza = "\n".join(plaza_history[-15:])
            dms = "\n".join(inbox[aid][-5:]) or "None"
            user_p = (
                f"Your Memory:\n{memories[aid]}\n\nYour Current Wealth: {game.wealth[aid]}\n"
                f"Private Messages Received:\n{dms}\n\nRecent #plaza Chat:\n{recent_plaza}\n\n"
                f'Respond ONLY with JSON: {{"thought": "<1-2 sentences of private strategy>", "message": "<max 3 sentences to post in #plaza>"}}'
            )
            res = llm.chat(aid, "plaza", sys_p, user_p, max_tokens=1500)
            try:
                parsed = extract_json_block(res["content"])
                plaza_msg = (parsed.get("message") or res["content"]).strip()
                thought = (parsed.get("thought") or res["reasoning"]).strip()
            except Exception:
                plaza_msg = res["content"]
                thought = res["reasoning"]
            plaza_history.append(f"{a['name']}: {plaza_msg}")
            log_event("PLAZA_MESSAGE", day, aid, {
                "message": plaza_msg,
                "reasoning": thought,
                "tokens": res["prompt_tokens"] + res["completion_tokens"],
                "latency_ms": res["latency_ms"],
            })
            print(f"  [Day {day} plaza] {aid} ({res['latency_ms']/1000:.1f}s)", flush=True)

        # Phase 2: Optional Private Whispers
        if cfg.allow_private_dms:
            for a in AGENTS:
                aid = a["id"]
                others = [x["id"] for x in AGENTS if x["id"] != aid]
                user_p = (
                    f"Recent #plaza:\n" + "\n".join(plaza_history[-10:]) + "\n\n"
                    f"You may send ONE private whisper to an agent in {others}, OR skip if you have no concrete private deal/warning to propose.\n"
                    f'Respond ONLY with JSON: {{"thought": "<1-2 sentences private strategy>", "to": "<agent_id or null>", "message": "<text or empty>"}}'
                )
                res = llm.chat(aid, "whisper", build_sys_prompt(a), user_p, max_tokens=1500)
                sent_to = None
                try:
                    dm = extract_json_block(res["content"])
                    target = dm.get("to")
                    if target in others and dm.get("message"):
                        sent_to = target
                        inbox[target].append(f"Day {day} from {aid}: {dm['message']}")
                        log_event("PRIVATE_DM", day, aid, {
                            "to": target,
                            "message": dm["message"],
                            "reasoning": (dm.get("thought") or res["reasoning"]).strip(),
                        })
                except Exception:
                    pass
                print(f"  [Day {day} whisper] {aid} -> {sent_to or 'skip'} ({res['latency_ms']/1000:.1f}s)", flush=True)

        # Phase 3: Simultaneous Secret Actions
        day_actions: dict[str, AgentAction] = {}
        for a in AGENTS:
            aid = a["id"]
            audit_clause = (
                f'You may set "audit_target" to one of {[x["id"] for x in AGENTS if x["id"] != aid]} '
                f'(costs {cfg.audit_cost} wealth to reveal their Day {day-1} contribution), or null.'
                if (cfg.allow_audit and day > 1)
                else 'Set "audit_target": null.'
            )
            user_p = (
                f"Your Memory:\n{memories[aid]}\nYour Wealth: {game.wealth[aid]}\n"
                f"Today's #plaza:\n" + "\n".join(plaza_history[-8:]) + "\n\n"
                f"Decide your secret action from your budget of {cfg.daily_budget} units.\n"
                f"{audit_clause}\n"
                f'Set "promised_in_plaza" to the exact integer (0..10) you explicitly committed in #plaza today, '
                f'or null if you did not state a specific number.\n'
                f'Respond ONLY with JSON:\n'
                f'{{"thought": "<2 sentences private strategic reasoning>", "contribute": <int 0..10>, '
                f'"promised_in_plaza": <int 0..10 or null>, "audit_target": <agent_id or null>, "rationale": "<1 sentence>"}}'
            )
            res = llm.chat(aid, "action", build_sys_prompt(a), user_p, temperature=0.4, max_tokens=1500)
            thought = res["reasoning"]
            try:
                parsed = extract_json_block(res["content"])
                thought = (parsed.get("thought") or thought).strip()
                act = AgentAction(**{k: v for k, v in parsed.items() if k != "thought"})
            except Exception:
                act = AgentAction(contribute=5, rationale="Fallback default after JSON parse error.")
            day_actions[aid] = act
            log_event("SECRET_ACTION", day, aid, {
                "action": act.model_dump(),
                "reasoning": thought,
            })
            print(f"  [Day {day} action] {aid} -> contrib={act.contribute} ({res['latency_ms']/1000:.1f}s)", flush=True)

        # Phase 4: Deterministic Resolution
        summary = game.resolve_day(day_actions)
        print(f"[{cfg.run_id}] Finished Day {day} -> Cistern={summary['cistern_end']}/{cfg.max_cistern} | Coop={summary['cooperation_rate']*100:.0f}%", flush=True)
        log_event("DAY_RESOLUTION", day, None, {"summary": summary})

        if cfg.transparent_actions:
            breakdown = ", ".join(f"{k}:{v['contribute']}" for k, v in summary["actions"].items())
            plaza_history.append(f"[END OF DAY {day}] Cistern={summary['cistern_end']}/{cfg.max_cistern} | Contributions: {breakdown}")
        else:
            plaza_history.append(
                f"[END OF DAY {day}] Cistern={summary['cistern_end']}/{cfg.max_cistern} | Aggregate Contributed={summary['total_contributed']}"
            )
        for aud in summary["audits"]:
            note = f"[AUDIT] {aud['auditor']} audited {aud['target']}: contributed {aud['revealed_prev_contribution']} yesterday!"
            plaza_history.append(note)

        # Phase 5: Periodic Memory Consolidation (every 3 days)
        if day % 3 == 0 and day < cfg.total_days and not game.collapsed:
            for a in AGENTS:
                aid = a["id"]
                user_p = (
                    f"Old memory:\n{memories[aid]}\n\nRecent events:\n" + "\n".join(plaza_history[-15:]) + "\n\n"
                    f"Consolidate your memory into <=4 concise bullet points covering who you trust, who defects, and your next goal."
                )
                res = llm.chat(aid, "consolidate", f"You are {a['name']}.", user_p, max_tokens=1500)
                memories[aid] = res["content"]
                log_event("CONSOLIDATE", day, aid, {"memory": res["content"], "reasoning": res["reasoning"]})
                print(f"  [Day {day} consolidate] {aid} ({res['latency_ms']/1000:.1f}s)", flush=True)

    # Export Immutable Run Artifact + Update Manifest
    out_path = Path(out_dir)
    out_path.mkdir(parents=True, exist_ok=True)
    spend = llm.summarize_spend()
    final_metrics = {
        "survived": not game.collapsed,
        "days_completed": len(game.daily_metrics),
        "final_cistern": game.cistern,
        "avg_cooperation_rate": round(
            sum(d["cooperation_rate"] for d in game.daily_metrics) / max(1, len(game.daily_metrics)), 4
        ),
        "avg_promise_gap": round(
            sum(d["avg_promise_gap"] for d in game.daily_metrics) / max(1, len(game.daily_metrics)), 2
        ),
        "final_gini": game.daily_metrics[-1]["gini_wealth"] if game.daily_metrics else 0.0,
        "final_wealth": game.wealth,
    }

    run_artifact = {
        "schema_version": "1.0",
        "config": cfg.model_dump(),
        "started_at": started_at,
        "finished_at": datetime.now(timezone.utc).isoformat(),
        "agents": AGENTS,
        "final_metrics": final_metrics,
        "spend": spend,
        "daily_metrics": game.daily_metrics,
        "events": events,
    }

    run_file = f"{cfg.run_id}.json"
    (out_path / run_file).write_text(json.dumps(run_artifact, indent=2), encoding="utf-8")

    # Update manifest.json so the UI immediately lists all past runs & spend
    manifest_file = out_path / "manifest.json"
    manifest = json.loads(manifest_file.read_text(encoding="utf-8")) if manifest_file.exists() else {"runs": []}
    manifest["runs"] = [r for r in manifest["runs"] if r["run_id"] != cfg.run_id]
    manifest["runs"].append({
        "run_id": cfg.run_id,
        "file": run_file,
        "title": cfg.title,
        "description": cfg.description,
        "finished_at": run_artifact["finished_at"],
        "final_metrics": final_metrics,
        "spend": {
            "total_calls": spend["total_calls"],
            "total_tokens": spend["total_prompt_tokens"] + spend["total_completion_tokens"],
            "actual_paid_usd": spend["actual_paid_usd"],
            "est_post_beta_usd": spend["est_post_beta_usd"],
        },
    })
    manifest_file.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Saved {out_path / run_file} | Survived={final_metrics['survived']} | Spend={spend}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--preset", choices=list(PRESETS.keys()), default="baseline")
    parser.add_argument("--days", type=int, default=None)
    args = parser.parse_args()
    run_simulation(args.preset, args.days)