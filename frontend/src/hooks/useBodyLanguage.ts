import { useCallback, useEffect, useRef, useState } from 'react'
import type { DeliveryMetrics, DeliverySample } from '../types'

const SAMPLE_INTERVAL_MS = 333 // ~3 fps
const FRAME_W = 320
const FRAME_H = 240

interface LiveState {
  connected: boolean
  faceDetected: boolean
  eyeContact: boolean
  expression: string
  eyeContactPct: number // running %, over face frames so far
}

const INITIAL_LIVE: LiveState = {
  connected: false,
  faceDetected: false,
  eyeContact: false,
  expression: 'neutral',
  eyeContactPct: 0,
}

function wsUrl(): string {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  return `${proto}://${location.host}/api/ws/analyze`
}

function std(values: number[]): number {
  if (values.length < 2) return 0
  const mean = values.reduce((s, v) => s + v, 0) / values.length
  const variance =
    values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length
  return Math.sqrt(variance)
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x))
}

/**
 * Samples the camera stream, streams frames to the backend over a WebSocket,
 * and accumulates per-frame body-language metrics. Exposes live values for the
 * UI plus getMetrics() for the final aggregate.
 */
export function useBodyLanguage(stream: MediaStream | null, active: boolean) {
  const [live, setLive] = useState<LiveState>(INITIAL_LIVE)

  const wsRef = useRef<WebSocket | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const startTsRef = useRef<number>(0)
  const inFlightRef = useRef(false)
  const samplesRef = useRef<DeliverySample[]>([])
  const faceCountRef = useRef(0)
  const eyeCountRef = useRef(0)

  const teardown = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current)
    intervalRef.current = null
    wsRef.current?.close()
    wsRef.current = null
    inFlightRef.current = false
    if (videoRef.current) {
      videoRef.current.srcObject = null
      videoRef.current = null
    }
    canvasRef.current = null
  }, [])

  const getMetrics = useCallback((): DeliveryMetrics => {
    const samples = samplesRef.current
    const faceFrames = samples.filter((s) => s.faceDetected)
    const framesAnalyzed = samples.length
    const facePct = framesAnalyzed
      ? Math.round((faceFrames.length / framesAnalyzed) * 100)
      : 0
    const eyeContactPct = faceFrames.length
      ? Math.round(
          (faceFrames.filter((s) => s.eyeContact).length / faceFrames.length) *
            100,
        )
      : 0

    const yaws = faceFrames.map((s) => s.yaw)
    const pitches = faceFrames.map((s) => s.pitch)
    const rolls = faceFrames.map((s) => s.roll)
    const headSteadiness = clamp01(1 - (std(yaws) + std(pitches)) / 40)
    const fidgetScore = clamp01(
      (std(faceFrames.map((s) => s.ref[0])) +
        std(faceFrames.map((s) => s.ref[1]))) /
        0.08,
    )

    const mean = (a: number[]) =>
      a.length ? Math.round((a.reduce((s, v) => s + v, 0) / a.length) * 10) / 10 : 0

    const expressionBreakdown: Record<string, number> = {}
    faceFrames.forEach((s) => {
      expressionBreakdown[s.expression] =
        (expressionBreakdown[s.expression] ?? 0) + 1
    })
    Object.keys(expressionBreakdown).forEach((k) => {
      expressionBreakdown[k] =
        Math.round((expressionBreakdown[k] / faceFrames.length) * 100) / 100
    })

    return {
      framesAnalyzed,
      facePct,
      eyeContactPct,
      headSteadiness: Math.round(headSteadiness * 100) / 100,
      fidgetScore: Math.round(fidgetScore * 100) / 100,
      avgPose: { yaw: mean(yaws), pitch: mean(pitches), roll: mean(rolls) },
      expressionBreakdown,
      samples,
    }
  }, [])

  const reset = useCallback(() => {
    samplesRef.current = []
    faceCountRef.current = 0
    eyeCountRef.current = 0
    setLive(INITIAL_LIVE)
  }, [])

  useEffect(() => {
    if (!active || !stream || stream.getVideoTracks().length === 0) {
      return
    }

    reset()
    startTsRef.current = Date.now()

    const video = document.createElement('video')
    video.autoplay = true
    video.muted = true
    video.playsInline = true
    video.srcObject = stream
    void video.play().catch(() => {})
    videoRef.current = video

    const canvas = document.createElement('canvas')
    canvas.width = FRAME_W
    canvas.height = FRAME_H
    canvasRef.current = canvas
    const ctx = canvas.getContext('2d')

    const ws = new WebSocket(wsUrl())
    ws.binaryType = 'arraybuffer'
    wsRef.current = ws

    ws.onopen = () => setLive((l) => ({ ...l, connected: true }))
    ws.onclose = () => setLive((l) => ({ ...l, connected: false }))
    ws.onmessage = (ev) => {
      inFlightRef.current = false
      let m: {
        faceDetected: boolean
        eyeContact?: boolean
        headPose?: { yaw: number; pitch: number; roll: number }
        expression?: string
        ref?: [number, number]
      }
      try {
        m = JSON.parse(ev.data as string)
      } catch {
        return
      }
      const sample: DeliverySample = {
        t: Math.round((Date.now() - startTsRef.current) / 100) / 10,
        faceDetected: !!m.faceDetected,
        eyeContact: !!m.eyeContact,
        yaw: m.headPose?.yaw ?? 0,
        pitch: m.headPose?.pitch ?? 0,
        roll: m.headPose?.roll ?? 0,
        expression: m.expression ?? 'neutral',
        ref: m.ref ?? [0, 0],
      }
      samplesRef.current.push(sample)
      if (sample.faceDetected) {
        faceCountRef.current += 1
        if (sample.eyeContact) eyeCountRef.current += 1
      }
      setLive({
        connected: true,
        faceDetected: sample.faceDetected,
        eyeContact: sample.eyeContact,
        expression: sample.expression,
        eyeContactPct: faceCountRef.current
          ? Math.round((eyeCountRef.current / faceCountRef.current) * 100)
          : 0,
      })
    }

    intervalRef.current = setInterval(() => {
      if (
        !ctx ||
        ws.readyState !== WebSocket.OPEN ||
        inFlightRef.current ||
        video.readyState < 2 // HAVE_CURRENT_DATA
      ) {
        return
      }
      ctx.drawImage(video, 0, 0, FRAME_W, FRAME_H)
      canvas.toBlob(
        (blob) => {
          if (!blob || ws.readyState !== WebSocket.OPEN) return
          inFlightRef.current = true
          blob.arrayBuffer().then((buf) => ws.send(buf))
        },
        'image/jpeg',
        0.6,
      )
    }, SAMPLE_INTERVAL_MS)

    return () => teardown()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, stream])

  return { live, getMetrics }
}
