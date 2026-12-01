import { Activity, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { DashboardResponse } from '../../../server/src/types.ts'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { AttentionPanel } from './AttentionPanel'
import { DataQuality } from './DataQuality'
import { KpiStrip } from './KpiStrip'
import { addDays, shortDate } from './metrics'
import { SlidingTabs } from './motion/SlidingTabs'
import { TextSwap } from './motion/TextSwap'
import { ServicesTable } from './ServicesTable'
import { TrendPanel } from './TrendPanel'
import { toSearch, useDashboard, type DashboardQuery } from './useDashboard'

const ALL = 'all'

type Preset = '7' | '14' | '30'

const PRESETS: { value: Preset; label: string; days: number }[] = [
  { value: '7', label: '7 days', days: 7 },
  { value: '14', label: '14 days', days: 14 },
  { value: '30', label: '30 days', days: 30 },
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

function periodText(data: DashboardResponse): string {
  const current = `${shortDate(data.range.from)} to ${shortDate(data.range.to)}`
  if (!data.previousRange) return `${current}, no earlier period to compare`
  return `${current}, compared with ${shortDate(data.previousRange.from)} to ${shortDate(data.previousRange.to)}`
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
  const to = query.to ?? data?.range.to
  const from = query.from ?? data?.range.from
  const active = from && to ? PRESETS.find((p) => p.days === spanDays(from, to))?.value : undefined
  const filtered = query.service !== undefined || query.from !== undefined || query.to !== undefined
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SlidingTabs
        label="Period"
        items={PRESETS}
        value={active}
        disabled={!to}
        onChange={(value) => {
          const preset = PRESETS.find((p) => p.value === value)
          if (preset && to) update({ from: addDays(to, 1 - preset.days), to })
        }}
      />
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
        <Button variant="ghost" className="motion-press h-11 sm:h-9" onClick={reset}>
          <X aria-hidden />
          Reset
        </Button>
      )}
    </div>
  )
}

function SkeletonLayout() {
  return (
    <div className="space-y-6">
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
  const { state, lastData } = useDashboard(query)
  const [revealed, setRevealed] = useState(false)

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

  const [skeletonGone, setSkeletonGone] = useState(false)

  useEffect(() => {
    if (!lastData || revealed) return
    const frame = requestAnimationFrame(() => setRevealed(true))
    return () => cancelAnimationFrame(frame)
  }, [lastData, revealed])

  useEffect(() => {
    if (!revealed || skeletonGone) return
    const ms = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--reveal-dur')) || 400
    const timer = window.setTimeout(() => setSkeletonGone(true), ms)
    return () => window.clearTimeout(timer)
  }, [revealed, skeletonGone])

  const data = state.kind === 'ready' ? state.data : lastData
  const refreshing = state.kind === 'loading' && lastData !== null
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
            <h1 className="text-2xl font-semibold tracking-tight">
              <TextSwap text={query.service ?? 'All services'} />
            </h1>
            <p className="text-muted-foreground mt-1 text-base">
              <TextSwap text={data ? periodText(data) : 'Loading the selected period'} />
            </p>
          </div>
          <Filters query={query} data={data} update={update} reset={() => setQuery({})} />
        </div>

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

        <div className={cn('t-skel', revealed && 'is-revealed')} aria-busy={state.kind === 'loading'}>
          {data && !skeletonGone && (
            <div className="t-skel-skeleton" aria-hidden="true">
              <SkeletonLayout />
            </div>
          )}
          {data && state.kind !== 'invalid' && (
            <div className={cn('t-skel-content is-in-flow', refreshing ? 'is-refreshing' : 'is-settled')}>
              <Dashboard data={data} focused={query.service} onFocus={(service) => update({ service })} />
            </div>
          )}
          {!data && state.kind === 'loading' && <SkeletonLayout />}
        </div>
      </main>
    </div>
  )
}
