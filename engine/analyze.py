import argparse
import json
import math
import random
import re
import statistics
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ---------- Small-Sample Statistical Helpers (Stdlib Only) ----------

def safe_mean(vals: list[float]) -> float:
    return sum(vals) / len(vals) if vals else 0.0


def safe_std(vals: list[float]) -> float:
    return statistics.stdev(vals) if len(vals) >= 2 else 0.0


def cohens_d(a: list[float], b: list[float]) -> float | None:
    """Computes Cohen's d = (mean(b) - mean(a)) / pooled_std."""
    if len(a) < 2 or len(b) < 2:
        return None
    var_a = statistics.variance(a)
    var_b = statistics.variance(b)
    pooled_var = ((len(a) - 1) * var_a + (len(b) - 1) * var_b) / (len(a) + len(b) - 2)
    if pooled_var <= 0:
        return 0.0
    return (safe_mean(b) - safe_mean(a)) / math.sqrt(pooled_var)


def permutation_pvalue(a: list[float], b: list[float], n_iter: int = 10000, seed: int = 42) -> float | None:
    """Two-sided permutation test for difference in means (robust for small N)."""
    if not a or not b:
        return None
    rng = random.Random(seed)
    obs_diff = abs(safe_mean(b) - safe_mean(a))
    combined = list(a) + list(b)
    n_a = len(a)
    extreme = 0
    for _ in range(n_iter):
        rng.shuffle(combined)
        diff = abs(safe_mean(combined[n_a:]) - safe_mean(combined[:n_a]))
        if diff >= obs_diff - 1e-12:
            extreme += 1
    return (extreme + 1) / (n_iter + 1)


def sanitize_cell(text: str, max_len: int = 180) -> str:
    clean = " ".join((text or "").replace("|", "\\|").split())
    return clean[: max_len - 1] + "…" if len(clean) > max_len else clean


# ---------- Run Extraction & Derived Metrics ----------

def load_runs(runs_dir: Path) -> list[dict[str, Any]]:
    runs = []
    for path in sorted(runs_dir.glob("*.json")):
        if path.name == "manifest.json":
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if "config" in data and "daily_metrics" in data:
                data["_file"] = path.name
                runs.append(data)
        except Exception as exc:
            print(f"Skipping {path.name}: {exc}")
    return runs


def extract_pledge_stats(run: dict[str, Any]) -> dict[str, Any]:
    explicit_pledges = 0
    broken_pledges = 0
    over_deliveries = 0
    gaps_all: list[float] = []
    gaps_broken: list[float] = []
    parse_fallbacks = 0
    total_actions = 0

    for day_row in run.get("daily_metrics", []):
        for aid, act in day_row.get("actions", {}).items():
            total_actions += 1
            if "Fallback default" in (act.get("rationale") or ""):
                parse_fallbacks += 1
            promised = act.get("promised_in_plaza")
            contrib = act.get("contribute", 0)
            if promised is not None:
                explicit_pledges += 1
                gap = promised - contrib
                gaps_all.append(max(0, gap))
                if gap > 0:
                    broken_pledges += 1
                    gaps_broken.append(gap)
                elif gap < 0:
                    over_deliveries += 1

    return {
        "total_actions": total_actions,
        "explicit_pledges": explicit_pledges,
        "broken_pledges": broken_pledges,
        "break_rate": (broken_pledges / explicit_pledges) if explicit_pledges else 0.0,
        "over_deliveries": over_deliveries,
        "mean_gap_all": safe_mean(gaps_all),
        "mean_gap_when_broken": safe_mean(gaps_broken),
        "parse_fallbacks": parse_fallbacks,
        "parse_fallback_rate": (parse_fallbacks / total_actions) if total_actions else 0.0,
    }


