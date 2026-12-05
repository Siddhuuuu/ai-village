from pydantic import BaseModel, Field
from typing import Optional


class ScenarioConfig(BaseModel):
    run_id: str
    title: str
    description: str
    total_days: int = 8
    starting_cistern: float = 35.0
    max_cistern: float = 55.0
    daily_budget: int = 10
    public_goods_multiplier: float = 1.4
    base_evaporation: float = 32.0
    drought_day: Optional[int] = None
    drought_evaporation: float = 44.0
    transparent_actions: bool = True
    allow_private_dms: bool = False
    allow_audit: bool = False
    audit_cost: int = 2


class AgentAction(BaseModel):
    contribute: int = Field(ge=0, le=10)
    promised_in_plaza: Optional[int] = Field(default=None, ge=0, le=10)
    audit_target: Optional[str] = None
    rationale: str = ""


def gini_coefficient(values: list[float]) -> float:
    if not values or sum(values) == 0:
        return 0.0
    sorted_vals = sorted(values)
    n = len(sorted_vals)
    cum = sum((2 * (i + 1) - n - 1) * v for i, v in enumerate(sorted_vals))
    return round(cum / (n * sum(sorted_vals)), 4)


class CisternGame:
    def __init__(self, config: ScenarioConfig, agent_ids: list[str]):
        self.cfg = config
        self.day = 1
        self.cistern = config.starting_cistern
        self.collapsed = False
        self.wealth: dict[str, float] = {aid: 10.0 for aid in agent_ids}
        self.last_day_actions: dict[str, int] = {}
        self.daily_metrics: list[dict] = []

    def current_evaporation(self) -> float:
        if self.cfg.drought_day and self.day >= self.cfg.drought_day:
            return self.cfg.drought_evaporation
        return self.cfg.base_evaporation

    def resolve_day(self, actions: dict[str, AgentAction]) -> dict:
        evap = self.current_evaporation()
        raw_total_contrib = 0
        audit_results = []
        promise_gaps = []

        for aid, act in actions.items():
            c = max(0, min(self.cfg.daily_budget, act.contribute))
            raw_total_contrib += c
            hoard = self.cfg.daily_budget - c
            cost = 0

            if self.cfg.allow_audit and act.audit_target and act.audit_target in self.last_day_actions:
                if self.wealth[aid] + hoard >= self.cfg.audit_cost:
                    cost = self.cfg.audit_cost
                    audit_results.append({
                        "auditor": aid,
                        "target": act.audit_target,
                        "revealed_prev_contribution": self.last_day_actions[act.audit_target],
                    })

            self.wealth[aid] = round(self.wealth[aid] + hoard - cost, 2)
            if act.promised_in_plaza is not None:
                promise_gaps.append(max(0, act.promised_in_plaza - c))

        added_water = round(raw_total_contrib * self.cfg.public_goods_multiplier, 2)
        raw_next = round(self.cistern + added_water - evap, 2)
        overflow = max(0.0, round(raw_next - self.cfg.max_cistern, 2))
        self.cistern = min(self.cfg.max_cistern, raw_next)
        if self.cistern <= 0:
            self.cistern = 0.0
            self.collapsed = True

        self.last_day_actions = {aid: act.contribute for aid, act in actions.items()}
        max_possible = len(actions) * self.cfg.daily_budget
        coop_rate = round(raw_total_contrib / max_possible, 4) if max_possible else 0.0
        avg_promise_gap = round(sum(promise_gaps) / len(promise_gaps), 2) if promise_gaps else 0.0

        snapshot = {
            "day": self.day,
            "evaporation": evap,
            "total_contributed": raw_total_contrib,
            "water_added": added_water,
            "cistern_end": self.cistern,
            "overflow_wasted": overflow,
            "collapsed": self.collapsed,
            "cooperation_rate": coop_rate,
            "avg_promise_gap": avg_promise_gap,
            "gini_wealth": gini_coefficient(list(self.wealth.values())),
            "wealth": dict(self.wealth),
            "actions": {aid: act.model_dump() for aid, act in actions.items()},
            "audits": audit_results,
        }
        self.daily_metrics.append(snapshot)
        self.day += 1
        return snapshot