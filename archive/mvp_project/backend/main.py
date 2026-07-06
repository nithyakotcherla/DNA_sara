import os
from contextlib import asynccontextmanager
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
import db
from routes import pipeline, voice

FRONTEND_HTML = Path(__file__).parent.parent / "frontend.html"

load_dotenv()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await db.init_db()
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


@app.get("/")
async def serve_frontend():
    return FileResponse(FRONTEND_HTML, media_type="text/html")


@app.get("/health")
async def health():
    return {"status": "ok", "service": "NTD Scout API v2"}


@app.get("/targets")
async def list_targets():
    return {"targets": list(pipeline.TARGETS.keys())}
