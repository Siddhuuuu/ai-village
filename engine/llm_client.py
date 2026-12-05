import os
import time
import json
import random
from dataclasses import dataclass, field
from typing import Any, Optional
from openai import OpenAI, APIStatusError, APITimeoutError, APIConnectionError

INPUT_RATE_PER_1M = 0.05   # Post-beta reference rate for display
OUTPUT_RATE_PER_1M = 0.42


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
    def __init__(self, api_keys: dict[str, str], default_key: str, model: str = "deepseek-v4.1-flash-1017"):
        self.model = model
        self.base_url = os.getenv("LLM_BASE_URL", "https://cheapllm.shop/v1")
        self.clients: dict[str, OpenAI] = {}
        self.default_client = OpenAI(base_url=self.base_url, api_key=default_key, timeout=180.0)
        for agent_id, key in api_keys.items():
            if key:
                self.clients[agent_id] = OpenAI(base_url=self.base_url, api_key=key, timeout=180.0)
        self.telemetry: list[CallTelemetry] = []

    def _get_client(self, agent_id: str) -> OpenAI:
        return self.clients.get(agent_id, self.default_client)

    def chat(
        self,
        agent_id: str,
        phase: str,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.7,
        max_tokens: int = 1500,
        reasoning_effort: str = "none",
        max_retries: int = 5,
    ) -> dict[str, Any]:
        client = self._get_client(agent_id)
        retries = 0

        for attempt in range(max_retries):
            t0 = time.perf_counter()
            try:
                resp = client.chat.completions.create(
                    model=self.model,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    temperature=temperature,
                    max_tokens=max_tokens,
                    extra_body={"reasoning_effort": reasoning_effort},
                )
                latency_ms = int((time.perf_counter() - t0) * 1000)
                msg = resp.choices[0].message

                reasoning = getattr(msg, "reasoning_content", None)
                if reasoning is None and getattr(msg, "model_extra", None):
                    reasoning = msg.model_extra.get("reasoning_content", "")

                content = (msg.content or "").strip()
                if not content and attempt < max_retries - 1:
                    retries += 1
                    print(f"[{agent_id}] Empty content on attempt {attempt+1}; retrying with reasoning_effort='none'")
                    reasoning_effort = "none"
                    time.sleep(2)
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
                retries += 1
                if e.status_code in (429, 500, 502, 503, 504) and attempt < max_retries - 1:
                    retry_after = None
                    if e.response is not None:
                        ra = e.response.headers.get("Retry-After")
                        if ra and ra.isdigit():
                            retry_after = int(ra)
                    sleep_s = retry_after if retry_after else min(35, (2 ** attempt) + random.uniform(0.5, 2.0))
                    print(f"[{agent_id}] HTTP {e.status_code} on attempt {attempt+1}; sleeping {sleep_s:.1f}s")
                    time.sleep(sleep_s)
                    continue
                raise
            except (APITimeoutError, APIConnectionError):
                retries += 1
                if attempt < max_retries - 1:
                    time.sleep(min(30, 3 * (attempt + 1)))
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