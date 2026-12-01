import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownUp, ArrowRight, Check, CircleOff, Clock, Copy, DollarSign, Download, GitMerge, Search, Server, Tag, TimerOff, TriangleAlert, type LucideIcon } from 'lucide-react'
import { memo, useMemo, useState, type ReactNode } from 'react'
import type { DashboardResponse, DataIssue, IssueKind, Kpis, ServiceSummary } from '../../../server/src/types.ts'
import { DailyChart, Donut, Equaliser, Gauge, Heatmap, MiniBars, MiniRing, Spark } from './charts'
import { compare, formatCount, formatDollars, formatMs, formatPercent, METRICS, shortDate, type MetricKey } from './metrics'
import { dailySeries, PERIODS, type Period, type View } from './model'
import { CALM, EXPO } from './motion'
import { Avatar, Count, Delta, InfoDot, Land, Segmented, Sheet, type Tone } from './ui'

const TONE = { worse: 'down', better: 'up', flat: 'flat', none: 'flat' } satisfies Record<string, Tone>

function MetricDelta({ metric, current, previous }: { metric: MetricKey; current: Kpis; previous: Kpis | null }) {
  const change = compare({ key: metric, now: current[metric], before: previous?.[metric] ?? null })
  return <Delta text={change.text} tone={TONE[change.verdict]} direction={change.direction} />
}

function periodLabel(data: DashboardResponse): string {
  const current = `${shortDate(data.range.from)} – ${shortDate(data.range.to)}`
  return data.previousRange ? `${current}, vs ${shortDate(data.previousRange.from)} – ${shortDate(data.previousRange.to)}` : `${current}, no earlier period`
}

function KpiTile({
  i,
  tone,
  label,
  tip,
  children,
  value,
  delta,
  more,
  onMore,
}: {
  i: number
  tone: 'sky' | 'mint' | 'lemon' | 'coral'
  label: string
  tip: string
  children: ReactNode
  value: ReactNode
  delta: ReactNode
  more: string
  onMore: () => void
}) {
  return (
    <motion.article
      className={`cb-tile cb-${tone} grid min-w-0 gap-3 px-5 pt-[18px] pb-4 max-sm:gap-2 max-sm:p-3.5`}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: CALM, delay: 0.27 + i * 0.08 }}
      whileHover={{ y: -3, transition: { duration: 0.45, ease: CALM } }}
    >
      <h2 className="cb-muted flex items-center gap-1.5 text-[12.5px] font-semibold">
        {label} <InfoDot text={tip} />
      </h2>
      <div className="flex items-end justify-between gap-3">
        <div className="grid min-w-0 gap-2">
          <p className="text-[26px] leading-[1.1] font-semibold tracking-[-0.025em] whitespace-nowrap max-sm:text-[22px]">{value}</p>
          <p className="cb-faint flex flex-wrap items-center gap-1.5 text-[12.5px]">
            {delta}
            <span className="max-sm:hidden">vs last period</span>
          </p>
        </div>
        <div className="flex h-11 w-[84px] flex-none items-end justify-end max-sm:hidden" aria-hidden="true">
          {children}
        </div>
      </div>
      <button
        type="button"
        onClick={onMore}
        className="cb-muted inline-flex w-full items-center gap-1.5 border-t border-dashed border-[var(--cb-line-2)] pt-2.5 text-left text-[12.5px] font-semibold underline decoration-[var(--cb-line-2)] underline-offset-[3px] hover:decoration-current max-sm:text-xs"
      >
        {more}
      </button>
    </motion.article>
  )
}

