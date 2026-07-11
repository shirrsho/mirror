import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import OptionGroup from '../components/OptionGroup'
import { useInterview } from '../context/InterviewContext'
import { useSettings } from '../context/SettingsContext'
import {
  INTERVIEW_TYPE_LABELS,
  PRESSURE_DESCRIPTIONS,
  PRESSURE_LABELS,
  type InterviewType,
  type PressureLevel,
  type SessionLength,
} from '../types'

const TYPE_OPTIONS = (Object.keys(INTERVIEW_TYPE_LABELS) as InterviewType[]).map(
  (value) => ({ value, label: INTERVIEW_TYPE_LABELS[value] }),
)

const PRESSURE_OPTIONS = (Object.keys(PRESSURE_LABELS) as PressureLevel[]).map(
  (value) => ({
    value,
    label: PRESSURE_LABELS[value],
    hint: PRESSURE_DESCRIPTIONS[value],
  }),
)

const LENGTH_OPTIONS: { value: string; label: string; hint: string }[] = [
  { value: '180', label: '3 min', hint: 'Quick warm-up' },
  { value: '300', label: '5 min', hint: 'Default' },
  { value: '600', label: '10 min', hint: 'Full session' },
]

export default function StartScreen() {
  const navigate = useNavigate()
  const { startInterview } = useInterview()
  const { settings } = useSettings()

  const [type, setType] = useState<InterviewType>(settings.defaultType)
  const [pressure, setPressure] = useState<PressureLevel>(
    settings.defaultPressure,
  )
  const [length, setLength] = useState<SessionLength>(settings.defaultLength)
  const [customRole, setCustomRole] = useState('')

  const canStart = type !== 'custom' || customRole.trim().length > 0

  function handleStart() {
    startInterview({ type, pressure, length, customRole: customRole.trim() })
    navigate('/interview')
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Start a mock interview
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Pick the flavor and how hard it should push. You can crank the pressure
          up as you get comfortable.
        </p>
      </div>

      <div className="card space-y-4">
        <div>
          <span className="label">Interview type</span>
          <OptionGroup options={TYPE_OPTIONS} value={type} onChange={setType} />
        </div>

        {type === 'custom' && (
          <div>
            <label className="label" htmlFor="role">
              Paste a role or job description
            </label>
            <textarea
              id="role"
              className="field min-h-[80px] resize-y"
              placeholder="e.g. Senior Product Designer at a fintech startup…"
              value={customRole}
              onChange={(e) => setCustomRole(e.target.value)}
            />
          </div>
        )}
      </div>

      <div className="card space-y-2">
        <span className="label">Pressure level</span>
        <OptionGroup
          options={PRESSURE_OPTIONS}
          value={pressure}
          onChange={setPressure}
        />
      </div>

      <div className="card space-y-2">
        <span className="label">Length</span>
        <OptionGroup
          options={LENGTH_OPTIONS}
          value={String(length)}
          onChange={(v) => setLength(Number(v) as SessionLength)}
          columns={3}
        />
      </div>

      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">
          You'll be asked for camera + microphone on the next screen.
        </p>
        <button
          className="btn-primary"
          onClick={handleStart}
          disabled={!canStart}
        >
          Start interview →
        </button>
      </div>
    </div>
  )
}
