import { Activity, AlertTriangle, Coins, Gauge, LayoutDashboard, Moon, Search, Server, Sun, Timer, Wrench, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import type { DashboardResponse, DataIssue, IssueKind, ServiceSummary } from '../../../server/src/types.ts'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar'
import { Skeleton } from '@/components/ui/skeleton'
import { TooltipProvider } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { DateRangePicker } from '../dashboard/DateRangePicker'
import { compare, formatCount, formatDollars, formatMs, formatPercent, METRIC_KEYS, METRICS, shortDate, type MetricKey } from '../dashboard/metrics'
import { useDashboard, type DashboardQuery } from '../dashboard/useDashboard'
import './previews.css'

const ICONS: Record<MetricKey, LucideIcon> = { errorRate: AlertTriangle, p95Ms: Timer, requests: Activity, costUsd: Coins }

const THRESHOLD = 1.5

const FIX_LABEL: Record<IssueKind, string> = {
  relabeled: 'relabeled a mislabeled row',
  duplicate: 'removed a duplicate row',
  conflict: 'ignored a conflicting row',
  negative_cost: 'left out a negative cost',
  missing_p95: 'kept a missing p95 empty',
  missing_day: 'found a day with no data',
  invalid_row: 'dropped an invalid row',
  unsorted: 'sorted rows by date',
}

const chartConfig: ChartConfig = {
  focus: { label: 'search', color: 'var(--chart-focus)' },
  rest: { label: 'every other service', color: 'var(--chart-rest)' },
}

function initials(name: string): string {
  return name
    .split('-')
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
    .slice(0, 2)
}

function useLightTheme(): [boolean, () => void] {
  const [light, setLight] = useState(true)
  useEffect(() => {
    document.documentElement.classList.toggle('dark', !light)
    document.documentElement.style.colorScheme = light ? 'light' : 'dark'
    return () => {
      document.documentElement.classList.add('dark')
      document.documentElement.style.colorScheme = 'dark'
    }
  }, [light])
  return [light, () => setLight((value) => !value)]
}

function StatCards({ data }: { data: DashboardResponse }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {METRIC_KEYS.map((key) => {
        const Icon = ICONS[key]
        const now = data.kpis.current[key]
        const before = data.kpis.previous?.[key] ?? null
        const change = compare({ key, now, before })
        return (
          <Card key={key}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-medium">{METRICS[key].label}</CardTitle>
              <Icon aria-hidden className="text-muted-foreground size-5" />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold tabular-nums">{now === null ? 'n/a' : METRICS[key].format(now)}</p>
              <p className={cn('text-xs', change.verdict === 'worse' ? 'text-destructive' : 'text-muted-foreground')}>
                {change.text}
                {change.direction !== 'none' && ' from the previous period'}
              </p>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

function FocusChart({ data, focus }: { data: DashboardResponse; focus: string }) {
  const byDate = new Map<string, { date: string; focusErrors: number; focusRequests: number; restErrors: number; restRequests: number }>()
  for (const row of data.rows) {
    const day = byDate.get(row.date) ?? { date: row.date, focusErrors: 0, focusRequests: 0, restErrors: 0, restRequests: 0 }
    if (row.service === focus) {
      day.focusErrors += row.errors
      day.focusRequests += row.requests
    } else {
      day.restErrors += row.errors
      day.restRequests += row.requests
    }
    byDate.set(row.date, day)
  }
  const points = [...byDate.values()].map((day) => ({
    date: shortDate(day.date),
    focus: day.focusRequests ? (day.focusErrors / day.focusRequests) * 100 : null,
    rest: day.restRequests ? (day.restErrors / day.restRequests) * 100 : null,
  }))
  return (
    <Card>
      <CardHeader>
        <CardTitle>Error rate, {focus} against everything else</CardTitle>
        <CardDescription>Daily share of failed requests in the selected period</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
          <AreaChart data={points} margin={{ left: 4, right: 4, top: 8 }} accessibilityLayer>
            <defs>
              <linearGradient id="previewFocus" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-focus)" stopOpacity={0.3} />
                <stop offset="100%" stopColor="var(--color-focus)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={20} />
            <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => `${v.toFixed(1)}%`} />
            <ChartTooltip content={<ChartTooltipContent formatter={(value, name) => `${chartConfig[String(name)]?.label ?? name}: ${Number(value).toFixed(2)}%`} />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Area dataKey="rest" type="monotone" stroke="var(--color-rest)" strokeDasharray="4 4" fill="none" strokeWidth={2} />
            <Area dataKey="focus" type="monotone" stroke="var(--color-focus)" fill="url(#previewFocus)" strokeWidth={2} />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

function ServiceProgress({ services, onPick }: { services: ServiceSummary[]; onPick: (service: string) => void }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>How close each service is to an alert</CardTitle>
        <CardDescription>Error rate change against the previous period. A full bar is the {THRESHOLD}× alert line.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {services.map((s) => {
          const ratio = s.previous && s.previous.errorRate > 0 ? s.current.errorRate / s.previous.errorRate : 1
          const share = Math.min(100, Math.round((ratio / THRESHOLD) * 100))
          return (
            <button key={s.service} type="button" onClick={() => onPick(s.service)} className="flex flex-col gap-2 rounded-md text-left">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">{s.service}</span>
                <Badge variant={s.status === 'degrading' ? 'destructive' : 'secondary'}>{s.status === 'degrading' ? 'Degrading' : 'Healthy'}</Badge>
              </span>
              <span className="text-muted-foreground text-xs">
                {s.region} · {formatCount(s.current.requests)} requests · {formatPercent(s.current.errorRate)} errors · {s.current.p95Ms === null ? 'n/a' : formatMs(s.current.p95Ms)}
              </span>
              <span className="flex items-center gap-3">
                <Progress value={share} aria-label={`${s.service} distance to alert`} className={cn('flex-1', s.status === 'degrading' && '[&_[data-slot=progress-indicator]]:bg-destructive')} />
                <span className="text-muted-foreground shrink-0 text-xs tabular-nums">{ratio.toFixed(2)}×</span>
              </span>
            </button>
          )
        })}
      </CardContent>
    </Card>
  )
}

function FixFeed({ issues }: { issues: DataIssue[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Data fixes</CardTitle>
        <CardDescription>What the API changed before computing anything</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="flex flex-col gap-4">
          {issues.map((issue) => (
            <li key={`${issue.kind}-${issue.date}-${issue.service}`} className="flex items-start gap-3">
              <Avatar className="size-8">
                <AvatarFallback className="text-xs">{initials(issue.service)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-snug">
                  <span className="font-medium">{issue.service}</span> <span className="text-muted-foreground">{FIX_LABEL[issue.kind]}</span>
                </p>
                <p className="text-muted-foreground text-xs">{shortDate(issue.date)} · {issue.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}

function Nav({ data, query, onPick }: { data: DashboardResponse | null; query: DashboardQuery; onPick: (service: string | undefined) => void }) {
  const degrading = new Set(data?.alerts.map((a) => a.service))
  return (
    <Sidebar>
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-1.5">
          <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg">
            <Gauge className="size-4" aria-hidden />
          </span>
          <span className="grid leading-tight">
            <span className="text-sm font-semibold">Ops overview</span>
            <span className="text-muted-foreground text-xs">8 services · 30 days</span>
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton isActive={query.service === undefined} onClick={() => onPick(undefined)}>
                  <LayoutDashboard aria-hidden />
                  <span>All services</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Services</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {(data?.services ?? []).map((ref) => (
                <SidebarMenuItem key={ref.service}>
                  <SidebarMenuButton isActive={query.service === ref.service} onClick={() => onPick(ref.service)}>
                    <Server aria-hidden />
                    <span>{ref.service}</span>
                  </SidebarMenuButton>
                  {degrading.has(ref.service) && (
                    <SidebarMenuBadge>
                      <span className="bg-destructive size-2 rounded-full" aria-label="degrading" />
                    </SidebarMenuBadge>
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <p className="text-muted-foreground flex items-center gap-2 px-2 py-1.5 text-xs">
          <Wrench className="size-3.5" aria-hidden />
          {data ? `${data.issues.length} data fixes · through ${shortDate(data.dataRange.to)}` : 'Loading data'}
        </p>
      </SidebarFooter>
    </Sidebar>
  )
}

export default function SidebarPreview() {
  const [query, setQuery] = useState<DashboardQuery>({})
  const { state, lastData } = useDashboard(query)
  const [light, toggleTheme] = useLightTheme()
  const [search, setSearch] = useState('')
  const data = state.kind === 'ready' ? state.data : lastData
  const focus = data?.alerts[0]?.service ?? data?.byService[0]?.service ?? 'search'
  const services = (data?.byService ?? []).filter((s) => `${s.service} ${s.region}`.includes(search.trim().toLowerCase()))
  const from = query.from ?? data?.range.from
  const to = query.to ?? data?.range.to

  return (
    <TooltipProvider>
      <SidebarProvider className="preview-sidebar">
        <Nav data={data} query={query} onPick={(service) => setQuery((q) => ({ ...q, service }))} />
        <SidebarInset className="min-w-0">
          <header className="bg-background sticky top-0 z-10 flex h-16 items-center gap-3 border-b px-4 sm:px-6">
            <SidebarTrigger aria-label="Toggle navigation" />
            <h1 className="truncate text-lg font-semibold">{query.service ?? 'Good morning, here is the fleet'}</h1>
            <div className="ml-auto flex items-center gap-2">
              <label className="relative hidden md:block">
                <span className="sr-only">Search services</span>
                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" aria-hidden />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search services" className="h-9 w-48 pl-8" />
              </label>
              <DateRangePicker range={from && to ? { from, to } : null} bounds={data?.dataRange ?? null} onChange={(range) => setQuery((q) => ({ ...q, ...range }))} />
              <Button variant="ghost" size="icon" aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'} onClick={toggleTheme}>
                {light ? <Moon /> : <Sun />}
              </Button>
            </div>
          </header>

          <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
            {!data && (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-32 rounded-xl" />
                ))}
              </div>
            )}
            {data && (
              <>
                {data.alerts.map((alert) => (
                  <Alert key={alert.service} variant="destructive">
                    <AlertTriangle aria-hidden />
                    <AlertTitle>{alert.service} is degrading</AlertTitle>
                    <AlertDescription>Last 7 days against the 7 before: {alert.reasons.join(', ')}.</AlertDescription>
                  </Alert>
                ))}
                <StatCards data={data} />
                <FocusChart data={data} focus={focus} />
                <div className="grid gap-6 lg:grid-cols-2">
                  <ServiceProgress services={services} onPick={(service) => setQuery((q) => ({ ...q, service }))} />
                  <FixFeed issues={data.issues} />
                </div>
                <p className="text-muted-foreground text-xs">
                  {shortDate(data.range.from)} to {shortDate(data.range.to)} · total cost {formatDollars(data.kpis.current.costUsd)}
                </p>
              </>
            )}
          </main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
