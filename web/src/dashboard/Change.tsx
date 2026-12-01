import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { compare, type Direction, type MetricKey, type Verdict } from './metrics'

const TONE: Record<Verdict, string> = {
  worse: 'text-destructive',
  better: 'text-success',
  flat: 'text-muted-foreground',
  none: 'text-muted-foreground',
}

const ICON: Record<Direction, LucideIcon> = { up: ArrowUpRight, down: ArrowDownRight, none: Minus }

const WORD: Record<Verdict, string> = { worse: 'worse', better: 'better', flat: '', none: '' }

export function Change({
  metric,
  now,
  before,
  className,
}: {
  metric: MetricKey
  now: number | null
  before: number | null
  className?: string
}) {
  const { verdict, direction, text } = compare({ key: metric, now, before })
  const Icon = ICON[direction]
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-medium tabular-nums', TONE[verdict], className)}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {text}
      {WORD[verdict] && <span className="sr-only">, {WORD[verdict]}</span>}
    </span>
  )
}
