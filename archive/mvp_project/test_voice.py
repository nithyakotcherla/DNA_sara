"""
test_voice.py — Quick smoke test for the Yokin /voice/turn SSE endpoint.
Run AFTER starting the backend:
    cd mvp_project/backend && uvicorn main:app --reload --port 8000

Usage:
    python test_voice.py
"""

import asyncio
import httpx

BASE = "http://localhost:8000"


async def call_voice(transcript: str, state: dict = None):
    state = state or {}
    print(f"\n{'='*60}")
    print(f"Transcript: {transcript!r}")
    print(f"State: {state}")
    print("Response SSE:")
    async with httpx.AsyncClient(timeout=30) as client:
        async with client.stream(
            "POST",
            f"{BASE}/voice/turn",
            json={"transcript": transcript, "state": state},
            headers={"Accept": "text/event-stream"},
        ) as r:
            if r.status_code != 200:
                print(f"  ERROR: HTTP {r.status_code}")
                return
            async for line in r.aiter_lines():
                if line.startswith("data: "):
                    print(f"  {line}")
                    if '"type":"done"' in line or '"type": "done"' in line:
                        break


async def main():
    # 1. Keyword gate (Phase 0) — should be near-instant
    await call_voice("rotate right", {"p": "pipeline", "s": 1})

    # 2. Keyword gate — zoom
    await call_voice("zoom in", {"p": "pipeline", "s": 2})

    # 3. Keyword gate — navigate
    await call_voice("go to docking", {"p": "pipeline", "s": 1})

    # 4. Phase 1 (Groq) — disease selection
    await call_voice("select chagas", {"p": "landing"})

    # 5. Phase 1 — domain question (may go to Phase 2)
    await call_voice("what is pLDDT?", {"p": "pipeline", "s": 1})

    # 6. Empty transcript guard
    await call_voice("", {})


asyncio.run(main())
