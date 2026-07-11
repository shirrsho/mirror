"""LLM question generation with pressure personas (M4).

A single interface — next_question(payload) — behind either the Groq API (when
GROQ_API_KEY is set) or a deterministic mock (so the whole flow works with no
key). evaluate() for the scored report lands in M5.
"""
from __future__ import annotations

import json
from typing import Any

from .config import get_settings

# --- Persona per pressure level ---------------------------------------------

PERSONAS: dict[str, str] = {
    "supportive": (
        "Warm, encouraging and supportive. You put the candidate at ease, "
        "acknowledge good points, and gently guide them."
    ),
    "neutral": (
        "Professional, even-toned and neutral — a standard, competent "
        "interviewer. Polite but not effusive."
    ),
    "cold": (
        "Cold, terse and skeptical. No warmth or reassurance. You probe with "
        "pointed follow-ups such as 'Why?', 'Be specific.', or 'That's not what "
        "I asked.'"
    ),
    "brutal": (
        "Cold, blunt and demanding. You interrupt rambling, ask uncomfortable "
        "curveballs (e.g. 'Why shouldn't we hire you?'), press hard, and never "
        "reassure. If the last answer rambled or dodged, set interrupt true."
    ),
}

TYPE_FLAVORS: dict[str, str] = {
    "general": "general behavioral questions (strengths, teamwork, conflict, failure)",
    "software": "software-engineering behavioral plus light technical/role questions",
    "hr": "HR/screening questions (motivation, availability, why this company)",
    "custom": "questions tailored to the pasted role",
}

# Static fallback questions if the model errors mid-interview.
FALLBACK_QUESTIONS = [
    "Tell me about yourself.",
    "Walk me through a project you're proud of.",
    "Tell me about a time you faced a difficult challenge.",
    "What's a weakness you're actively working on?",
    "Why are you interested in this role?",
    "Where do you see yourself growing next?",
]


def _system_prompt(interview_type: str, pressure: str, custom_role: str | None) -> str:
    persona = PERSONAS.get(pressure, PERSONAS["neutral"])
    flavor = TYPE_FLAVORS.get(interview_type, TYPE_FLAVORS["general"])
    role_line = (
        f"\nThe candidate is interviewing for this role:\n{custom_role.strip()}\n"
        if interview_type == "custom" and custom_role and custom_role.strip()
        else ""
    )
    return (
        "You are conducting a realistic mock job interview to help someone "
        "practice. You focus on " + flavor + ".\n"
        f"Your interviewer persona: {persona}\n" + role_line + "\n"
        "Rules:\n"
        "- Ask exactly ONE question at a time, 1-2 sentences, no preamble.\n"
        "- Use the candidate's previous answer to decide: drill in with a sharp "
        "follow-up, or move to a fresh area.\n"
        "- Never repeat a question you already asked.\n"
        "- Match your persona's tone exactly.\n"
        'Respond ONLY with JSON of the form: {"question": str, "is_followup": '
        'bool, "interrupt": bool, "done": bool}. Set done true only once the '
        "interview has thoroughly covered the candidate."
    )


def _user_prompt(payload: dict[str, Any]) -> str:
    history = payload.get("history", [])
    lines: list[str] = []
    for i, item in enumerate(history, 1):
        q = item.get("question", "")
        a = (item.get("answer") or "").strip() or "(no answer captured)"
        lines.append(f"Q{i}: {q}\nA{i}: {a}")
    convo = "\n".join(lines) if lines else "(no questions asked yet)"
    asked = len(history)
    remaining = int(payload.get("remaining_sec", 0))
    if asked == 0:
        ask = "Generate your opening question."
    else:
        ask = "Generate the next question (a follow-up or a new area)."
    return (
        f"Questions asked so far: {asked}. Time remaining: ~{remaining}s.\n"
        f"Conversation so far:\n{convo}\n\n{ask}"
    )


# --- Providers ---------------------------------------------------------------


