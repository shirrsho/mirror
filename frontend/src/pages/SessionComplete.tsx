import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ReportView from '../components/ReportView'
import { useAuth } from '../context/AuthContext'
import { useInterview } from '../context/InterviewContext'
import { api } from '../lib/api'
import { downloadJson } from '../lib/download'
import type { SessionResult } from '../types'

export default function SessionComplete() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { result, reset, setEvaluation } = useInterview()
  const gradedRef = useRef(false)
  const savedRef = useRef(false)
  const [status, setStatus] = useState<'grading' | 'ready' | 'error'>(
    'grading',
  )
  const [saved, setSaved] = useState(false)

  const save = (session: SessionResult) => {
    if (savedRef.current || !user) return
    savedRef.current = true
    api
      .saveSession(user.id, session)
      .then(() => setSaved(true))
      .catch(() => {
        savedRef.current = false // allow a retry on next render
      })
  }

  useEffect(() => {
    if (!result || gradedRef.current) return
    gradedRef.current = true

    if (result.evaluation) {
      setStatus('ready')
      save(result)
      return
    }

    const done = result.questions.filter(
      (q) => q.transcriptionStatus === 'done',
    )
    const words = done.reduce((s, q) => s + (q.wordCount ?? 0), 0)
    const fillers = done.reduce((s, q) => s + (q.fillerCount ?? 0), 0)
    const wpms = done.map((q) => q.wpm ?? 0).filter((w) => w > 0)
    const avgWpm = wpms.length
      ? Math.round(wpms.reduce((s, w) => s + w, 0) / wpms.length)
      : 0

    api
      .evaluate({
        interview_type: result.config.type,
        pressure: result.config.pressure,
        qa: result.questions.map((q) => ({
          question: q.text,
          answer: q.transcript ?? '',
        })),
        speech: {
          avg_wpm: avgWpm,
          total_words: words,
          filler_count: fillers,
          filler_rate: words ? Math.round((fillers / words) * 1000) / 10 : 0,
        },
      })
      .then((ev) => {
        setEvaluation(ev)
        setStatus('ready')
        save({ ...result, evaluation: ev })
      })
      .catch(() => {
        setStatus('error')
        save(result)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result])

  if (!result) {
    return (
      <div className="card text-center">
        <p className="text-sm text-slate-400">No completed session to show.</p>
        <button className="btn-primary mt-3" onClick={() => navigate('/')}>
          Go to Start
        </button>
      </div>
    )
  }

  if (status === 'grading' && !result.evaluation) {
    return (
      <div className="card grid min-h-[240px] place-items-center text-center">
        <div className="space-y-3">
          <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-ink-600 border-t-accent" />
          <p className="text-sm text-slate-300">Generating your report…</p>
          <p className="text-xs text-slate-500">
            Grading your answers and aggregating your delivery metrics.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Your evaluation
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {result.stoppedEarly
              ? 'You ended early — graded on what you completed.'
              : 'Here is how you did.'}
            {status === 'error' &&
              ' (AI grading was unavailable — showing your objective metrics.)'}
          </p>
        </div>
        {saved && (
          <span
            className="flex items-center gap-1.5 text-xs text-good"
            data-testid="saved-indicator"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-good" />
            Saved to history
          </span>
        )}
      </div>

      <ReportView result={result} />

      <div className="flex justify-end gap-2">
        <button
          className="btn-ghost"
          onClick={() =>
            downloadJson(
              result,
              `mirror-${result.config.type}-${result.startedAt.slice(0, 10)}.json`,
            )
          }
          data-testid="export-session"
        >
          Export JSON
        </button>
        <button
          className="btn-ghost"
          onClick={() => {
            reset()
            navigate('/history')
          }}
        >
          History
        </button>
        <button
          className="btn-primary"
          onClick={() => {
            reset()
            navigate('/')
          }}
        >
          New interview
        </button>
      </div>
    </div>
  )
}
