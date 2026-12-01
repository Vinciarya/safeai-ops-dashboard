import { AnimatePresence, MotionConfig, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { ArrowUp, Grid3x3, LayoutGrid, Moon, Sun, Wrench } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { DashboardResponse, DataIssue, Kpis } from '../../../server/src/types.ts'
import { addDays, compare, dailyKpis, formatCount, formatDollars, formatMs, formatPercent, METRICS, shortDate, type MetricKey } from '../dashboard/metrics'
import { useDashboard, type DashboardQuery } from '../dashboard/useDashboard'
import './previews.css'

type Theme = 'light' | 'dark'

type Tone = 'sky' | 'mint' | 'lemon' | 'coral'

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]
const IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1]
const CALM: [number, number, number, number] = [0.22, 1, 0.36, 1]

const PERIODS = [
  { id: '7', label: '7 days', days: 7 },
  { id: '14', label: '14 days', days: 14 },
  { id: '30', label: '30 days', days: 30 },
]

const TILES: { key: MetricKey; tone: Tone; visual: 'bars' | 'spark' | 'eq' }[] = [
  { key: 'errorRate', tone: 'sky', visual: 'bars' },
  { key: 'p95Ms', tone: 'mint', visual: 'spark' },
  { key: 'requests', tone: 'lemon', visual: 'eq' },
  { key: 'costUsd', tone: 'coral', visual: 'bars' },
]

function Count({ value, format, delay = 0 }: { value: number; format: (n: number) => string; delay?: number }) {
  const reduce = useReducedMotion()
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => format(v))
  useEffect(() => {
    if (reduce) {
      mv.set(value)
      return
    }
    const controls = animate(mv, value, { duration: 1.2, delay, ease: [0.33, 1, 0.68, 1] })
    return () => controls.stop()
  }, [value, delay, reduce, mv])
  return <motion.span>{text}</motion.span>
}

function Delta({ metric, now, before }: { metric: MetricKey; now: number | null; before: number | null }) {
  const { verdict, direction, text } = compare({ key: metric, now, before })
  return (
    <span className={`st-delta ${verdict === 'worse' ? 'is-worse' : verdict === 'better' ? '' : 'is-flat'}`}>
      {direction !== 'none' && <ArrowUp size={12} strokeWidth={2.4} aria-hidden className={direction === 'down' ? 'rotate-180' : ''} />}
      {text}
    </span>
  )
}

