import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import ReportView from '../components/ReportView'
import { api, type StoredSession } from '../lib/api'
import { downloadJson } from '../lib/download'

export default function SessionDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [session, setSession] = useState<StoredSession | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  )

  useEffect(() => {
    if (!id) return
    api
      .getSession(id)
      .then((s) => {
        setSession(s)
        setStatus('ready')
      })
      .catch(() => setStatus('error'))
  }, [id])

  if (status === 'loading') {
    return (
      <div className="card grid min-h-[200px] place-items-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-ink-600 border-t-accent" />
      </div>
    )
  }

  if (status === 'error' || !session) {
    return (
      <div className="card text-center">
        <p className="text-sm text-danger">Could not load this session.</p>
        <button className="btn-ghost mt-3" onClick={() => navigate('/history')}>
          Back to History
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button
          className="text-sm text-slate-400 hover:text-slate-200"
          onClick={() => navigate('/history')}
        >
          ← Back to History
        </button>
        <button
          className="btn-ghost text-xs"
          onClick={() =>
            downloadJson(
              session,
              `mirror-${session.config.type}-${session.startedAt.slice(0, 10)}.json`,
            )
          }
        >
          Export JSON
        </button>
      </div>
      <ReportView result={session} />
    </div>
  )
}
