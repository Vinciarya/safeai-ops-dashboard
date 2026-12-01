import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from 'motion/react'
import { memo, useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { DashboardResponse } from '../../../server/src/types.ts'
import { formatCount, formatMs, formatPercent, shortDate } from './metrics'
import { CALM, EXPO, IN_OUT } from './motion'
import { Count, InfoDot, Segmented } from './ui'
import { useSize } from './useSize'

const fillY = (v: number, max: number) => (1 - Math.min(1, max ? v / max : 0)) * 100

export function MiniBars({ values, delay }: { values: number[]; delay: number }) {
  const max = Math.max(...values, Number.EPSILON)
  return (
    <span className="flex h-[42px] items-stretch gap-[5px]">
      {values.map((v, i) => (
        <span key={i} className="cb-well relative w-[13px] overflow-hidden rounded-[5px]">
          <motion.span
            className="absolute inset-0 rounded-[5px]"
            style={{ background: i === values.length - 1 ? 'var(--cb-primary)' : 'var(--cb-c2)' }}
            initial={{ y: '100%' }}
            animate={{ y: `${fillY(v * 0.92, max)}%` }}
            transition={{ duration: 1, ease: EXPO, delay: delay + i * 0.08 }}
          />
        </span>
      ))}
    </span>
  )
}

export function Spark({ values, delay }: { values: number[]; delay: number }) {
  const id = useId().replace(/:/g, '')
  if (values.length < 2) return null
  const lo = Math.min(...values) * 0.9
  const hi = Math.max(...values)
  const span = hi - lo || 1
  const xy: [number, number][] = values.map((v, i) => [4 + i * (76 / (values.length - 1)), 34 - ((v - lo) / span) * 28])
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const end = xy[xy.length - 1] ?? [80, 20]
  return (
    <svg viewBox="0 0 84 40" className="h-10 w-[84px] overflow-visible">
      <defs>
        <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--cb-c1)', stopOpacity: 0.28 }} />
          <stop offset="1" style={{ stopColor: 'var(--cb-c1)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <motion.path d={`${line} L80 40 L4 40 Z`} fill={`url(#${id}g)`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: delay + 0.6 }} />
      <motion.path d={line} fill="none" stroke="var(--cb-c1)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.3, ease: IN_OUT, delay }} />
      <motion.circle cx={end[0]} cy={end[1]} r={3.2} fill="var(--cb-surface)" stroke="var(--cb-c1)" strokeWidth={2.2} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.5, ease: CALM, delay: delay + 1.15 }} />
    </svg>
  )
}

export function MiniRing({ share, delay }: { share: number; delay: number }) {
  return (
    <span className="relative h-[46px] w-[46px]">
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90">
        <circle cx="22" cy="22" r="17" fill="none" strokeWidth={5} stroke="var(--cb-well)" />
        <motion.circle cx="22" cy="22" r="17" fill="none" strokeWidth={5} stroke="var(--cb-c3)" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: share }} transition={{ duration: 1.4, ease: IN_OUT, delay }} />
      </svg>
      <b className="absolute inset-0 grid place-items-center text-[11px] font-semibold">
        <Count value={share * 100} format={(n) => `${Math.round(n)}%`} duration={1.4} delay={delay} />
      </b>
    </span>
  )
}

export function Equaliser({ values, delay }: { values: number[]; delay: number }) {
  const max = Math.max(...values, Number.EPSILON)
  return (
    <span className="flex h-[42px] items-stretch gap-[3px]">
      {values.map((v, i) => (
        <span key={i} className="cb-well relative w-[5px] overflow-hidden rounded-[3px]">
          <motion.span
            className="absolute inset-0 rounded-[3px]"
            style={{ background: i === values.length - 1 ? 'var(--cb-primary)' : 'var(--cb-c2)' }}
            initial={{ y: '100%' }}
            animate={{ y: `${fillY(v, max)}%` }}
            transition={{ duration: 0.9, ease: EXPO, delay: delay + i * 0.04 }}
          />
        </span>
      ))}
    </span>
  )
}

const TICKS = 31
const GAUGE_ARC = 'M30 125 A90 90 0 0 1 210 125'
const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const a = Math.PI - (i / (TICKS - 1)) * Math.PI
  const r2 = i % 5 === 0 ? 113 : 109
  return { x1: 120 + 104 * Math.cos(a), y1: 125 - 104 * Math.sin(a), x2: 120 + r2 * Math.cos(a), y2: 125 - r2 * Math.sin(a) }
})

