# MockMirror — Software Overview

A private mock-interview coach. You start a 5-minute interview, your camera turns on, an AI asks questions on screen, you answer out loud, and at the end you get a scored report on **what you said** and **how you carried yourself**. Every past session is saved so you can watch yourself improve — and the whole thing runs on **free** tools.

---

## 1. What it is, in one breath
1. A **web app** (browser front end + a small backend) you run for yourself.
2. It runs a **5-minute mock interview**: camera on, questions on screen, you speak your answers.
3. When time is up, it produces an **evaluation report** on your answers and your body language.
4. Every interview — the questions, your responses, your scores, your metrics — is **saved in a MongoDB database** so you build up a history and can track progress.
5. It's built to be **completely free** to run and **private** — your raw video never gets stored; only text and numbers do.

## 2. Roles & access
1. One role: **You**. It's a solo practice tool — no interviewer account, no other users.
2. You open it as a **web page** (Chrome recommended); a lightweight **backend** runs alongside it (on your own machine or a free host).
3. **Simple sign-in** so your history is tied to you (even a single local account is enough); the app opens to a Start screen and a History screen.
4. One-time setup: grant **camera + microphone**, and paste a **free AI key** (or point it at a local model — see section 3).

## 3. The free stack (how each piece stays free)
1. **Camera and microphone** — provided free by the browser.
2. **Speech → text (your answers).** Two free options: the browser's built-in speech recognition (fast, Chrome-only), **or** a local **Whisper** model on the backend (works in any browser, more accurate, fully offline).
3. **Asking questions + grading answers — the AI.** Primary recommendation: **Groq's free API** (no credit card, very fast, runs Llama 3.3 70B) instead of Gemini. It has a clear **no-training-on-your-data** policy, which matters for interview content. Fully-offline alternative: **Ollama** running a local model (Llama / Qwen / Mistral) — no key, no limits, nothing leaves your machine.
4. **Reading body language — done a new way.** Instead of in-browser tracking, the backend runs a dedicated **computer-vision analysis** on sampled frames: **OpenFace** for eye-gaze, head pose, and facial "action units", plus **DeepFace** for emotion. This is purpose-built for behavioral analysis and more accurate than browser blendshapes. (A lighter browser-only option, **face-api.js**, exists if you ever want to drop the CV backend.)
5. **Saving your history — the database.** **MongoDB Atlas free tier (M0)** — a permanently free 512 MB cloud database. Plenty, because we store only text and numbers, never video.
6. **Everything above is $0** at personal-use volume. The only external account needed is a free Groq key (skippable entirely if you go the Ollama route) and a free MongoDB Atlas account.

## 4. The core experience (the 5-minute interview)
1. From the **Start screen** you pick an interview type (section 6) and a pressure level, then press **Start**.
2. The app requests **camera + mic** and shows your **live video** in a corner.
3. A **question appears** on screen (optionally read aloud). A visible **5-minute countdown** begins.
4. You **speak your answer**. While you talk, two things happen quietly: your words are **transcribed**, and **frames are sampled and sent to the backend** for body-language analysis.
5. When you finish, the app moves to the **next question**, adapting difficulty and asking follow-ups.
6. This continues until the **5 minutes are up** — usually 3–5 questions.
7. At the buzzer it shows **"Generating your report…"** while the backend scores your answers, aggregates your delivery metrics, and **saves the whole session to the database**.
8. You land on your **Evaluation report** (section 8), and it now also appears in your **History**.

## 5. Where the questions come from
1. A **built-in starter bank** of common questions, so it works even with no AI connected.
2. With the AI connected, questions are **generated and adapted live** — following up on your last answer or pushing into your chosen role.
3. Your chosen **interview type** sets the flavor.

## 6. Interview types
1. **General / behavioral** — tell me about yourself, strengths, teamwork, conflict, failure.
2. **Software engineering** — behavioral plus light technical/role questions.
3. **HR / screening** — motivation, availability, "why this company".
4. **Custom** — paste a role or job description and it tailors questions to it.

## 7. What gets measured
Two halves, kept separate so each stays trustworthy.

**A. Your answers (content) — graded by the AI from your transcript**
1. **Relevance** — did you answer the actual question?
2. **Structure** — organized (situation → action → result)?
3. **Clarity & conciseness** — to the point, or rambling?
4. **Filler words** — count and rate of "um", "uh", "like".
5. **Specificity** — concrete examples and results vs. vague generalities.

**B. Your body language (delivery) — measured by the vision backend**
1. **Eye contact** — % of time your gaze was toward the camera vs. away (from OpenFace gaze).
2. **Head pose / steadiness** — how steady and forward-facing you stayed vs. drifting.
3. **Stillness vs. fidgeting** — how much restless movement was detected.
4. **Facial expression / emotion** — engaged and pleasant vs. blank or tense (from DeepFace).
5. **Speaking pace** — words per minute, flagged if too fast (nerves) or too slow.