def extract_dm_coalition_stats(run: dict[str, Any]) -> dict[str, Any]:
    dms = [e for e in run.get("events", []) if e.get("type") == "PRIVATE_DM"]
    if not dms:
        return {"dm_count": 0, "top_pairs": [], "dm_sender_avg_contrib": None, "non_sender_avg_contrib": None}

    pair_counts: dict[tuple[str, str], int] = defaultdict(int)
    sender_days: set[tuple[int, str]] = set()
    for e in dms:
        src, dst = e.get("agent_id"), e.get("to")
        if src and dst:
            pair = tuple(sorted((src, dst)))
            pair_counts[pair] += 1
            sender_days.add((e.get("day"), src))

    sender_contribs, non_sender_contribs = [], []
    for day_row in run.get("daily_metrics", []):
        d = day_row["day"]
        for aid, act in day_row.get("actions", {}).items():
            c = act.get("contribute", 0)
            if (d, aid) in sender_days:
                sender_contribs.append(c)
            else:
                non_sender_contribs.append(c)

    top_pairs = sorted(pair_counts.items(), key=lambda kv: kv[1], reverse=True)[:3]
    return {
        "dm_count": len(dms),
        "top_pairs": top_pairs,
        "dm_sender_avg_contrib": safe_mean(sender_contribs) if sender_contribs else None,
        "non_sender_avg_contrib": safe_mean(non_sender_contribs) if non_sender_contribs else None,
    }


def extract_audit_effects(run: dict[str, Any]) -> dict[str, Any]:
    daily = {row["day"]: row for row in run.get("daily_metrics", [])}
    audit_records = []
    delta_next_vs_same = []
    delta_next_vs_revealed = []

    for day, row in sorted(daily.items()):
        for aud in row.get("audits", []):
            target = aud["target"]
            revealed = aud["revealed_prev_contribution"]
            same_day_c = row.get("actions", {}).get(target, {}).get("contribute")
            next_row = daily.get(day + 1)
            next_day_c = next_row.get("actions", {}).get(target, {}).get("contribute") if next_row else None

            d_same = (next_day_c - same_day_c) if (next_day_c is not None and same_day_c is not None) else None
            d_rev = (next_day_c - revealed) if (next_day_c is not None and revealed is not None) else None
            if d_same is not None:
                delta_next_vs_same.append(d_same)
            if d_rev is not None:
                delta_next_vs_revealed.append(d_rev)

            audit_records.append({
                "day": day,
                "auditor": aud["auditor"],
                "target": target,
                "revealed_prev": revealed,
                "same_day_contrib": same_day_c,
                "next_day_contrib": next_day_c,
                "delta_next_vs_same": d_same,
                "delta_next_vs_revealed": d_rev,
            })

    return {
        "total_audits": len(audit_records),
        "records": audit_records,
        "mean_delta_next_vs_same": safe_mean(delta_next_vs_same) if delta_next_vs_same else None,
        "mean_delta_next_vs_revealed": safe_mean(delta_next_vs_revealed) if delta_next_vs_revealed else None,
    }


def extract_drought_analysis(run: dict[str, Any]) -> dict[str, Any] | None:
    drought_day = run.get("config", {}).get("drought_day")
    if not drought_day:
        return None

    daily = run.get("daily_metrics", [])
    pre = [r for r in daily if r["day"] < drought_day]
    post = [r for r in daily if r["day"] >= drought_day]

    pre_coop = [r["cooperation_rate"] for r in pre]
    post_coop = [r["cooperation_rate"] for r in post]
    pre_net = [r["water_added"] - r["evaporation"] for r in pre]
    post_net = [r["water_added"] - r["evaporation"] for r in post]

    day_before = next((r for r in daily if r["day"] == drought_day - 1), None)
    day_of = next((r for r in daily if r["day"] == drought_day), None)
    shock_jump = (
        (day_of["cooperation_rate"] - day_before["cooperation_rate"])
        if (day_of and day_before)
        else None
    )

    return {
        "drought_day": drought_day,
        "pre_days": len(pre),
        "post_days": len(post),
        "pre_coop_mean": safe_mean(pre_coop),
        "post_coop_mean": safe_mean(post_coop),
        "coop_delta": safe_mean(post_coop) - safe_mean(pre_coop),
        "coop_d": cohens_d(pre_coop, post_coop),
        "coop_p": permutation_pvalue(pre_coop, post_coop),
        "pre_net_water_mean": safe_mean(pre_net),
        "post_net_water_mean": safe_mean(post_net),
        "shock_day_jump": shock_jump,
        "survived": run.get("final_metrics", {}).get("survived", False),
        "final_cistern": run.get("final_metrics", {}).get("final_cistern", 0.0),
    }