export function Gauge({ healthy, total }: { healthy: number; total: number }) {
  const id = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const score = total ? (healthy / total) * 100 : 0
  const v = useMotionValue(0)
  const first = useRef(true)
  useEffect(() => {
    if (reduce) {
      v.set(score)
      return
    }
    const controls = animate(v, score, { duration: 1.7, delay: first.current ? 0.45 : 0, ease: IN_OUT })
    first.current = false
    return () => controls.stop()
  }, [score, reduce, v])
  const length = useTransform(v, (x) => x / 100)
  const kx = useTransform(v, (x) => 120 + 90 * Math.cos(Math.PI - (x / 100) * Math.PI))
  const ky = useTransform(v, (x) => 125 - 90 * Math.sin(Math.PI - (x / 100) * Math.PI))
  const [lit, setLit] = useState(-1)
  useMotionValueEvent(v, 'change', (x) => {
    const n = x > 0.5 ? Math.round((x / 100) * (TICKS - 1)) : -1
    setLit((p) => (p === n ? p : n))
  })
  return (
    <div className="relative mx-auto mt-0.5 w-full max-w-[290px]">
      <svg viewBox="0 0 240 136" className="block h-auto w-full overflow-visible" role="img" aria-label={`${healthy} of ${total} services healthy`}>
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" style={{ stopColor: 'var(--cb-c2)' }} />
            <stop offset=".55" style={{ stopColor: 'var(--cb-c1)' }} />
            <stop offset="1" style={{ stopColor: 'var(--cb-c4)' }} />
          </linearGradient>
        </defs>
        {TICK_LINES.map((tick, i) => (
          <line key={i} {...tick} stroke="var(--cb-primary)" strokeWidth={2} strokeLinecap="round" style={{ opacity: i <= lit ? 0.85 : 0.14, transition: 'opacity .25s' }} />
        ))}
        <path d={GAUGE_ARC} fill="none" stroke="var(--cb-well)" strokeWidth={16} strokeLinecap="round" />
        <motion.path d={GAUGE_ARC} fill="none" stroke={`url(#${id}g)`} strokeWidth={16} strokeLinecap="round" style={{ pathLength: length }} />
        <motion.circle r={10} cx={kx} cy={ky} fill="var(--cb-surface)" stroke="var(--cb-primary)" strokeWidth={3} />
        <motion.circle r={4} cx={kx} cy={ky} fill="var(--cb-primary)" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-0.5">
        <p className="flex items-baseline gap-1.5">
          <b className="text-[34px] leading-none font-semibold tracking-[-0.035em]">{healthy}</b>
          <span className="cb-faint text-[18px] font-semibold">/ {total}</span>
        </p>
        <small className="cb-faint text-xs">services healthy</small>
      </div>
    </div>
  )
}

type DailyMetric = 'requests' | 'errorRate' | 'p95'

const DAILY_METRICS: { id: DailyMetric; label: string }[] = [
  { id: 'requests', label: 'Requests' },
  { id: 'errorRate', label: 'Error rate' },
  { id: 'p95', label: 'p95' },
]

function niceMax(value: number): number {
  if (value <= 0) return 1
  const magnitude = 10 ** Math.floor(Math.log10(value))
  const step = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => s * magnitude >= value) ?? 10
  return step * magnitude
}

export type Day = { date: string; requests: number; errors: number; errorRate: number; p95: number | null; costUsd: number }

const DAILY_FORMAT: Record<DailyMetric, (n: number) => string> = {
  requests: formatCount,
  errorRate: (n) => `${(n * 100).toFixed(1)}%`,
  p95: (n) => `${Math.round(n)} ms`,
}

