export type InterviewType =
  | 'general'
  | 'software'
  | 'cse_lecturer'
  | 'hr'
  | 'custom'

export type PressureLevel = 'supportive' | 'neutral' | 'cold' | 'brutal'

// Session length in seconds.
export type SessionLength = 180 | 300 | 600

export interface InterviewConfig {
  type: InterviewType
  pressure: PressureLevel
  length: SessionLength
  customRole?: string // for type === 'custom'
}

export type TranscriptionStatus = 'idle' | 'pending' | 'done' | 'error'

export interface AskedQuestion {
  order: number
  text: string
  isFollowup: boolean
  askedAt: string // ISO
  durationSec?: number
  // Speech metrics (M2), filled in after transcription:
  transcript?: string
  wordCount?: number
  wpm?: number
  fillerCount?: number
  fillerRate?: number
  transcriptionStatus?: TranscriptionStatus
}

export interface SpeechMetrics {
  transcript: string
  word_count: number
  filler_count: number
  filler_rate: number
  wpm: number
  duration_sec: number
}

export interface Recording {
  order: number
  blob: Blob
  durationSec: number
}

export interface DeliverySample {
  t: number // seconds since interview start
  faceDetected: boolean
  eyeContact: boolean
  yaw: number
  pitch: number
  roll: number
  expression: string
  ref: [number, number]
}

export interface DeliveryMetrics {
  framesAnalyzed: number
  facePct: number // % of frames with a face detected
  eyeContactPct: number // % of face frames with eye contact
  headSteadiness: number // 0..1 (1 = rock steady)
  fidgetScore: number // 0..1 (1 = lots of restless movement)
  avgPose: { yaw: number; pitch: number; roll: number }
  expressionBreakdown: Record<string, number> // label -> fraction
  samples: DeliverySample[]
}

export interface ContentItem {
  score: number // 1..10
  fix: string
}

export interface Evaluation {
  overallSummary: string
  content: {
    relevance: ContentItem
    structure: ContentItem
    clarity: ContentItem
    filler: ContentItem
    specificity: ContentItem
  }
  bestMoment: string
  weakestMoment: string
  top3: string[]
  provider: string
}

export const CONTENT_LABELS: Record<keyof Evaluation['content'], string> = {
  relevance: 'Relevance',
  structure: 'Structure',
  clarity: 'Clarity & conciseness',
  filler: 'Filler words',
  specificity: 'Specificity',
}

export interface SessionResult {
  config: InterviewConfig
  startedAt: string
  endedAt: string
  durationSec: number
  questions: AskedQuestion[]
  stoppedEarly: boolean
  delivery?: DeliveryMetrics
  evaluation?: Evaluation
}

export interface SessionSummary {
  contentScore: number | null
  eyeContactPct: number | null
  fillerRate: number | null
  avgWpm: number | null
  questionCount: number
}

export interface SessionListItem {
  id: string
  startedAt: string
  endedAt: string
  durationSec: number
  stoppedEarly: boolean
  config: InterviewConfig
  summary: SessionSummary
}

export const INTERVIEW_TYPE_LABELS: Record<InterviewType, string> = {
  general: 'General / behavioral',
  software: 'Software engineering',
  cse_lecturer: 'CSE Lecturer (University)',
  hr: 'HR / screening',
  custom: 'Custom (from a role)',
}

export const PRESSURE_LABELS: Record<PressureLevel, string> = {
  supportive: 'Supportive',
  neutral: 'Neutral',
  cold: 'Cold',
  brutal: 'Brutal',
}

export const PRESSURE_DESCRIPTIONS: Record<PressureLevel, string> = {
  supportive: 'Warm and encouraging. Start here.',
  neutral: 'Professional and even. A normal interview.',
  cold: 'Terse, skeptical, unreadable. Probing follow-ups.',
  brutal: 'Cold, interrupts rambling, uncomfortable silences.',
}
