import { useEffect, useRef } from 'react'
import type { CameraStatus } from '../hooks/useCamera'

interface Props {
  stream: MediaStream | null
  status: CameraStatus
  recording?: boolean
  className?: string
}

const STATUS_MESSAGE: Partial<Record<CameraStatus, string>> = {
  idle: 'Camera off',
  requesting: 'Requesting camera…',
  denied: 'Camera permission denied',
  unavailable: 'No camera available',
  error: 'Camera error',
}

export default function CameraPreview({
  stream,
  status,
  recording = false,
  className = '',
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const el = videoRef.current
    if (el && stream && el.srcObject !== stream) {
      el.srcObject = stream
    }
  }, [stream])

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-ink-700 bg-ink-950 ${className}`}
      data-testid="camera-preview"
      data-camera-status={status}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`h-full w-full object-cover ${status === 'active' ? '' : 'hidden'}`}
      />
      {status !== 'active' && (
        <div className="grid h-full min-h-[8rem] place-items-center px-4 text-center">
          <div className="space-y-1">
            <div className="text-2xl">📷</div>
            <p className="text-xs text-slate-400">
              {STATUS_MESSAGE[status] ?? 'Camera off'}
            </p>
          </div>
        </div>
      )}
      {recording && status === 'active' && (
        <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-black/60 px-2 py-1 text-[10px] font-medium text-white">
          <span className="h-2 w-2 animate-pulse rounded-full bg-danger" />
          REC
        </div>
      )}
    </div>
  )
}
