"""Mirror backend — FastAPI application entrypoint."""
from __future__ import annotations

from datetime import datetime, timezone

import asyncio
from typing import Optional

from fastapi import (
    APIRouter,
    FastAPI,
    File,
    Form,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.middleware.cors import CORSMiddleware

from fastapi import HTTPException
from pydantic import BaseModel

from . import db
from .bodylang import analyze_frame
from .config import get_settings
from .llm import evaluate, next_question, provider_status
from .metrics import compute_metrics, metrics_to_dict
from .transcription import transcribe_audio

settings = get_settings()

app = FastAPI(title="Mirror API", version=settings.version)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = APIRouter(prefix="/api")


@api.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": "mirror-backend",
        "version": settings.version,
        "time": datetime.now(timezone.utc).isoformat(),
    }


@api.post("/transcribe")
def transcribe(
    file: UploadFile = File(...),
    duration_sec: float = Form(0.0),
) -> dict:
    """Transcribe one answer's audio and return speech metrics.

    Sync def → FastAPI runs it in a threadpool, so the CPU-bound Whisper call
    doesn't block the event loop.
    """
    data = file.file.read()
    text = transcribe_audio(data)
    metrics = compute_metrics(text, duration_sec)
    return metrics_to_dict(metrics)


@api.post("/analyze-frame")
def analyze_frame_endpoint(file: UploadFile = File(...)) -> dict:
    """Analyze a single image frame (REST fallback / testing)."""
    return analyze_frame(file.file.read())


class QAItem(BaseModel):
    question: str
    answer: str = ""


class NextQuestionRequest(BaseModel):
    interview_type: str
    pressure: str
    custom_role: Optional[str] = None
    history: list[QAItem] = []
    elapsed_sec: float = 0.0
    remaining_sec: float = 0.0


@api.post("/next-question")
def next_question_endpoint(req: NextQuestionRequest) -> dict:
    """Generate the next interview question (Groq, or mock/fallback)."""
    return next_question(req.model_dump())


@api.get("/ai-status")
def ai_status() -> dict:
    """Which question provider is active (groq | mock)."""
    return provider_status()


class SpeechSummary(BaseModel):
    avg_wpm: float = 0
    total_words: int = 0
    filler_count: int = 0
    filler_rate: float = 0


class EvaluateRequest(BaseModel):
    interview_type: str
    pressure: str
    qa: list[QAItem] = []
    speech: Optional[SpeechSummary] = None


@api.post("/evaluate")
def evaluate_endpoint(req: EvaluateRequest) -> dict:
    """Grade the session transcript into a structured report."""
    payload = req.model_dump()
    return evaluate(payload)


# --- Sessions (M6) ----------------------------------------------------------


class SaveSessionRequest(BaseModel):
    userId: str
    session: dict


@api.post("/sessions")
async def save_session_endpoint(req: SaveSessionRequest) -> dict:
    return await db.save_session(req.userId, req.session)


@api.get("/sessions")
async def list_sessions_endpoint(
    userId: str,
    type: Optional[str] = None,
    pressure: Optional[str] = None,
) -> list:
    return await db.list_sessions(userId, type, pressure)


@api.get("/sessions/export")
async def export_sessions_endpoint(userId: str) -> list:
    return await db.export_sessions(userId)


@api.delete("/sessions")
async def delete_all_sessions_endpoint(userId: str) -> dict:
    count = await db.delete_all_sessions(userId)
    return {"deleted": count}


@api.get("/sessions/{session_id}")
async def get_session_endpoint(session_id: str) -> dict:
    doc = await db.get_session(session_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Session not found")
    return doc


@api.delete("/sessions/{session_id}")
async def delete_session_endpoint(session_id: str) -> dict:
    ok = await db.delete_session(session_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"deleted": True}


@api.get("/system-status")
def system_status() -> dict:
    """Read-only status for the Settings screen."""
    s = get_settings()
    return {
        "aiProvider": provider_status()["provider"],
        "groqModel": s.groq_model if s.groq_api_key else None,
        "whisperModel": s.whisper_model,
        "version": s.version,
    }


app.include_router(api)


@app.websocket("/api/ws/analyze")
async def ws_analyze(ws: WebSocket) -> None:
    """Stream body-language metrics: client sends JPEG frames (binary),
    server replies with per-frame metrics JSON."""
    await ws.accept()
    try:
        while True:
            data = await ws.receive_bytes()
            # analyze_frame is CPU-bound (~50ms) — offload so we don't block
            # the event loop.
            metrics = await asyncio.to_thread(analyze_frame, data)
            await ws.send_json(metrics)
    except WebSocketDisconnect:
        pass
