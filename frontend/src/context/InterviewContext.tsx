import {
  createContext,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type {
  AskedQuestion,
  Evaluation,
  InterviewConfig,
  Recording,
  SessionResult,
} from '../types'

interface InterviewValue {
  config: InterviewConfig | null
  result: SessionResult | null
  startInterview: (config: InterviewConfig) => void
  finishInterview: (result: SessionResult, recordings: Recording[]) => void
  getRecordings: () => Recording[]
  updateQuestion: (order: number, patch: Partial<AskedQuestion>) => void
  setEvaluation: (evaluation: Evaluation) => void
  reset: () => void
}

const InterviewContext = createContext<InterviewValue | null>(null)

export function InterviewProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<InterviewConfig | null>(null)
  const [result, setResult] = useState<SessionResult | null>(null)
  // Audio blobs are large and non-serializable — keep them out of state.
  const recordingsRef = useRef<Recording[]>([])

  const value = useMemo<InterviewValue>(
    () => ({
      config,
      result,
      startInterview: (c) => {
        setResult(null)
        recordingsRef.current = []
        setConfig(c)
      },
      finishInterview: (r, recordings) => {
        recordingsRef.current = recordings
        setResult(r)
      },
      getRecordings: () => recordingsRef.current,
      updateQuestion: (order, patch) =>
        setResult((prev) =>
          prev
            ? {
                ...prev,
                questions: prev.questions.map((q) =>
                  q.order === order ? { ...q, ...patch } : q,
                ),
              }
            : prev,
        ),
      setEvaluation: (evaluation) =>
        setResult((prev) => (prev ? { ...prev, evaluation } : prev)),
      reset: () => {
        setConfig(null)
        setResult(null)
        recordingsRef.current = []
      },
    }),
    [config, result],
  )

  return (
    <InterviewContext.Provider value={value}>
      {children}
    </InterviewContext.Provider>
  )
}

export function useInterview(): InterviewValue {
  const ctx = useContext(InterviewContext)
  if (!ctx) throw new Error('useInterview must be used within InterviewProvider')
  return ctx
}
