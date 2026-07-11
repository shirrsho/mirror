# PyInstaller spec for the Mirror backend (onedir).
# Bundles FastAPI + native ML deps (MediaPipe, faster-whisper/ctranslate2, PyAV,
# OpenCV) plus the face model and the built frontend, into dist/mirror-backend/.
from PyInstaller.utils.hooks import collect_all, collect_submodules

datas = []
binaries = []
hiddenimports = []

# Heavy packages that ship native libs and/or data files.
for pkg in [
    "mediapipe",
    "faster_whisper",
    "ctranslate2",
    "av",
    "cv2",
    "google",
    "groq",
    "tokenizers",
    "onnxruntime",
    "certifi",
]:
    try:
        d, b, h = collect_all(pkg)
        datas += d
        binaries += b
        hiddenimports += h
    except Exception as exc:  # pragma: no cover
        print(f"[spec] collect_all({pkg}) skipped: {exc}")

# App resources.
datas += [
    ("models/face_landmarker.task", "models"),
    ("../frontend/dist", "static"),
]

# Server internals PyInstaller can miss.
hiddenimports += collect_submodules("uvicorn")
hiddenimports += [
    "app.main",
    "anyio",
    "click",
    "h11",
    "python_multipart",
    "multipart",
]

a = Analysis(
    ["run.py"],
    pathex=[],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    runtime_hooks=[],
    excludes=["tkinter", "PyInstaller"],
    noarchive=False,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="mirror-backend",
    console=True,
    disable_windowed_traceback=False,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    name="mirror-backend",
)
