import { useEffect, useState } from 'react'
import { api } from '../lib/api'

type State = 'checking' | 'online' | 'offline'

export default function BackendStatus() {
  const [state, setState] = useState<State>('checking')
  const [version, setVersion] = useState<string>('')

  useEffect(() => {
    let alive = true
    const check = () =>
      api
        .health()
        .then((h) => {
          if (!alive) return
          setState('online')
          setVersion(h.version)
        })
        .catch(() => alive && setState('offline'))
    check()
    const id = setInterval(check, 10_000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])

  const color =
    state === 'online' ? 'bg-good' : state === 'offline' ? 'bg-danger' : 'bg-warn'
  const text =
    state === 'online'
      ? `backend online${version ? ` · v${version}` : ''}`
      : state === 'offline'
        ? 'backend offline'
        : 'checking backend…'

  return (
    <span className="flex items-center gap-1.5" data-testid="backend-status">
      <span className={`h-2 w-2 rounded-full ${color}`} />
      {text}
    </span>
  )
}