## 8. The evaluation report
1. An **overall summary** — the honest headline in a sentence or two.
2. A **content score** with the five answer sub-scores and one specific fix each.
3. A **delivery dashboard** — the body-language metrics as simple gauges (e.g. "Eye contact 62% — aim for 70%+").
4. **Your best moment** and **weakest moment**, quoted from your transcript.
5. **Top 3 things to work on next time** — small and concrete.
6. A **Save/Export** button (the session is already saved to the database automatically).

## 9. History & progress (the MongoDB part)
1. A **History screen** lists every past interview with date, type, pressure level, and overall score.
2. Tap any session to reopen its **full detail**: every question asked, your transcript for each, the scores, and the delivery metrics.
3. **Trend charts** across sessions — watch eye-contact %, filler rate, pace, and content scores move over time.
4. **Filter** by interview type or pressure level to compare like with like.
5. **Delete** any session you don't want kept.
6. This is the payoff of storing everything: you get an objective record that you *are* improving — the antidote to "I always do badly".

## 10. Rules & mechanics
1. **Length:** default **5 minutes** (settings: 3 / 5 / 10).
2. **Question count:** whatever fits — roughly 3–5.
3. **Countdown:** always visible; a warning in the last 30 seconds.
4. **Metrics are sampled continuously** and averaged over the session, so one glance away won't tank a score.
5. **You can stop early**; it grades and saves whatever you completed.
6. **Scores are directional, not exam grades** — see section 13.

## 11. Pressure mode — making it feel like a real interview
1. A **Pressure dial**: **Supportive → Neutral → Cold → Brutal**. Start gentle and crank it up as you desensitize — this mirrors the exposure ladder in your plan; max stress from day one usually backfires.
2. **Cold interviewer persona** — no warmth, terse, skeptical, unreadable; flat monotone voice.
3. **Probing follow-ups** — "Why?", "Be more specific.", "That's not what I asked.", "Are you sure?"
4. **Uncomfortable silences** — it deliberately lets dead air sit after you finish.
5. **Interruptions** — at Brutal level it can cut you off mid-answer if you ramble.
6. **Tight per-question timers** — a visible per-question clock; being rushed is half the pressure.
7. **Curveballs** — "Why shouldn't we hire you?", "sell me this pen", abrupt topic jumps.
8. **Difficulty ramp** — questions get harder and follow-ups sharper as it goes.
9. **Unsettling cues** — an "interviewer is typing notes…" indicator, a red recording dot, a stark cold UI.
10. **Panel option (later)** — multiple interviewer voices taking turns.
11. **Fixed rule:** pressure changes only the *interview*. The **report stays fair and constructive** — harsh room, honest-but-kind feedback.

## 12. Settings
1. **AI backend** — paste a Groq key, or select local Ollama.
2. **Speech engine** — browser speech-to-text or local Whisper.
3. **Interview type** and **session length**.
4. **Questions read aloud** on/off.
5. **Camera / mic** device selection.
6. **Pressure level** plus fine toggles (cold persona, follow-ups, silences, interruptions, per-question timer, curveballs).
7. **Data** — export or delete your history.

## 13. Accuracy — the honest part
1. **Content feedback is genuinely useful** — a capable model reading your transcript gives specific, real critique.
2. **Objective delivery metrics are reliable** — eye-contact %, head pose, movement, pace, filler rate are geometry and counts, not guesses. OpenFace/DeepFace make these stronger than a browser-only read.
3. **Subjective "confidence" is still approximate** — no tool, free or paid, nails it. The report leads with the objective numbers and labels any emotion read as a soft signal.
4. **Speech-to-text isn't perfect** with accents or noise; Whisper on the backend helps if the browser engine struggles.
5. **Bottom line:** a **consistent training instrument** to improve against over weeks — not a verdict on one session.

## 14. What gets recorded (and where)
1. **Never stored:** your raw video. Frames are analyzed and thrown away; only the resulting numbers are kept.
2. **Stored in MongoDB (per session):** date/type/pressure/length, every **question**, your **transcript** per answer, **content scores**, **delivery metrics** (plus a downsampled per-second metric timeline), and the **report text**.
3. **Sent out only:** your **answer text** to the AI for grading (Groq), or nothing at all if you run Ollama locally. Frames go only to *your own* backend, not to any third party.

## 15. Now vs. later (phasing)
- **Now (v1):** browser front end + small backend; built-in + AI-generated questions; browser or Whisper speech-to-text; OpenFace + DeepFace delivery metrics; Groq (or Ollama) grading; the Pressure dial; full evaluation report; every session saved to MongoDB with a History screen and trend charts.
- **Later:** panel mode with multiple voices; richer analytics and comparisons; saved-clip review with metrics overlaid on the timeline; smoother one-time setup; optional deploy to a free host so you can use it from anywhere.