class MockProvider:
    name = "mock"

    def next_question(self, payload: dict[str, Any]) -> dict:
        history = payload.get("history", [])
        asked = len(history)
        pressure = payload.get("pressure", "neutral")
        done = asked >= 6 or payload.get("remaining_sec", 1) <= 0
        # Every other turn after the first, at cold/brutal, add a probe.
        if asked > 0 and pressure in ("cold", "brutal") and asked % 2 == 1:
            return {
                "question": "Be more specific — what was *your* exact contribution?",
                "is_followup": True,
                "interrupt": pressure == "brutal" and asked >= 3,
                "done": False,
            }
        q = FALLBACK_QUESTIONS[asked % len(FALLBACK_QUESTIONS)]
        return {"question": q, "is_followup": False, "interrupt": False, "done": done}

    def evaluate(self, payload: dict[str, Any]) -> dict:
        speech = payload.get("speech", {})
        filler_rate = float(speech.get("filler_rate", 0) or 0)
        filler_score = _clamp_score(10 - filler_rate / 2)
        base = 6
        return _normalize_evaluation(
            {
                "overall_summary": "Solid practice run. This is an offline sample report — connect a Groq key for detailed AI grading.",
                "content": {
                    "relevance": {"score": base, "fix": "Answer the exact question asked before adding context."},
                    "structure": {"score": base, "fix": "Use situation → action → result to organize answers."},
                    "clarity": {"score": base, "fix": "Trim tangents; lead with your main point."},
                    "filler": {"score": filler_score, "fix": "Pause instead of saying 'um' or 'like'."},
                    "specificity": {"score": base, "fix": "Add concrete numbers and outcomes."},
                },
                "best_moment": "",
                "weakest_moment": "",
                "top3": [
                    "Structure answers with situation, action, result.",
                    "Replace filler words with brief pauses.",
                    "Quantify your impact with specific results.",
                ],
            },
            self.name,
        )


class GroqProvider:
    name = "groq"

    def __init__(self, api_key: str, model: str) -> None:
        from groq import Groq

        self._client = Groq(api_key=api_key)
        self._model = model

    def next_question(self, payload: dict[str, Any]) -> dict:
        resp = self._client.chat.completions.create(
            model=self._model,
            temperature=0.7,
            max_tokens=200,
            response_format={"type": "json_object"},
            messages=[
                {
                    "role": "system",
                    "content": _system_prompt(
                        payload.get("interview_type", "general"),
                        payload.get("pressure", "neutral"),
                        payload.get("custom_role"),
                    ),
                },
                {"role": "user", "content": _user_prompt(payload)},
            ],
        )
        content = resp.choices[0].message.content or "{}"
        data = json.loads(content)
        return {
            "question": str(data.get("question", "")).strip()
            or "Tell me more about that.",
            "is_followup": bool(data.get("is_followup", False)),
            "interrupt": bool(data.get("interrupt", False)),
            "done": bool(data.get("done", False)),
        }

    def evaluate(self, payload: dict[str, Any]) -> dict:
        resp = self._client.chat.completions.create(
            model=self._model,
            temperature=0.4,
            max_tokens=900,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": _EVAL_SYSTEM},
                {"role": "user", "content": _eval_user_prompt(payload)},
            ],
        )
        data = json.loads(resp.choices[0].message.content or "{}")
        return _normalize_evaluation(data, self.name)


# --- Evaluation (M5) ---------------------------------------------------------

CONTENT_KEYS = ["relevance", "structure", "clarity", "filler", "specificity"]

_EVAL_SYSTEM = (
    "You are a supportive but honest interview coach. Grade the candidate's "
    "ANSWER CONTENT from the transcript below. Be fair and constructive — the "
    "interview may have been deliberately harsh, but your feedback must be kind "
    "and useful regardless.\n"
    "Score each dimension 1-10 (10 = excellent) and give ONE specific, "
    "actionable fix for each:\n"
    "- relevance: did they answer the actual question?\n"
    "- structure: organized (situation -> action -> result)?\n"
    "- clarity: concise and clear vs rambling?\n"
    "- filler: few filler words? (use the provided filler stats)\n"
    "- specificity: concrete examples and results vs vague generalities?\n"
    "Also: quote the BEST moment and the WEAKEST moment verbatim from the "
    "transcript, and give the top 3 concrete things to work on next time.\n"
    'Respond ONLY with JSON of the form: {"overall_summary": str, "content": '
    '{"relevance": {"score": int, "fix": str}, "structure": {...}, "clarity": '
    '{...}, "filler": {...}, "specificity": {...}}, "best_moment": str, '
    '"weakest_moment": str, "top3": [str, str, str]}.'
)


