export interface DailyPoint {
  label: string // e.g. "Jul 8"
  value: number // 0..100 overall score for the day
  sessions: number
}

interface Props {
  points: DailyPoint[] // chronological (oldest -> newest)
}

// viewBox — uniform scaling keeps axis text crisp.
const W = 560
const H = 220
const PAD = { top: 18, right: 16, bottom: 30, left: 30 }
const PLOT_W = W - PAD.left - PAD.right
const PLOT_H = H - PAD.top - PAD.bottom
const Y_TICKS = [0, 25, 50, 75, 100]

export default function DailyPerformanceChart({ points }: Props) {
  const n = points.length
  const x = (i: number) =>
    PAD.left + (n <= 1 ? PLOT_W / 2 : (i / (n - 1)) * PLOT_W)
  const y = (v: number) =>
    PAD.top + (1 - Math.max(0, Math.min(100, v)) / 100) * PLOT_H

  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')
  // Fill under the line for a subtle area.
  const area =
    n > 0
      ? `${x(0)},${PAD.top + PLOT_H} ${line} ${x(n - 1)},${PAD.top + PLOT_H}`
      : ''

  const first = points[0]?.value
  const last = points[n - 1]?.value
  const delta =
    first != null && last != null ? Math.round((last - first) * 10) / 10 : null

  // Thin out x labels if there are many days.
  const labelStep = Math.max(1, Math.ceil(n / 7))

  return (
    <div className="card">
      <div className="mb-1 flex items-baseline justify-between">
        <div>
          <h2 className="text-sm font-medium text-slate-300">
            Daily performance
          </h2>
          <p className="text-xs text-slate-500">
            Overall score per day (content + delivery), 0–100
          </p>
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold text-slate-100">
            {last != null ? Math.round(last) : '—'}
            <span className="text-sm text-slate-500">/100</span>
          </div>
          {delta != null && delta !== 0 && (
            <div
              className={`text-xs ${delta > 0 ? 'text-good' : 'text-danger'}`}
            >
              {delta > 0 ? '▲' : '▼'} {Math.abs(delta)} since first day
            </div>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Daily performance line chart"
        data-testid="daily-performance-chart"
      >
        <defs>
          <linearGradient id="dp-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f8cff" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#4f8cff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Y grid + labels */}
        {Y_TICKS.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(t)}
              y2={y(t)}
              stroke="#1e2836"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 6}
              y={y(t) + 3}
              textAnchor="end"
              fontSize="9"
              fill="#64748b"
            >
              {t}
            </text>
          </g>
        ))}

        {/* Area + line */}
        {n > 1 && <polygon points={area} fill="url(#dp-fill)" />}
        <polyline
          points={line}
          fill="none"
          stroke="#4f8cff"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Dots + value labels + x labels */}
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.value)} r={3.5} fill="#8fb4ff" />
            <text
              x={x(i)}
              y={y(p.value) - 8}
              textAnchor="middle"
              fontSize="9"
              fill="#cbd5e1"
            >
              {Math.round(p.value)}
            </text>
            {i % labelStep === 0 && (
              <text
                x={x(i)}
                y={H - 10}
                textAnchor="middle"
                fontSize="9"
                fill="#64748b"
              >
                {p.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}