export const DashboardView = memo(function DashboardView({
  data,
  period,
  onPeriod,
  onGo,
  onFocus,
  onExport,
}: {
  data: DashboardResponse
  period: Period | undefined
  onPeriod: (p: Period) => void
  onGo: (v: View) => void
  onFocus: (service: string) => void
  onExport: () => void
}) {
  const [exported, setExported] = useState(false)
  const days = useMemo(() => dailySeries(data), [data])
  const { current, previous } = data.kpis
  const healthy = data.byService.filter((s) => s.status === 'ok').length
  const total = data.byService.length
  const degrading = data.alerts
  const firstAlert = degrading[0]
  const exportNow = () => {
    onExport()
    setExported(true)
    window.setTimeout(() => setExported(false), 1600)
  }
  return (
    <div className="flex flex-col gap-4">
      <motion.div className="flex flex-wrap items-center justify-between gap-2.5" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }}>
        <div className="max-sm:flex-1 max-sm:[&>div]:w-full">
          <Segmented label="Period" items={PERIODS} value={period} onChange={onPeriod} />
        </div>
        <p className="cb-faint flex items-center gap-1.5 text-[12.5px] max-md:hidden">
          <Clock size={15} aria-hidden="true" />
          {periodLabel(data)}
        </p>
        <div className="flex gap-2 max-sm:w-full">
          <button type="button" className="cb-btn max-sm:flex-1" onClick={() => onGo('services')}>
            <Server size={16} aria-hidden="true" />
            Open services
          </button>
          <button type="button" className="cb-btn cb-btn-ink max-sm:flex-1" onClick={exportNow}>
            <motion.span key={String(exported)} initial={{ scale: 0.72 }} animate={{ scale: 1 }} transition={{ duration: 0.55, ease: CALM }} className="inline-flex">
              {exported ? <Check size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
            </motion.span>
            Export
          </button>
        </div>
      </motion.div>

      <div className="@container">
        <div className="grid grid-cols-12 gap-4 max-sm:gap-3">
          <section aria-label="Key numbers" className="col-span-12 grid grid-cols-2 gap-4 max-sm:gap-2.5 @[760px]:grid-cols-4">
            <KpiTile
              i={0}
              tone="sky"
              label="Error rate"
              tip="Share of requests that failed in the selected period, across the selected services."
              value={<Count value={current.errorRate} format={formatPercent} duration={1.3} delay={0.45} />}
              delta={<MetricDelta metric="errorRate" current={current} previous={previous} />}
              more="See services"
              onMore={() => onGo('services')}
            >
              <MiniBars values={days.slice(-3).map((d) => d.errorRate)} delay={0.45} />
            </KpiTile>
            <KpiTile
              i={1}
              tone="mint"
              label="Avg daily p95"
              tip="Daily p95 latency averaged over the period, weighted by requests. Days with no p95 are skipped."
              value={current.p95Ms === null ? 'n/a' : <Count value={current.p95Ms} format={formatMs} duration={1.3} delay={0.45} />}
              delta={<MetricDelta metric="p95Ms" current={current} previous={previous} />}
              more="See services"
              onMore={() => onGo('services')}
            >
              <Spark values={days.slice(-8).map((d) => d.p95 ?? 0)} delay={0.45} />
            </KpiTile>
            <KpiTile
              i={2}
              tone="lemon"
              label="Healthy services"
              tip="Services whose error rate and p95 are within 1.5 times the 7 days before."
              value={
                <>
                  <Count value={healthy} format={(n) => String(Math.round(n))} duration={1.3} delay={0.45} />
                  <span className="cb-faint text-[18px]"> / {total}</span>
                </>
              }
              delta={<Delta text={degrading.length ? `${degrading.length} degrading` : 'All clear'} tone={degrading.length ? 'down' : 'up'} direction="none" />}
              more="See services"
              onMore={() => onGo('services')}
            >
              <MiniRing share={total ? healthy / total : 0} delay={0.45} />
            </KpiTile>
            <KpiTile
              i={3}
              tone="coral"
              label="Cost"
              tip="Known cost in the selected period. One negative cost is left out, see Data fixes."
              value={<Count value={current.costUsd} format={formatDollars} duration={1.3} delay={0.45} />}
              delta={<MetricDelta metric="costUsd" current={current} previous={previous} />}
              more="See data fixes"
              onMore={() => onGo('fixes')}
            >
              <Equaliser values={days.slice(-10).map((d) => d.costUsd)} delay={0.45} />
            </KpiTile>
          </section>

          <Land
            i={1}
            label="Fleet health"
            className="cb-ocean col-span-12 flex flex-col p-5 max-sm:p-4 @[700px]:grid @[700px]:grid-cols-2 @[700px]:items-center @[700px]:gap-x-6 @[1100px]:col-span-4 @[1100px]:flex"
          >
            <header className="mb-3.5 flex min-h-8 items-center @[700px]:col-span-2">
              <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
                Fleet health <InfoDot text="Healthy services out of all services, judged on the last 7 days against the 7 before." />
              </h2>
            </header>
            <Gauge healthy={healthy} total={total} />
            <div className="flex flex-col @[1100px]:contents">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={degrading.map((a) => a.service).join() || 'clear'}
                  className="mt-4 grid gap-1"
                  aria-live="polite"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6, transition: { duration: 0.2 } }}
                  transition={{ duration: 0.5, ease: CALM }}
                >
                  {degrading.length === 0 ? (
                    <>
                      <h3 className="text-sm font-semibold">Every service is within range</h3>
                      <p className="cb-muted text-[12.5px]">No error rate or p95 grew past 1.5 times the week before.</p>
                    </>
                  ) : (
                    degrading.map((a) => (
                      <div key={a.service}>
                        <h3 className="text-sm font-semibold">{a.service} is degrading</h3>
                        <p className="cb-muted text-[12.5px]">Last 7 days against the 7 before: {a.reasons.join(', ')}.</p>
                      </div>
                    ))
                  )}
                </motion.div>
              </AnimatePresence>
              {firstAlert && (
                <button
                  type="button"
                  onClick={() => onFocus(firstAlert.service)}
                  className="mt-auto inline-flex items-center gap-1.5 self-start pt-3.5 text-[12.5px] font-semibold underline decoration-[var(--cb-line-2)] underline-offset-[3px] hover:decoration-current"
                >
                  Show only {firstAlert.service} <ArrowRight size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </Land>

          <Land i={2} label="Daily traffic" className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-8">
            <DailyChart key={`${data.range.from}-${data.range.to}-${data.byService.length}`} days={days} />
          </Land>

          <Land i={3} label="Errors by service" className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-7">
            <Heatmap data={data} />
          </Land>

          <Land i={4} label="Where requests go" className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-5">
            <Donut data={data} />
          </Land>
        </div>
      </div>
    </div>
  )
})

