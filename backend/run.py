"""Backend entrypoint for the desktop app.

Reads host/port from the environment so the Electron shell (dev) and the
PyInstaller binary (packaged) launch identically. Not used by the dev
`uvicorn --reload` workflow.
"""
import os

import uvicorn

from app.main import app

if __name__ == "__main__":
    host = os.getenv("MIRROR_HOST", "127.0.0.1")
    port = int(os.getenv("MIRROR_PORT", "8000"))
    uvicorn.run(app, host=host, port=port, log_level="info")
