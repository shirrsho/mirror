"""Speech metrics derived from a transcript (M2)."""
from __future__ import annotations

import re
from dataclasses import asdict, dataclass

# Common verbal fillers. Multi-word entries are matched as phrases.
FILLER_WORDS = [
    "um",
    "uh",
    "erm",
    "ah",
    "like",
    "you know",
    "i mean",
    "sort of",
    "kind of",
    "basically",
    "actually",
    "literally",
    "so",
    "well",
    "right",
]

_WORD_RE = re.compile(r"[a-zA-Z']+")


@dataclass
class SpeechMetrics:
    transcript: str
    word_count: int
    filler_count: int
    filler_rate: float  # fillers per 100 words
    wpm: float  # words per minute (0 if duration unknown)
    duration_sec: float


def _count_fillers(text: str) -> int:
    lowered = f" {text.lower()} "
    count = 0
    for filler in FILLER_WORDS:
        # Word-boundary match so "so" doesn't match "software".
        pattern = r"(?<![a-z])" + re.escape(filler) + r"(?![a-z])"
        count += len(re.findall(pattern, lowered))
    return count


def compute_metrics(transcript: str, duration_sec: float) -> SpeechMetrics:
    transcript = (transcript or "").strip()
    words = _WORD_RE.findall(transcript)
    word_count = len(words)
    filler_count = _count_fillers(transcript)
    filler_rate = round((filler_count / word_count) * 100, 1) if word_count else 0.0
    wpm = (
        round(word_count / (duration_sec / 60), 1)
        if duration_sec and duration_sec > 0
        else 0.0
    )
    return SpeechMetrics(
        transcript=transcript,
        word_count=word_count,
        filler_count=filler_count,
        filler_rate=filler_rate,
        wpm=wpm,
        duration_sec=round(duration_sec, 1),
    )


def metrics_to_dict(m: SpeechMetrics) -> dict:
    return asdict(m)
