interface Props {
  label: string
  values: (number | null)[] // chronological (oldest -> newest)
  domain: [number, number]
  unit?: string
  goodHigh?: boolean // is a higher value better? (colors the latest point)
}

const W = 260
const H = 64
const PAD = 6

export default function TrendChart({
  label,
  values,
  domain,
  unit = '',
  goodHigh = true,
}: Props) {
  const [min, max] = domain
  const span = max - min || 1
  const n = values.length

  const x = (i: number) =>
    n <= 1 ? W / 2 : PAD + (i / (n - 1)) * (W - 2 * PAD)
  const y = (v: number) =>
    H - PAD - ((Math.max(min, Math.min(max, v)) - min) / span) * (H - 2 * PAD)

  const pts = values
    .map((v, i) => (v == null ? null : `${x(i)},${y(v)}`))
    .filter(Boolean) as string[]

  const latest = [...values].reverse().find((v) => v != null) ?? null
  const first = values.find((v) => v != null) ?? null
  const delta =
    latest != null && first != null ? Math.round((latest - first) * 10) / 10 : null
  const trendColor =
    delta == null
      ? 'text-slate-400'
      : (goodHigh ? delta >= 0 : delta <= 0)
        ? 'text-good'
        : 'text-danger'

  return (
    <div className="card p-3">
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-xs font-medium text-slate-300">{label}</span>
        <span className="text-sm font-semibold text-slate-100">
          {latest != null ? `${latest}${unit}` : '—'}
          {delta != null && delta !== 0 && (
            <span className={`ml-1.5 text-xs ${trendColor}`}>
              {delta > 0 ? '▲' : '▼'}
              {Math.abs(delta)}
              {unit}
            </span>
          )}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        preserveAspectRatio="none"
        data-testid={`trend-${label}`}
      >
        <polyline
          points={pts.join(' ')}
          fill="none"
          stroke="#4f8cff"
          strokeWidth={1.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {values.map((v, i) =>
          v == null ? null : (
            <circle key={i} cx={x(i)} cy={y(v)} r={2} fill="#8fb4ff" />
          ),
        )}
      </svg>
    </div>
  )
}
