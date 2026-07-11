"""Central configuration, loaded from environment / .env."""
from __future__ import annotations

import os
from functools import lru_cache

from dotenv import load_dotenv

load_dotenv()

VERSION = "0.1.0"


class Settings:
    def __init__(self) -> None:
        self.version: str = VERSION
        # CORS origins for the Vite dev server (proxy usually covers this, but
        # allow direct access too).
        self.cors_origins: list[str] = os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        # Placeholders wired up in later milestones.
        self.mongodb_uri: str = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
        self.mongodb_db: str = os.getenv("MONGODB_DB", "mockmirror")
        self.groq_api_key: str = os.getenv("GROQ_API_KEY", "")
        self.groq_model: str = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
        # Whisper model for STT (M2). base.en balances accuracy/speed on CPU;
        # tiny.en is faster, small.en more accurate.
        self.whisper_model: str = os.getenv("WHISPER_MODEL", "base.en")


@lru_cache
def get_settings() -> Settings:
    return Settings()
