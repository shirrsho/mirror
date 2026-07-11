interface Props {
  connected: boolean
  faceDetected: boolean
  eyeContact: boolean
  expression: string
  eyeContactPct: number
}

const EXPRESSION_EMOJI: Record<string, string> = {
  engaged: '🙂',
  neutral: '😐',
  tense: '😬',
}

export default function DeliveryLive({
  connected,
  faceDetected,
  eyeContact,
  expression,
  eyeContactPct,
}: Props) {
  return (
    <div className="card space-y-2 p-3" data-testid="delivery-live">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-300">Delivery</span>
        <span className="flex items-center gap-1 text-slate-500">
          <span
            className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-good' : 'bg-slate-600'}`}
          />
          {connected ? 'live' : 'connecting…'}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Metric
          label="Eye contact"
          value={faceDetected ? `${eyeContactPct}%` : '—'}
          tone={eyeContact ? 'good' : 'default'}
          testid="live-eye-contact"
        />
        <Metric
          label="Face"
          value={faceDetected ? 'yes' : 'no'}
          tone={faceDetected ? 'good' : 'warn'}
        />
        <Metric
          label="Look"
          value={EXPRESSION_EMOJI[expression] ?? '😐'}
          testid="live-expression"
        />
      </div>
    </div>
  )
}

function Metric({
  label,
  value,
  tone = 'default',
  testid,
}: {
  label: string
  value: string
  tone?: 'default' | 'good' | 'warn'
  testid?: string
}) {
  const color =
    tone === 'good'
      ? 'text-good'
      : tone === 'warn'
        ? 'text-warn'
        : 'text-slate-200'
  return (
    <div className="rounded-lg bg-ink-800 py-1.5" data-testid={testid}>
      <div className={`text-sm font-semibold ${color}`}>{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-slate-500">
        {label}
      </div>
    </div>
  )
}
