"""
voice.py — POST /voice/turn  (SSE streaming response)

Two-phase processing:
  Phase 0: Keyword gate (~2ms, no LLM) — handles ~40% of turns
  Phase 1: Groq llama-3.1-8b-instant (<200ms) — intent + index lookup
  Phase 2: Gemini (only when indexes needed, <1.5s) — context resolution

SSE events:
  data: {"type":"speech","speech":"Got it!"}\n\n    ← TTS starts immediately
  data: {"type":"action","action":"rotate","params":{"direction":"right","degrees":45}}\n\n
  data: {"type":"done"}\n\n
"""

import asyncio
import json
import re
import sys
from pathlib import Path

from fastapi import APIRouter
from fastapi.responses import StreamingResponse, Response
from pydantic import BaseModel

# Add parent dir to sys.path so we can import utils
sys.path.insert(0, str(Path(__file__).parent.parent))
from utils.llm import voice_turn_stream, tts_mp3

router = APIRouter()


class VoiceTurnRequest(BaseModel):
    transcript: str
    state: dict = {}


class TTSRequest(BaseModel):
    text: str
    voice: str = ""


@router.post("/voice/tts")
async def voice_tts(req: TTSRequest):
    """Return MP3 audio for `text` via OpenAI neural TTS. 503 on failure → frontend falls back to browser TTS."""
    try:
        audio = await asyncio.to_thread(tts_mp3, req.text, req.voice)
        return Response(content=audio, media_type="audio/mpeg",
                        headers={"Cache-Control": "no-store"})
    except Exception as e:
        # Signal the frontend to use its built-in speechSynthesis fallback.
        return Response(content=f"tts unavailable: {e}", status_code=503, media_type="text/plain")


@router.post("/voice/turn")
async def voice_turn(req: VoiceTurnRequest):
    """SSE endpoint: POST /voice/turn → speech event + action event + done."""

    async def event_stream():
        async for chunk in voice_turn_stream(req.transcript, req.state):
            yield chunk

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )
