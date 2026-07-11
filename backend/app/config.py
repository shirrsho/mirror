"""Central configuration, loaded from environment / .env."""
from __future__ import annotations

import json
import os
import sys
from functools import lru_cache

from dotenv import load_dotenv

load_dotenv()

VERSION = "0.1.0"


def _read_config_file(path: str) -> dict:
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


class Settings:
    def __init__(self) -> None:
        self.version: str = VERSION
        # CORS origins for the Vite dev server (proxy usually covers this, but
        # allow direct access too).
        self.cors_origins: list[str] = os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        # SQLite database file. In the packaged app this is set to the OS
        # user-data dir; in dev it defaults to backend/data/mirror.db.
        default_db = os.path.join(
            os.path.dirname(os.path.dirname(__file__)), "data", "mirror.db"
        )
        self.sqlite_path: str = os.getenv("MIRROR_DB_PATH", default_db)
        # Built frontend to serve (production/desktop). In a PyInstaller bundle
        # it's unpacked under _MEIPASS/static; in dev it's frontend/dist.
        if getattr(sys, "frozen", False):
            default_static = os.path.join(
                getattr(sys, "_MEIPASS", os.path.dirname(__file__)), "static"
            )
        else:
            default_static = os.path.join(
                os.path.dirname(os.path.dirname(__file__)), "..", "frontend", "dist"
            )
        self.static_dir: str = os.getenv("MIRROR_STATIC_DIR", default_static)
        # Runtime config file (next to the DB) lets the packaged app store a
        # Groq key entered in Settings, since the bundle ships without secrets.
        self.config_file: str = os.path.join(
            os.path.dirname(self.sqlite_path), "mirror-config.json"
        )
        file_cfg = _read_config_file(self.config_file)
        # Precedence: environment > saved config file.
        self.groq_api_key: str = os.getenv("GROQ_API_KEY", "") or file_cfg.get(
            "groqApiKey", ""
        )
        self.groq_model: str = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
        # Whisper model for STT (M2). base.en balances accuracy/speed on CPU;
        # tiny.en is faster, small.en more accurate.
        self.whisper_model: str = os.getenv(
            "WHISPER_MODEL", file_cfg.get("whisperModel", "") or "base.en"
        )

    def save_runtime(self, groq_api_key: str | None = None) -> None:
        """Persist runtime-editable settings to the config file."""
        data = _read_config_file(self.config_file)
        if groq_api_key is not None:
            self.groq_api_key = groq_api_key.strip()
            data["groqApiKey"] = self.groq_api_key
        os.makedirs(os.path.dirname(self.config_file), exist_ok=True)
        with open(self.config_file, "w", encoding="utf-8") as f:
            json.dump(data, f)


@lru_cache
def get_settings() -> Settings:
    return Settings()
