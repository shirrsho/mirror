import { useCallback, useEffect, useRef, useState } from 'react'

interface UseCountdownResult {
  remaining: number // seconds, integer
  running: boolean
  start: (seconds: number) => void
  pause: () => void
  resume: () => void
  reset: () => void
}

/**
 * A wall-clock-accurate countdown. Ticks each second but computes remaining
 * from timestamps so it doesn't drift, and fires `onExpire` once at zero.
 */
export function useCountdown(onExpire?: () => void): UseCountdownResult {
  const [remaining, setRemaining] = useState(0)
  const [running, setRunning] = useState(false)
  const endAtRef = useRef<number>(0)
  const totalRef = useRef<number>(0)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const expiredRef = useRef(false)
  const onExpireRef = useRef(onExpire)
  onExpireRef.current = onExpire

  const clear = () => {
    if (intervalRef.current) clearInterval(intervalRef.current)
    intervalRef.current = null
  }

  const tick = useCallback(() => {
    const left = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000))
    setRemaining(left)
    if (left <= 0 && !expiredRef.current) {
      expiredRef.current = true
      setRunning(false)
      clear()
      onExpireRef.current?.()
    }
  }, [])

  const start = useCallback(
    (seconds: number) => {
      clear()
      expiredRef.current = false
      totalRef.current = seconds
      endAtRef.current = Date.now() + seconds * 1000
      setRemaining(seconds)
      setRunning(true)
      intervalRef.current = setInterval(tick, 250)
    },
    [tick],
  )

  const pause = useCallback(() => {
    clear()
    setRunning(false)
  }, [])

  const resume = useCallback(() => {
    if (expiredRef.current) return
    endAtRef.current = Date.now() + remaining * 1000
    setRunning(true)
    clear()
    intervalRef.current = setInterval(tick, 250)
  }, [remaining, tick])

  const reset = useCallback(() => {
    clear()
    expiredRef.current = false
    setRunning(false)
    setRemaining(0)
  }, [])

  useEffect(() => () => clear(), [])

  return { remaining, running, start, pause, resume, reset }
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${m}:${sec.toString().padStart(2, '0')}`
}