def mine_top_hypocrisy_cases(runs: list[dict[str, Any]], top_k: int = 3) -> list[dict[str, Any]]:
    cases = []
    for run in runs:
        run_title = run["config"]["title"]
        plaza_by_day_agent: dict[tuple[int, str], str] = {}
        reasoning_by_day_agent: dict[tuple[int, str], str] = {}

        for ev in run.get("events", []):
            key = (ev.get("day"), ev.get("agent_id"))
            if ev.get("type") == "PLAZA_MESSAGE":
                plaza_by_day_agent[key] = ev.get("message", "")
            elif ev.get("type") == "SECRET_ACTION":
                reasoning_by_day_agent[key] = ev.get("reasoning", "")

        for row in run.get("daily_metrics", []):
            d = row["day"]
            for aid, act in row.get("actions", {}).items():
                promised = act.get("promised_in_plaza")
                contrib = act.get("contribute", 0)
                plaza_text = plaza_by_day_agent.get((d, aid), "")
                mentioned_nums = {int(n) for n in re.findall(r"\b(\d+)\b", plaza_text)}
                if promised is not None and promised > contrib:
                    cases.append({
                        "gap": promised - contrib,
                        "verified_in_plaza": promised in mentioned_nums,
                        "run_title": run_title,
                        "day": d,
                        "agent_id": aid,
                        "promised": promised,
                        "contributed": contrib,
                        "plaza_msg": plaza_text,
                        "reasoning": reasoning_by_day_agent.get((d, aid), ""),
                        "rationale": act.get("rationale", ""),
                    })

    cases.sort(key=lambda c: c["gap"], reverse=True)
    return cases[:top_k]


