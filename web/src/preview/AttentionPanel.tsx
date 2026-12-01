import { AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react'
import type { Alert, UsageRow } from '../../../server/src/types.ts'
import { Button } from '@/components/ui/button'
import { formatMs, formatPercent, rowValue } from './metrics'
import { Sparkline } from './Sparkline'

function ratio(now: number | null, before: number | null): string {
  if (now === null || before === null || before === 0) return ''
  return `${(now / before).toFixed(1)}×`
}

function Movement({ label, before, now, factor }: { label: string; before: string; now: string; factor: string }) {
  return (
    <div className="min-w-0">
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2 tabular-nums">
        <span className="text-muted-foreground text-sm line-through decoration-1">{before}</span>
        <span className="text-xl font-semibold">{now}</span>
        {factor && <span className="text-destructive text-sm font-medium">{factor}</span>}
      </p>
    </div>
  )
}

export function AttentionPanel({
  alerts,
  rows,
  focused,
  onFocus,
}: {
  alerts: Alert[]
  rows: UsageRow[]
  focused: string | undefined
  onFocus: (service: string) => void
}) {
  if (alerts.length === 0) {
    return (
      <section className="bg-card flex items-center gap-3 rounded-xl border px-5 py-4">
        <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" aria-hidden />
        <p className="text-base">All 8 services are within their normal range for the last 7 days.</p>
      </section>
    )
  }
  return (
    <section aria-labelledby="attention-heading" className="space-y-3">
      <h2 id="attention-heading" className="text-muted-foreground text-sm font-medium">
        Needs attention
      </h2>
      {alerts.map((alert) => {
        const trend = rows.filter((row) => row.service === alert.service).map((row) => rowValue('errorRate', row))
        return (
          <article
            key={alert.service}
            className="bg-card border-destructive/30 grid gap-5 rounded-xl border border-l-4 border-l-destructive p-5 md:grid-cols-[1fr_auto]"
          >
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="text-destructive mt-0.5 size-5 shrink-0" aria-hidden />
                <div>
                  <h3 className="text-lg font-semibold">
                    {alert.service} is degrading
                    <span className="text-muted-foreground ml-2 text-sm font-normal">{alert.region}</span>
                  </h3>
                  <p className="text-muted-foreground text-base">Last 7 days compared with the 7 days before.</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-6 sm:max-w-md">
                <Movement
                  label="Error rate"
                  before={formatPercent(alert.previous.errorRate)}
                  now={formatPercent(alert.current.errorRate)}
                  factor={ratio(alert.current.errorRate, alert.previous.errorRate)}
                />
                <Movement
                  label="Avg daily p95"
                  before={alert.previous.p95Ms === null ? 'n/a' : formatMs(alert.previous.p95Ms)}
                  now={alert.current.p95Ms === null ? 'n/a' : formatMs(alert.current.p95Ms)}
                  factor={ratio(alert.current.p95Ms, alert.previous.p95Ms)}
                />
              </div>
            </div>
            <div className="flex flex-col justify-between gap-4 md:items-end">
              {trend.length > 1 && (
                <div className="md:text-right">
                  <p className="text-muted-foreground mb-1 text-xs">Error rate in the selected period</p>
                  <Sparkline values={trend} label={`${alert.service} error rate trend`} emphasis className="h-10 w-40" />
                </div>
              )}
              {focused !== alert.service && (
                <Button variant="outline" className="motion-nudge motion-press h-11 md:h-9" onClick={() => onFocus(alert.service)}>
                  Show only {alert.service}
                  <ArrowRight aria-hidden />
                </Button>
              )}
            </div>
          </article>
        )
      })}
    </section>
  )
}
