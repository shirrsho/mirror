import { useState } from 'react'
import { api, type Insights } from '../lib/api'
import { useAuth } from '../context/AuthContext'

/** "Coach's summary" — an AI (or heuristic) review across all past sessions. */
export default function InsightsCard() {
  const { user } = useAuth()
  const [data, setData] = useState<Insights | null>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle')

  async function generate() {
    if (!user) return
    setStatus('loading')
    try {
      setData(await api.insights(user.id))
      setStatus('idle')
    } catch {
      setStatus('error')
    }
  }

  return (
    <div className="card border-accent/30">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-medium text-slate-200">Coach's summary</h2>
          <p className="text-xs text-slate-500">
            A review of your progress and where to improve, across all sessions.
          </p>
        </div>
        <button
          className="btn-primary shrink-0"
          onClick={generate}
          disabled={status === 'loading'}
          data-testid="generate-insights"
        >
          {status === 'loading'
            ? 'Analyzing…'
            : data
              ? 'Refresh'
              : 'Generate summary'}
        </button>
      </div>

      {status === 'error' && (
        <p className="mt-3 text-xs text-danger">Could not generate a summary.</p>
      )}

      {data && (
        <div className="mt-4 space-y-4" data-testid="insights-body">
          <p className="text-sm leading-relaxed text-slate-200">{data.summary}</p>

          <div className="grid gap-4 sm:grid-cols-2">
            {data.strengths.length > 0 && (
              <Column
                title="What's working"
                tone="good"
                items={data.strengths}
              />
            )}
            {data.improvements.length > 0 && (
              <Column
                title="Where to improve"
                tone="warn"
                items={data.improvements}
              />
            )}
          </div>

          {data.focus && (
            <div className="rounded-lg border-l-2 border-accent bg-ink-800 p-3">
              <div className="text-xs font-medium text-accent-soft">
                Focus for next time
              </div>
              <p className="mt-0.5 text-sm text-slate-200">{data.focus}</p>
            </div>
          )}

          <p className="text-[11px] text-slate-600">
            Based on {data.stats.count} session
            {data.stats.count === 1 ? '' : 's'}
            {data.provider === 'groq'
              ? ' · summarized by AI'
              : data.provider === 'mock'
                ? ' · add a Groq key in Settings for a richer summary'
                : ''}
          </p>
        </div>
      )}
    </div>
  )
}

function Column({
  title,
  tone,
  items,
}: {
  title: string
  tone: 'good' | 'warn'
  items: string[]
}) {
  const dot = tone === 'good' ? 'bg-good' : 'bg-warn'
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium text-slate-400">{title}</div>
      <ul className="space-y-1.5">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2 text-sm text-slate-300">
            <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
            {it}
          </li>
        ))}
      </ul>
    </div>
  )
}
