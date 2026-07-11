"""SQLite persistence for sessions (desktop build).

Replaces the earlier MongoDB layer with a zero-install embedded database so the
packaged .app has nothing external to run. The public API and stored shape are
unchanged, so History / trends / detail all behave identically.

Only text + numbers are stored (never video/audio). Each session is one row:
a few queryable columns for the history list plus the full JSON blob.
"""
from __future__ import annotations

import json
import os
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from .config import get_settings

_lock = threading.Lock()
_initialized = False


def _db_path() -> str:
    path = get_settings().sqlite_path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    return path


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(_db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def _ensure_schema() -> None:
    global _initialized
    if _initialized:
        return
    with _lock:
        if _initialized:
            return
        conn = _connect()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    id          TEXT PRIMARY KEY,
                    userId      TEXT NOT NULL,
                    startedAt   TEXT,
                    endedAt     TEXT,
                    createdAt   TEXT,
                    type        TEXT,
                    pressure    TEXT,
                    durationSec REAL,
                    stoppedEarly INTEGER,
                    summary     TEXT,
                    data        TEXT
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_sessions_user "
                "ON sessions(userId, startedAt DESC)"
            )
            conn.commit()
        finally:
            conn.close()
        _initialized = True


# --- Summary rollup (unchanged behavior) ------------------------------------


def _content_score(session: dict) -> Optional[float]:
    ev = session.get("evaluation")
    if not ev or not ev.get("content"):
        return None
    scores = [c.get("score", 0) for c in ev["content"].values()]
    return round(sum(scores) / len(scores), 1) if scores else None


def compute_summary(session: dict) -> dict:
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


# --- Operations --------------------------------------------------------------


def save_session(user_id: str, session: dict) -> dict:
    _ensure_schema()
    session_id = uuid.uuid4().hex
    now = datetime.now(timezone.utc).isoformat()
    config = session.get("config", {}) or {}
    summary = compute_summary(session)
    conn = _connect()
    try:
        conn.execute(
            """
            INSERT INTO sessions
                (id, userId, startedAt, endedAt, createdAt, type, pressure,
                 durationSec, stoppedEarly, summary, data)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                session_id,
                user_id,
                session.get("startedAt"),
                session.get("endedAt"),
                now,
                config.get("type"),
                config.get("pressure"),
                session.get("durationSec"),
                1 if session.get("stoppedEarly") else 0,
                json.dumps(summary),
                json.dumps(session),
            ),
        )
        conn.commit()
    finally:
        conn.close()
    return {"id": session_id}


def _row_to_list_item(row: sqlite3.Row) -> dict:
    data = json.loads(row["data"])
    return {
        "id": row["id"],
        "startedAt": row["startedAt"],
        "endedAt": row["endedAt"],
        "durationSec": row["durationSec"],
        "stoppedEarly": bool(row["stoppedEarly"]),
        "config": data.get("config", {}),
        "summary": json.loads(row["summary"]) if row["summary"] else {},
    }


def list_sessions(
    user_id: str,
    interview_type: Optional[str] = None,
    pressure: Optional[str] = None,
) -> list[dict]:
    _ensure_schema()
    clauses = ["userId = ?"]
    params: list[Any] = [user_id]
    if interview_type:
        clauses.append("type = ?")
        params.append(interview_type)
    if pressure:
        clauses.append("pressure = ?")
        params.append(pressure)
    where = " AND ".join(clauses)
    conn = _connect()
    try:
        rows = conn.execute(
            f"SELECT id, startedAt, endedAt, durationSec, stoppedEarly, summary, data "
            f"FROM sessions WHERE {where} ORDER BY startedAt DESC LIMIT 500",
            params,
        ).fetchall()
    finally:
        conn.close()
    return [_row_to_list_item(r) for r in rows]


def export_sessions(user_id: str) -> list[dict]:
    _ensure_schema()
    conn = _connect()
    try:
        rows = conn.execute(
            "SELECT id, data FROM sessions WHERE userId = ? ORDER BY startedAt DESC",
            (user_id,),
        ).fetchall()
    finally:
        conn.close()
    result = []
    for r in rows:
        doc = json.loads(r["data"])
        doc["id"] = r["id"]
        result.append(doc)
    return result


def delete_all_sessions(user_id: str) -> int:
    _ensure_schema()
    conn = _connect()
    try:
        cur = conn.execute("DELETE FROM sessions WHERE userId = ?", (user_id,))
        conn.commit()
        return cur.rowcount
    finally:
        conn.close()


def get_session(session_id: str) -> Optional[dict]:
    _ensure_schema()
    conn = _connect()
    try:
        row = conn.execute(
            "SELECT id, data FROM sessions WHERE id = ?", (session_id,)
        ).fetchone()
    finally:
        conn.close()
    if not row:
        return None
    doc = json.loads(row["data"])
    doc["id"] = row["id"]
    return doc


def delete_session(session_id: str) -> bool:
    _ensure_schema()
    conn = _connect()
    try:
        cur = conn.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()
