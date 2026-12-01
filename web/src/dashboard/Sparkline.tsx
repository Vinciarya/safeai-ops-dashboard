import { cn } from '@/lib/utils'

type SparklineProps = {
  values: (number | null)[]
  label: string
  emphasis?: boolean
  className?: string
}

const WIDTH = 96
const HEIGHT = 28
const PAD = 3

export function Sparkline({ values, label, emphasis = false, className }: SparklineProps) {
  const known = values.filter((value): value is number => value !== null)
  if (known.length < 2) return <span className={cn('text-muted-foreground text-xs', className)}>Not enough data</span>
  const min = Math.min(...known)
  const max = Math.max(...known)
  const span = max - min || 1
  const x = (i: number) => PAD + (i / (values.length - 1)) * (WIDTH - PAD * 2)
  const y = (value: number) => HEIGHT - PAD - ((value - min) / span) * (HEIGHT - PAD * 2)
  const points = values.flatMap((value, i) => (value === null ? [] : [`${x(i).toFixed(1)},${y(value).toFixed(1)}`]))
  const last = values.findLastIndex((value) => value !== null)
  const lastValue = values[last]
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className={cn('h-7 w-24 overflow-visible', className)}
      role="img"
      aria-label={label}
    >
      <polyline
        points={points.join(' ')}
        fill="none"
        stroke={emphasis ? 'var(--series-emphasis)' : 'var(--series-context-strong)'}
        strokeWidth={emphasis ? 2 : 1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {lastValue !== null && lastValue !== undefined && (
        <circle cx={x(last)} cy={y(lastValue)} r={2.5} fill={emphasis ? 'var(--series-emphasis)' : 'var(--series-context-strong)'} />
      )}
    </svg>
  )
}