function Segmented({ items, value, onChange, label }: { items: { id: string; label: string }[]; value: string | undefined; onChange: (id: string) => void; label: string }) {
  const index = items.findIndex((item) => item.id === value)
  const step = (event: KeyboardEvent<HTMLDivElement>) => {
    const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!offset) return
    event.preventDefault()
    const next = items[(Math.max(0, index) + offset + items.length) % items.length]
    if (next) onChange(next.id)
  }
  return (
    <div role="tablist" aria-label={label} onKeyDown={step} className="st-well relative inline-grid auto-cols-fr grid-flow-col rounded-full p-[3px]">
      {index >= 0 && (
        <span className="pointer-events-none absolute inset-y-[3px] left-[3px]" style={{ width: `calc((100% - 6px) / ${items.length})` }} aria-hidden>
          <motion.span
            className="block h-full rounded-full bg-[var(--st-glass-3)] shadow-[0_2px_8px_rgba(20,40,56,.1)]"
            initial={false}
            animate={{ x: `${index * 100}%` }}
            transition={{ duration: 0.5, ease: EXPO }}
          />
        </span>
      )}
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={item.id === value}
          tabIndex={item.id === value || (index < 0 && item === items[0]) ? 0 : -1}
          onClick={() => onChange(item.id)}
          className={`relative z-[1] h-8 rounded-full px-3.5 text-[12.5px] font-semibold whitespace-nowrap transition-colors ${item.id === value ? '' : 'st-muted hover:text-[var(--st-text)]'}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}

function RiseTitle({ text }: { text: string }) {
  let n = 0
  return (
    <h1 aria-label={text} className="text-[28px] leading-[1.04] font-semibold tracking-[-0.025em] whitespace-nowrap lg:text-[36px]">
      {text.split(' ').map((word, wi, words) => (
        <span key={`${text}-${wi}`} aria-hidden>
          <span className="-mb-[.08em] inline-block overflow-hidden pb-[.08em] align-top">
            {[...word].map((char, ci) => {
              const delay = n++ * 0.02
              return (
                <motion.span key={ci} className="inline-block" initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ duration: 0.8, ease: EXPO, delay }}>
                  {char}
                </motion.span>
              )
            })}
          </span>
          {wi < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </h1>
  )
}

function Land({ i, className, children, label, id }: { i: number; className: string; children: ReactNode; label: string; id?: string }) {
  return (
    <motion.section
      id={id}
      aria-label={label}
      className={className}
      initial={{ opacity: 0, y: 26, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.9, ease: EXPO, delay: 0.05 + i * 0.07 }}
    >
      {children}
    </motion.section>
  )
}

function MiniBars({ values }: { values: number[] }) {
  const max = Math.max(...values, Number.EPSILON)
  return (
    <span className="flex h-[42px] items-stretch gap-[4px]">
      {values.map((v, i) => (
        <span key={i} className="st-well relative w-[9px] overflow-hidden rounded-[4px]">
          <motion.span
            className="absolute inset-0 rounded-[4px]"
            style={{ background: i === values.length - 1 ? 'var(--st-primary)' : 'var(--st-c2)' }}
            initial={{ y: '100%' }}
            animate={{ y: `${(1 - v / max) * 100}%` }}
            transition={{ duration: 1, ease: EXPO, delay: 0.45 + i * 0.05 }}
          />
        </span>
      ))}
    </span>
  )
}

function Spark({ values }: { values: number[] }) {
  const id = useId().replace(/:/g, '')
  if (values.length < 2) return null
  const lo = Math.min(...values) * 0.95
  const hi = Math.max(...values)
  const span = hi - lo || 1
  const xy: [number, number][] = values.map((v, i) => [4 + (i * 76) / (values.length - 1), 34 - ((v - lo) / span) * 28])
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const end = xy[xy.length - 1] ?? [80, 20]
  return (
    <svg viewBox="0 0 84 40" className="h-10 w-[84px] overflow-visible">
      <defs>
        <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--st-primary)', stopOpacity: 0.28 }} />
          <stop offset="1" style={{ stopColor: 'var(--st-primary)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <motion.path d={`${line} L80 40 L4 40 Z`} fill={`url(#${id}g)`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 1 }} />
      <motion.path d={line} fill="none" stroke="var(--st-primary)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.3, ease: IN_OUT, delay: 0.45 }} />
      <circle cx={end[0]} cy={end[1]} r={3.2} fill="var(--st-float)" stroke="var(--st-primary)" strokeWidth={2.2} />
    </svg>
  )
}

function Equaliser({ values }: { values: number[] }) {
  const max = Math.max(...values, Number.EPSILON)
  return (
    <span className="flex h-[42px] items-stretch gap-[3px]">
      {values.map((v, i) => (
        <span key={i} className="st-well relative w-[5px] overflow-hidden rounded-[3px]">
          <motion.span
            className="absolute inset-0 rounded-[3px]"
            style={{ background: i === values.length - 1 ? 'var(--st-primary)' : 'var(--st-c2)' }}
            initial={{ y: '100%' }}
            animate={{ y: `${(1 - v / max) * 100}%` }}
            transition={{ duration: 0.9, ease: EXPO, delay: 0.45 + i * 0.03 }}
          />
        </span>
      ))}
    </span>
  )
}

function KpiTile({ i, tone, metric, current, previous, series, visual }: { i: number; tone: Tone; metric: MetricKey; current: Kpis; previous: Kpis | null; series: number[]; visual: 'bars' | 'spark' | 'eq' }) {
  const now = current[metric]
  const before = previous?.[metric] ?? null
  const recent = series.slice(-10)
  return (
    <motion.article
      className={`st-tile st-${tone} grid min-w-0 gap-3 px-5 pt-[18px] pb-4`}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: CALM, delay: 0.27 + i * 0.08 }}
      whileHover={{ y: -3, transition: { duration: 0.45, ease: CALM } }}
    >
      <h2 className="st-muted text-[12.5px] font-semibold">{METRICS[metric].label}</h2>
      <div className="flex items-end justify-between gap-3">
        <div className="grid min-w-0 gap-2">
          <p className="text-[26px] leading-[1.1] font-semibold tracking-[-0.025em] whitespace-nowrap">
            {now === null ? 'n/a' : <Count value={now} format={METRICS[metric].format} delay={0.45} />}
          </p>
          <p className="st-faint flex flex-wrap items-center gap-1.5 text-[12.5px]">
            <Delta metric={metric} now={now} before={before} />
            <span className="max-sm:hidden">vs previous period</span>
          </p>
        </div>
        <div className="flex h-11 flex-none items-end justify-end max-sm:hidden" aria-hidden>
          {visual === 'bars' && <MiniBars values={recent} />}
          {visual === 'spark' && <Spark values={recent} />}
          {visual === 'eq' && <Equaliser values={recent} />}
        </div>
      </div>
    </motion.article>
  )
}

