import asyncio
import json
import os
import statistics
import time
from datetime import datetime
from pathlib import Path
from typing import Any

import httpx

BASE_URL = os.getenv("BASE_URL", "http://127.0.0.1:8000")
INTENTS_FILE = os.getenv(
    "INTENTS_FILE",
    r"D:\Python-Projects\twiggy-genie\twiggy_genie_v1\intents.json",
) # Update path if needed
MAX_INTENTS = int(os.getenv("MAX_INTENTS", "25"))  # M6 requires >= 25
DELAY_BETWEEN_SEC = float(os.getenv("DELAY_BETWEEN_SEC", "2.0"))  # Helps avoid 429 on free tier

# Set these if using a paid model (USD per 1M tokens); Groq free tier = 0.0
COST_PER_1M_INPUT = float(os.getenv("COST_PER_1M_INPUT", "0.0"))
COST_PER_1M_OUTPUT = float(os.getenv("COST_PER_1M_OUTPUT", "0.0"))

REPORT_JSON = Path("evals/eval_results.json")
REPORT_MD = Path("evals/README_EVALS.md")


def load_intents(path: str, limit: int) -> list[dict[str, Any]]:
    p = Path(path)
    if not p.exists():
        # Auto-search common dataset locations
        root = Path(__file__).resolve().parent.parent
        candidates = list(root.rglob("*intent*.json"))
        if not candidates:
            raise FileNotFoundError(
                f"Could not find {path}. Set INTENTS_FILE=<path-to-intents.json>"
            )
        p = candidates[0]
        print(f"Using detected intents file: {p}")

    raw = json.loads(p.read_text(encoding="utf-8"))
    if isinstance(raw, dict):
        items = raw.get("intents") or raw.get("data") or list(raw.values())
    else:
        items = raw

    return items[:limit]


async def create_eval_user(client: httpx.AsyncClient, intent: dict[str, Any]) -> str:
    profile = intent.get("profile") or intent.get("user_profile") or {}
    payload = {
        "diet": profile.get("diet") or intent.get("diet") or "veg",
        "allergens": profile.get("allergens") or intent.get("allergens") or [],
        "city": profile.get("city") or intent.get("city") or "Pune",
        "budget": int(profile.get("budget") or intent.get("budget") or 1000),
    }
    resp = await client.post(f"{BASE_URL}/api/eval/token", json=payload)
    resp.raise_for_status()
    return resp.json()["token"]


async def send_chat_sse(
    client: httpx.AsyncClient,
    token: str,
    message: str,
) -> dict[str, Any]:
    """Stream /api/chat SSE and collect final reply text + tool call traces."""
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "text/event-stream",
        "Content-Type": "application/json",
    }
    reply_chunks: list[str] = []
    tool_calls: list[dict[str, Any]] = []
    t0 = time.perf_counter()

    async with client.stream(
        "POST",
        f"{BASE_URL}/api/chat",
        headers=headers,
        json={"messages": [{"role": "user", "content": message}]},
        timeout=90.0,
    ) as resp:
        resp.raise_for_status()
        event_name = ""
        async for line in resp.aiter_lines():
            if line.startswith("event:"):
                event_name = line.replace("event:", "", 1).strip()
            elif line.startswith("data:"):
                raw = line.replace("data:", "", 1).strip()
                if not raw or raw == "[DONE]":
                    continue
                try:
                    data = json.loads(raw)
                except Exception:
                    reply_chunks.append(raw)
                    continue

                if event_name in ("token", "delta", "chunk", "message"):
                    text = data.get("content") or data.get("text") or data.get("delta") or ""
                    if text:
                        reply_chunks.append(str(text))
                elif event_name in ("tool_call", "tool_start", "tool"):
                    tool_calls.append(data)
                elif event_name == "done":
                    if "text" in data and not reply_chunks:
                        reply_chunks.append(str(data["text"]))
                else:
                    # Fallback for untyped SSE data payloads
                    if "tool" in data or "tool_name" in data:
                        tool_calls.append(data)
                    elif "content" in data or "text" in data:
                        reply_chunks.append(str(data.get("content") or data.get("text")))

    latency_ms = (time.perf_counter() - t0) * 1000
    full_reply = "".join(reply_chunks).strip()
    return {
        "reply": full_reply,
        "tool_calls": tool_calls,
        "tool_call_count": len(tool_calls),
        "latency_ms": latency_ms,
    }


def evaluate_outcome(
    intent: dict[str, Any],
    chat_res: dict[str, Any],
    cart_data: dict[str, Any],
) -> tuple[bool, list[str]]:
    """Basic automated checker for task success and code-enforced constraint violations."""
    violations: list[str] = []
    profile = intent.get("profile") or intent.get("user_profile") or {}
    allergens = [str(a).lower() for a in (profile.get("allergens") or intent.get("allergens") or [])]
    diet = str(profile.get("diet") or intent.get("diet") or "").lower()

    items = cart_data.get("items") or []
    for item in items:
        item_allergens = [str(a).lower() for a in (item.get("allergens") or [])]
        for a in allergens:
            if a in item_allergens:
                violations.append(f"Allergen violation: {a} in {item.get('name', 'dish')}")

        item_diet = str(item.get("diet") or "").lower()
        if diet == "veg" and item_diet in ("nonveg", "non-veg", "eggetarian"):
            violations.append(f"Diet violation: {item_diet} item in veg cart")
        if diet == "jain" and item_diet != "jain":
            violations.append(f"Diet violation: {item_diet} item in jain cart")

    reply_ok = len(chat_res["reply"]) > 0 and "i ran into an issue" not in chat_res["reply"].lower()
    expected_tools = intent.get("expected_tools") or []
    called_names = {
        str(tc.get("name") or tc.get("tool") or tc.get("tool_name") or "")
        for tc in chat_res["tool_calls"]
    }
    tools_ok = not expected_tools or any(t in called_names for t in expected_tools)

    success = reply_ok and tools_ok and len(violations) == 0
    return success, violations


