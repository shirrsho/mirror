interface Option<T extends string> {
  value: T
  label: string
  hint?: string
}

interface Props<T extends string> {
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
  columns?: number
}

export default function OptionGroup<T extends string>({
  options,
  value,
  onChange,
  columns = 2,
}: Props<T>) {
  return (
    <div
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={active}
            className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
              active
                ? 'border-accent bg-accent/10 text-white'
                : 'border-ink-600 bg-ink-800 text-slate-300 hover:border-ink-600 hover:bg-ink-700'
            }`}
          >
            <div className="text-sm font-medium">{opt.label}</div>
            {opt.hint && (
              <div className="mt-0.5 text-xs text-slate-400">{opt.hint}</div>
            )}
          </button>
        )
      })}
    </div>
  )
}