type StatusTab = 'all' | 'degrading' | 'ok'

const STATUS_TABS: { id: StatusTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'degrading', label: 'Degrading' },
  { id: 'ok', label: 'Healthy' },
]

function StatusDot({ status }: { status: ServiceSummary['status'] }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap">
      <span className="h-2 w-2 rounded-full" style={{ background: status === 'degrading' ? 'var(--cb-down)' : 'var(--cb-up)' }} aria-hidden="true" />
      {status === 'degrading' ? 'Degrading' : 'Healthy'}
    </span>
  )
}

export const ServicesView = memo(function ServicesView({ data, onOpen }: { data: DashboardResponse; onOpen: (service: string) => void }) {
  const [tab, setTab] = useState<StatusTab>('all')
  const [q, setQ] = useState('')
  const counts: Record<StatusTab, number> = {
    all: data.byService.length,
    degrading: data.byService.filter((s) => s.status === 'degrading').length,
    ok: data.byService.filter((s) => s.status === 'ok').length,
  }
  const needle = q.trim().toLowerCase()
  const shown = data.byService.filter((s) => (tab === 'all' || s.status === tab) && (!needle || `${s.service} ${s.region}`.includes(needle)))
  const { current } = data.kpis
  const stats = [
    { label: 'Services', value: data.byService.length, format: (n: number) => String(Math.round(n)), meta: `${counts.degrading} degrading, ${counts.ok} healthy` },
    { label: 'Requests', value: current.requests, format: formatCount, meta: `${shortDate(data.range.from)} – ${shortDate(data.range.to)}` },
    { label: 'Error rate', value: current.errorRate, format: formatPercent, meta: `${formatCount(current.errors)} failed requests` },
    { label: 'Cost', value: current.costUsd, format: formatDollars, meta: 'Known cost in the period' },
  ]
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Service figures" className="grid grid-cols-2 gap-4 max-sm:gap-2.5 xl:grid-cols-4">
        {stats.map((s, i) => (
          <motion.div
            key={s.label}
            className={`${i === 0 ? 'cb-tile cb-sky' : 'cb-pane'} grid min-w-0 content-start gap-1.5 rounded-[22px] px-5 py-[18px] max-sm:p-4`}
            initial={{ opacity: 0, y: 26, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.9, ease: EXPO, delay: 0.1 + i * 0.07 }}
          >
            <p className="cb-muted text-[12.5px] font-semibold">{s.label}</p>
            <p className="text-[26px] leading-[1.1] font-semibold tracking-[-0.025em] max-sm:text-[22px]">
              <Count value={s.value} format={s.format} duration={1.1} delay={0.3} />
            </p>
            <p className="cb-faint truncate text-[12.5px]">{s.meta}</p>
          </motion.div>
        ))}
      </section>

      <motion.div className="flex flex-wrap items-center gap-2.5" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.3 }}>
        <Segmented label="Status" items={STATUS_TABS} value={tab} onChange={setTab} counts={counts} />
        <label className="relative ml-auto min-w-0 flex-[1_1_220px] sm:max-w-[320px]">
          <span className="sr-only">Search services</span>
          <Search size={16} className="cb-faint pointer-events-none absolute top-1/2 left-[13px] -translate-y-1/2" aria-hidden="true" />
          <input className="cb-input rounded-full pl-9 max-md:text-base" placeholder="Service or region" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </motion.div>

      <Land i={4} className="cb-pane overflow-hidden" label="Services">
        <div className="cb-scroll overflow-x-auto">
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="cb-muted bg-[var(--cb-surface-2)] text-left text-xs">
                <th scope="col" className="border-b border-[var(--cb-line)] py-2.5 pr-3.5 pl-5 font-semibold whitespace-nowrap max-sm:pl-4">Service</th>
                <th scope="col" className="border-b border-[var(--cb-line)] px-3.5 py-2.5 text-right font-semibold whitespace-nowrap max-md:hidden">Requests</th>
                <th scope="col" className="border-b border-[var(--cb-line)] px-3.5 py-2.5 text-right font-semibold whitespace-nowrap">Error rate</th>
                <th scope="col" className="border-b border-[var(--cb-line)] px-3.5 py-2.5 text-right font-semibold whitespace-nowrap max-sm:hidden">Avg p95</th>
                <th scope="col" className="border-b border-[var(--cb-line)] px-3.5 py-2.5 text-right font-semibold whitespace-nowrap max-lg:hidden">Cost</th>
                <th scope="col" className="border-b border-[var(--cb-line)] py-2.5 pr-5 pl-3.5 font-semibold whitespace-nowrap max-sm:hidden">Status</th>
              </tr>
            </thead>
            <tbody key={`${tab}-${needle}`}>
              {shown.map((s, i) => (
                <motion.tr
                  key={s.service}
                  tabIndex={0}
                  aria-label={`${s.service}, ${s.status === 'degrading' ? 'degrading' : 'healthy'}`}
                  onClick={() => onOpen(s.service)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onOpen(s.service)
                    }
                  }}
                  className="cb-row cursor-pointer border-b border-[var(--cb-line)] last:border-b-0 focus-visible:outline-offset-[-2px]"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: CALM, delay: Math.min(i, 10) * 0.035 + 0.1 }}
                >
                  <td className="py-1.5 pr-3.5 pl-5 whitespace-nowrap max-sm:pl-4">
                    <span className="flex h-[52px] items-center gap-2.5 leading-[1.3]">
                      <Avatar label={s.service} size={28} />
                      <span className="min-w-0">
                        <b className="block font-semibold">{s.service}</b>
                        <small className="cb-faint block text-xs">{s.region}</small>
                      </span>
                    </span>
                  </td>
                  <td className="px-3.5 py-1.5 text-right whitespace-nowrap max-md:hidden">{formatCount(s.current.requests)}</td>
                  <td className="px-3.5 py-1.5 text-right font-semibold whitespace-nowrap">
                    {formatPercent(s.current.errorRate)}
                    <span className="block text-left sm:hidden">
                      <StatusDot status={s.status} />
                    </span>
                  </td>
                  <td className="px-3.5 py-1.5 text-right whitespace-nowrap max-sm:hidden">{s.current.p95Ms === null ? 'n/a' : formatMs(s.current.p95Ms)}</td>
                  <td className="px-3.5 py-1.5 text-right whitespace-nowrap max-lg:hidden">{formatDollars(s.current.costUsd)}</td>
                  <td className="py-1.5 pr-5 pl-3.5 whitespace-nowrap max-sm:hidden">
                    <StatusDot status={s.status} />
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {!shown.length && (
            <div className="cb-muted grid place-items-center gap-1.5 px-4 py-14 text-center">
              <b className="font-semibold text-[var(--cb-text)]">No services here</b>
              <span>Try another status or clear the search.</span>
            </div>
          )}
        </div>
      </Land>
    </div>
  )
})

