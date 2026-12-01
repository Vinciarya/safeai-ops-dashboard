import type { Comparison, UsageRow } from '../../../server/src/types.ts'
import { Change } from './Change'
import { dailyKpis, METRIC_KEYS, METRICS } from './metrics'
import { SubtleNumber } from './motion/SubtleNumber'
import { Sparkline } from './Sparkline'

export function KpiStrip({ kpis, rows }: { kpis: Comparison; rows: UsageRow[] }) {
  const days = dailyKpis(rows)
  return (
    <section
      aria-label="Key numbers"
      className="bg-border grid gap-px overflow-hidden rounded-card border sm:grid-cols-2 lg:grid-cols-4"
    >
      {METRIC_KEYS.map((key) => {
        const metric = METRICS[key]
        const now = kpis.current[key]
        const before = kpis.previous?.[key] ?? null
        return (
          <div key={key} className="bg-card flex flex-col gap-3 p-5">
            <p className="text-muted-foreground text-[13px] font-medium tracking-[0.4px]">{metric.label}</p>
            <div className="flex items-end justify-between gap-3">
              <p className="text-[28px] leading-tight font-semibold tracking-[-0.6px] tabular-nums">
                {now === null ? 'n/a' : <SubtleNumber value={now} text={metric.format(now)} />}
              </p>
              <Sparkline values={days.map((day) => day.kpis[key])} label={`${metric.label} per day`} />
            </div>
            <Change metric={key} now={now} before={before} />
          </div>
        )
      })}
    </section>
  )
}
