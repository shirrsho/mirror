import { useCallback, useEffect, useRef, useState } from 'react'

export type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'denied'
  | 'unavailable'
  | 'error'

interface UseCameraResult {
  stream: MediaStream | null
  status: CameraStatus
  error: string | null
  start: () => Promise<void>
  stop: () => void
}

/**
 * Requests camera (and mic, for later STT) and exposes the stream + a status
 * that the UI can degrade against — e.g. when no webcam exists (preview/CI) or
 * the user denies permission.
 */
interface CameraOptions {
  videoDeviceId?: string
  audioDeviceId?: string
}

export function useCamera(
  auto = false,
  options: CameraOptions = {},
): UseCameraResult {
  const { videoDeviceId, audioDeviceId } = options
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [status, setStatus] = useState<CameraStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setStream(null)
    setStatus('idle')
  }, [])

  const start = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setStatus('unavailable')
      setError('This browser does not expose a camera API.')
      return
    }
    setStatus('requesting')
    setError(null)
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: {
          width: 640,
          height: 480,
          facingMode: 'user',
          ...(videoDeviceId ? { deviceId: { exact: videoDeviceId } } : {}),
        },
        audio: audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true,
      })
      streamRef.current = s
      setStream(s)
      setStatus('active')
    } catch (err) {
      const e = err as DOMException
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError') {
        setStatus('denied')
        setError('Camera/microphone permission was denied.')
      } else if (
        e.name === 'NotFoundError' ||
        e.name === 'OverconstrainedError' ||
        e.name === 'NotReadableError'
      ) {
        setStatus('unavailable')
        setError('No camera was found on this device.')
      } else {
        setStatus('error')
        setError(e.message || 'Could not start the camera.')
      }
    }
  }, [videoDeviceId, audioDeviceId])

  useEffect(() => {
    if (auto) void start()
    return () => stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { stream, status, error, start, stop }
}
