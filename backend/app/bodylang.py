"""Body-language analysis via MediaPipe FaceLandmarker (M3).

Per frame we derive:
  - eye contact       (head roughly frontal + gaze centered)
  - head pose         (yaw / pitch / roll, degrees)
  - expression        (a soft label from facial blendshapes)
  - a reference point  (nose tip, normalized) so the client can measure fidget

Cross-frame aggregates (eye-contact %, steadiness, fidget) are computed on the
client from the streamed per-frame values. We deliberately use FaceLandmarker's
built-in blendshapes for expression instead of DeepFace/TensorFlow — far lighter
to install and run, and the emotion read is a soft signal either way.
"""
from __future__ import annotations

import io
import math
import os
import sys
import threading

import numpy as np
from PIL import Image

import mediapipe as mp
from mediapipe.tasks.python import vision
from mediapipe.tasks.python.core.base_options import BaseOptions


def _resolve_model_path() -> str:
    # In a PyInstaller bundle the model is unpacked under _MEIPASS/models.
    if getattr(sys, "frozen", False):
        base = getattr(sys, "_MEIPASS", os.path.dirname(__file__))
        return os.path.join(base, "models", "face_landmarker.task")
    return os.path.join(
        os.path.dirname(__file__), "..", "models", "face_landmarker.task"
    )


MODEL_PATH = _resolve_model_path()

# Thresholds for calling a frame "eye contact" (tuned to be forgiving).
YAW_THRESH_DEG = 18.0
PITCH_THRESH_DEG = 16.0
GAZE_AWAY_THRESH = 0.45

_landmarker: vision.FaceLandmarker | None = None
_init_lock = threading.Lock()  # guards one-time model creation
_infer_lock = threading.Lock()  # serializes detect() (not thread-safe)


def _get_landmarker() -> vision.FaceLandmarker:
    global _landmarker
    if _landmarker is None:
        with _init_lock:
            if _landmarker is None:
                options = vision.FaceLandmarkerOptions(
                    base_options=BaseOptions(model_asset_path=MODEL_PATH),
                    running_mode=vision.RunningMode.IMAGE,
                    num_faces=1,
                    output_face_blendshapes=True,
                    output_facial_transformation_matrixes=True,
                )
                _landmarker = vision.FaceLandmarker.create_from_options(options)
    return _landmarker


def _euler_from_matrix(m: np.ndarray) -> tuple[float, float, float]:
    """Extract yaw/pitch/roll (degrees) from a 4x4 transformation matrix."""
    r = m[:3, :3]
    sy = math.sqrt(r[0, 0] ** 2 + r[1, 0] ** 2)
    if sy > 1e-6:
        pitch = math.atan2(-r[2, 0], sy)
        yaw = math.atan2(r[1, 0], r[0, 0])
        roll = math.atan2(r[2, 1], r[2, 2])
    else:
        pitch = math.atan2(-r[2, 0], sy)
        yaw = 0.0
        roll = math.atan2(-r[1, 2], r[1, 1])
    return (
        math.degrees(yaw),
        math.degrees(pitch),
        math.degrees(roll),
    )


def _blend(scores: dict[str, float], *names: str) -> float:
    return max((scores.get(n, 0.0) for n in names), default=0.0)


def _classify_expression(scores: dict[str, float]) -> tuple[str, dict[str, float]]:
    smile = (
        scores.get("mouthSmileLeft", 0.0) + scores.get("mouthSmileRight", 0.0)
    ) / 2
    tense = max(
        (scores.get("browDownLeft", 0.0) + scores.get("browDownRight", 0.0)) / 2,
        (scores.get("mouthFrownLeft", 0.0) + scores.get("mouthFrownRight", 0.0)) / 2,
        scores.get("browInnerUp", 0.0) * 0.6,
    )
    breakdown = {
        "smile": round(smile, 3),
        "tense": round(tense, 3),
    }
    if smile >= 0.30 and smile >= tense:
        return "engaged", breakdown
    if tense >= 0.35:
        return "tense", breakdown
    return "neutral", breakdown


def analyze_frame(data: bytes) -> dict:
    """Analyze one image frame. Returns a per-frame metrics dict."""
    try:
        img = Image.open(io.BytesIO(data)).convert("RGB")
    except Exception:
        return {"faceDetected": False, "error": "decode"}

    rgb = np.asarray(img, dtype=np.uint8)
    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)

    landmarker = _get_landmarker()
    with _infer_lock:
        result = landmarker.detect(mp_image)

    if not result.face_landmarks:
        return {"faceDetected": False}

    # Head pose.
    yaw = pitch = roll = 0.0
    if result.facial_transformation_matrixes:
        m = np.array(result.facial_transformation_matrixes[0])
        yaw, pitch, roll = _euler_from_matrix(m)

    # Blendshapes → gaze + expression.
    scores: dict[str, float] = {}
    if result.face_blendshapes:
        for cat in result.face_blendshapes[0]:
            scores[cat.category_name] = cat.score

    gaze_away = max(
        _blend(scores, "eyeLookOutLeft", "eyeLookInLeft"),
        _blend(scores, "eyeLookOutRight", "eyeLookInRight"),
        _blend(scores, "eyeLookUpLeft", "eyeLookUpRight"),
        _blend(scores, "eyeLookDownLeft", "eyeLookDownRight"),
    )

    eye_contact = (
        abs(yaw) <= YAW_THRESH_DEG
        and abs(pitch) <= PITCH_THRESH_DEG
        and gaze_away <= GAZE_AWAY_THRESH
    )

    expression, expr_scores = _classify_expression(scores)

    # Nose tip (landmark index 1) normalized coords for fidget tracking.
    nose = result.face_landmarks[0][1]

    return {
        "faceDetected": True,
        "eyeContact": bool(eye_contact),
        "gazeAway": round(float(gaze_away), 3),
        "headPose": {
            "yaw": round(yaw, 1),
            "pitch": round(pitch, 1),
            "roll": round(roll, 1),
        },
        "expression": expression,
        "expressionScores": expr_scores,
        "ref": [round(float(nose.x), 4), round(float(nose.y), 4)],
    }
