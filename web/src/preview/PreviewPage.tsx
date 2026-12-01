import { Activity, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { DashboardResponse } from '../../../server/src/types.ts'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AttentionPanel } from './AttentionPanel'
import { DataQuality } from './DataQuality'
import { KpiStrip } from './KpiStrip'
import { addDays, shortDate } from './metrics'
import { ServicesTable } from './ServicesTable'
import { TrendPanel } from './TrendPanel'
import { toSearch, useDashboard, type DashboardQuery } from './useDashboard'

const ALL = 'all'

const PRESETS = [
  { days: 7, label: '7 days' },
  { days: 14, label: '14 days' },
  { days: 30, label: '30 days' },
]

function readQuery(): DashboardQuery {
  const params = new URLSearchParams(window.location.search)
  return {
    service: params.get('service') ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
  }
}

function spanDays(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1
}

function Filters({
  query,
  data,
  update,
  reset,
}: {
  query: DashboardQuery
  data: DashboardResponse | null
  update: (patch: DashboardQuery) => void
  reset: () => void
}) {
  const to = data?.range.to
  const activePreset = data ? PRESETS.find((p) => p.days === spanDays(data.range.from, data.range.to))?.days : undefined
  const filtered = query.service !== undefined || query.from !== undefined || query.to !== undefined
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Tabs
        value={activePreset === undefined ? 'custom' : String(activePreset)}
        onValueChange={(value) => {
          const preset = PRESETS.find((p) => String(p.days) === value)
          if (preset && to) update({ from: addDays(to, 1 - preset.days), to })
        }}
      >
        <TabsList className="h-11 sm:h-9">
          {PRESETS.map((preset) => (
            <TabsTrigger key={preset.days} value={String(preset.days)} disabled={!to}>
              {preset.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Input
        type="date"
        aria-label="From date"
        className="h-11 w-[9.5rem] sm:h-9"
        value={query.from ?? data?.range.from ?? ''}
        onChange={(event) => update({ from: event.target.value || undefined })}
      />
      <span className="text-muted-foreground text-sm">to</span>
      <Input
        type="date"
        aria-label="To date"
        className="h-11 w-[9.5rem] sm:h-9"
        value={query.to ?? data?.range.to ?? ''}
        onChange={(event) => update({ to: event.target.value || undefined })}
      />
      <Select
        items={[{ value: ALL, label: 'All services' }, ...(data?.services ?? []).map((ref) => ({ value: ref.service, label: ref.service }))]}
        value={query.service ?? ALL}
        onValueChange={(value) => update({ service: value === ALL || value === null ? undefined : String(value) })}
      >
        <SelectTrigger className="h-11 w-44 sm:h-9" aria-label="Service">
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
      {filtered && (
        <Button variant="ghost" className="h-11 sm:h-9" onClick={reset}>
          <X aria-hidden />
          Reset
        </Button>
      )}
    </div>
  )
}

function LoadingState() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <Skeleton className="h-36 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-96 rounded-xl lg:col-span-2" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    </div>
  )
}

function Dashboard({
  data,
  focused,
  onFocus,
}: {
  data: DashboardResponse
  focused: string | undefined
  onFocus: (service: string) => void
}) {
  const degrading = useMemo(() => new Set(data.alerts.map((alert) => alert.service)), [data.alerts])
  return (
    <div className="space-y-6">
      <AttentionPanel alerts={data.alerts} rows={data.rows} focused={focused} onFocus={onFocus} />
      <KpiStrip kpis={data.kpis} rows={data.rows} />
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TrendPanel rows={data.rows} degrading={degrading} />
        </div>
        <DataQuality issues={data.issues} />
      </div>
      <ServicesTable services={data.byService} rows={data.rows} focused={focused} onPick={onFocus} />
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
    <div className="bg-background min-h-svh">
      <header className="bg-background/90 sticky top-0 z-10 border-b backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 sm:px-6">
          <Activity className="size-5" aria-hidden />
          <span className="text-sm font-semibold">Ops overview</span>
          <span className="text-muted-foreground ml-auto text-xs">Preview build</span>
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{query.service ?? 'All services'}</h1>
            <p className="text-muted-foreground mt-1 text-base">
              {data
                ? `${shortDate(data.range.from)} to ${shortDate(data.range.to)}${
                    data.previousRange ? `, compared with ${shortDate(data.previousRange.from)} to ${shortDate(data.previousRange.to)}` : ''
                  }`
                : 'Loading the selected period'}
            </p>
          </div>
          <Filters query={query} data={data} update={update} reset={() => setQuery({})} />
        </div>

        {state.kind === 'loading' && <LoadingState />}
        {state.kind === 'invalid' && (
          <Alert variant="destructive">
            <AlertTitle>These filters do not work together</AlertTitle>
            <AlertDescription>
              {state.problem.details.map((d) => `${d.param} ${d.message}`).join('. ')}. Change the filter or reset it.
            </AlertDescription>
          </Alert>
        )}
        {state.kind === 'failed' && (
          <Alert variant="destructive">
            <AlertTitle>The dashboard could not load</AlertTitle>
            <AlertDescription>{state.message}. Check that the API is running, then reload.</AlertDescription>
          </Alert>
        )}
        {data && <Dashboard data={data} focused={query.service} onFocus={(service) => update({ service })} />}
      </main>
    </div>
  )
}