export function DailyChart({ days }: { days: Day[] }) {
  const [metric, setMetric] = useState<DailyMetric>('requests')
  const last = Math.max(0, days.length - 1)
  const [pinned, setPinned] = useState(last)
  const [shown, setShown] = useState(last)
  const [capKey, setCapKey] = useState(0)
  const [entered, setEntered] = useState(false)
  const { ref: plotRef, size } = useSize<HTMLDivElement>()
  const colsRef = useRef<HTMLDivElement>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const reduce = useReducedMotion()
  useEffect(() => {
    const timer = window.setTimeout(() => setEntered(true), reduce ? 0 : 1500)
    return () => window.clearTimeout(timer)
  }, [reduce])
  const valueOf = (d: Day | undefined) => (d ? (metric === 'requests' ? d.requests : metric === 'errorRate' ? d.errorRate : (d.p95 ?? 0)) : 0)
  const values = days.map(valueOf)
  const max = niceMax(Math.max(...values, 0) * 1.04)
  const known = values.filter((v) => v > 0)
  const avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0
  const total = days.reduce((sum, d) => sum + d.requests, 0)
  const cols = Math.max(1, days.length)
  const current = Math.min(shown, last)
  const day = days[current]
  const before = days[current - 1]
  const v = valueOf(day)
  const change = before && valueOf(before) ? (v - valueOf(before)) / valueOf(before) : null
  const height = size.h || 238
  const tipY = Math.max(-10, (height * fillY(v, max)) / 100 - 110)
  const format = DAILY_FORMAT[metric]
  const nearest = (x: number) => {
    const box = colsRef.current?.getBoundingClientRect()
    if (!box || !box.width) return current
    return Math.max(0, Math.min(last, Math.floor(((x - box.left) / box.width) * cols)))
  }
  const onKey = (i: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1
    if (n < 0 || n > last) return
    e.preventDefault()
    setPinned(n)
    setShown(n)
    buttons.current[n]?.focus()
  }
  const glide = entered ? { duration: 0.55, ease: EXPO } : { duration: 0.7, ease: EXPO, delay: 1.5 }
  const labelEvery = cols > 16 ? 5 : cols > 10 ? 2 : 1
  return (
    <>
      <header className="mb-3.5 flex min-h-8 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          Daily traffic <InfoDot text="Each bar is one day in the selected period, summed over the selected services." />
        </h2>
        <span className="cb-faint text-[12.5px] max-sm:order-3 max-sm:w-full">{formatCount(total)} requests in the period</span>
        <div className="ml-auto">
          <Segmented small label="Metric" items={DAILY_METRICS} value={metric} onChange={setMetric} />
        </div>
      </header>
      <div className="relative pb-7">
        <div ref={plotRef} className="relative h-[238px] max-sm:h-[210px]">
          <div className="absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="relative h-0 pl-12 max-sm:pl-[42px]">
                <motion.i className="block origin-left border-t border-dashed border-[var(--cb-line-2)]" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 1.1, ease: EXPO, delay: 0.55 + i * 0.06 }} />
                <span className="cb-faint absolute -top-2 left-0 w-10 text-right text-[11px] max-sm:w-9">
                  <Count value={max * (1 - i / 4)} format={(n) => (n <= 0 ? '0' : format(n))} duration={0.9} />
                </span>
              </div>
            ))}
          </div>
          <motion.div
            className="pointer-events-none absolute top-0 right-0 left-12 z-[2] h-0 border-t-[1.5px] border-dashed border-[var(--cb-c4)] max-sm:left-[42px]"
            initial={{ opacity: 0, y: height }}
            animate={{ opacity: 1, y: height * (1 - avg / max) }}
            transition={{ duration: 1, ease: EXPO, delay: entered ? 0.15 : 1.3 }}
            aria-hidden="true"
          >
            <span className="absolute -top-[21px] right-0 rounded-md bg-[var(--cb-sea-soft)] px-[7px] py-px text-[11px] font-semibold text-[var(--cb-sea)]">avg {format(avg)}</span>
          </motion.div>
          <div
            ref={colsRef}
            role="group"
            aria-label="Daily values. Use the arrow keys to read each day."
            className="absolute inset-y-0 right-0 left-12 grid max-sm:left-[42px]"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse') return
              const i = nearest(e.clientX)
              if (i !== current) setShown(i)
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') setShown(pinned)
            }}
            onClick={(e) => {
              const i = nearest(e.clientX)
              setPinned(i)
              setShown(i)
              setCapKey((k) => k + 1)
            }}
          >
            <motion.div
              className="pointer-events-none absolute inset-y-0 left-0 z-[1] flex justify-center"
              style={{ width: `calc(100% / ${cols})` }}
              initial={{ x: '0%', opacity: 0 }}
              animate={{ x: `${current * 100}%`, opacity: 1 }}
              transition={{ x: glide, opacity: { duration: 0.3, delay: entered ? 0 : 1.4 } }}
              aria-hidden="true"
            >
              <span className="relative h-full w-[min(30px,66%)] overflow-hidden rounded-full">
                <motion.span
                  className="cb-lens absolute inset-0 rounded-full"
                  initial={{ y: '100%' }}
                  animate={{ y: `${fillY(v, max)}%` }}
                  transition={entered ? { duration: 0.6, ease: EXPO } : { duration: 0.8, ease: EXPO, delay: 1.5 }}
                >
                  <motion.span
                    key={capKey}
                    className="absolute top-[7px] left-1/2 -ml-[5px] h-2.5 w-2.5 rounded-full bg-white shadow-[0_0_0_4px_rgba(255,255,255,.3)]"
                    initial={{ scale: capKey ? 1.8 : 1 }}
                    animate={{ scale: 1 }}
                    transition={{ duration: 0.6, ease: CALM }}
                  />
                </motion.span>
              </span>
            </motion.div>
            {days.map((d, i) => (
              <button
                key={d.date}
                ref={(el) => {
                  buttons.current[i] = el
                }}
                type="button"
                tabIndex={i === pinned ? 0 : -1}
                aria-label={`${shortDate(d.date)}: ${format(valueOf(d))}`}
                onFocus={() => setShown(i)}
                onBlur={() => setShown(pinned)}
                onKeyDown={onKey(i)}
                className="group relative flex h-full justify-center rounded-[10px] focus-visible:outline-offset-[-2px]"
              >
                <span className="relative h-full w-[min(30px,66%)] overflow-hidden rounded-full">
                  <motion.span
                    className="cb-hatch absolute inset-0 rounded-full"
                    initial={{ y: '100%' }}
                    animate={{ y: `${fillY(valueOf(d), max)}%` }}
                    transition={{ duration: entered ? 0.77 : 1.1, ease: EXPO, delay: (entered ? 0.05 : 0.55) + i * (entered ? 0.02 : 0.03) }}
                  />
                </span>
                {(i % labelEvery === 0 || i === last) && (
                  <motion.span
                    className={`absolute -bottom-[25px] text-[11px] whitespace-nowrap transition-colors ${i === current ? 'font-semibold' : 'cb-faint'}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.5 + i * 0.02 }}
                  >
                    {shortDate(d.date)}
                  </motion.span>
                )}
              </button>
            ))}
            <motion.div
              className="pointer-events-none absolute top-0 left-0 z-[3]"
              style={{ width: `calc(100% / ${cols})` }}
              initial={{ x: '0%', y: tipY, opacity: 0, scale: 0.9 }}
              animate={{ x: `${current * 100}%`, y: tipY, opacity: 1, scale: 1 }}
              transition={{ x: glide, y: glide, opacity: { duration: 0.4, delay: entered ? 0 : 1.95 }, scale: { duration: 0.5, ease: CALM, delay: entered ? 0 : 1.95 } }}
              aria-hidden="true"
            >
              <motion.div
                className="cb-tip absolute top-0 left-1/2 min-w-[172px] rounded-xl px-3 py-2.5 text-xs"
                initial={false}
                animate={{ x: `-${10 + (last ? current / last : 0) * 80}%` }}
                transition={glide}
              >
                <p className="mb-[7px] font-semibold">{day ? shortDate(day.date) : ''}</p>
                <dl className="m-0 grid gap-1">
                  <div className="flex justify-between gap-[18px]">
                    <dt className="opacity-70">Requests</dt>
                    <dd className="m-0 font-semibold">{formatCount(day?.requests ?? 0)}</dd>
                  </div>
                  <div className="flex justify-between gap-[18px]">
                    <dt className="opacity-70">Error rate</dt>
                    <dd className="m-0 font-semibold">{formatPercent(day?.errorRate ?? 0)}</dd>
                  </div>
                  <div className="flex justify-between gap-[18px]">
                    <dt className="opacity-70">Avg p95</dt>
                    <dd className="m-0 font-semibold">{day?.p95 == null ? 'n/a' : formatMs(day.p95)}</dd>
                  </div>
                  <div className="flex justify-between gap-[18px]">
                    <dt className="opacity-70">vs day before</dt>
                    <dd className={`m-0 font-semibold ${change === null ? '' : (metric === 'requests' ? change >= 0 : change <= 0) ? 'is-up' : 'is-down'}`}>
                      {change === null ? '—' : `${change >= 0 ? '+' : '−'}${Math.abs(change * 100).toFixed(1)}%`}
                    </dd>
                  </div>
                </dl>
              </motion.div>
            </motion.div>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {day ? `${shortDate(day.date)}: ${format(v)}` : ''}
        </p>
      </div>
    </>
  )
}

const HeatCell = memo(function HeatCell({
  service,
  date,
  level,
  active,
  delay,
  onHover,
}: {
  service: string
  date: string
  level: number
  active: boolean
  delay: number
  onHover: (service: string, date: string, cell: DOMRect) => void
}) {
  return (
    <span className="h-7 max-md:h-[22px]" onPointerEnter={(e: PointerEvent<HTMLSpanElement>) => onHover(service, date, e.currentTarget.getBoundingClientRect())}>
      <motion.i
        className="block h-full rounded-[8px] max-md:rounded-[6px]"
        style={{
          background: `var(--cb-heat-${level})`,
          boxShadow: active ? '0 0 0 2px var(--cb-surface), 0 0 0 3.5px var(--cb-primary)' : undefined,
          transition: 'background-color .35s, box-shadow .2s',
        }}
        initial={{ scale: 0.3, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.7, ease: CALM, delay }}
      />
    </span>
  )
})

export function Heatmap({ data }: { data: DashboardResponse }) {
  const days = [...new Set(data.rows.map((row) => row.date))]
  const services = data.byService.map((s) => s.service)
  const rate = new Map(data.rows.map((row) => [`${row.service}|${row.date}`, row.requests ? row.errors / row.requests : 0]))
  const max = Math.max(...rate.values(), Number.EPSILON)
  const level = (v: number) => (v <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * 4)))
  const [hot, setHot] = useState<{ service: string; date: string; x: number; y: number } | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const worst = [...rate.entries()].sort((a, b) => b[1] - a[1])[0]
  const onHover = useCallback((service: string, date: string, cell: DOMRect) => {
    const card = cardRef.current?.getBoundingClientRect()
    if (card) setHot({ service, date, x: cell.left - card.left + cell.width / 2, y: cell.top - card.top })
  }, [])
  return (
    <div ref={cardRef} className="relative">
      <header className="mb-3.5 flex min-h-8 items-center gap-2.5">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          Errors by service <InfoDot text="Share of failed requests for each service on each day. Darker is worse." />
        </h2>
        <div className="cb-faint ml-auto flex items-center gap-1 text-[11px]" aria-hidden="true">
          <span className="mx-[3px]">0%</span>
          {[0, 1, 2, 3, 4].map((l) => (
            <i key={l} className={`h-3.5 w-3.5 rounded ${l >= 3 ? 'max-sm:hidden' : ''}`} style={{ background: `var(--cb-heat-${l})` }} />
          ))}
          <span className="mx-[3px]">{formatPercent(max)}</span>
        </div>
      </header>
      <div
        className="grid items-center gap-[5px]"
        style={{ gridTemplateColumns: `minmax(72px, 104px) repeat(${days.length}, minmax(0, 1fr))` }}
        role="img"
        aria-label={worst ? `Worst: ${worst[0].replace('|', ' on ')} at ${formatPercent(worst[1])} errors` : 'Errors by service'}
        onPointerLeave={() => setHot(null)}
      >
        <span />
        {days.map((d, i) => (
          <span key={d} className="cb-faint text-center text-[10px] whitespace-nowrap">
            {days.length <= 10 || i % 5 === 0 ? shortDate(d) : ''}
          </span>
        ))}
        {services.map((service, r) => (
          <div key={service} className="contents">
            <span className="cb-faint truncate text-[11px]">{service}</span>
            {days.map((date, c) => (
              <HeatCell
                key={date}
                service={service}
                date={date}
                level={level(rate.get(`${service}|${date}`) ?? 0)}
                active={hot?.service === service && hot.date === date}
                delay={0.6 + (r * days.length + c) * (0.6 / (services.length * days.length))}
                onHover={onHover}
              />
            ))}
          </div>
        ))}
      </div>
      <AnimatePresence>
        {hot && (
          <motion.div
            className="cb-tip pointer-events-none absolute top-0 left-0 z-[3] grid gap-px rounded-[10px] px-[11px] py-[7px] text-xs whitespace-nowrap"
            initial={{ opacity: 0, scale: 0.94, x: hot.x, y: hot.y - 52 }}
            animate={{ opacity: 1, scale: 1, x: hot.x, y: hot.y - 52 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ x: { duration: 0.35, ease: CALM }, y: { duration: 0.35, ease: CALM }, default: { duration: 0.25, ease: CALM } }}
            style={{ translateX: '-50%' }}
            aria-hidden="true"
          >
            <b className="font-semibold">{formatPercent(rate.get(`${hot.service}|${hot.date}`) ?? 0)} errors</b>
            <span className="opacity-70">
              {hot.service}, {shortDate(hot.date)}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

const GAP = 1.4

export function Donut({ data }: { data: DashboardResponse }) {
  const ranked = [...data.byService].sort((a, b) => b.current.requests - a.current.requests)
  const top = ranked.slice(0, 3).map((s) => ({ label: s.service, value: s.current.requests }))
  const rest = ranked.slice(3).reduce((sum, s) => sum + s.current.requests, 0)
  const parts = rest > 0 ? [...top, { label: 'Other services', value: rest }] : top
  const total = parts.reduce((sum, p) => sum + p.value, 0) || 1
  const [focus, setFocus] = useState(-1)
  const lengths = parts.map((p) => (p.value / total) * 100)
  const segments = lengths.map((len, i) => ({ start: lengths.slice(0, i).reduce((sum, l) => sum + l, 0), len }))
  const shown = parts[Math.max(0, focus)]
  return (
    <>
      <header className="mb-3.5 flex min-h-8 items-center">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">
          Where requests go <InfoDot text="Requests in the selected period, the three busiest services and everything else." />
        </h2>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_168px] items-center gap-[18px] max-sm:grid-cols-1">
        <div className="min-w-0">
          <p className="text-[26px] leading-[1.1] font-semibold tracking-[-0.025em]">
            <Count value={total} format={formatCount} duration={1.3} delay={0.8} />
          </p>
          <p className="cb-faint mt-1.5 text-[12.5px]">requests in the period</p>
          <ul className="m-0 mt-3.5 grid list-none gap-0.5 p-0">
            {parts.map((part, i) => (
              <li key={part.label}>
                <button
                  type="button"
                  aria-pressed={focus === i}
                  aria-label={`${part.label}: ${formatCount(part.value)} (${Math.round((part.value / total) * 100)}%)`}
                  onPointerEnter={() => setFocus(i)}
                  onPointerLeave={() => setFocus(-1)}
                  onFocus={() => setFocus(i)}
                  onBlur={() => setFocus(-1)}
                  onClick={() => setFocus((f) => (f === i ? -1 : i))}
                  className={`-ml-2 flex w-full items-center gap-[9px] rounded-[9px] px-2 py-1.5 transition-[background-color,opacity] duration-200 hover:bg-[var(--cb-well)] ${focus >= 0 && focus !== i ? 'opacity-40' : ''}`}
                >
                  <i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: `var(--cb-c${i + 1})` }} />
                  <span className="cb-muted flex-1 text-left text-[12.5px]">{part.label}</span>
                  <b className="text-[12.5px] font-semibold">{formatCount(part.value)}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative aspect-square w-[168px] max-sm:row-start-1 max-sm:w-40 max-sm:justify-self-center">
          <svg viewBox="0 0 160 160" className="block h-full w-full overflow-visible" role="img" aria-label="Requests by service">
            <circle cx="80" cy="80" r="62" fill="none" stroke="var(--cb-well)" strokeWidth={20} />
            {segments.map((s, i) => (
              <motion.circle
                key={i}
                cx="80"
                cy="80"
                r="62"
                fill="none"
                strokeWidth={20}
                stroke={`var(--cb-c${i + 1})`}
                className="cursor-pointer"
                onPointerEnter={() => setFocus(i)}
                onPointerLeave={() => setFocus(-1)}
                initial={{ pathLength: 0, rotate: -90 }}
                animate={{ pathLength: Math.max(0, s.len - GAP) / 100, rotate: -90 + (s.start + GAP / 2) * 3.6, opacity: focus < 0 || focus === i ? 1 : 0.32, scale: focus === i ? 1.06 : 1 }}
                transition={{ pathLength: { duration: 1.1, ease: IN_OUT, delay: 0.7 + i * 0.18 }, rotate: { duration: 1.1, ease: IN_OUT, delay: 0.7 + i * 0.18 }, default: { duration: 0.45, ease: CALM } }}
                style={{ originX: '50%', originY: '50%' }}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <b className="text-[26px] leading-[1.1] font-semibold tracking-[-0.03em]">{shown ? `${Math.round((shown.value / total) * 100)}%` : ''}</b>
            <small className="cb-faint text-xs">{shown?.label}</small>
          </div>
        </div>
      </div>
    </>
  )
}
