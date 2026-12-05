import os
import time
import json
import random
from dataclasses import dataclass
from typing import Any
from openai import OpenAI, APIStatusError, APITimeoutError, APIConnectionError

INPUT_RATE_PER_1M = 0.80   # Groq reference rate for qwen/qwen3.8-27b
OUTPUT_RATE_PER_1M = 4.00


@dataclass
class CallTelemetry:
    agent_id: str
    phase: str
    model: str
    prompt_tokens: int
    completion_tokens: int
    latency_ms: int
    est_post_beta_usd: float
    retries: int = 0


class CheapLLMClient:
    def __init__(self, api_keys: dict[str, str], default_key: str, model: str | None = None):
        self.model = model or os.getenv("LLM_MODEL", "qwen/qwen3.8-27b")
        self.base_url = os.getenv("LLM_BASE_URL", "https://api.groq.com/openai/v1")
        self.min_interval_sec = float(os.getenv("LLM_MIN_INTERVAL_SEC", "7.5"))
        self._last_call_ts: float = 0.0
        self.clients: dict[str, OpenAI] = {}
        self.default_client = OpenAI(base_url=self.base_url, api_key=default_key, timeout=180.0)
        for agent_id, key in api_keys.items():
            if key:
                self.clients[agent_id] = OpenAI(base_url=self.base_url, api_key=key, timeout=180.0)
        self.telemetry: list[CallTelemetry] = []

    def _get_client(self, agent_id: str) -> OpenAI:
        return self.clients.get(agent_id, self.default_client)

    def _pace(self) -> None:
        if self._last_call_ts > 0 and self.min_interval_sec > 0:
            elapsed = time.perf_counter() - self._last_call_ts
            if elapsed < self.min_interval_sec:
                time.sleep(self.min_interval_sec - elapsed)

    def chat(
        self,
        agent_id: str,
        phase: str,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.7,
        max_tokens: int = 1200,
        reasoning_effort: str = "none",
        max_retries: int = 8,
    ) -> dict[str, Any]:
        client = self._get_client(agent_id)
        retries = 0

        for attempt in range(max_retries):
            self._pace()
            t0 = time.perf_counter()
            try:
                kwargs: dict[str, Any] = {
                    "model": self.model,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                }
                if reasoning_effort:
                    kwargs["extra_body"] = {"reasoning_effort": reasoning_effort}

                resp = client.chat.completions.create(**kwargs)
                self._last_call_ts = time.perf_counter()
                latency_ms = int((self._last_call_ts - t0) * 1000)
                msg = resp.choices[0].message

                reasoning = getattr(msg, "reasoning_content", None) or getattr(msg, "reasoning", None)
                if reasoning is None and getattr(msg, "model_extra", None):
                    reasoning = (
                        msg.model_extra.get("reasoning_content")
                        or msg.model_extra.get("reasoning")
                        or ""
                    )

                content = (msg.content or "").strip()
                if not content and attempt < max_retries - 1:
                    retries += 1
                    print(f"[{agent_id}] Empty content on attempt {attempt+1}; retrying", flush=True)
                    time.sleep(3)
                    continue

                usage = resp.usage
                in_tok = usage.prompt_tokens if usage else 0
                out_tok = usage.completion_tokens if usage else 0
                est_usd = (in_tok / 1_000_000) * INPUT_RATE_PER_1M + (out_tok / 1_000_000) * OUTPUT_RATE_PER_1M

                self.telemetry.append(
                    CallTelemetry(
                        agent_id=agent_id,
                        phase=phase,
                        model=self.model,
                        prompt_tokens=in_tok,
                        completion_tokens=out_tok,
                        latency_ms=latency_ms,
                        est_post_beta_usd=round(est_usd, 6),
                        retries=retries,
                    )
                )
                return {
                    "content": content,
                    "reasoning": reasoning or "",
                    "prompt_tokens": in_tok,
                    "completion_tokens": out_tok,
                    "latency_ms": latency_ms,
                }

            except APIStatusError as e:
                self._last_call_ts = time.perf_counter()
                retries += 1
                if e.status_code in (429, 500, 502, 503, 504) and attempt < max_retries - 1:
                    sleep_s = None
                    if e.response is not None:
                        ra = e.response.headers.get("Retry-After") or e.response.headers.get("retry-after")
                        if ra:
                            try:
                                sleep_s = min(90.0, float(ra) + 1.5)
                            except ValueError:
                                sleep_s = None
                    if sleep_s is None:
                        sleep_s = min(65.0, (4 * (2 ** attempt)) + random.uniform(1.0, 3.0))
                    print(f"[{agent_id}] HTTP {e.status_code} on attempt {attempt+1}; sleeping {sleep_s:.1f}s", flush=True)
                    time.sleep(sleep_s)
                    continue
                raise
            except (APITimeoutError, APIConnectionError):
                self._last_call_ts = time.perf_counter()
                retries += 1
                if attempt < max_retries - 1:
                    time.sleep(min(30, 4 * (attempt + 1)))
                    continue
                raise

        raise RuntimeError(f"LLM call failed after {max_retries} attempts for {agent_id}")

    def summarize_spend(self) -> dict[str, Any]:
        by_agent: dict[str, dict[str, Any]] = {}
        total_in, total_out, total_usd = 0, 0, 0.0
        for t in self.telemetry:
            total_in += t.prompt_tokens
            total_out += t.completion_tokens
            total_usd += t.est_post_beta_usd
            slot = by_agent.setdefault(
                t.agent_id,
                {"calls": 0, "prompt_tokens": 0, "completion_tokens": 0, "est_post_beta_usd": 0.0, "avg_latency_ms": 0},
            )
            slot["calls"] += 1
            slot["prompt_tokens"] += t.prompt_tokens
            slot["completion_tokens"] += t.completion_tokens
            slot["est_post_beta_usd"] = round(slot["est_post_beta_usd"] + t.est_post_beta_usd, 6)
            slot["avg_latency_ms"] += t.latency_ms

        for slot in by_agent.values():
            if slot["calls"] > 0:
                slot["avg_latency_ms"] = int(slot["avg_latency_ms"] / slot["calls"])

        return {
            "total_calls": len(self.telemetry),
            "total_prompt_tokens": total_in,
            "total_completion_tokens": total_out,
            "actual_paid_usd": 0.0,
            "est_post_beta_usd": round(total_usd, 6),
            "by_agent": by_agent,
        }


def extract_json_block(text: str) -> dict[str, Any]:
    """Safely extracts the first JSON object from model output."""
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError(f"No JSON object found in: {text[:200]}")
    return json.loads(text[start : end + 1])