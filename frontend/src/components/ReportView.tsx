import { useMemo } from 'react'
import {
  CONTENT_LABELS,
  INTERVIEW_TYPE_LABELS,
  PRESSURE_LABELS,
  type Evaluation,
  type SessionResult,
} from '../types'
import { formatClock } from '../hooks/useCountdown'

function scoreTone(score: number): 'good' | 'warn' | 'bad' {
  if (score >= 7) return 'good'
  if (score >= 5) return 'warn'
  return 'bad'
}

const TONE_TEXT = { good: 'text-good', warn: 'text-warn', bad: 'text-danger' }
const TONE_BG = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-danger' }

/** The full evaluation report — reused by the completion screen and history. */
export default function ReportView({ result }: { result: SessionResult }) {
  const ev = result.evaluation
  const delivery = result.delivery

  const speech = useMemo(() => {
    const done = result.questions.filter(
      (q) => q.transcriptionStatus === 'done',
    )
    const words = done.reduce((s, q) => s + (q.wordCount ?? 0), 0)
    const fillers = done.reduce((s, q) => s + (q.fillerCount ?? 0), 0)
    const wpms = done.map((q) => q.wpm ?? 0).filter((w) => w > 0)
    return {
      answered: done.length,
      words,
      fillers,
      fillerRate: words ? Math.round((fillers / words) * 1000) / 10 : 0,
      avgWpm: wpms.length
        ? Math.round(wpms.reduce((s, w) => s + w, 0) / wpms.length)
        : 0,
    }
  }, [result.questions])

  const contentScore = useMemo(() => {
    if (!ev) return null
    const vals = Object.values(ev.content).map((c) => c.score)
    return Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 10) / 10
  }, [ev])

  return (
    <div className="space-y-5">
      {/* Headline tiles */}
      <div className="grid gap-4 sm:grid-cols-3">
        <ScoreTile
          label="Content score"
          value={contentScore != null ? `${contentScore}` : '—'}
          suffix="/10"
          tone={contentScore != null ? scoreTone(contentScore) : 'warn'}
        />
        <ScoreTile
          label="Eye contact"
          value={delivery ? `${delivery.eyeContactPct}` : '—'}
          suffix="%"
          tone={
            delivery
              ? delivery.eyeContactPct >= 70
                ? 'good'
                : 'warn'
              : 'warn'
          }
        />
        <ScoreTile
          label="Avg pace"
          value={speech.avgWpm ? `${speech.avgWpm}` : '—'}
          suffix=" wpm"
          tone={
            speech.avgWpm && speech.avgWpm >= 110 && speech.avgWpm <= 170
              ? 'good'
              : 'warn'
          }
        />
      </div>

      {/* Overall summary + moments */}
      {ev && (
        <div className="card space-y-3">
          <div>
            <div className="label">Summary</div>
            <p className="text-sm leading-relaxed text-slate-200">
              {ev.overallSummary || '—'}
            </p>
          </div>
          {(ev.bestMoment || ev.weakestMoment) && (
            <div className="grid gap-3 sm:grid-cols-2">
              {ev.bestMoment && (
                <Moment label="Best moment" tone="good" text={ev.bestMoment} />
              )}
              {ev.weakestMoment && (
                <Moment
                  label="Weakest moment"
                  tone="bad"
                  text={ev.weakestMoment}
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* Content sub-scores */}
      {ev && (
        <div className="card">
          <h2 className="mb-3 text-sm font-medium text-slate-300">
            Content — what you said
          </h2>
          <div className="space-y-3">
            {(
              Object.keys(ev.content) as (keyof Evaluation['content'])[]
            ).map((key) => {
              const item = ev.content[key]
              const tone = scoreTone(item.score)
              return (
                <div key={key} data-testid={`content-${key}`}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-slate-300">{CONTENT_LABELS[key]}</span>
                    <span className={TONE_TEXT[tone]}>{item.score}/10</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded bg-ink-700">
                    <div
                      className={`h-full rounded ${TONE_BG[tone]}`}
                      style={{ width: `${item.score * 10}%` }}
                    />
                  </div>
                  {item.fix && (
                    <p className="mt-1 text-xs text-slate-500">→ {item.fix}</p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Delivery */}
      {delivery && delivery.framesAnalyzed > 0 ? (
        <div className="card">
          <h2 className="mb-3 text-sm font-medium text-slate-300">
            Delivery — how you carried yourself
          </h2>
          <div className="space-y-3">
            <Gauge
              label="Eye contact"
              pct={delivery.eyeContactPct}
              target={70}
              testid="delivery-eye-contact"
            />
            <Gauge
              label="Head steadiness"
              pct={Math.round(delivery.headSteadiness * 100)}
              target={60}
            />
            <Gauge
              label="Stillness (less fidget)"
              pct={Math.round((1 - delivery.fidgetScore) * 100)}
              target={60}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            {Object.entries(delivery.expressionBreakdown)
              .sort((a, b) => b[1] - a[1])
              .map(([label, frac]) => (
                <span
                  key={label}
                  className="rounded-full bg-ink-700 px-2 py-0.5 text-slate-300"
                >
                  {label} {Math.round(frac * 100)}%
                </span>
              ))}
            <span className="rounded-full bg-ink-700 px-2 py-0.5 text-slate-500">
              {delivery.framesAnalyzed} frames
            </span>
          </div>
        </div>
      ) : (
        <div className="card">
          <h2 className="mb-1 text-sm font-medium text-slate-300">Delivery</h2>
          <p className="text-xs text-slate-500">
            No camera frames were analyzed, so there are no delivery metrics.
          </p>
        </div>
      )}

      {/* Speech metrics */}
      <div className="card grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Avg pace" value={speech.avgWpm ? `${speech.avgWpm} wpm` : '—'} />
        <Stat label="Total words" value={speech.words ? `${speech.words}` : '—'} />
        <Stat label="Filler words" value={`${speech.fillers}`} />
        <Stat
          label="Filler rate"
          value={speech.words ? `${speech.fillerRate}%` : '—'}
        />
      </div>

      {/* Top 3 */}
      {ev && ev.top3.some((t) => t) && (
        <div className="card">
          <h2 className="mb-2 text-sm font-medium text-slate-300">
            Top 3 to work on next time
          </h2>
          <ol className="space-y-2" data-testid="top3">
            {ev.top3
              .filter((t) => t)
              .map((t, i) => (
                <li key={i} className="flex gap-2 text-sm text-slate-200">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent/20 text-xs text-accent-soft">
                    {i + 1}
                  </span>
                  {t}
                </li>
              ))}
          </ol>
        </div>
      )}

      {/* Transcript */}
      <details className="card">
        <summary className="cursor-pointer text-sm font-medium text-slate-300">
          Questions &amp; your answers ({result.questions.length})
        </summary>
        <ol className="mt-3 space-y-4">
          {result.questions.map((q) => (
            <li key={q.order} className="flex gap-3">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ink-700 text-xs text-slate-300">
                {q.order}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-200">
                  {q.text}
                  {q.isFollowup && (
                    <span className="ml-2 rounded bg-accent/15 px-1.5 py-0.5 text-[10px] text-accent-soft">
                      follow-up
                    </span>
                  )}
                </p>
                {q.transcript ? (
                  <p className="mt-1.5 rounded-lg bg-ink-800 px-3 py-2 text-sm italic text-slate-300">
                    “{q.transcript}”
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-slate-500">
                    {q.durationSec != null
                      ? `Spoke ~${formatClock(q.durationSec)} (not transcribed)`
                      : 'Not answered'}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </details>

      <p className="text-center text-[11px] text-slate-600">
        {INTERVIEW_TYPE_LABELS[result.config.type]} ·{' '}
        {PRESSURE_LABELS[result.config.pressure]} ·{' '}
        {formatClock(result.durationSec)} · scores are directional, not exam
        grades.
      </p>
    </div>
  )
}

function ScoreTile({
  label,
  value,
  suffix,
  tone,
}: {
  label: string
  value: string
  suffix?: string
  tone: 'good' | 'warn' | 'bad'
}) {
  return (
    <div className="card flex flex-col items-center justify-center py-4 text-center">
      <div className={`text-3xl font-semibold ${TONE_TEXT[tone]}`}>
        {value}
        {suffix && <span className="text-lg text-slate-500">{suffix}</span>}
      </div>
      <div className="mt-1 text-xs uppercase tracking-wide text-slate-400">
        {label}
      </div>
    </div>
  )
}

function Moment({
  label,
  tone,
  text,
}: {
  label: string
  tone: 'good' | 'bad'
  text: string
}) {
  return (
    <div className={`rounded-lg border-l-2 bg-ink-800 p-3 ${tone === 'good' ? 'border-good' : 'border-danger'}`}>
      <div className={`text-xs font-medium ${TONE_TEXT[tone]}`}>{label}</div>
      <p className="mt-1 text-sm italic text-slate-300">“{text}”</p>
    </div>
  )
}

function Gauge({
  label,
  pct,
  target,
  testid,
}: {
  label: string
  pct: number
  target: number
  testid?: string
}) {
  const met = pct >= target
  return (
    <div data-testid={testid}>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className={met ? 'text-good' : 'text-warn'}>
          {pct}%<span className="ml-1 text-slate-500">(aim {target}%+)</span>
        </span>
      </div>
      <div className="relative h-2 w-full overflow-hidden rounded bg-ink-700">
        <div
          className={`h-full rounded ${met ? 'bg-good' : 'bg-warn'}`}
          style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
        />
        <div
          className="absolute top-0 h-full w-px bg-slate-400"
          style={{ left: `${target}%` }}
        />
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="text-sm font-medium text-slate-100">{value}</div>
    </div>
  )
}
