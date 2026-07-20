"""LLM question generation with pressure personas (M4).

A single interface — next_question(payload) — behind either the Groq API (when
GROQ_API_KEY is set) or a deterministic mock (so the whole flow works with no
key). evaluate() for the scored report lands in M5.
"""
from __future__ import annotations

import json
import random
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
    "general": (
        "behavioral and situational questions that probe leadership, conflict, "
        "failure, ownership and judgment — always pressing for concrete specifics"
    ),
    "software": (
        "a rigorous software-engineering interview. Mix behavioral with genuinely "
        "HARD technical questions: data structures & algorithms (with complexity "
        "trade-offs), system design and scalability, concurrency, databases and "
        "indexing, API and schema design trade-offs, debugging tricky production "
        "issues, testing strategy, and language/framework internals. Ask the kind "
        "of deep, specific questions a senior engineer would ask in a real onsite"
    ),
    "hr": (
        "HR/screening questions: motivation, fit, availability, salary "
        "expectations, and situational judgment"
    ),
    "cse_lecturer": (
        "a technical interview for a Computer Science lecturer position at a "
        "university. Assess BOTH deep CS subject knowledge (data structures & "
        "algorithms, operating systems, DBMS, computer networks, theory of "
        "computation, compilers, computer architecture, AI/ML) AND teaching "
        "ability (pedagogy, curriculum and assessment design, explaining hard "
        "concepts to undergrads, handling struggling students, research and "
        "publications). Alternate between rigorous technical questions and "
        "teaching/academic questions"
    ),
    "custom": (
        "questions for the exact role described below. Interview as a seasoned "
        "expert in THAT specific field would — ask the hard technical, domain, "
        "and craft-specific questions real interviewers in that profession use "
        "(e.g. for a lecturer: pedagogy, curriculum and assessment design, "
        "handling difficult students, subject-matter depth, and research)"
    ),
}

# Topic pools used to inject randomness so each session opens differently and
# roams across varied areas rather than repeating the same predictable question.
TOPIC_POOLS: dict[str, list[str]] = {
    "general": [
        "leadership under pressure", "resolving conflict", "a costly failure",
        "navigating ambiguity", "influencing without authority", "prioritization",
        "receiving hard feedback", "mentoring someone", "a risky decision",
        "disagreeing with a boss", "owning a mistake", "motivating a team",
    ],
    "software": [
        "algorithms & complexity", "system design & scalability",
        "concurrency & race conditions", "databases & indexing",
        "API & schema design trade-offs", "debugging a production incident",
        "testing strategy", "security & auth", "caching", "networking & protocols",
        "distributed systems & consistency", "performance optimization",
        "refactoring legacy code", "CI/CD & rollbacks", "observability & logging",
        "a data-structure deep dive", "memory management", "rate limiting",
    ],
    "hr": [
        "motivation & fit", "salary expectations", "availability & notice",
        "strengths and weaknesses", "why this company", "a workplace conflict",
        "career goals", "handling rejection", "team culture fit",
    ],
    "cse_lecturer": [
        "explaining time/space complexity to beginners", "designing a DSA course",
        "operating systems: scheduling or deadlocks", "DBMS: normalization or indexing",
        "computer networks: TCP vs UDP or congestion control",
        "theory of computation or automata", "compilers or language design",
        "AI/ML fundamentals", "assessment and exam design", "academic integrity / plagiarism",
        "handling a struggling or disengaged student", "your research agenda",
        "using technology in the classroom", "mentoring final-year projects",
        "computer architecture / pipelining", "keeping curriculum industry-relevant",
    ],
}


def _variety_hint(interview_type: str, asked: int) -> str:
    pool = TOPIC_POOLS.get(interview_type)
    if not pool:
        return ""
    picks = random.sample(pool, min(3, len(pool)))
    if asked == 0:
        return (
            "For variety, DO NOT open with a predictable question. This session, "
            f"open from one of these fresh angles (pick one): {', '.join(picks)}."
        )
    return f"For variety, consider drawing your next question from: {', '.join(picks)}."

# Difficulty guidance scales with the pressure level.
DIFFICULTY: dict[str, str] = {
    "supportive": (
        "Keep difficulty moderate and build the candidate up, but still ask real, "
        "role-specific questions — not soft filler."
    ),
    "neutral": "Ask standard-to-challenging questions a real interviewer would use.",
    "cold": (
        "Ask hard, probing questions. Challenge assumptions and push relentlessly "
        "for depth, precision and correctness."
    ),
    "brutal": (
        "Ask very hard, expertise-level and edge-case 'gotcha' questions. Expose "
        "gaps, challenge every vague or hand-wavy answer, and keep raising the bar."
    ),
}

