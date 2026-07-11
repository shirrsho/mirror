import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import CameraPreview from '../components/CameraPreview'
import DeliveryLive from '../components/DeliveryLive'
import { useCamera } from '../hooks/useCamera'
import { useRecorder } from '../hooks/useRecorder'
import { useBodyLanguage } from '../hooks/useBodyLanguage'
import { formatClock, useCountdown } from '../hooks/useCountdown'
import { useInterview } from '../context/InterviewContext'
import { useSettings } from '../context/SettingsContext'
import { getStarterQuestions } from '../data/questionBank'
import { api } from '../lib/api'
import {
  INTERVIEW_TYPE_LABELS,
  PRESSURE_LABELS,
  type AskedQuestion,
  type SessionResult,
} from '../types'

const PER_QUESTION_SEC = 90
const MAX_QUESTIONS = 8

export default function InterviewScreen() {
  const navigate = useNavigate()
  const { config, finishInterview } = useInterview()
  const { settings } = useSettings()
  const camera = useCamera(true, {
    videoDeviceId: settings.cameraDeviceId || undefined,
    audioDeviceId: settings.micDeviceId || undefined,
  })
  const recorder = useRecorder(camera.stream)

  const [phase, setPhase] = useState<'loading' | 'running' | 'done'>('loading')
  const bodylang = useBodyLanguage(camera.stream, phase === 'running')

  // Fallback questions if the AI is unreachable.
  const starter = useMemo(
    () => (config ? getStarterQuestions(config.type, config.customRole) : []),
    [config],
  )

  const startedAtRef = useRef<string>(new Date().toISOString())
  const questionStartRef = useRef<number>(Date.now())
  const askedRef = useRef<AskedQuestion[]>([])
  const historyRef = useRef<{ question: string; answer: string }[]>([])
  const committedRef = useRef<Set<number>>(new Set())
  const recordingActiveRef = useRef(false)
  const indexRef = useRef(0)
  const finishedRef = useRef(false)
  const generatingRef = useRef(false)
  const currentQuestionRef = useRef('')
  const isFollowupRef = useRef(false)

  const [currentQuestion, setCurrentQuestion] = useState('')
  const [isFollowup, setIsFollowup] = useState(false)
  const [interrupt, setInterrupt] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [provider, setProvider] = useState<string>('')
  const [index, setIndex] = useState(0)

  const total = useCountdown()
  const perQuestion = useCountdown()

  const startRecordingCurrent = useCallback(() => {
    if (!recordingActiveRef.current && recorder.start()) {
      recordingActiveRef.current = true
    }
  }, [recorder])

  // Ask the backend for the next question, falling back to the starter bank.
  const fetchNext = useCallback(async () => {
    if (!config) return null
    try {
      return await api.nextQuestion({
        interview_type: config.type,
        pressure: config.pressure,
        custom_role: config.customRole,
        history: historyRef.current,
        elapsed_sec: Math.round(
          (Date.now() - Date.parse(startedAtRef.current)) / 1000,
        ),
        remaining_sec: total.remaining,
      })
    } catch {
      const i = historyRef.current.length
      const q = starter[i % starter.length] ?? 'Tell me more about that.'
      return {
        question: q,
        is_followup: false,
        interrupt: false,
        done: i >= MAX_QUESTIONS,
        provider: 'offline',
      }
    }
  }, [config, starter, total])

  // Commit the current question: transcribe its answer inline (so the AI can
  // follow up on it) and record its metadata. Idempotent. Returns transcript.
  const commitCurrent = useCallback(async () => {
    const order = indexRef.current + 1
    if (committedRef.current.has(order)) return
    committedRef.current.add(order)

    const durationSec = Math.round(
      (Date.now() - questionStartRef.current) / 1000,
    )
    let transcript = ''
    let hadAudio = false
    let metrics: Awaited<ReturnType<typeof api.transcribe>> | null = null
    if (recordingActiveRef.current) {
      hadAudio = true
      recordingActiveRef.current = false
      const blob = await recorder.stop()
      if (blob) {
        try {
          metrics = await api.transcribe(blob, durationSec)
          transcript = metrics.transcript
        } catch {
          /* leave transcript empty on failure */
        }
      }
    }

    askedRef.current.push({
      order,
      text: currentQuestionRef.current,
      isFollowup: isFollowupRef.current,
      askedAt: new Date(questionStartRef.current).toISOString(),
      durationSec,
      transcript: metrics ? transcript : undefined,
      wordCount: metrics?.word_count,
      wpm: metrics?.wpm,
      fillerCount: metrics?.filler_count,
      fillerRate: metrics?.filler_rate,
      transcriptionStatus: metrics ? 'done' : hadAudio ? 'error' : 'idle',
    })
    historyRef.current.push({
      question: currentQuestionRef.current,
      answer: transcript,
    })
  }, [recorder])

  const finish = useCallback(
    async (stoppedEarly: boolean) => {
      if (finishedRef.current) return
      finishedRef.current = true
      total.pause()
      perQuestion.pause()
      await commitCurrent()

      const delivery = bodylang.getMetrics()
      const endedAt = new Date().toISOString()
      const result: SessionResult = {
        config: config!,
        startedAt: startedAtRef.current,
        endedAt,
        durationSec: Math.round(
          (Date.parse(endedAt) - Date.parse(startedAtRef.current)) / 1000,
        ),
        questions: askedRef.current,
        stoppedEarly,
        delivery: delivery.framesAnalyzed > 0 ? delivery : undefined,
      }
      setPhase('done')
      finishInterview(result, [])
      navigate('/complete')
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config, commitCurrent],
  )

  const advance = useCallback(async () => {
    if (generatingRef.current || finishedRef.current) return
    generatingRef.current = true
    setGenerating(true)
    perQuestion.pause()

    await commitCurrent()

    if (
      finishedRef.current ||
      total.remaining <= 2 ||
      askedRef.current.length >= MAX_QUESTIONS
    ) {
      generatingRef.current = false
      await finish(false)
      return
    }

    const next = await fetchNext()
    if (!next || next.done || finishedRef.current) {
      generatingRef.current = false
      await finish(false)
      return
    }

    indexRef.current += 1
    setIndex(indexRef.current)
    currentQuestionRef.current = next.question
    isFollowupRef.current = next.is_followup
    setCurrentQuestion(next.question)
    setIsFollowup(next.is_followup)
    setInterrupt(next.interrupt)
    committedRef.current.delete(indexRef.current + 1) // safety
    questionStartRef.current = Date.now()
    perQuestion.start(PER_QUESTION_SEC)
    startRecordingCurrent()
    generatingRef.current = false
    setGenerating(false)
  }, [commitCurrent, fetchNext, finish, perQuestion, startRecordingCurrent, total])

  // Kick off: fetch the opening question, then start the clocks.
  useEffect(() => {
    if (!config) return
    let cancelled = false
    ;(async () => {
      api
        .aiStatus()
        .then((s) => !cancelled && setProvider(s.provider))
        .catch(() => {})
      const first = await fetchNext()
      if (cancelled || !first) return
      currentQuestionRef.current = first.question
      isFollowupRef.current = first.is_followup
      setCurrentQuestion(first.question)
      setIsFollowup(first.is_followup)
      startedAtRef.current = new Date().toISOString()
      questionStartRef.current = Date.now()
      finishedRef.current = false
      total.start(config.length)
      perQuestion.start(PER_QUESTION_SEC)
      setPhase('running')
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config])

  // Begin recording once the mic stream is live and we're running.
  useEffect(() => {
    if (
      phase === 'running' &&
      camera.stream &&
      !recordingActiveRef.current &&
      !finishedRef.current
    ) {
      startRecordingCurrent()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, camera.stream])

  // Read the current question aloud (browser TTS) when enabled.
  useEffect(() => {
    if (
      phase !== 'running' ||
      !settings.readAloud ||
      !currentQuestion ||
      typeof speechSynthesis === 'undefined'
    ) {
      return
    }
    speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(currentQuestion)
    // Flatter, slower delivery at higher pressure.
    utter.rate = config && ['cold', 'brutal'].includes(config.pressure) ? 0.95 : 1
    utter.pitch = config && config.pressure === 'brutal' ? 0.85 : 1
    speechSynthesis.speak(utter)
    return () => speechSynthesis.cancel()
  }, [currentQuestion, phase, settings.readAloud, config])

  // Total time up → finish.
  const totalExpired =
    phase === 'running' && total.remaining === 0 && !total.running
  useEffect(() => {
    if (totalExpired) finish(false)
  }, [totalExpired, finish])

  // Per-question time up → advance (unless we're already generating/finishing).
  const perQExpired =
    phase === 'running' && perQuestion.remaining === 0 && !perQuestion.running
  useEffect(() => {
    if (perQExpired && !finishedRef.current && !generatingRef.current) advance()
  }, [perQExpired, advance])

  if (!config) {
    return (
      <div className="card text-center">
        <p className="text-sm text-slate-400">No interview in progress.</p>
        <button className="btn-primary mt-3" onClick={() => navigate('/')}>
          Go to Start
        </button>
      </div>
    )
  }

  if (phase === 'loading') {
    return (
      <div className="card grid min-h-[200px] place-items-center text-center">
        <div className="space-y-2">
          <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-ink-600 border-t-accent" />
          <p className="text-sm text-slate-400">Preparing your interview…</p>
        </div>
      </div>
    )
  }

  const totalWarning = total.remaining <= 30 && total.remaining > 0
  const questionNumber = index + 1

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className="rounded-full bg-ink-700 px-2.5 py-1">
            {INTERVIEW_TYPE_LABELS[config.type]}
          </span>
          <span className="rounded-full bg-ink-700 px-2.5 py-1">
            {PRESSURE_LABELS[config.pressure]}
          </span>
          {provider && (
            <span
              className="rounded-full bg-ink-800 px-2.5 py-1 text-slate-500"
              data-testid="ai-provider"
            >
              {provider === 'groq'
                ? 'AI: Groq'
                : provider === 'mock' || provider === 'offline'
                  ? 'AI: mock'
                  : `AI: ${provider}`}
            </span>
          )}
        </div>
        <div
          className={`font-mono text-lg tabular-nums ${
            totalWarning ? 'animate-pulse text-danger' : 'text-slate-200'
          }`}
          data-testid="total-clock"
        >
          {formatClock(total.remaining)}
        </div>
      </div>

      {totalWarning && (
        <div className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-center text-xs text-danger">
          Less than 30 seconds left — wrap up your answer.
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-[1fr_260px]">
        <div className="card flex min-h-[260px] flex-col">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Question {questionNumber}
              {isFollowup && (
                <span className="ml-2 rounded bg-accent/15 px-1.5 py-0.5 text-accent-soft">
                  follow-up
                </span>
              )}
              {interrupt && (
                <span className="ml-2 rounded bg-danger/15 px-1.5 py-0.5 text-danger">
                  interrupting
                </span>
              )}
            </span>
            <span className="font-mono tabular-nums" data-testid="question-clock">
              {formatClock(perQuestion.remaining)}
            </span>
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded bg-ink-700">
            <div
              className="h-full bg-accent transition-[width] duration-300"
              style={{
                width: `${(perQuestion.remaining / PER_QUESTION_SEC) * 100}%`,
              }}
            />
          </div>

          <p
            className="mt-6 flex-1 text-xl font-medium leading-relaxed text-slate-100"
            data-testid="question-text"
          >
            {currentQuestion}
          </p>

          {generating && (
            <div
              className="mb-2 flex items-center gap-2 text-xs text-slate-500"
              data-testid="typing-indicator"
            >
              <span className="flex gap-0.5">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-500 [animation-delay:-0.2s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-500 [animation-delay:-0.1s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-500" />
              </span>
              The interviewer is typing notes…
            </div>
          )}

          <div className="mt-4 flex items-center justify-between">
            <button
              className="btn-ghost text-danger"
              onClick={() => finish(true)}
              data-testid="stop-early"
            >
              Stop &amp; end
            </button>
            <button
              className="btn-primary"
              onClick={advance}
              disabled={generating}
              data-testid="next-question"
            >
              {generating ? 'Thinking…' : 'Next question →'}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <CameraPreview
            stream={camera.stream}
            status={camera.status}
            recording
            className="aspect-[4/3] w-full"
          />
          {camera.status === 'active' && <DeliveryLive {...bodylang.live} />}
          {camera.status !== 'active' && (
            <p className="text-center text-xs text-slate-500">
              {camera.status === 'denied' || camera.status === 'unavailable'
                ? 'The interview still works — a mic is needed to transcribe and score your answers.'
                : 'Starting camera…'}
            </p>
          )}
          <p className="text-center text-[11px] text-slate-600">
            {recorder.supported
              ? '● Recording your answer for transcription.'
              : 'Speak your answer out loud.'}
          </p>
        </div>
      </div>
    </div>
  )
}
