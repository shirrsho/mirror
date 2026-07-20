// Thin API client. All backend calls go through the Vite /api proxy in dev.

import type {
  Evaluation,
  SessionListItem,
  SessionResult,
  SpeechMetrics,
} from '../types'

export type StoredSession = SessionResult & {
  id: string
  userId: string
  createdAt: string
  summary: SessionListItem['summary']
}

export interface Insights {
  summary: string
  strengths: string[]
  improvements: string[]
  focus: string
  provider: string
  stats: {
    count: number
    contentAvg: number | null
    contentTrend: number | null
    eyeContactAvg: number | null
    fillerRateAvg: number | null
    avgWpm: number | null
  }
}

export interface HealthResponse {
  status: string
  service: string
  version: string
  time: string
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    throw new Error(`${res.status} ${res.statusText}: ${text}`)
  }
  return res.json() as Promise<T>
}

export interface NextQuestionRequest {
  interview_type: string
  pressure: string
  custom_role?: string
  history: { question: string; answer: string }[]
  elapsed_sec: number
  remaining_sec: number
}

export interface NextQuestionResponse {
  question: string
  is_followup: boolean
  interrupt: boolean
  done: boolean
  provider: string
}

export const api = {
  health: () => request<HealthResponse>('/health'),

  aiStatus: () => request<{ provider: string }>('/ai-status'),

  nextQuestion: (req: NextQuestionRequest) =>
    request<NextQuestionResponse>('/next-question', {
      method: 'POST',
      body: JSON.stringify(req),
    }),

  evaluate: (req: {
    interview_type: string
    pressure: string
    qa: { question: string; answer: string }[]
    speech: {
      avg_wpm: number
      total_words: number
      filler_count: number
      filler_rate: number
    }
  }) =>
    request<Evaluation>('/evaluate', {
      method: 'POST',
      body: JSON.stringify(req),
    }),

  async transcribe(blob: Blob, durationSec: number): Promise<SpeechMetrics> {
    const form = new FormData()
    form.append('file', blob, 'answer.webm')
    form.append('duration_sec', String(durationSec))
    // No explicit Content-Type: the browser sets the multipart boundary.
    const res = await fetch('/api/transcribe', { method: 'POST', body: form })
    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText)
      throw new Error(`${res.status}: ${text}`)
    }
    return res.json() as Promise<SpeechMetrics>
  },

  saveSession: (userId: string, session: SessionResult) =>
    request<{ id: string }>('/sessions', {
      method: 'POST',
      body: JSON.stringify({ userId, session }),
    }),

  listSessions: (
    userId: string,
    filters?: { type?: string; pressure?: string },
  ) => {
    const params = new URLSearchParams({ userId })
    if (filters?.type) params.set('type', filters.type)
    if (filters?.pressure) params.set('pressure', filters.pressure)
    return request<SessionListItem[]>(`/sessions?${params.toString()}`)
  },

  getSession: (id: string) => request<StoredSession>(`/sessions/${id}`),

  insights: (userId: string) =>
    request<Insights>(`/insights?userId=${encodeURIComponent(userId)}`),

  deleteSession: (id: string) =>
    request<{ deleted: boolean }>(`/sessions/${id}`, { method: 'DELETE' }),

  exportSessions: (userId: string) =>
    request<StoredSession[]>(
      `/sessions/export?userId=${encodeURIComponent(userId)}`,
    ),

  deleteAllSessions: (userId: string) =>
    request<{ deleted: number }>(
      `/sessions?userId=${encodeURIComponent(userId)}`,
      { method: 'DELETE' },
    ),

  systemStatus: () =>
    request<{
      aiProvider: string
      groqModel: string | null
      whisperModel: string
      hasGroqKey: boolean
      version: string
    }>('/system-status'),

  setConfig: (groqApiKey: string) =>
    request<{ aiProvider: string; hasGroqKey: boolean }>('/config', {
      method: 'POST',
      body: JSON.stringify({ groqApiKey }),
    }),
}
