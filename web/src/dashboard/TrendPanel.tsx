import { useState } from 'react'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import type { UsageRow } from '../../../server/src/types.ts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { METRIC_KEYS, METRICS, rowValue, shortDate, type MetricKey } from './metrics'
import { SlidingTabs } from './motion/SlidingTabs'

const METRIC_TABS = METRIC_KEYS.map((key) => ({ value: key, label: METRICS[key].label.replace('Avg daily ', '') }))

const CHART_MOTION: { duration: number; easing: 'ease-out' } = { duration: 250, easing: 'ease-out' }

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function TrendPanel({ rows, degrading }: { rows: UsageRow[]; degrading: Set<string> }) {
  const [metric, setMetric] = useState<MetricKey>('errorRate')
  const services = [...new Set(rows.map((row) => row.service))]
  const single = services.length === 1
  const emphasized = (service: string) => single || degrading.has(service)
  const drawOrder = [...services.filter((s) => !emphasized(s)), ...services.filter(emphasized)]

  const byDate = new Map<string, Record<string, string | number | null>>()
  for (const row of rows) {
    const point = byDate.get(row.date) ?? { date: row.date }
    point[row.service] = rowValue(metric, row)
    byDate.set(row.date, point)
  }
  const config: ChartConfig = Object.fromEntries(
    services.map((service) => [
      service,
      { label: service, color: emphasized(service) ? 'var(--series-emphasis)' : 'var(--series-context)' },
    ]),
  )
  const format = METRICS[metric].format
  const shown = [...degrading].filter((s) => services.includes(s))

  return (
    <section className="bg-card rounded-card border" aria-labelledby="trend-heading">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <div>
          <h2 id="trend-heading" className="text-base font-semibold">
            Daily trend
          </h2>
          {!single && (
            <p className="text-muted-foreground mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {shown.map((service) => (
                <span key={service} className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded-full bg-(--series-emphasis)" aria-hidden />
                  {service}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded-full bg-(--series-context-strong)" aria-hidden />
                {shown.length > 0 ? 'other services' : 'each service'}
              </span>
            </p>
          )}
        </div>
        <SlidingTabs label="Metric" items={METRIC_TABS} value={metric} onChange={setMetric} />
      </header>
      <div className="px-2 pt-4 pb-2 sm:px-4">
        <ChartContainer config={config} className="aspect-auto h-72 w-full">
          <LineChart data={[...byDate.values()]} margin={{ left: 8, right: 16, top: 8 }}>
            <CartesianGrid vertical={false} strokeOpacity={0.5} />
            <XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} minTickGap={28} tickMargin={8} />
            <YAxis tickFormatter={format} tickLine={false} axisLine={false} width={72} />
            <ChartTooltip
              cursor={{ strokeDasharray: '3 3' }}
              content={
                <ChartTooltipContent
                  labelFormatter={(label) => shortDate(String(label))}
                  formatter={(value, name) => (
                    <span className="flex w-full justify-between gap-4">
                      <span className="text-muted-foreground">{String(name)}</span>
                      <span className="font-medium tabular-nums">{format(Number(value))}</span>
                    </span>
                  )}
                />
              }
            />
            {drawOrder.map((service) => (
              <Line
                key={service}
                dataKey={service}
                stroke={`var(--color-${service})`}
                strokeWidth={emphasized(service) ? 2.5 : 1.25}
                dot={single ? { r: 3 } : false}
                activeDot={{ r: 4 }}
                isAnimationActive={!reducedMotion()}
                animationDuration={CHART_MOTION.duration}
                animationEasing={CHART_MOTION.easing}
              />
            ))}
          </LineChart>
        </ChartContainer>
      </div>
    </section>
  )
}
