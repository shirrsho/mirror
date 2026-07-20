import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TrendChart from '../components/TrendChart'
import InsightsCard from '../components/InsightsCard'
import DailyPerformanceChart, {
  type DailyPoint,
} from '../components/DailyPerformanceChart'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'
import {
  INTERVIEW_TYPE_LABELS,
  PRESSURE_LABELS,
  type InterviewType,
  type PressureLevel,
  type SessionListItem,
  type SessionSummary,
} from '../types'
import { formatClock } from '../hooks/useCountdown'

// A single 0–100 "overall" score blending the content grade and eye contact,
// using whatever is available so mic-less sessions still contribute.
function overallScore(s: SessionSummary): number | null {
  const parts: number[] = []
  if (s.contentScore != null) parts.push(s.contentScore * 10)
  if (s.eyeContactPct != null) parts.push(s.eyeContactPct)
  if (parts.length === 0) return null
  return parts.reduce((a, b) => a + b, 0) / parts.length
}

function dayKey(iso: string): string {
  const d = new Date(iso)
  return isNaN(d.getTime()) ? iso.slice(0, 10) : d.toISOString().slice(0, 10)
}

function dayLabel(key: string): string {
  const d = new Date(`${key}T00:00:00`)
  return isNaN(d.getTime())
    ? key
    : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

const TYPE_FILTERS: (InterviewType | 'all')[] = [
  'all',
  'general',
  'software',
  'cse_lecturer',
  'hr',
  'custom',
]
const PRESSURE_FILTERS: (PressureLevel | 'all')[] = [
  'all',
  'supportive',
  'neutral',
  'cold',
  'brutal',
]

function fmtDate(iso: string): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function HistoryScreen() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [items, setItems] = useState<SessionListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [typeFilter, setTypeFilter] = useState<InterviewType | 'all'>('all')
  const [pressureFilter, setPressureFilter] = useState<PressureLevel | 'all'>(
    'all',
  )

  const load = useCallback(() => {
    if (!user) return
    setLoading(true)
    setError(false)
    api
      .listSessions(user.id, {
        type: typeFilter === 'all' ? undefined : typeFilter,
        pressure: pressureFilter === 'all' ? undefined : pressureFilter,
      })
      .then((data) => setItems(data))
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [user, typeFilter, pressureFilter])

  useEffect(() => {
    load()
  }, [load])

  // Trends want chronological order (oldest -> newest).
  const chrono = useMemo(() => [...items].reverse(), [items])
  const showTrends = chrono.length >= 2

  // Group into a per-day overall score (averaged if multiple sessions/day).
  const daily = useMemo<DailyPoint[]>(() => {
    const byDay = new Map<string, number[]>()
    for (const s of items) {
      const overall = overallScore(s.summary)
      if (overall == null) continue
      const key = dayKey(s.startedAt)
      const arr = byDay.get(key) ?? []
      arr.push(overall)
      byDay.set(key, arr)
    }
    return [...byDay.keys()]
      .sort()
      .map((key) => {
        const vals = byDay.get(key)!
        return {
          label: dayLabel(key),
          value: vals.reduce((a, b) => a + b, 0) / vals.length,
          sessions: vals.length,
        }
      })
  }, [items])

  async function handleDelete(id: string, e: React.MouseEvent) {
    e.stopPropagation()
    if (!confirm('Delete this session? This cannot be undone.')) return
    try {
      await api.deleteSession(id)
      setItems((prev) => prev.filter((s) => s.id !== id))
    } catch {
      alert('Could not delete the session.')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">History</h1>
        <p className="mt-1 text-sm text-slate-400">
          Every past interview, scored — so you can watch yourself improve.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-4">
        <FilterRow
          label="Type"
          options={TYPE_FILTERS.map((v) => ({
            v,
            label: v === 'all' ? 'All' : INTERVIEW_TYPE_LABELS[v],
          }))}
          value={typeFilter}
          onChange={setTypeFilter}
        />
        <FilterRow
          label="Pressure"
          options={PRESSURE_FILTERS.map((v) => ({
            v,
            label: v === 'all' ? 'All' : PRESSURE_LABELS[v],
          }))}
          value={pressureFilter}
          onChange={setPressureFilter}
        />
      </div>

      {/* Coach's summary across all sessions */}
      {items.length >= 1 && <InsightsCard />}

      {/* Daily performance */}
      {daily.length >= 1 && <DailyPerformanceChart points={daily} />}

      {/* Per-session trends */}
      {showTrends && (
        <div>
          <div className="mb-2 text-xs uppercase tracking-wide text-slate-500">
            Per session
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TrendChart
            label="Content score"
            values={chrono.map((s) => s.summary.contentScore)}
            domain={[0, 10]}
            goodHigh
          />
          <TrendChart
            label="Eye contact"
            values={chrono.map((s) => s.summary.eyeContactPct)}
            domain={[0, 100]}
            unit="%"
            goodHigh
          />
          <TrendChart
            label="Filler rate"
            values={chrono.map((s) => s.summary.fillerRate)}
            domain={[0, 30]}
            unit="%"
            goodHigh={false}
          />
          <TrendChart
            label="Pace"
            values={chrono.map((s) => s.summary.avgWpm)}
            domain={[60, 200]}
            unit=" wpm"
            goodHigh
          />
          </div>
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="card grid place-items-center py-16">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-ink-600 border-t-accent" />
        </div>
      ) : error ? (
        <div className="card text-center">
          <p className="text-sm text-danger">Could not load your history.</p>
          <button className="btn-ghost mt-3" onClick={load}>
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="card grid place-items-center py-16 text-center">
          <div className="max-w-sm space-y-2">
            <p className="text-sm font-medium text-slate-300">No sessions yet</p>
            <p className="text-sm text-slate-500">
              Finish an interview and it'll be saved here automatically.
            </p>
            <button className="btn-primary mt-2" onClick={() => navigate('/')}>
              Start an interview
            </button>
          </div>
        </div>
      ) : (
        <ul className="space-y-2" data-testid="session-list">
          {items.map((s) => (
            <li
              key={s.id}
              onClick={() => navigate(`/history/${s.id}`)}
              className="card flex cursor-pointer items-center justify-between gap-4 py-3 transition-colors hover:border-ink-600 hover:bg-ink-800"
            >
              <div className="flex items-center gap-3">
                <ScoreBadge score={s.summary.contentScore} />
                <div>
                  <div className="text-sm font-medium text-slate-100">
                    {INTERVIEW_TYPE_LABELS[s.config.type]}
                    <span className="ml-2 text-xs text-slate-500">
                      {PRESSURE_LABELS[s.config.pressure]}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {fmtDate(s.startedAt)} · {formatClock(s.durationSec)} ·{' '}
                    {s.summary.questionCount} Qs
                    {s.stoppedEarly && ' · ended early'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="hidden gap-4 text-right sm:flex">
                  <MiniStat
                    label="Eye"
                    value={
                      s.summary.eyeContactPct != null
                        ? `${s.summary.eyeContactPct}%`
                        : '—'
                    }
                  />
                  <MiniStat
                    label="Fillers"
                    value={
                      s.summary.fillerRate != null
                        ? `${s.summary.fillerRate}%`
                        : '—'
                    }
                  />
                </div>
                <button
                  onClick={(e) => handleDelete(s.id, e)}
                  className="text-xs text-slate-600 hover:text-danger"
                  aria-label="Delete session"
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function FilterRow<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { v: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => (
          <button
            key={o.v}
            onClick={() => onChange(o.v)}
            className={`rounded-full px-2.5 py-1 text-xs transition-colors ${
              value === o.v
                ? 'bg-accent text-white'
                : 'bg-ink-800 text-slate-400 hover:bg-ink-700'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function ScoreBadge({ score }: { score: number | null }) {
  const tone =
    score == null
      ? 'bg-ink-700 text-slate-400'
      : score >= 7
        ? 'bg-good/20 text-good'
        : score >= 5
          ? 'bg-warn/20 text-warn'
          : 'bg-danger/20 text-danger'
  return (
    <div
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg text-sm font-bold ${tone}`}
    >
      {score != null ? score : '—'}
    </div>
  )
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-sm font-medium text-slate-200">{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-slate-500">
        {label}
      </div>
    </div>
  )
}