const TICKS = 31
const GAUGE_ARC = 'M30 125 A90 90 0 0 1 210 125'
const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const a = Math.PI - (i / (TICKS - 1)) * Math.PI
  const r2 = i % 5 === 0 ? 113 : 109
  return { x1: 120 + 104 * Math.cos(a), y1: 125 - 104 * Math.sin(a), x2: 120 + r2 * Math.cos(a), y2: 125 - r2 * Math.sin(a) }
})

function Gauge({ healthy, total }: { healthy: number; total: number }) {
  const id = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const score = total ? (healthy / total) * 100 : 0
  const v = useMotionValue(0)
  useEffect(() => {
    if (reduce) {
      v.set(score)
      return
    }
    const controls = animate(v, score, { duration: 1.7, delay: 0.45, ease: IN_OUT })
    return () => controls.stop()
  }, [score, reduce, v])
  const length = useTransform(v, (x) => x / 100)
  const kx = useTransform(v, (x) => 120 + 90 * Math.cos(Math.PI - (x / 100) * Math.PI))
  const ky = useTransform(v, (x) => 125 - 90 * Math.sin(Math.PI - (x / 100) * Math.PI))
  const lit = Math.round((score / 100) * (TICKS - 1))
  return (
    <div className="relative mx-auto w-full max-w-[290px]">
      <svg viewBox="0 0 240 136" className="block h-auto w-full overflow-visible" role="img" aria-label={`${healthy} of ${total} services healthy`}>
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" style={{ stopColor: 'var(--st-c2)' }} />
            <stop offset=".55" style={{ stopColor: 'var(--st-c1)' }} />
            <stop offset="1" style={{ stopColor: 'var(--st-c4)' }} />
          </linearGradient>
        </defs>
        {TICK_LINES.map((t, i) => (
          <line key={i} {...t} stroke="var(--st-primary)" strokeWidth={2} strokeLinecap="round" style={{ opacity: i <= lit ? 0.85 : 0.14 }} />
        ))}
        <path d={GAUGE_ARC} fill="none" stroke="var(--st-well)" strokeWidth={16} strokeLinecap="round" />
        <motion.path d={GAUGE_ARC} fill="none" stroke={`url(#${id}g)`} strokeWidth={16} strokeLinecap="round" style={{ pathLength: length }} />
        <motion.circle r={10} cx={kx} cy={ky} fill="var(--st-ocean)" stroke="var(--st-primary)" strokeWidth={3} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-0.5">
        <p className="text-[34px] leading-none font-semibold tracking-[-0.035em]">
          {healthy}
          <span className="st-faint text-[18px]"> / {total}</span>
        </p>
        <small className="st-faint text-xs">services healthy</small>
      </div>
    </div>
  )
}

