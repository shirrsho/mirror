import { useCallback, useRef } from 'react'

function pickMime(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ]
  for (const m of candidates) {
    if (
      typeof MediaRecorder !== 'undefined' &&
      MediaRecorder.isTypeSupported(m)
    ) {
      return m
    }
  }
  return ''
}

/**
 * Records the audio track of a media stream, one segment per question.
 * `start()` begins a fresh segment; `stop()` resolves with the recorded Blob
 * (or null if nothing was captured / no audio available).
 */
export function useRecorder(stream: MediaStream | null) {
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const mimeRef = useRef<string>('audio/webm')

  const supported =
    typeof MediaRecorder !== 'undefined' &&
    !!stream &&
    stream.getAudioTracks().length > 0

  const start = useCallback((): boolean => {
    if (!stream) return false
    const audioTracks = stream.getAudioTracks()
    if (audioTracks.length === 0) return false
    try {
      const mime = pickMime()
      mimeRef.current = mime || 'audio/webm'
      const audioStream = new MediaStream(audioTracks)
      const rec = mime
        ? new MediaRecorder(audioStream, { mimeType: mime })
        : new MediaRecorder(audioStream)
      chunksRef.current = []
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      rec.start()
      recorderRef.current = rec
      return true
    } catch {
      return false
    }
  }, [stream])

  const stop = useCallback((): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const rec = recorderRef.current
      if (!rec || rec.state === 'inactive') {
        resolve(null)
        return
      }
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeRef.current })
        recorderRef.current = null
        resolve(blob.size > 0 ? blob : null)
      }
      rec.stop()
    })
  }, [])

  return { start, stop, supported }
}