# Type-aware fallback questions used only when the model is unavailable.
TYPE_FALLBACKS: dict[str, list[str]] = {
    "general": [
        "Tell me about yourself and what you're best at.",
        "Describe a time you led through a serious conflict. What did you do?",
        "Walk me through your biggest professional failure and what changed after.",
        "Tell me about a decision you made with incomplete information.",
        "When have you pushed back on a manager or stakeholder? What happened?",
        "What's the hardest feedback you've received, and how did you act on it?",
    ],
    "software": [
        "Design a URL shortener that handles 10k requests/sec. Walk me through it.",
        "How would you detect and fix a memory leak in a long-running service?",
        "Explain how you'd design the schema and indexes for a high-write feed.",
        "Given a slow SQL query in production, how do you diagnose and fix it?",
        "How do you prevent race conditions when two requests update the same row?",
        "Compare a hash map and a balanced tree — when would you pick each and why?",
        "How would you design an idempotent payment API? What can go wrong?",
        "Describe your testing strategy for a service you can't afford to break.",
    ],
    "hr": [
        "Why do you want this role specifically, and why now?",
        "What are your salary expectations and notice period?",
        "Tell me about a conflict with a coworker and how you resolved it.",
        "How would your last manager describe your weaknesses?",
        "Why should we move forward with you over other candidates?",
    ],
    "cse_lecturer": [
        "How would you explain Big-O notation to first-year students with no maths background?",
        "Derive the average-case complexity of quicksort and explain where it degrades.",
        "How do deadlocks arise, and what are the four Coffman conditions?",
        "Explain database normalization up to 3NF with a concrete example.",
        "Compare TCP and UDP — when would you teach students to use each?",
        "How would you design a semester-long data-structures course and its assessments?",
        "A student consistently fails your exams but attends every class — how do you help?",
        "What is your current research focus and how does it inform your teaching?",
        "Prove that the halting problem is undecidable, at a level a 3rd-year could follow.",
        "How do you keep your curriculum relevant to what industry actually uses?",
    ],
    "custom": [
        "Why are you a strong fit for this specific role?",
        "Describe the hardest problem you've solved in this field.",
        "Walk me through a project that shows real depth in this domain.",
        "Where do you disagree with common practice in your field, and why?",
        "What would you do in your first 90 days in this role?",
    ],
}


def _fallback_question(interview_type: str, asked: int) -> str:
    bank = TYPE_FALLBACKS.get(interview_type, TYPE_FALLBACKS["general"])
    return bank[asked % len(bank)]