function Heatmap({ data }: { data: DashboardResponse }) {
  const days = [...new Set(data.rows.map((row) => row.date))]
  const services = data.byService.map((s) => s.service)
  const rate = new Map(data.rows.map((row) => [`${row.service}|${row.date}`, row.requests ? row.errors / row.requests : 0]))
  const max = Math.max(...rate.values(), Number.EPSILON)
  const level = (v: number) => (v <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * 4)))
  const [hot, setHot] = useState<{ service: string; date: string; x: number; y: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  return (
    <div ref={box} className="relative">
      <header className="mb-3.5 flex min-h-8 items-center gap-2.5">
        <h2 className="text-[15px] font-semibold">Error rate by service and day</h2>
        <div className="st-faint ml-auto flex items-center gap-1 text-[11px]" aria-hidden>
          <span className="mx-[3px]">0%</span>
          {[0, 1, 2, 3, 4].map((l) => (
            <i key={l} className="h-3.5 w-3.5 rounded" style={{ background: `var(--st-heat-${l})` }} />
          ))}
          <span className="mx-[3px]">{formatPercent(max)}</span>
        </div>
      </header>
      <div
        className="grid items-center gap-[5px]"
        style={{ gridTemplateColumns: `104px repeat(${days.length}, minmax(0, 1fr))` }}
        role="img"
        aria-label={`Error rate per service per day, darkest is ${formatPercent(max)}`}
        onPointerLeave={() => setHot(null)}
      >
        <span />
        {days.map((d, i) => (
          <span key={d} className="st-faint text-center text-[10px]">
            {days.length <= 14 || i % 5 === 0 ? shortDate(d).replace(' ', ' ') : ''}
          </span>
        ))}
        {services.map((service, r) => (
          <div key={service} className="contents">
            <span className="st-faint truncate text-[11px]">{service}</span>
            {days.map((date, c) => {
              const v = rate.get(`${service}|${date}`) ?? 0
              return (
                <span
                  key={date}
                  className="h-7"
                  onPointerEnter={(event) => {
                    const card = box.current?.getBoundingClientRect()
                    const cell = event.currentTarget.getBoundingClientRect()
                    if (card) setHot({ service, date, x: cell.left - card.left + cell.width / 2, y: cell.top - card.top })
                  }}
                >
                  <motion.i
                    className="block h-full rounded-[7px]"
                    style={{
                      background: `var(--st-heat-${level(v)})`,
                      boxShadow: hot?.service === service && hot.date === date ? '0 0 0 2px var(--st-float), 0 0 0 3.5px var(--st-primary)' : undefined,
                    }}
                    initial={{ scale: 0.3, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.6, ease: CALM, delay: 0.5 + (r * days.length + c) * (0.4 / (services.length * days.length)) }}
                  />
                </span>
              )
            })}
          </div>
        ))}
      </div>
      <AnimatePresence>
        {hot && (
          <motion.div
            className="st-tip pointer-events-none absolute top-0 left-0 z-[3] grid gap-px rounded-[10px] px-[11px] py-[7px] text-xs whitespace-nowrap"
            initial={{ opacity: 0, scale: 0.94, x: hot.x, y: hot.y - 52 }}
            animate={{ opacity: 1, scale: 1, x: hot.x, y: hot.y - 52 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ x: { duration: 0.35, ease: CALM }, y: { duration: 0.35, ease: CALM }, default: { duration: 0.25, ease: CALM } }}
            style={{ translateX: '-50%' }}
            aria-hidden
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

function Donut({ data }: { data: DashboardResponse }) {
  const ranked = [...data.byService].sort((a, b) => b.current.requests - a.current.requests)
  const top = ranked.slice(0, 3).map((s) => ({ label: s.service, value: s.current.requests }))
  const rest = ranked.slice(3).reduce((sum, s) => sum + s.current.requests, 0)
  const parts = rest > 0 ? [...top, { label: 'Other services', value: rest }] : top
  const total = parts.reduce((sum, p) => sum + p.value, 0)
  const [focus, setFocus] = useState(-1)
  const shown = parts[focus < 0 ? 0 : focus]
  const lengths = parts.map((p) => (p.value / total) * 100)
  const segments = lengths.map((len, i) => ({ start: lengths.slice(0, i).reduce((sum, l) => sum + l, 0), len }))
  const colors = ['var(--st-c1)', 'var(--st-c2)', 'var(--st-c3)', 'var(--st-line-2)']
  return (
    <>
      <header className="mb-3.5 flex min-h-8 items-center">
        <h2 className="text-[15px] font-semibold">Where requests go</h2>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_160px] items-center gap-[18px] max-sm:grid-cols-1">
        <div className="min-w-0">
          <p className="text-[26px] leading-[1.1] font-semibold tracking-[-0.025em]">
            <Count value={total} format={formatCount} delay={0.8} />
          </p>
          <p className="st-faint mt-1.5 text-[12.5px]">requests in the period</p>
          <ul className="mt-3.5 grid gap-0.5">
            {parts.map((part, i) => (
              <li key={part.label}>
                <button
                  type="button"
                  aria-pressed={focus === i}
                  onPointerEnter={() => setFocus(i)}
                  onPointerLeave={() => setFocus(-1)}
                  onFocus={() => setFocus(i)}
                  onBlur={() => setFocus(-1)}
                  className={`-ml-2 flex w-full items-center gap-[9px] rounded-[9px] px-2 py-1.5 transition-[background-color,opacity] duration-200 hover:bg-[var(--st-well)] ${focus >= 0 && focus !== i ? 'opacity-40' : ''}`}
                >
                  <i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: colors[i] }} />
                  <span className="st-muted flex-1 text-left text-[12.5px]">{part.label}</span>
                  <b className="text-[12.5px] font-semibold">{formatCount(part.value)}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative aspect-square w-[160px] max-sm:justify-self-center">
          <svg viewBox="0 0 160 160" className="block h-full w-full overflow-visible" role="img" aria-label="Share of requests by service">
            <circle cx="80" cy="80" r="62" fill="none" stroke="var(--st-well)" strokeWidth={20} />
            {segments.map((s, i) => (
              <motion.circle
                key={i}
                cx="80"
                cy="80"
                r="62"
                fill="none"
                strokeWidth={20}
                stroke={colors[i]}
                onPointerEnter={() => setFocus(i)}
                onPointerLeave={() => setFocus(-1)}
                initial={{ pathLength: 0, rotate: -90 }}
                animate={{ pathLength: Math.max(0, s.len - 1.4) / 100, rotate: -90 + (s.start + 0.7) * 3.6, opacity: focus < 0 || focus === i ? 1 : 0.32 }}
                transition={{ pathLength: { duration: 1.1, ease: IN_OUT, delay: 0.7 + i * 0.18 }, rotate: { duration: 1.1, ease: IN_OUT, delay: 0.7 + i * 0.18 }, default: { duration: 0.45, ease: CALM } }}
                style={{ originX: '50%', originY: '50%' }}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <b className="text-[24px] leading-[1.1] font-semibold tracking-[-0.03em]">{shown ? `${Math.round((shown.value / total) * 100)}%` : ''}</b>
            <small className="st-faint text-xs">{shown?.label}</small>
          </div>
        </div>
      </div>
    </>
  )
}

function Fixes({ issues }: { issues: DataIssue[] }) {
  return (
    <>
      <header className="mb-3.5 flex min-h-8 items-center">
        <h2 className="text-[15px] font-semibold">Data fixes</h2>
        <span className="st-faint ml-auto text-[12.5px]">{issues.length} applied</span>
      </header>
      <ul className="grid gap-3">
        {issues.map((issue, i) => (
          <motion.li
            key={`${issue.kind}-${issue.date}-${issue.service}`}
            className="flex gap-3"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, ease: CALM, delay: 0.6 + i * 0.05 }}
          >
            <span className="mt-1.5 h-2 w-2 flex-none rounded-full bg-[var(--st-primary)]" aria-hidden />
            <span className="grid">
              <b className="text-[13.5px] font-semibold">
                {issue.service}, {shortDate(issue.date)}
              </b>
              <small className="st-faint text-xs">{issue.detail}</small>
            </span>
          </motion.li>
        ))}
      </ul>
    </>
  )
}

function Dock({ theme, onTheme }: { theme: Theme; onTheme: () => void }) {
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const buttons = [
    { id: 'st-overview', label: 'Overview', icon: LayoutGrid, onClick: () => jump('st-overview') },
    { id: 'st-heatmap', label: 'Heatmap', icon: Grid3x3, onClick: () => jump('st-heatmap') },
    { id: 'st-fixes', label: 'Data fixes', icon: Wrench, onClick: () => jump('st-fixes') },
  ]
  return (
    <div className="fixed inset-x-0 bottom-3 z-40 flex justify-center lg:inset-x-auto lg:top-0 lg:bottom-0 lg:left-5 lg:items-center">
      <motion.nav
        aria-label="Sections"
        className="flex gap-1 rounded-full bg-[var(--st-pill)] p-1.5 shadow-[0_20px_40px_-18px_rgba(10,20,30,.5)] lg:flex-col lg:p-2"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.7, ease: EXPO, delay: 0.1 }}
      >
        {buttons.map((b) => (
          <button key={b.id} type="button" aria-label={b.label} title={b.label} onClick={b.onClick} className="st-dock-btn">
            <b.icon size={18} aria-hidden className="text-[var(--st-on-pill)]" />
          </button>
        ))}
        <span className="mx-1 my-2.5 w-px bg-white/15 lg:mx-2.5 lg:my-1 lg:h-px lg:w-auto" aria-hidden />
        <button type="button" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={onTheme} className="st-dock-btn">
          <motion.span key={theme} className="inline-flex text-[var(--st-on-pill)]" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45, ease: CALM }}>
            {theme === 'dark' ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
          </motion.span>
        </button>
      </motion.nav>
    </div>
  )
}

export default function StudioPreview() {
  const [theme, setTheme] = useState<Theme>('light')
  const [query, setQuery] = useState<DashboardQuery>({})
  const { state, lastData } = useDashboard(query)
  const data = state.kind === 'ready' ? state.data : lastData

  useEffect(() => {
    const html = document.documentElement
    const wasDark = html.classList.contains('dark')
    html.classList.remove('dark')
    html.style.colorScheme = theme
    return () => {
      html.classList.toggle('dark', wasDark)
      html.style.colorScheme = wasDark ? 'dark' : 'light'
    }
  }, [theme])

  const to = query.to ?? data?.range.to
  const from = query.from ?? data?.range.from
  const period = from && to ? PERIODS.find((p) => addDays(to, 1 - p.days) === from)?.id : undefined
  const days = data ? dailyKpis(data.rows) : []
  const degrading = data?.alerts ?? []
  const services = [{ id: 'all', label: 'All' }, ...(data?.services ?? []).map((s) => ({ id: s.service, label: s.service }))]

  return (
    <MotionConfig reducedMotion="user">
      <div data-theme={theme} className="st relative isolate min-h-svh w-full overflow-x-clip">
        <div className="st-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
          <i />
          <i />
          <i />
        </div>
        <Dock theme={theme} onTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))} />

        <div className="mx-auto max-w-[100rem] px-4 pt-5 pb-[110px] sm:px-6 lg:pr-8 lg:pb-10 lg:pl-[104px]">
          <motion.header className="mb-5 flex flex-wrap items-center gap-3" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EXPO }}>
            <span className="grid h-10 w-10 flex-none place-items-center rounded-[13px] bg-[var(--st-pill)] text-[var(--st-on-pill)]">
              <LayoutGrid size={18} aria-hidden />
            </span>
            <span className="grid leading-[1.2]">
              <b className="text-[17px] font-bold tracking-[-0.02em]">Ops overview</b>
              <small className="st-muted text-xs">8 services, 30 days of usage</small>
            </span>
            {degrading.length > 0 && (
              <span className="ml-auto inline-flex h-[34px] items-center gap-[7px] rounded-full bg-[var(--st-coral)] pr-[13px] pl-3 text-[13.5px] font-semibold text-[#14202a]">
                <span className="st-ping relative h-[7px] w-[7px] rounded-full bg-current" aria-hidden />
                {degrading.map((a) => a.service).join(', ')} degrading
              </span>
            )}
          </motion.header>

          <div id="st-overview" className="mb-5 flex flex-wrap items-center gap-x-8 gap-y-3">
            <RiseTitle key={query.service ?? 'all'} text={query.service ?? 'Service health'} />
            <div className="flex flex-wrap items-center gap-2.5">
              <Segmented label="Period" items={PERIODS} value={period} onChange={(id) => {
                const p = PERIODS.find((x) => x.id === id)
                if (p && data) setQuery((q) => ({ ...q, from: addDays(data.dataRange.to, 1 - p.days), to: data.dataRange.to }))
              }} />
            </div>
            <p className="st-faint text-[12.5px] max-md:hidden">
              {data ? `${shortDate(data.range.from)} to ${shortDate(data.range.to)}` : 'Loading'}
            </p>
          </div>

          <div className="mb-4 -mx-1 overflow-x-auto px-1 py-0.5 [scrollbar-width:none]">
            <div className="flex w-max gap-1.5" role="group" aria-label="Service">
              {services.map((s) => {
                const on = (query.service ?? 'all') === s.id
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setQuery((q) => ({ ...q, service: s.id === 'all' ? undefined : s.id }))}
                    className={`h-8 rounded-full px-[13px] text-[12.5px] font-semibold transition-colors ${on ? 'bg-[var(--st-pill)] text-[var(--st-on-pill)]' : 'st-muted bg-[var(--st-glass-2)] shadow-[inset_0_0_0_1px_var(--st-line)] hover:text-[var(--st-text)]'}`}
                  >
                    {s.label}
                  </button>
                )
              })}
            </div>
          </div>

          {data && (
            <div className="grid grid-cols-12 gap-4">
              <section aria-label="Key numbers" className="col-span-12 grid grid-cols-2 gap-4 xl:grid-cols-4">
                {TILES.map((tile, i) => (
                  <KpiTile
                    key={tile.key}
                    i={i}
                    tone={tile.tone}
                    metric={tile.key}
                    visual={tile.visual}
                    current={data.kpis.current}
                    previous={data.kpis.previous}
                    series={days.map((d) => d.kpis[tile.key] ?? 0)}
                  />
                ))}
              </section>

              <Land i={1} label="Fleet health" className="st-ocean col-span-12 flex flex-col p-5 xl:col-span-4">
                <header className="mb-3.5 flex min-h-8 items-center">
                  <h2 className="text-[15px] font-semibold">Fleet health</h2>
                </header>
                <Gauge healthy={data.byService.filter((s) => s.status === 'ok').length} total={data.byService.length} />
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={degrading.map((a) => a.service).join()} className="mt-4 grid gap-1" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.5, ease: CALM }}>
                    {degrading.length === 0 ? (
                      <h3 className="text-sm font-semibold">Every service is within its normal range</h3>
                    ) : (
                      degrading.map((a) => (
                        <div key={a.service}>
                          <h3 className="text-sm font-semibold">{a.service} needs attention</h3>
                          <p className="st-muted text-[12.5px]">Last 7 days against the 7 before: {a.reasons.join(', ')}.</p>
                        </div>
                      ))
                    )}
                  </motion.div>
                </AnimatePresence>
              </Land>

              <Land i={2} id="st-heatmap" label="Heatmap" className="st-pane col-span-12 p-5 xl:col-span-8">
                <Heatmap data={data} />
              </Land>

              <Land i={3} label="Requests" className="st-pane col-span-12 p-5 lg:col-span-6 xl:col-span-5">
                <Donut data={data} />
              </Land>

              <Land i={4} id="st-fixes" label="Data fixes" className="st-pane col-span-12 p-5 lg:col-span-6 xl:col-span-7">
                <Fixes issues={data.issues} />
              </Land>

              <p className="st-faint col-span-12 text-[12px]">
                Cost {formatDollars(data.kpis.current.costUsd)} · avg p95 {data.kpis.current.p95Ms === null ? 'n/a' : formatMs(data.kpis.current.p95Ms)} · {formatPercent(data.kpis.current.errorRate)} errors
              </p>
            </div>
          )}
        </div>
      </div>
    </MotionConfig>
  )
}
