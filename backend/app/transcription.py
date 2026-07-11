"""faster-whisper transcription service (M2).

The model is loaded lazily on first use and cached, so importing this module is
cheap and the server starts fast. Audio bytes (any container ffmpeg/PyAV can
read — webm/opus from the browser, wav, m4a, …) are decoded by faster-whisper.
"""
from __future__ import annotations

import io
import os
import threading

from faster_whisper import WhisperModel

_model: WhisperModel | None = None
_lock = threading.Lock()


def _model_name() -> str:
    return os.getenv("WHISPER_MODEL", "base.en")


def get_model() -> WhisperModel:
    global _model
    if _model is None:
        with _lock:
            if _model is None:
                name = _model_name()
                # int8 on CPU keeps it light and fast enough for one user.
                _model = WhisperModel(name, device="cpu", compute_type="int8")
    return _model


# Whisper reliably hallucinates text ("Thank you.", "I'm going to go back…") on
# silent or noise-only audio. We suppress that with a VAD gate, no cross-segment
# conditioning, and a per-segment no-speech probability filter.
_NO_SPEECH_MAX = 0.6
_AVG_LOGPROB_MIN = -1.0


def transcribe_audio(data: bytes) -> str:
    """Transcribe raw audio bytes to a single text string.

    Returns "" for silence / no real speech rather than a hallucination.
    """
    model = get_model()
    segments, _info = model.transcribe(
        io.BytesIO(data),
        language="en",
        beam_size=1,
        vad_filter=True,
        vad_parameters={"onset": 0.5, "min_silence_duration_ms": 500},
        condition_on_previous_text=False,
        no_speech_threshold=_NO_SPEECH_MAX,
        compression_ratio_threshold=2.4,
        log_prob_threshold=_AVG_LOGPROB_MIN,
    )
    kept: list[str] = []
    for seg in segments:
        # Drop segments the model itself flags as probably-not-speech, and
        # very-low-confidence decodes — these are the hallucinations.
        if getattr(seg, "no_speech_prob", 0.0) >= _NO_SPEECH_MAX:
            continue
        if getattr(seg, "avg_logprob", 0.0) < _AVG_LOGPROB_MIN:
            continue
        text = seg.text.strip()
        if text:
            kept.append(text)
    return " ".join(kept).strip()