def _system_prompt(interview_type: str, pressure: str, custom_role: str | None) -> str:
    persona = PERSONAS.get(pressure, PERSONAS["neutral"])
    flavor = TYPE_FLAVORS.get(interview_type, TYPE_FLAVORS["general"])
    difficulty = DIFFICULTY.get(pressure, DIFFICULTY["neutral"])
    role_line = (
        f"\nThe candidate is interviewing for this exact role — tailor every "
        f"question to it:\n{custom_role.strip()}\n"
        if interview_type == "custom" and custom_role and custom_role.strip()
        else ""
    )
    return (
        "You are an expert interviewer conducting a realistic, challenging mock "
        "interview to help someone genuinely prepare. You specialize in " + flavor
        + ".\n"
        f"Your interviewer persona: {persona}\n" + role_line + "\n"
        "Rules:\n"
        "- Ask ONE question at a time, 1-3 sentences, no preamble or pleasantries.\n"
        "- Be SPECIFIC to this role and domain. Never ask generic filler that "
        "could apply to any job — ask what a real expert interviewer for THIS "
        "role would actually ask.\n"
        "- Mix behavioral with hard technical/domain questions, and include "
        "genuinely difficult, expertise-level questions.\n"
        "- Progressively raise the difficulty as the interview goes on.\n"
        f"- {difficulty}\n"
        "- Use the candidate's previous answer to drill in with a sharp, specific "
        "follow-up, or move to a new area.\n"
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
    variety = _variety_hint(payload.get("interview_type", "general"), asked)
    return (
        f"Questions asked so far: {asked}. Time remaining: ~{remaining}s.\n"
        f"Conversation so far:\n{convo}\n\n{variety}\n{ask}".strip()
    )


# --- Providers ---------------------------------------------------------------


class MockProvider:
    name = "mock"

    def next_question(self, payload: dict[str, Any]) -> dict:
        history = payload.get("history", [])
        asked = len(history)
        pressure = payload.get("pressure", "neutral")
        interview_type = payload.get("interview_type", "general")
        done = asked >= 6 or payload.get("remaining_sec", 1) <= 0
        # Every other turn after the first, at cold/brutal, add a probe.
        if asked > 0 and pressure in ("cold", "brutal") and asked % 2 == 1:
            return {
                "question": "Be more specific — what was *your* exact contribution?",
                "is_followup": True,
                "interrupt": pressure == "brutal" and asked >= 3,
                "done": False,
            }
        q = _fallback_question(interview_type, asked)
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
            # High temperature + top_p for varied, non-repetitive questions.
            temperature=1.0,
            top_p=0.95,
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
            "question": _fallback_question(
                payload.get("interview_type", "general"), asked
            ),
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


# --- Historical insights -----------------------------------------------------

_DIM_LABEL = {
    "relevance": "answering the actual question",
    "structure": "structuring answers (situation → action → result)",
    "clarity": "clarity and conciseness",
    "filler": "reducing filler words",
    "specificity": "concrete, specific examples",
}

_INSIGHTS_SYSTEM = (
    "You are an encouraging but honest interview coach reviewing someone's "
    "practice history. Given aggregate stats across their mock interviews, write "
    "a short, motivating but specific summary and a concrete improvement plan. "
    "Be direct about weak spots and name the strengths to keep. Base everything "
    "on the numbers provided — don't invent specifics.\n"
    "The stats include: contentAvg/contentTrend (out of 10), per-dimension "
    "averages (relevance=answered the question, structure=STAR organization, "
    "clarity=concise, filler=few filler words [higher is better], "
    "specificity=concrete examples), eyeContactAvg/Trend (%), fillerRateAvg (%), "
    "and avgWpm (a low pace often means freezing/long pauses on hard questions).\n"
    "Every strength and improvement MUST be a complete, specific, human-readable "
    "sentence with an action — NEVER a bare metric name or single word.\n"
    'Respond ONLY with JSON: {"summary": str (2-3 sentences), "strengths": '
    '[str, str], "improvements": [str, str, str], "focus": str (one concrete '
    "thing to practice next)}."
)


def _heuristic_insights(stats: dict) -> dict:
    strengths: list[str] = []
    improvements: list[str] = []

    eye = stats.get("eyeContactAvg")
    eye_trend = stats.get("eyeContactTrend")
    if eye is not None and eye >= 70:
        strengths.append(f"Strong eye contact (avg {eye}%).")
    elif eye is not None:
        improvements.append(
            f"Eye contact averages {eye}% — aim for 70%+ by looking at the camera."
        )
    if eye_trend and eye_trend > 0:
        strengths.append(f"Eye contact is trending up (+{eye_trend}%).")

    filler = stats.get("fillerRateAvg")
    if filler is not None and filler <= 4:
        strengths.append(f"Low filler-word rate ({filler}%).")
    elif filler is not None:
        improvements.append(f"Filler rate is {filler}% — pause instead of 'um'/'like'.")

    wpm = stats.get("avgWpm")
    if wpm is not None and wpm < 90:
        improvements.append(
            f"Speaking pace is slow ({wpm} wpm) — long pauses suggest you freeze on "
            "hard questions; practise thinking out loud."
        )
    elif wpm is not None and wpm > 180:
        improvements.append(f"Pace is fast ({wpm} wpm) — slow down for clarity.")

    for d in stats.get("weakestDimensions", [])[:2]:
        improvements.append(f"Work on {_DIM_LABEL.get(d, d)}.")
    for d in stats.get("strongestDimensions", [])[:1]:
        strengths.append(f"Good at {_DIM_LABEL.get(d, d)}.")

    content = stats.get("contentAvg")
    trend = stats.get("contentTrend")
    trend_txt = ""
    if trend is not None and trend != 0:
        trend_txt = f" and {'up' if trend > 0 else 'down'} {abs(trend)} since you started"
    summary = (
        f"Across {stats.get('count', 0)} sessions your content score averages "
        f"{content}/10{trend_txt}. "
        + ("Your delivery is a relative strength. " if strengths else "")
        + ("Focus next on the weak spots below." if improvements else "")
    ).strip()

    focus = improvements[0] if improvements else "Keep practising to build consistency."
    return {
        "summary": summary,
        "strengths": strengths[:3] or ["You're showing up and practising — that's the hardest part."],
        "improvements": improvements[:4] or ["Do a few more sessions to reveal patterns."],
        "focus": focus,
    }


def summarize_history(stats: dict) -> dict:
    """Coach-style summary of a user's history: Groq narrative, heuristic fallback."""
    if stats.get("count", 0) < 1:
        return {
            "summary": "No sessions yet — complete a mock interview and your "
            "personalized summary will appear here.",
            "strengths": [],
            "improvements": [],
            "focus": "",
            "stats": stats,
            "provider": "none",
        }

    base = _heuristic_insights(stats)
    provider = get_provider()
    if isinstance(provider, GroqProvider) and stats.get("count", 0) >= 2:
        try:
            resp = provider._client.chat.completions.create(
                model=provider._model,
                temperature=0.5,
                max_tokens=500,
                response_format={"type": "json_object"},
                messages=[
                    {"role": "system", "content": _INSIGHTS_SYSTEM},
                    {"role": "user", "content": json.dumps(stats)},
                ],
            )
            data = json.loads(resp.choices[0].message.content or "{}")
            return {
                "summary": str(data.get("summary", base["summary"])).strip()
                or base["summary"],
                "strengths": [str(x).strip() for x in (data.get("strengths") or base["strengths"]) if str(x).strip()][:3],
                "improvements": [str(x).strip() for x in (data.get("improvements") or base["improvements"]) if str(x).strip()][:4],
                "focus": str(data.get("focus", base["focus"])).strip() or base["focus"],
                "stats": stats,
                "provider": "groq",
            }
        except Exception:
            pass
    return {**base, "stats": stats, "provider": provider.name}
