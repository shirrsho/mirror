import { useEffect, useState } from 'react'
import OptionGroup from '../components/OptionGroup'
import { useAuth } from '../context/AuthContext'
import { useSettings } from '../context/SettingsContext'
import { api } from '../lib/api'
import {
  INTERVIEW_TYPE_LABELS,
  PRESSURE_LABELS,
  type InterviewType,
  type PressureLevel,
  type SessionLength,
} from '../types'

const TYPE_OPTIONS = (Object.keys(INTERVIEW_TYPE_LABELS) as InterviewType[]).map(
  (value) => ({ value, label: INTERVIEW_TYPE_LABELS[value] }),
)
const PRESSURE_OPTIONS = (Object.keys(PRESSURE_LABELS) as PressureLevel[]).map(
  (value) => ({ value, label: PRESSURE_LABELS[value] }),
)
const LENGTH_OPTIONS = [
  { value: '180', label: '3 min' },
  { value: '300', label: '5 min' },
  { value: '600', label: '10 min' },
]

interface DeviceInfo {
  deviceId: string
  label: string
}

export default function SettingsScreen() {
  const { user } = useAuth()
  const { settings, update } = useSettings()
  const [status, setStatus] = useState<{
    aiProvider: string
    groqModel: string | null
    whisperModel: string
    hasGroqKey: boolean
    version: string
  } | null>(null)
  const [cams, setCams] = useState<DeviceInfo[]>([])
  const [mics, setMics] = useState<DeviceInfo[]>([])
  const [devMsg, setDevMsg] = useState('')
  const [dataMsg, setDataMsg] = useState('')
  const [groqKey, setGroqKey] = useState('')
  const [keyMsg, setKeyMsg] = useState('')

  useEffect(() => {
    api.systemStatus().then(setStatus).catch(() => {})
  }, [])

  async function saveGroqKey() {
    setKeyMsg('Saving…')
    try {
      const res = await api.setConfig(groqKey.trim())
      setGroqKey('')
      setKeyMsg(
        res.aiProvider === 'groq'
          ? 'Saved — AI is now using Groq.'
          : 'Saved, but the key looks empty/invalid (still on mock).',
      )
      const s = await api.systemStatus()
      setStatus(s)
    } catch {
      setKeyMsg('Could not save the key.')
    }
  }

  async function detectDevices() {
    setDevMsg('Requesting permission…')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      })
      const devices = await navigator.mediaDevices.enumerateDevices()
      stream.getTracks().forEach((t) => t.stop())
      setCams(
        devices
          .filter((d) => d.kind === 'videoinput')
          .map((d) => ({ deviceId: d.deviceId, label: d.label || 'Camera' })),
      )
      setMics(
        devices
          .filter((d) => d.kind === 'audioinput')
          .map((d) => ({ deviceId: d.deviceId, label: d.label || 'Microphone' })),
      )
      setDevMsg('')
    } catch {
      setDevMsg('Could not access devices — grant camera/mic permission.')
    }
  }

  async function exportData() {
    if (!user) return
    setDataMsg('Preparing export…')
    try {
      const sessions = await api.exportSessions(user.id)
      const blob = new Blob([JSON.stringify(sessions, null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `mirror-history-${user.name}.json`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setDataMsg(`Exported ${sessions.length} session(s).`)
    } catch {
      setDataMsg('Export failed.')
    }
  }

  async function deleteAll() {
    if (!user) return
    if (
      !confirm(
        'Delete ALL your saved interviews? This cannot be undone. Export first if you want a copy.',
      )
    )
      return
    setDataMsg('Deleting…')
    try {
      const { deleted } = await api.deleteAllSessions(user.id)
      setDataMsg(`Deleted ${deleted} session(s).`)
    } catch {
      setDataMsg('Delete failed.')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-slate-400">
          Defaults, devices, and your data. Everything is stored on this device
          except your saved sessions (in your local database).
        </p>
      </div>

      {/* Defaults */}
      <div className="card space-y-4">
        <h2 className="text-sm font-medium text-slate-300">Interview defaults</h2>
        <div>
          <span className="label">Default type</span>
          <OptionGroup
            options={TYPE_OPTIONS}
            value={settings.defaultType}
            onChange={(v) => update({ defaultType: v })}
          />
        </div>
        <div>
          <span className="label">Default pressure</span>
          <OptionGroup
            options={PRESSURE_OPTIONS}
            value={settings.defaultPressure}
            onChange={(v) => update({ defaultPressure: v })}
          />
        </div>
        <div>
          <span className="label">Default length</span>
          <OptionGroup
            options={LENGTH_OPTIONS}
            value={String(settings.defaultLength)}
            onChange={(v) => update({ defaultLength: Number(v) as SessionLength })}
            columns={3}
          />
        </div>
      </div>

      {/* Interview behavior */}
      <div className="card space-y-3">
        <h2 className="text-sm font-medium text-slate-300">During the interview</h2>
        <Toggle
          label="Read questions aloud"
          hint="Uses your browser's built-in speech to speak each question."
          checked={settings.readAloud}
          onChange={(v) => update({ readAloud: v })}
          testid="toggle-read-aloud"
        />
      </div>

      {/* Devices */}
      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-slate-300">Camera &amp; microphone</h2>
          <button className="btn-ghost text-xs" onClick={detectDevices}>
            Detect devices
          </button>
        </div>
        {devMsg && <p className="text-xs text-slate-500">{devMsg}</p>}
        {cams.length > 0 && (
          <div>
            <span className="label">Camera</span>
            <select
              className="field"
              value={settings.cameraDeviceId}
              onChange={(e) => update({ cameraDeviceId: e.target.value })}
            >
              <option value="">Default camera</option>
              {cams.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        )}
        {mics.length > 0 && (
          <div>
            <span className="label">Microphone</span>
            <select
              className="field"
              value={settings.micDeviceId}
              onChange={(e) => update({ micDeviceId: e.target.value })}
            >
              <option value="">Default microphone</option>
              {mics.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        )}
        {cams.length === 0 && mics.length === 0 && !devMsg && (
          <p className="text-xs text-slate-500">
            Click "Detect devices" to choose a specific camera or microphone.
          </p>
        )}
      </div>

      {/* Engines (read-only) */}
      <div className="card space-y-2">
        <h2 className="text-sm font-medium text-slate-300">AI &amp; speech engines</h2>
        <InfoRow
          label="Question &amp; grading AI"
          value={
            status
              ? status.aiProvider === 'groq'
                ? `Groq (${status.groqModel})`
                : 'Mock (no Groq key)'
              : '…'
          }
        />
        <InfoRow
          label="Speech-to-text"
          value={status ? `Whisper (${status.whisperModel})` : '…'}
        />
        <InfoRow label="Body language" value="MediaPipe FaceLandmarker" />

        {/* Groq key entry — needed by the desktop app, which ships no secret. */}
        <div className="border-t border-ink-700 pt-3">
          <label className="label" htmlFor="groq-key">
            Groq API key {status?.hasGroqKey && '(a key is set)'}
          </label>
          <div className="flex gap-2">
            <input
              id="groq-key"
              type="password"
              className="field"
              placeholder={status?.hasGroqKey ? '•••• set — enter a new key to replace' : 'gsk_…'}
              value={groqKey}
              onChange={(e) => setGroqKey(e.target.value)}
              data-testid="groq-key-input"
            />
            <button
              className="btn-primary shrink-0"
              onClick={saveGroqKey}
              disabled={!groqKey.trim()}
              data-testid="save-groq-key"
            >
              Save key
            </button>
          </div>
          {keyMsg && (
            <p className="mt-1 text-xs text-slate-400" data-testid="key-msg">
              {keyMsg}
            </p>
          )}
          <p className="mt-1 text-xs text-slate-500">
            Free key from console.groq.com/keys. Stored locally; enables adaptive
            questions and AI grading. Without it, questions fall back to a basic
            built-in set.
          </p>
        </div>
      </div>

      {/* Data */}
      <div className="card space-y-3">
        <h2 className="text-sm font-medium text-slate-300">Your data</h2>
        <p className="text-xs text-slate-500">
          Only transcripts, scores, and metrics are stored — never your video or
          audio.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={exportData} data-testid="export-data">
            Export history (JSON)
          </button>
          <button
            className="btn-ghost text-danger"
            onClick={deleteAll}
            data-testid="delete-all"
          >
            Delete all history
          </button>
        </div>
        {dataMsg && (
          <p className="text-xs text-slate-400" data-testid="data-msg">
            {dataMsg}
          </p>
        )}
      </div>

      {/* Accuracy */}
      <div className="card space-y-1.5">
        <h2 className="text-sm font-medium text-slate-300">About accuracy</h2>
        <p className="text-xs leading-relaxed text-slate-500">
          Objective metrics — eye-contact %, head pose, movement, pace, filler
          rate — are geometry and counts, and are reliable. Content feedback from
          the AI is specific and useful, but subjective "confidence" is only
          approximate; treat the emotion read as a soft signal. Speech-to-text
          isn't perfect with accents or noise. Use this as a consistent training
          instrument over weeks — not a verdict on any single session.
        </p>
      </div>
    </div>
  )
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
  testid,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (v: boolean) => void
  testid?: string
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span>
        <span className="text-sm text-slate-200">{label}</span>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        data-testid={testid}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-accent' : 'bg-ink-600'
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </label>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-slate-400">{label}</span>
      <span className="text-slate-200">{value}</span>
    </div>
  )
}
