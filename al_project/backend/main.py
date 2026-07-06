import os
from contextlib import asynccontextmanager
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
import db
from routes import cursor, pipeline, voice

FRONTEND_HTML = Path(__file__).parent.parent / "frontend.html"
GESTURE_CONFIG_JS = Path(__file__).parent.parent / "gesture-config.js"

load_dotenv(dotenv_path=Path(__file__).parent.parent / ".env")


@asynccontextmanager
async def lifespan(app: FastAPI):
    await db.init_db()
    # Build/load the hybrid-RAG index once at startup (cached to disk) so answers are grounded fast
    try:
        import asyncio
        from utils.rag import warm_up
        info = await asyncio.to_thread(warm_up)
        print(f"[rag] index ready: {info}")
    except Exception as e:
        print(f"[rag] warm-up skipped: {e}")
    yield


app = FastAPI(title="NTD Scout API", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(pipeline.router)
app.include_router(voice.router)
app.include_router(cursor.router)


@app.get("/")
async def serve_frontend():
    # no-store: this app is under active, fast-iterating development - the
    # default (no explicit Cache-Control, just Last-Modified/ETag) let a
    # browser reload look successful while still serving stale JS, which
    # cost real debugging time chasing a "bug" that was actually just a
    # stale tab. Every reload should always get the file as it is on disk.
    return FileResponse(FRONTEND_HTML, media_type="text/html", headers={"Cache-Control": "no-store"})


@app.get("/gesture-config.js")
async def serve_gesture_config():
    return FileResponse(GESTURE_CONFIG_JS, media_type="application/javascript", headers={"Cache-Control": "no-store"})


@app.get("/health")
async def health():
    return {"status": "ok", "service": "NTD Scout API v2"}


@app.get("/targets")
async def list_targets():
    return {"targets": list(pipeline.TARGETS.keys())}