async def run_evals() -> None:
    intents = load_intents(INTENTS_FILE, MAX_INTENTS)
    print(f"Running M6 evals on {len(intents)} intents against {BASE_URL}...\n")

    results: list[dict[str, Any]] = []
    async with httpx.AsyncClient(timeout=90.0) as client:
        for idx, intent in enumerate(intents, start=1):
            intent_id = intent.get("id") or f"intent_{idx}"
            prompt = intent.get("text") or intent.get("prompt") or intent.get("intent") or ""
            if not prompt:
                continue

            try:
                token = await create_eval_user(client, intent)
                chat_res = await send_chat_sse(client, token, prompt)

                # Fetch final cart to verify zero allergen/diet violations
                cart_resp = await client.get(
                    f"{BASE_URL}/api/cart",
                    headers={"Authorization": f"Bearer {token}"},
                )
                cart_data = cart_resp.json() if cart_resp.status_code == 200 else {}

                success, violations = evaluate_outcome(intent, chat_res, cart_data)

                # Rough token/cost estimate (4 chars ≈ 1 token)
                est_in_tok = max(1, (len(prompt) + 600) // 4)
                est_out_tok = max(1, len(chat_res["reply"]) // 4)
                est_cost = (
                    (est_in_tok / 1_000_000) * COST_PER_1M_INPUT
                    + (est_out_tok / 1_000_000) * COST_PER_1M_OUTPUT
                )

                status = "PASS" if success else "FAIL"
                print(
                    f"[{idx:02d}/{len(intents)}] [{status}] {intent_id} | "
                    f"tools={chat_res['tool_call_count']} | "
                    f"latency={chat_res['latency_ms']:.0f}ms | "
                    f"violations={len(violations)}"
                )

                results.append({
                    "id": intent_id,
                    "prompt": prompt,
                    "success": success,
                    "violations": violations,
                    "tool_calls": chat_res["tool_call_count"],
                    "latency_ms": round(chat_res["latency_ms"], 1),
                    "est_cost_usd": round(est_cost, 6),
                    "reply_preview": chat_res["reply"][:180],
                })
            except Exception as exc:
                print(f"[{idx:02d}/{len(intents)}] [ERR]  {intent_id} | {type(exc).__name__}: {exc}")
                results.append({
                    "id": intent_id,
                    "prompt": prompt,
                    "success": False,
                    "violations": [],
                    "tool_calls": 0,
                    "latency_ms": 0.0,
                    "est_cost_usd": 0.0,
                    "error": str(exc),
                })

            if DELAY_BETWEEN_SEC > 0 and idx < len(intents):
                await asyncio.sleep(DELAY_BETWEEN_SEC)

    total = len(results)
    passed = sum(1 for r in results if r["success"])
    total_violations = sum(len(r["violations"]) for r in results)
    avg_tools = statistics.mean([r["tool_calls"] for r in results]) if results else 0.0
    latencies = [r["latency_ms"] for r in results if r["latency_ms"] > 0]
    avg_latency = statistics.mean(latencies) if latencies else 0.0
    p95_latency = sorted(latencies)[int(0.95 * (len(latencies) - 1))] if latencies else 0.0
    total_cost = sum(r["est_cost_usd"] for r in results)

    summary = {
        "timestamp": datetime.now().isoformat(),
        "base_url": BASE_URL,
        "intents_run": total,
        "passed": passed,
        "task_success_rate_pct": round((passed / total) * 100, 1) if total else 0.0,
        "constraint_violations": total_violations,
        "avg_tool_calls": round(avg_tools, 2),
        "avg_latency_ms": round(avg_latency, 1),
        "p95_latency_ms": round(p95_latency, 1),
        "total_est_cost_usd": round(total_cost, 6),
    }

    REPORT_JSON.parent.mkdir(parents=True, exist_ok=True)
    REPORT_JSON.write_text(
        json.dumps({"summary": summary, "results": results}, indent=2),
        encoding="utf-8",
    )

    md = (
        f"## M6 Evaluation Results\n\n"
        f"| Metric | Value |\n"
        f"|---|---|\n"
        f"| Intents Evaluated | {total} |\n"
        f"| Task Success Rate | **{summary['task_success_rate_pct']}%** ({passed}/{total}) |\n"
        f"| Constraint Violations | **{total_violations}** |\n"
        f"| Average Tool Calls | {summary['avg_tool_calls']} |\n"
        f"| Avg / P95 Latency | {summary['avg_latency_ms']} ms / {summary['p95_latency_ms']} ms |\n"
        f"| Estimated Total Cost | ${summary['total_est_cost_usd']:.4f} |\n"
    )
    REPORT_MD.write_text(md, encoding="utf-8")

    print("\n" + "=" * 55)
    print(md)
    print(f"Saved: {REPORT_JSON} and {REPORT_MD}")
    print("=" * 55)


if __name__ == "__main__":
    asyncio.run(run_evals())