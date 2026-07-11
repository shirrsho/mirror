# Mirror

A private, free mock-interview coach. Start a short interview, your camera turns on,
an AI asks questions, you answer out loud, and you get a scored report on **what you
said** and **how you carried yourself**. Every session is saved so you can track
progress. See [MOCKMIRROR_SOFTWARE_OVERVIEW.md](MOCKMIRROR_SOFTWARE_OVERVIEW.md).

## Stack

- **Frontend:** React + Vite + TypeScript + Tailwind (`frontend/`)
- **Backend:** Python FastAPI (`backend/`)
- **Speech-to-text:** faster-whisper (server-side)
- **Body language:** MediaPipe FaceLandmarker (blendshapes for expression)
- **LLM:** Groq (mock fallback when no key)
- **Database:** MongoDB (local for dev, Atlas M0 for prod)

## Run it (dev)

**Backend** (port 8000):

```bash
cd backend
python3 -m venv .venv && ./.venv/bin/pip install -r requirements.txt   # first time
# One-time: download the MediaPipe face model used for body-language analysis
mkdir -p models && curl -sL -o models/face_landmarker.task \
  https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
./.venv/bin/uvicorn app.main:app --reload --port 8000
```

**Frontend** (port 5173, proxies `/api` → backend):

```bash
cd frontend
npm install   # first time
npm run dev
```

Open http://localhost:5173.

## Desktop app (macOS)

A self-contained `.app` / `.dmg` — SQLite storage (no MongoDB), the Python
backend bundled with PyInstaller, and the UI served by the backend inside an
Electron shell. No Python, database, or dev server required to run it.

Build it:

```bash
# 1. build the UI
cd frontend && npm run build && cd ..

# 2. bundle the backend into a standalone binary (needs the venv from above)
cd backend && ./.venv/bin/pip install pyinstaller && \
  ./.venv/bin/pyinstaller mirror-backend.spec --noconfirm && cd ..

# 3. package the Mac app + dmg
cd desktop && npm install && npm run dist
# → desktop/dist/Mirror-<version>-arm64.dmg and dist/mac-arm64/Mirror.app
```

Run in dev (Electron window against the venv backend): `cd desktop && npm start`.

**Groq key:** the bundle ships no secret. Open **Settings → Groq API key**,
paste a free key from console.groq.com/keys, and Save — it's stored locally and
enables adaptive questions + AI grading. Without it, questions use a basic
built-in set. The app is unsigned; first launch may need right-click → Open.

## Build milestones — all complete ✅

- **M0 — Scaffold** — front end + back end + health check
- **M1 — Core interview loop** — sign-in, camera, dual timers, question bank
- **M2 — Whisper STT** — server-side transcription + speech metrics
- **M3 — Body language** — MediaPipe FaceLandmarker over WebSocket (eye contact, head pose, fidget, expression)
- **M4 — AI + pressure** — Groq adaptive questions, four pressure personas, inline transcription
- **M5 — Evaluation report** — Groq content grading + delivery dashboard
- **M6 — Persistence** — local MongoDB, History, filters, trend charts
- **M7 — Settings & polish** — defaults, read-aloud (TTS), device selection, JSON export, delete-all

## Features

- Adaptive AI interview that follows up on what you actually said, at four pressure levels
- Live server-side transcription (Whisper) + speech metrics (WPM, filler rate)
- Live body-language analysis (MediaPipe): eye contact, head steadiness, fidget, expression
- Scored report: 5 content sub-scores with fixes, best/weakest moments, top-3, delivery gauges
- History with filters and trend charts; every session auto-saved (text + numbers only, never media)
- Settings: interview defaults, read questions aloud, camera/mic selection, export/delete your data