## 16. Open questions to confirm
1. **AI backend:** start with **Groq free key** (fast, cloud, easy) or **Ollama local** (fully offline, needs a capable machine)?
2. **Speech-to-text:** browser built-in (Chrome-only, zero setup) or **Whisper** on the backend (any browser, heavier)?
3. **Body-language engine:** **OpenFace + DeepFace** on the backend (most accurate; OpenFace is free for personal/non-commercial use), or the lighter **face-api.js** in-browser (no CV backend, less accurate)?
4. **Backend language:** Python (**FastAPI**) is the natural fit since the vision tools are Python — good with you?

---

## Appendix — Technical stack (for you, the engineer)

*Plain-language sections above are the product; this is the concrete free build.*

**Shape:** browser SPA ⇄ FastAPI backend ⇄ MongoDB Atlas. The backend exists specifically because body-language analysis and Mongo writes belong server-side.

- **Front end:** single-page app (vanilla or small React). Captures `getUserMedia`, renders questions/timer/report, samples video frames to a `<canvas>` and ships them to the backend over a **WebSocket** (~2–4 fps is plenty).
- **Speech-to-text:** Web Speech API (`SpeechRecognition`) for zero-setup Chrome; or stream audio to the backend and run **faster-whisper** (`base`/`small`) for browser-independent, offline, more accurate STT.
- **Body-language (server-side):** **OpenFace 2.0/3.0** for gaze vector, head pose (yaw/pitch/roll), and facial action units; **DeepFace** for emotion classification. Derive: eye-contact % from gaze/head angle within a threshold cone; steadiness from head-pose variance; fidget from landmark displacement variance; expression breakdown from DeepFace; pace from word count ÷ speaking seconds. Aggregate to per-second samples + session means. *Licensing:* OpenFace is free for research/personal, restricted commercially; permissive alt = **MediaPipe Python (Apache-2.0)** + DeepFace (MIT).
- **LLM grading + question generation:** **Groq** OpenAI-compatible API (`llama-3.3-70b` or current) via the backend, key server-side. Prompt = question + transcript + aggregated metrics; request **strict JSON** (scores + per-item feedback) for deterministic rendering. Abstract behind one `evaluate(payload)` / `nextQuestion(state)` interface so **Ollama** (`llama3.1`/`qwen2.5`, `/api/chat`) is a drop-in swap.
- **Pressure mode:** persona is a per-level **system-prompt** swap; model returns a `followup` vs `next` decision + optional `interrupt` flag; silences = `setTimeout` before TTS; flat delivery via a neutral `speechSynthesis` voice; per-question timer / "typing…" indicator / interruption are client-side state.
- **MongoDB data model** (`sessions` collection — embed everything; well under the 16 MB doc limit and 512 MB M0 cap since no media is stored):
  ```json
  {
    "_id": "…", "userId": "…",
    "startedAt": "ISO", "endedAt": "ISO",
    "interviewType": "software", "pressureLevel": "cold",
    "durationSec": 300, "sessionLengthSetting": 300,
    "questions":  [ { "order": 1, "text": "…", "isFollowup": false, "askedAt": "ISO" } ],
    "responses":  [ { "questionOrder": 1, "transcript": "…", "durationSec": 48, "wordCount": 120, "wpm": 150, "fillerCount": 6 } ],
    "delivery": {
      "eyeContactPct": 62, "headSteadiness": 0.81, "fidgetScore": 0.34,
      "avgPaceWpm": 148, "emotion": { "neutral": 0.7, "happy": 0.1, "tense": 0.2 },
      "samples": [ { "t": 1, "eyeContact": 0.6, "headPose": [3,-5,1], "emotion": "neutral" } ]
    },
    "content": { "relevance": 7, "structure": 6, "clarity": 7, "filler": 5, "specificity": 6 },
    "report": { "overallSummary": "…", "bestMoment": "…", "weakestMoment": "…", "top3": ["…"], "fullText": "…" },
    "createdAt": "ISO"
  }
  ```
  History screen = `find({userId}).sort({startedAt:-1})`; trend charts = project `content.*`, `delivery.eyeContactPct`, `responses.fillerCount` across sessions.
- **Persistence rule:** frames and audio are processed in memory and discarded; only transcript + metrics + report persist. Keeps you inside the free 512 MB and out of privacy trouble.
- **Known limits to design around:** Groq free tier ≈ 30 req/min & ~14.4K req/day on `llama-3.1-8b-instant` (ample for one user); browser STT accuracy on accented speech; single-webcam gaze is approximate — report ranges, not false precision; OpenFace setup is the heaviest install step (Docker image recommended).