def _eval_user_prompt(payload: dict[str, Any]) -> str:
    qa = payload.get("qa", [])
    lines = []
    for i, item in enumerate(qa, 1):
        a = (item.get("answer") or "").strip() or "(no answer captured)"
        lines.append(f"Q{i}: {item.get('question', '')}\nA{i}: {a}")
    convo = "\n".join(lines) if lines else "(no transcript)"
    speech = payload.get("speech", {})
    return (
        f"Interview type: {payload.get('interview_type', 'general')}.\n"
        f"Speech stats — avg pace: {speech.get('avg_wpm', 0)} wpm, "
        f"total words: {speech.get('total_words', 0)}, filler words: "
        f"{speech.get('filler_count', 0)} ({speech.get('filler_rate', 0)}% of words).\n\n"
        f"Transcript:\n{convo}\n\nGrade this candidate."
    )


def _clamp_score(v: Any) -> int:
    try:
        return max(1, min(10, int(round(float(v)))))
    except (TypeError, ValueError):
        return 5


def _normalize_evaluation(data: dict, provider: str) -> dict:
    content_in = data.get("content", {}) or {}
    content = {}
    for k in CONTENT_KEYS:
        item = content_in.get(k, {}) or {}
        content[k] = {
            "score": _clamp_score(item.get("score", 5)),
            "fix": str(item.get("fix", "")).strip(),
        }
    top3 = [str(x).strip() for x in (data.get("top3") or [])][:3]
    while len(top3) < 3:
        top3.append("")
    return {
        "overallSummary": str(data.get("overall_summary", "")).strip(),
        "content": content,
        "bestMoment": str(data.get("best_moment", "")).strip(),
        "weakestMoment": str(data.get("weakest_moment", "")).strip(),
        "top3": top3,
        "provider": provider,
    }


def _has_transcript(payload: dict[str, Any]) -> bool:
    return any((item.get("answer") or "").strip() for item in payload.get("qa", []))


def _empty_evaluation(provider: str) -> dict:
    fix = "No spoken answer was captured, so content couldn't be graded. Enable your microphone next time."
    return _normalize_evaluation(
        {
            "overall_summary": "No answers were transcribed this session — turn on your microphone to get content feedback. Your delivery metrics (if any) are still shown below.",
            "content": {k: {"score": 5, "fix": fix} for k in CONTENT_KEYS},
            "best_moment": "",
            "weakest_moment": "",
            "top3": [
                "Enable your microphone so answers can be transcribed and scored.",
                "Aim for structured answers (situation, action, result).",
                "Use concrete examples with measurable results.",
            ],
        },
        provider,
    )


_provider: MockProvider | GroqProvider | None = None


def get_provider() -> MockProvider | GroqProvider:
    global _provider
    if _provider is None:
        s = get_settings()
        if s.groq_api_key:
            try:
                _provider = GroqProvider(s.groq_api_key, s.groq_model)
            except Exception:
                _provider = MockProvider()
        else:
            _provider = MockProvider()
    return _provider


def next_question(payload: dict[str, Any]) -> dict:
    """Get the next question, degrading to a static fallback on any error."""
    provider = get_provider()
    try:
        result = provider.next_question(payload)
        result["provider"] = provider.name
        return result
    except Exception:
        asked = len(payload.get("history", []))
        return {
            "question": FALLBACK_QUESTIONS[asked % len(FALLBACK_QUESTIONS)],
            "is_followup": False,
            "interrupt": False,
            "done": asked >= 6,
            "provider": "fallback",
        }


def evaluate(payload: dict[str, Any]) -> dict:
    """Grade the session, degrading gracefully on error / no transcript."""
    provider = get_provider()
    if not _has_transcript(payload):
        return _empty_evaluation(provider.name)
    try:
        return provider.evaluate(payload)
    except Exception:
        return MockProvider().evaluate(payload)


def reset_provider() -> None:
    """Drop the cached provider so the next call re-reads settings (e.g. after
    a Groq key is entered in Settings)."""
    global _provider
    _provider = None


def provider_status() -> dict:
    provider = get_provider()
    return {"provider": provider.name}
