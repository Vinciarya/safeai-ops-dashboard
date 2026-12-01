import { AlertTriangle, ArrowDownRight, ArrowUpRight, ChevronDown, Minus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import type { DataIssue, DashboardResponse, Kpis, ServiceSummary, UsageRow } from '../../../server/src/types.ts'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { toSearch, useDashboard, type DashboardQuery } from './useDashboard'

const ALL = 'all'

const percent = (rate: number) => `${(rate * 100).toFixed(2)}%`
const milliseconds = (ms: number | null) => (ms === null ? 'n/a' : `${Math.round(ms)} ms`)
const dollars = (usd: number) => `$${usd.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
const count = (n: number) => n.toLocaleString('en-US')
const shortDate = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

function readQuery(): DashboardQuery {
  const params = new URLSearchParams(window.location.search)
  return {
    service: params.get('service') ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
  }
}

function Change({ now, before, format }: { now: number | null; before: number | null; format: (delta: number) => string }) {
  if (now === null || before === null) return <span className="text-muted-foreground text-xs">no earlier period</span>
  const delta = now - before
  const Icon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
      <Icon className="size-3.5" aria-hidden />
      {format(delta)} vs previous period
    </span>
  )
}

function KpiCards({ current, previous }: { current: Kpis; previous: Kpis | null }) {
  const cards = [
    {
      title: 'Error rate',
      value: percent(current.errorRate),
      change: (
        <Change
          now={current.errorRate}
          before={previous?.errorRate ?? null}
          format={(d) => `${d >= 0 ? '+' : ''}${(d * 100).toFixed(2)} pt`}
        />
      ),
    },
    {
      title: 'Avg daily p95',
      value: milliseconds(current.p95Ms),
      change: (
        <Change now={current.p95Ms} before={previous?.p95Ms ?? null} format={(d) => `${d >= 0 ? '+' : ''}${Math.round(d)} ms`} />
      ),
    },
    {
      title: 'Cost',
      value: dollars(current.costUsd),
      change: <Change now={current.costUsd} before={previous?.costUsd ?? null} format={(d) => `${d >= 0 ? '+' : '-'}${dollars(Math.abs(d))}`} />,
    },
  ]
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {cards.map((card) => (
        <Card key={card.title}>
          <CardHeader>
            <CardDescription>{card.title}</CardDescription>
            <CardTitle className="text-3xl tabular-nums">{card.value}</CardTitle>
          </CardHeader>
          <CardContent>{card.change}</CardContent>
        </Card>
      ))}
    </div>
  )
}

function TrendChart({
  title,
  rows,
  emphasized,
  value,
  format,
}: {
  title: string
  rows: UsageRow[]
  emphasized: Set<string>
  value: (row: UsageRow) => number | null
  format: (n: number) => string
}) {
  const services = [...new Set(rows.map((row) => row.service))]
  const ordered = [...services.filter((s) => !emphasized.has(s)), ...services.filter((s) => emphasized.has(s))]
  const byDate = new Map<string, Record<string, string | number | null>>()
  for (const row of rows) {
    const point = byDate.get(row.date) ?? { date: row.date }
    point[row.service] = value(row)
    byDate.set(row.date, point)
  }
  const config: ChartConfig = Object.fromEntries(
    services.map((service) => [
      service,
      { label: service, color: emphasized.has(service) || services.length === 1 ? 'var(--series-emphasis)' : 'var(--series-context)' },
    ]),
  )
  const hasContext = services.some((s) => !emphasized.has(s)) && services.length > 1
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {services.length > 1 && (
          <CardDescription className="flex flex-wrap gap-4">
            {[...emphasized].filter((s) => services.includes(s)).map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded-full bg-(--series-emphasis)" aria-hidden />
                {s} (degrading)
              </span>
            ))}
            {hasContext && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded-full bg-(--series-context)" aria-hidden />
                other services
              </span>
            )}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent>
        <ChartContainer config={config} className="aspect-auto h-56 w-full">
          <LineChart data={[...byDate.values()]} margin={{ left: 4, right: 12 }}>
            <CartesianGrid vertical={false} strokeOpacity={0.4} />
            <XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} minTickGap={24} />
            <YAxis tickFormatter={format} tickLine={false} axisLine={false} width={64} />
            <ChartTooltip content={<ChartTooltipContent labelFormatter={(label) => shortDate(String(label))} formatter={(v, name) => `${name}: ${format(Number(v))}`} />} />
            {ordered.map((service) => (
              <Line
                key={service}
                dataKey={service}
                stroke={`var(--color-${service})`}
                strokeWidth={emphasized.has(service) || services.length === 1 ? 2.5 : 1.5}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

function ServicesTable({ services, onPick }: { services: ServiceSummary[]; onPick: (service: string) => void }) {
  const [search, setSearch] = useState('')
  const shown = services.filter((s) => `${s.service} ${s.region}`.includes(search.trim().toLowerCase()))
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <CardTitle>Services</CardTitle>
        <Input
          placeholder="Search services or regions"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="max-w-xs"
          aria-label="Search services"
        />
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Status</TableHead>
              <TableHead>Service</TableHead>
              <TableHead>Region</TableHead>
              <TableHead className="text-right">Requests</TableHead>
              <TableHead className="text-right">Error rate</TableHead>
              <TableHead className="text-right">Avg p95</TableHead>
              <TableHead className="text-right">Cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((s) => (
              <TableRow key={s.service} className="cursor-pointer" onClick={() => onPick(s.service)}>
                <TableCell>
                  {s.status === 'degrading' ? (
                    <Badge variant="destructive">
                      <AlertTriangle aria-hidden />
                      Degrading
                    </Badge>
                  ) : (
                    <Badge variant="secondary">OK</Badge>
                  )}
                </TableCell>
                <TableCell className="font-medium">{s.service}</TableCell>
                <TableCell className="text-muted-foreground">{s.region}</TableCell>
                <TableCell className="text-right tabular-nums">{count(s.current.requests)}</TableCell>
                <TableCell className="text-right tabular-nums">{percent(s.current.errorRate)}</TableCell>
                <TableCell className="text-right tabular-nums">{milliseconds(s.current.p95Ms)}</TableCell>
                <TableCell className="text-right tabular-nums">{dollars(s.current.costUsd)}</TableCell>
              </TableRow>
            ))}
            {shown.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-muted-foreground text-center">
                  No service matches "{search}".
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

function DataNotes({ issues }: { issues: DataIssue[] }) {
  const counts = new Map<string, number>()
  for (const issue of issues) counts.set(issue.kind, (counts.get(issue.kind) ?? 0) + 1)
  return (
    <Collapsible>
      <Card>
        <CardHeader>
          <CollapsibleTrigger className="flex w-full items-center justify-between text-left">
            <span>
              <CardTitle>Data notes</CardTitle>
              <CardDescription className="mt-1">
                {[...counts].map(([kind, n]) => `${n} ${kind.replace('_', ' ')}`).join(', ')}
              </CardDescription>
            </span>
            <ChevronDown className="size-4" aria-hidden />
          </CollapsibleTrigger>
        </CardHeader>
        <CollapsibleContent>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {issues.map((issue) => (
                <li key={`${issue.kind}-${issue.date}-${issue.service}`}>
                  <span className="text-muted-foreground tabular-nums">{issue.date}</span> {issue.service}: {issue.detail}
                </li>
              ))}
            </ul>
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  )
}

function Dashboard({ data, onPick }: { data: DashboardResponse; onPick: (service: string) => void }) {
  const degrading = useMemo(() => new Set(data.alerts.map((alert) => alert.service)), [data.alerts])
  return (
    <div className="space-y-4">
      {data.alerts.map((alert) => (
        <Alert key={alert.service} variant="destructive">
          <AlertTriangle aria-hidden />
          <AlertTitle>
            {alert.service} ({alert.region}) is degrading
          </AlertTitle>
          <AlertDescription>Last 7 days vs the 7 before: {alert.reasons.join(', ')}.</AlertDescription>
        </Alert>
      ))}
      <KpiCards current={data.kpis.current} previous={data.kpis.previous} />
      <div className="grid gap-4 lg:grid-cols-2">
        <TrendChart
          title="Error rate per day"
          rows={data.rows}
          emphasized={degrading}
          value={(row) => (row.requests === 0 ? null : row.errors / row.requests)}
          format={percent}
        />
        <TrendChart title="p95 latency per day" rows={data.rows} emphasized={degrading} value={(row) => row.p95Ms} format={(n) => `${Math.round(n)} ms`} />
      </div>
      <ServicesTable services={data.byService} onPick={onPick} />
      <DataNotes issues={data.issues} />
    </div>
  )
}

export default function PreviewPage() {
  const [query, setQuery] = useState<DashboardQuery>(readQuery)
  const state = useDashboard(query)

  useEffect(() => {
    window.history.replaceState(null, '', `${window.location.pathname}${toSearch(query)}`)
  }, [query])

  useEffect(() => {
    const dark = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => document.documentElement.classList.toggle('dark', dark.matches)
    apply()
    dark.addEventListener('change', apply)
    return () => dark.removeEventListener('change', apply)
  }, [])

  const data = state.kind === 'ready' ? state.data : null
  const update = (patch: DashboardQuery) => setQuery((q) => ({ ...q, ...patch }))

  return (
    <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <p className="text-muted-foreground text-xs uppercase tracking-wide">Preview build, to be replaced by the final design</p>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Service health</h1>
          {data && (
            <p className="text-muted-foreground text-sm">
              {shortDate(data.range.from)} to {shortDate(data.range.to)}
              {data.previousRange ? `, compared with ${shortDate(data.previousRange.from)} to ${shortDate(data.previousRange.to)}` : ''}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Select
            items={[{ value: ALL, label: 'All services' }, ...(data?.services ?? []).map((ref) => ({ value: ref.service, label: ref.service }))]}
            value={query.service ?? ALL}
            onValueChange={(value) => update({ service: value === ALL || value === null ? undefined : String(value) })}
          >
            <SelectTrigger className="w-44" aria-label="Service">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All services</SelectItem>
              {(data?.services ?? []).map((ref) => (
                <SelectItem key={ref.service} value={ref.service}>
                  {ref.service}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            type="date"
            aria-label="From"
            className="w-40"
            value={query.from ?? data?.range.from ?? ''}
            onChange={(event) => update({ from: event.target.value || undefined })}
          />
          <Input
            type="date"
            aria-label="To"
            className="w-40"
            value={query.to ?? data?.range.to ?? ''}
            onChange={(event) => update({ to: event.target.value || undefined })}
          />
        </div>
      </header>

      {state.kind === 'loading' && (
        <div className="space-y-4">
          <Skeleton className="h-16 w-full" />
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      )}
      {state.kind === 'invalid' && (
        <Alert variant="destructive">
          <AlertTitle>That filter does not work</AlertTitle>
          <AlertDescription>
            {state.problem.details.map((d) => `${d.param} ${d.message}`).join('. ')}.
          </AlertDescription>
        </Alert>
      )}
      {state.kind === 'failed' && (
        <Alert variant="destructive">
          <AlertTitle>Could not load the dashboard</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      {data && <Dashboard data={data} onPick={(service) => update({ service })} />}
    </main>
  )
}