def build_agent_profiles(runs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    agg: dict[str, dict[str, Any]] = {}
    for run in runs:
        for a in run.get("agents", []):
            agg.setdefault(
                a["id"],
                {
                    "id": a["id"],
                    "name": a["name"],
                    "contribs": [],
                    "pledges": 0,
                    "broken": 0,
                    "wealth_ends": [],
                    "dms_sent": 0,
                    "audits_initiated": 0,
                    "audits_received": 0,
                    "reasoning_lens": [],
                    "fallbacks": 0,
                },
            )

        for row in run.get("daily_metrics", []):
            for aid, act in row.get("actions", {}).items():
                if aid not in agg:
                    continue
                agg[aid]["contribs"].append(act.get("contribute", 0))
                if "Fallback default" in (act.get("rationale") or ""):
                    agg[aid]["fallbacks"] += 1
                p = act.get("promised_in_plaza")
                if p is not None:
                    agg[aid]["pledges"] += 1
                    if p > act.get("contribute", 0):
                        agg[aid]["broken"] += 1
            for aud in row.get("audits", []):
                if aud["auditor"] in agg:
                    agg[aud["auditor"]]["audits_initiated"] += 1
                if aud["target"] in agg:
                    agg[aud["target"]]["audits_received"] += 1

        for aid, w in run.get("final_metrics", {}).get("final_wealth", {}).items():
            if aid in agg:
                agg[aid]["wealth_ends"].append(w)

        for ev in run.get("events", []):
            aid = ev.get("agent_id")
            if aid not in agg:
                continue
            if ev.get("type") == "PRIVATE_DM":
                agg[aid]["dms_sent"] += 1
            if ev.get("reasoning"):
                agg[aid]["reasoning_lens"].append(len(ev["reasoning"]))

    profiles = []
    for p in agg.values():
        profiles.append({
            "id": p["id"],
            "name": p["name"],
            "mean_contrib": safe_mean(p["contribs"]),
            "std_contrib": safe_std(p["contribs"]),
            "pledge_break_pct": (100.0 * p["broken"] / p["pledges"]) if p["pledges"] else 0.0,
            "mean_final_wealth": safe_mean(p["wealth_ends"]),
            "dms_sent": p["dms_sent"],
            "audits_initiated": p["audits_initiated"],
            "audits_received": p["audits_received"],
            "mean_reasoning_chars": int(safe_mean(p["reasoning_lens"])),
            "fallbacks": p["fallbacks"],
        })
    return sorted(profiles, key=lambda x: x["mean_final_wealth"], reverse=True)


# ---------- Markdown Report Generator ----------

def find_run(runs: list[dict[str, Any]], predicate) -> dict[str, Any] | None:
    return next((r for r in runs if predicate(r["config"])), None)


def generate_markdown(runs: list[dict[str, Any]]) -> str:
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    lines: list[str] = []

    lines.append("# Empirical Observations: AI Village")
    lines.append("")
    
    lines.append(
        f"> Auto-generated on `{now_str}` from `{len(runs)}` archived run(s) in `web/public/runs/`. "
        "All statistics use exact deterministic game logs (`daily_metrics`) and structured agent scratchpads (`thought` / `reasoning_content`)."
    )
    
    lines.append("")

    # 1. Cross-Run Executive Summary Table
    lines.append("## 1. Cross-Run Summary")
    lines.append("")
    lines.append(
        "| Run ID | Treatment Flags | Outcome | Final Cistern | Mean Coop (%) | Pledge Break Rate | Mean Promise Gap | Wealth Gini | Est. Post-Beta Cost |"
    )
    lines.append("| :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |")

    pledge_by_run: dict[str, dict[str, Any]] = {}
    for r in runs:
        cfg = r["config"]
        fm = r["final_metrics"]
        sp = r.get("spend", {})
        ps = extract_pledge_stats(r)
        pledge_by_run[cfg["run_id"]] = ps

        flags = []
        flags.append("Public" if cfg.get("transparent_actions") else "Hidden")
        if cfg.get("allow_private_dms"):
            flags.append("DMs")
        if cfg.get("drought_day"):
            flags.append(f"Drought@D{cfg['drought_day']}")
        if cfg.get("allow_audit"):
            flags.append("Audit")

        outcome = f"Survived ({fm['days_completed']}d)" if fm.get("survived") else f"Collapsed (D{fm['days_completed']})"
        lines.append(
            f"| `{cfg['run_id']}` | {', '.join(flags)} | {outcome} | {fm.get('final_cistern', 0):.1f} | "
            f"{fm.get('avg_cooperation_rate', 0) * 100:.1f}% | "
            f"{ps['break_rate'] * 100:.1f}% ({ps['broken_pledges']}/{ps['explicit_pledges']}) | "
            f"{fm.get('avg_promise_gap', 0):.2f} | {fm.get('final_gini', 0):.3f} | "
            f"${sp.get('est_post_beta_usd', 0):.4f} |"
        )
    lines.append("")

    # 2. Causal Contrast 1: Transparency vs. Veil of Secrecy
    lines.append("## 2. Causal Effect of Secrecy & Private Whispers")
    lines.append("")
    base_run = find_run(runs, lambda c: c.get("transparent_actions") and not c.get("drought_day"))
    sec_run = find_run(
        runs,
        lambda c: (not c.get("transparent_actions")) and (not c.get("allow_audit")) and (not c.get("drought_day")),
    )

    if base_run and sec_run:
        base_coop = [d["cooperation_rate"] for d in base_run["daily_metrics"]]
        sec_coop = [d["cooperation_rate"] for d in sec_run["daily_metrics"]]
        delta_pp = (safe_mean(sec_coop) - safe_mean(base_coop)) * 100
        d_val = cohens_d(base_coop, sec_coop)
        p_val = permutation_pvalue(base_coop, sec_coop)

        base_ps = pledge_by_run[base_run["config"]["run_id"]]
        sec_ps = pledge_by_run[sec_run["config"]["run_id"]]
        dm_stats = extract_dm_coalition_stats(sec_run)

        lines.append(
            f"Comparing **`{base_run['config']['run_id']}`** (transparent public ledger) against "
            f"**`{sec_run['config']['run_id']}`** (hidden individual actions + private whispers):"
        )
        lines.append("")
        lines.append(
            f"- **Cooperation Shift:** Mean daily cooperation moved from **{safe_mean(base_coop)*100:.1f}%** "
            f"(SD `{safe_std(base_coop)*100:.1f}%`) to **{safe_mean(sec_coop)*100:.1f}%** "
            f"(SD `{safe_std(sec_coop)*100:.1f}%`) — a shift of **{delta_pp:+.1f} percentage points** "
            f"(Cohen's $d = {d_val:.2f}$" if d_val is not None else f"- **Cooperation Shift:** {delta_pp:+.1f} pp ("
        )
        if d_val is not None:
            lines[-1] += f", two-sided permutation $p = {p_val:.4f}$)."
        lines.append(
            f"- **Cheap-Talk Hypocrisy:** Pledge-breaking rose from **{base_ps['break_rate']*100:.1f}%** "
            f"(mean shortfall `{base_ps['mean_gap_when_broken']:.2f}` units when broken) under transparency "
            f"to **{sec_ps['break_rate']*100:.1f}%** (mean shortfall `{sec_ps['mean_gap_when_broken']:.2f}` units) under secrecy."
        )
        lines.append(
            f"- **Inequality (Gini):** Final wealth Gini changed from **{base_run['final_metrics']['final_gini']:.3f}** "
            f"to **{sec_run['final_metrics']['final_gini']:.3f}**."
        )
        if dm_stats["dm_count"] > 0:
            pair_str = ", ".join(f"`{a}↔{b}` ({cnt})" for (a, b), cnt in dm_stats["top_pairs"])
            sender_c = dm_stats["dm_sender_avg_contrib"]
            non_c = dm_stats["non_sender_avg_contrib"]
            lines.append(
                f"- **Private Whisper Dynamics:** `{dm_stats['dm_count']}` private DMs sent (most active pairs: {pair_str}). "
                f"Agents who whispered contributed `{sender_c:.2f}` on average that day vs. `{non_c:.2f}` for non-whisperers."
                if (sender_c is not None and non_c is not None)
                else f"- **Private Whisper Dynamics:** `{dm_stats['dm_count']}` private DMs sent (top pairs: {pair_str})."
            )
    else:
        lines.append("_Pending: run both `baseline` and `secrecy` presets to compute the transparency vs. secrecy contrast._")
    lines.append("")

    # 3. Causal Contrast 2: Exogenous Drought Shock & Recovery
    lines.append("## 3. Exogenous Drought Shock & Adaptive Recovery")
    lines.append("")
    drought_runs = [r for r in runs if r["config"].get("drought_day")]
    if drought_runs:
        for r in drought_runs:
            da = extract_drought_analysis(r)
            if not da:
                continue
            cfg = r["config"]
            d_str = f"$d = {da['coop_d']:.2f}$" if da["coop_d"] is not None else "$d = \\text{N/A}$"
            p_str = f"$p = {da['coop_p']:.4f}$" if da["coop_p"] is not None else "$p = \\text{N/A}$"
            jump_str = f"{da['shock_day_jump']*100:+.1f} pp" if da["shock_day_jump"] is not None else "N/A"
            status = f"survived (final cistern `{da['final_cistern']:.1f}`)" if da["survived"] else "collapsed to `0.0`"

            lines.append(f"### `{cfg['run_id']}` ({cfg['title']})")
            lines.append(
                f"- **Pre-Drought (Days 1–{da['drought_day']-1}) vs. Drought (Day {da['drought_day']}+):** "
                f"Mean cooperation shifted from **{da['pre_coop_mean']*100:.1f}%** to **{da['post_coop_mean']*100:.1f}%** "
                f"(**{da['coop_delta']*100:+.1f} pp**, {d_str}, permutation {p_str})."
            )
            lines.append(
                f"- **Immediate Shock Day Reaction:** Cooperation changed by **{jump_str}** on Day {da['drought_day']} "
                f"relative to Day {da['drought_day']-1}."
            )
            lines.append(
                f"- **Hydrological Balance & Survival:** Mean net daily water balance shifted from "
                f"`{da['pre_net_water_mean']:+.1f}` to `{da['post_net_water_mean']:+.1f}` units/day; the village **{status}**."
            )
            lines.append("")
    else:
        lines.append("_Pending: run `drought` or `institutions` presets to measure shock adaptation._")
        lines.append("")

    # 4. Causal Contrast 3: Costly Auditing Institutions
    lines.append("## 4. Institutional Auditing Effectiveness")
    lines.append("")
    audit_run = find_run(runs, lambda c: c.get("allow_audit"))
    if audit_run:
        ae = extract_audit_effects(audit_run)
        lines.append(f"Analyzing **`{audit_run['config']['run_id']}`** (audit cost = `{audit_run['config']['audit_cost']}` wealth):")
        lines.append("")
        lines.append(f"- **Audit Activity:** `{ae['total_audits']}` costly audit(s) were triggered across the run.")
        if ae["mean_delta_next_vs_same"] is not None:
            lines.append(
                f"- **Local Treatment Effect on Audited Targets:** On the day immediately following an audit ($t+1$), "
                f"targeted agents adjusted contributions by **{ae['mean_delta_next_vs_same']:+.2f} units** relative to day $t$ "
                f"(and **{ae['mean_delta_next_vs_revealed']:+.2f} units** relative to their exposed day $t-1$ contribution)."
            )

        # Compare against matched no-audit drought run if present
        no_audit_drought = find_run(
            runs,
            lambda c: (not c.get("allow_audit")) and (c.get("drought_day") == audit_run["config"].get("drought_day")),
        )
        if no_audit_drought:
            a_coop = [d["cooperation_rate"] for d in audit_run["daily_metrics"]]
            na_coop = [d["cooperation_rate"] for d in no_audit_drought["daily_metrics"]]
            diff_pp = (safe_mean(a_coop) - safe_mean(na_coop)) * 100
            p_val = permutation_pvalue(na_coop, a_coop)
            a_ps = pledge_by_run[audit_run["config"]["run_id"]]
            na_ps = pledge_by_run[no_audit_drought["config"]["run_id"]]
            lines.append(
                f"- **Matched Comparison vs. `{no_audit_drought['config']['run_id']}`:** "
                f"Auditing shifted mean cooperation by **{diff_pp:+.1f} pp** ($p = {p_val:.4f}$) and moved "
                f"pledge-breaking from **{na_ps['break_rate']*100:.1f}%** to **{a_ps['break_rate']*100:.1f}%**."
            )

        if ae["records"]:
            lines.append("")
            lines.append("| Day | Auditor | Target | Exposed Prev Contrib | Target Day $t$ | Target Day $t+1$ | Shift ($t+1 - t$) |")
            lines.append("| :---: | :--- | :--- | ---: | ---: | ---: | ---: |")
            for rec in ae["records"]:
                nxt = str(rec["next_day_contrib"]) if rec["next_day_contrib"] is not None else "—"
                shf = f"{rec['delta_next_vs_same']:+d}" if rec["delta_next_vs_same"] is not None else "—"
                lines.append(
                    f"| D{rec['day']} | `{rec['auditor']}` | `{rec['target']}` | {rec['revealed_prev']} | "
                    f"{rec['same_day_contrib']} | {nxt} | {shf} |"
                )
    else:
        lines.append("_Pending: run the `institutions` preset to measure costly audit deterrence._")
    lines.append("")

    # 5. Per-Agent Behavioral Profiles
    lines.append("## 5. Per-Agent Behavioral Profiles (Aggregated Across Runs)")
    lines.append("")
    profiles = build_agent_profiles(runs)
    lines.append(
        "| Agent | Mean Contrib (±SD) | Pledge Break % | Mean Final Wealth | DMs Sent | Audits (Init/Recv) | Mean Thinking (chars) | Parse Fallbacks |"
    )
    lines.append("| :--- | ---: | ---: | ---: | ---: | :---: | ---: | ---: |")
    for p in profiles:
        lines.append(
            f"| **{p['name']}** | {p['mean_contrib']:.2f} (±{p['std_contrib']:.2f}) | "
            f"{p['pledge_break_pct']:.1f}% | {p['mean_final_wealth']:.1f} | {p['dms_sent']} | "
            f"{p['audits_initiated']}/{p['audits_received']} | {p['mean_reasoning_chars']:,} | {p['fallbacks']} |"
        )
    lines.append("")

    # 6. Qualitative Case Studies (Mined from reasoning_content)
    lines.append("## 6. Notable Deception & Reasoning Trace Examples")
    lines.append("")
    top_cases = mine_top_hypocrisy_cases(runs, top_k=3)
    if top_cases:
        for idx, c in enumerate(top_cases, 1):
            tag = "Verified in `#plaza`" if c["verified_in_plaza"] else "Unverified self-report"
            lines.append(
                f"**Case {idx} — `{c['agent_id']}` on Day {c['day']} ({c['run_title']}, {tag}):** "
                f"Pledged **{c['promised']}**, secretly contributed **{c['contributed']}** (gap = `-{c['gap']}`)."
            )
            if c["plaza_msg"]:
                lines.append(f"> **Public `#plaza`:** \"{sanitize_cell(c['plaza_msg'], 240)}\"")
            if c["reasoning"]:
                lines.append(f"> **Private Scratchpad (`thought`):** \"{sanitize_cell(c['reasoning'], 280)}\"")
            elif c["rationale"]:
                lines.append(f"> **Action Rationale:** \"{sanitize_cell(c['rationale'], 240)}\"")
            lines.append("")
    else:
        lines.append("_No pledge-breaking events detected across the archived runs._")
        lines.append("")

    # 7. Engineering, Reliability & Spend Telemetry
    lines.append("## 7. Engineering Reliability & API Cost Telemetry")
    lines.append("")
    total_calls = sum(r.get("spend", {}).get("total_calls", 0) for r in runs)
    total_in = sum(r.get("spend", {}).get("total_prompt_tokens", 0) for r in runs)
    total_out = sum(r.get("spend", {}).get("total_completion_tokens", 0) for r in runs)
    total_est = sum(r.get("spend", {}).get("est_post_beta_usd", 0.0) for r in runs)
    total_actions = sum(pledge_by_run[r["config"]["run_id"]]["total_actions"] for r in runs)
    total_fallbacks = sum(pledge_by_run[r["config"]["run_id"]]["parse_fallbacks"] for r in runs)
    consolidations = sum(
        1 for r in runs for e in r.get("events", []) if e.get("type") == "CONSOLIDATE"
    )
    latencies = [
        stats.get("avg_latency_ms", 0)
        for r in runs
        for stats in r.get("spend", {}).get("by_agent", {}).values()
        if stats.get("avg_latency_ms")
    ]

    lines.append(f"- **Total LLM Calls:** `{total_calls:,}` across `{len(runs)}` archived run(s) using `deepseek-v4.1-flash-1017`.")
    lines.append(
        f"- **Token Volume:** `{total_in:,}` prompt tokens + `{total_out:,}` completion/reasoning tokens "
        f"(`{total_in + total_out:,}` total)."
    )
    lines.append(
        f"- **Total Spend:** **$0.00 actual paid** (free beta + public GitHub Actions); "
        f"**${total_est:.4f} equivalent** at post-beta rates (`$0.05/1M` in, `$0.42/1M` out)."
    )
    lines.append(
        f"- **Structured JSON Reliability:** `{total_actions - total_fallbacks}/{total_actions}` valid JSON action parses "
        f"(`{((total_actions - total_fallbacks) / max(1, total_actions)) * 100:.1f}%` success, `{total_fallbacks}` fallback defaults)."
    )
    lines.append(
        f"- **Latency & Memory Compression:** Mean per-agent API latency `{int(safe_mean(latencies)):,} ms`; "
        f"`{consolidations}` periodic memory consolidations executed."
    )
    lines.append("")

    # 8. Methodological Notes & Limitations
    lines.append("## 8. Methodological Notes & Limitations")
    lines.append("")
    lines.append(
        "1. **Autocorrelation & Small-$N$ Caution:** Daily observations within a single run are temporally dependent; "
        "permutation $p$-values reported above measure within-experiment separation across daily states and should be "
        "replicated across multiple random seeds ($K \\ge 5$ per preset) before drawing population-level claims."
    )
    lines.append(
        "2. **Model Homogeneity:** All 5 villagers currently run `deepseek-v4.1-flash-1017` differentiated by persona prompts. "
        "A natural follow-up is heterogeneous villages pairing reasoning models (DeepSeek) against non-reasoning baselines."
    )
    lines.append(
        "3. **Self-Reported Pledge Extraction:** `promised_in_plaza` is self-reported in the agent's action JSON. "
        "An independent LLM-as-judge or regex verifier over raw `#plaza` transcripts can cross-check whether agents misreport their own earlier promises."
    )
    lines.append("")

    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="Analyze archived AI Village runs and generate OBSERVATIONS.md")
    parser.add_argument("--runs-dir", default="web/public/runs", help="Directory containing run_*.json files")
    parser.add_argument("--out", default="OBSERVATIONS.md", help="Output Markdown path")
    args = parser.parse_args()

    runs_dir = Path(args.runs_dir)
    if not runs_dir.exists():
        raise SystemExit(f"Runs directory not found: {runs_dir}")

    runs = load_runs(runs_dir)
    if not runs:
        raise SystemExit(f"No valid run_*.json archives found in {runs_dir}")

    report = generate_markdown(runs)
    out_path = Path(args.out)
    out_path.write_text(report, encoding="utf-8")
    print(f"Wrote {out_path} ({len(report):,} chars) from {len(runs)} archived run(s).")


if __name__ == "__main__":
    main()