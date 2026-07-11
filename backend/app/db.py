"""MongoDB persistence for sessions (M6).

Stores only text + numbers (never video/audio), so a session doc stays tiny and
well inside the free tier. The frontend posts the full SessionResult; we flatten
it into a document plus a precomputed `summary` for cheap history/trend lists.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional

from motor.motor_asyncio import AsyncIOMotorClient

from .config import get_settings

_client: Optional[AsyncIOMotorClient] = None


def get_db():
    global _client
    if _client is None:
        s = get_settings()
        _client = AsyncIOMotorClient(s.mongodb_uri, serverSelectionTimeoutMS=3000)
    return _client[get_settings().mongodb_db]


def _content_score(session: dict) -> Optional[float]:
    ev = session.get("evaluation")
    if not ev or not ev.get("content"):
        return None
    scores = [c.get("score", 0) for c in ev["content"].values()]
    if not scores:
        return None
    return round(sum(scores) / len(scores), 1)


def compute_summary(session: dict) -> dict:
    """Small denormalized rollup for history cards and trend charts."""
    questions = session.get("questions", [])
    done = [q for q in questions if q.get("transcriptionStatus") == "done"]
    words = sum(q.get("wordCount", 0) or 0 for q in done)
    fillers = sum(q.get("fillerCount", 0) or 0 for q in done)
    wpms = [q.get("wpm", 0) or 0 for q in done if (q.get("wpm") or 0) > 0]
    delivery = session.get("delivery") or {}
    return {
        "contentScore": _content_score(session),
        "eyeContactPct": delivery.get("eyeContactPct"),
        "fillerRate": round((fillers / words) * 100, 1) if words else None,
        "avgWpm": round(sum(wpms) / len(wpms)) if wpms else None,
        "questionCount": len(questions),
    }


def _clean(doc: dict) -> dict:
    doc = dict(doc)
    doc["id"] = str(doc.pop("_id"))
    return doc


async def save_session(user_id: str, session: dict) -> dict:
    doc = {
        "userId": user_id,
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "summary": compute_summary(session),
        **session,
    }
    result = await get_db().sessions.insert_one(doc)
    return {"id": str(result.inserted_id)}


async def list_sessions(
    user_id: str,
    interview_type: Optional[str] = None,
    pressure: Optional[str] = None,
) -> list[dict]:
    query: dict[str, Any] = {"userId": user_id}
    if interview_type:
        query["config.type"] = interview_type
    if pressure:
        query["config.pressure"] = pressure
    projection = {
        "startedAt": 1,
        "endedAt": 1,
        "durationSec": 1,
        "stoppedEarly": 1,
        "config": 1,
        "summary": 1,
    }
    cursor = (
        get_db()
        .sessions.find(query, projection)
        .sort("startedAt", -1)
        .limit(500)
    )
    return [_clean(d) async for d in cursor]


async def export_sessions(user_id: str) -> list[dict]:
    """Full session docs for the user (for JSON export)."""
    cursor = get_db().sessions.find({"userId": user_id}).sort("startedAt", -1)
    return [_clean(d) async for d in cursor]


async def delete_all_sessions(user_id: str) -> int:
    result = await get_db().sessions.delete_many({"userId": user_id})
    return result.deleted_count


async def get_session(session_id: str) -> Optional[dict]:
    from bson import ObjectId
    from bson.errors import InvalidId

    try:
        oid = ObjectId(session_id)
    except (InvalidId, TypeError):
        return None
    doc = await get_db().sessions.find_one({"_id": oid})
    return _clean(doc) if doc else None


async def delete_session(session_id: str) -> bool:
    from bson import ObjectId
    from bson.errors import InvalidId

    try:
        oid = ObjectId(session_id)
    except (InvalidId, TypeError):
        return False
    result = await get_db().sessions.delete_one({"_id": oid})
    return result.deleted_count > 0