export function ServiceSheet({ data, service, onClose, onFocus }: { data: DashboardResponse; service: string | null; onClose: () => void; onFocus: (service: string) => void }) {
  const summary = data.byService.find((s) => s.service === service)
  const days = service ? dailySeries(data, service) : []
  const fixes = data.issues.filter((issue) => issue.service === service)
  const alert = data.alerts.find((a) => a.service === service)
  const worstDay = Math.max(...days.map((d) => d.errorRate), Number.EPSILON)
  return (
    <Sheet
      open={Boolean(summary)}
      onClose={onClose}
      title={summary?.service ?? 'Service'}
      footer={
        summary && (
          <button
            type="button"
            className="cb-btn cb-btn-ink"
            onClick={() => {
              onFocus(summary.service)
              onClose()
            }}
          >
            Focus dashboard on {summary.service}
          </button>
        )
      }
    >
      {summary && (
        <>
          <div className="cb-faint flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
            <StatusDot status={summary.status} />
            <span>{summary.region}</span>
            <span>{periodLabel(data)}</span>
          </div>
          {alert && (
            <div className="rounded-[14px] bg-[var(--cb-down-soft)] p-3.5 text-[13px] text-[var(--cb-down)]">
              <b className="font-semibold">Degrading.</b> Last 7 days against the 7 before: {alert.reasons.join(', ')}.
            </div>
          )}
          <section className="grid grid-cols-2 gap-3" aria-label="Key numbers">
            {(['errorRate', 'p95Ms', 'requests', 'costUsd'] satisfies MetricKey[]).map((key) => {
              const now = summary.current[key]
              return (
                <div key={key} className="cb-well grid gap-1 rounded-[14px] p-3.5">
                  <h3 className="cb-faint text-xs font-semibold">{METRICS[key].label}</h3>
                  <p className="text-[20px] font-semibold tracking-[-0.02em]">{now === null ? 'n/a' : METRICS[key].format(now)}</p>
                  <div>
                    <MetricDelta metric={key} current={summary.current} previous={summary.previous} />
                  </div>
                </div>
              )
            })}
          </section>
          <section className="grid gap-3 border-t border-[var(--cb-line)] pt-[18px]" aria-label="Daily">
            <h3 className="text-[15px] font-semibold">Day by day</h3>
            <ul className="m-0 grid list-none gap-2 p-0">
              {days.map((d) => (
                <li key={d.date} className="grid grid-cols-[64px_1fr_auto] items-center gap-3 text-[13px]">
                  <span className="cb-faint">{shortDate(d.date)}</span>
                  <span className="cb-well h-2 overflow-hidden rounded-full">
                    <motion.span
                      className="block h-full origin-left rounded-full bg-[var(--cb-primary)]"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: Math.min(1, d.errorRate / worstDay) }}
                      transition={{ duration: 0.8, ease: EXPO, delay: 0.25 }}
                    />
                  </span>
                  <span className="font-semibold">{formatPercent(d.errorRate)}</span>
                </li>
              ))}
            </ul>
          </section>
          {fixes.length > 0 && (
            <section className="grid gap-3 border-t border-[var(--cb-line)] pt-[18px]" aria-label="Data fixes">
              <h3 className="text-[15px] font-semibold">Data fixes for this service</h3>
              <ul className="m-0 grid list-none gap-3 p-0">
                {fixes.map((fix) => (
                  <li key={`${fix.kind}-${fix.date}`} className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 flex-none rounded-full bg-[var(--cb-primary)]" aria-hidden="true" />
                    <span className="grid">
                      <b className="text-[13.5px] font-semibold">{FIX_COPY[fix.kind].title}</b>
                      <small className="cb-faint text-xs">
                        {shortDate(fix.date)} · {fix.detail}
                      </small>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </Sheet>
  )
}

const FIX_COPY: Record<IssueKind, { title: string; icon: LucideIcon }> = {
  relabeled: { title: 'Mislabeled row corrected', icon: Tag },
  duplicate: { title: 'Duplicate row removed', icon: Copy },
  conflict: { title: 'Conflicting row ignored', icon: GitMerge },
  negative_cost: { title: 'Negative cost left out', icon: DollarSign },
  missing_p95: { title: 'Missing p95 left empty', icon: TimerOff },
  missing_day: { title: 'Day with no data', icon: CircleOff },
  invalid_row: { title: 'Invalid row dropped', icon: TriangleAlert },
  unsorted: { title: 'Rows sorted by date', icon: ArrowDownUp },
}

export const FixesView = memo(function FixesView({ issues, onOpen }: { issues: DataIssue[]; onOpen: (service: string) => void }) {
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(320px,1fr)_minmax(0,2fr)]">
      <Land i={0} className="cb-pane flex flex-col p-3 sm:p-4" label="About the data">
        <div className="cb-callout relative overflow-hidden rounded-[18px] p-5 sm:p-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[12.5px] font-semibold">
            {issues.length} {issues.length === 1 ? 'fix' : 'fixes'} applied
          </span>
          <h2 className="mt-4 text-[26px] leading-[1.12] font-semibold tracking-[-0.03em] sm:text-[30px]">Every number here is computed after these fixes</h2>
          <p className="mt-2 text-[15px] leading-[1.45] text-white/80">The raw file had a few rough edges. Nothing was changed silently.</p>
        </div>
        <ul className="m-0 mt-5 grid list-none gap-3.5 px-1.5 pb-1.5 text-[14.5px] leading-[1.5] font-medium">
          {[
            'A mislabeled row is relabeled, so no service is counted twice.',
            'An exact duplicate is removed.',
            'A negative cost is left out rather than guessed.',
            'Missing p95 values stay empty, never zero.',
            'Rows are sorted by date before any range is computed.',
          ].map((line, i) => (
            <motion.li key={line} className="flex gap-3" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EXPO, delay: 0.2 + i * 0.06 }}>
              <span aria-hidden="true" className="mt-[8px] h-2.5 w-2.5 flex-none rounded-full bg-[var(--cb-primary)]" />
              {line}
            </motion.li>
          ))}
        </ul>
      </Land>
      <Land i={1} className="cb-pane overflow-hidden" label="Fixes">
        <ul className="m-0 grid list-none p-0">
          {issues.map((issue, i) => {
            const { title, icon: Icon } = FIX_COPY[issue.kind]
            return (
              <motion.li key={`${issue.kind}-${issue.date}-${issue.service}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: CALM, delay: 0.15 + i * 0.05 }}>
                <button type="button" onClick={() => onOpen(issue.service)} className="cb-row flex w-full items-start gap-3.5 border-b border-[var(--cb-line)] px-5 py-4 text-left last:border-b-0">
                  <span className="cb-well grid h-10 w-10 flex-none place-items-center rounded-[12px]">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <b className="font-semibold">{title}</b>
                    <small className="cb-faint text-[12.5px]">{issue.detail}</small>
                  </span>
                  <span className="cb-faint text-right text-[12.5px] whitespace-nowrap">
                    {issue.service}
                    <br />
                    {shortDate(issue.date)}
                  </span>
                </button>
              </motion.li>
            )
          })}
        </ul>
      </Land>
    </div>
  )
})
