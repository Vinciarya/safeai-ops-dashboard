import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { Bell, Check, LayoutGrid, Moon, Server, Sun, TriangleAlert, Wrench, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { DashboardResponse } from '../../../server/src/types.ts'
import { addDays, shortDate } from './metrics'
import { PERIODS, type Period, type View } from './model'
import { CALM, EXPO } from './motion'
import { Avatar, Logo, PillTabs, RiseTitle, type PillItem } from './ui'
import { toSearch, useDashboard, type DashboardQuery } from './useDashboard'
import { DashboardView, FixesView, ServiceSheet, ServicesView } from './views'
import './corbel.css'

type Theme = 'light' | 'dark'

const TITLES: Record<View, string> = { dashboard: 'Dashboard', services: 'Services', fixes: 'Data fixes' }

function readQuery(): DashboardQuery {
  const params = new URLSearchParams(window.location.search)
  return { service: params.get('service') ?? undefined, from: params.get('from') ?? undefined, to: params.get('to') ?? undefined }
}

function spanDays(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1
}

function toCsv(data: DashboardResponse): string {
  const lines = [
    ['date', 'service', 'region', 'requests', 'errors', 'error_rate', 'p95_ms', 'cost_usd'],
    ...data.rows.map((r) => [r.date, r.service, r.region, r.requests, r.errors, r.requests ? (r.errors / r.requests).toFixed(5) : '', r.p95Ms ?? '', r.costUsd ?? '']),
  ]
  return lines.map((line) => line.join(',')).join('\n')
}

function Toasts({ toasts }: { toasts: { id: number; text: string }[] }) {
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[92px] z-[90] grid justify-items-center gap-2 lg:bottom-[18px]" role="status" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            className="pointer-events-auto flex max-w-[min(400px,calc(100vw-36px))] items-center gap-2.5 rounded-full bg-[var(--cb-pill)] py-2.5 pr-4 pl-2.5 text-[13.5px] font-semibold text-[var(--cb-on-pill)] shadow-[var(--cb-shadow-pop)]"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.2 } }}
            transition={{ duration: 0.45, ease: CALM }}
          >
            <span className="grid h-[26px] w-[26px] flex-none place-items-center rounded-full bg-[var(--cb-mint)] text-[#14202a] shadow-[inset_0_0_0_1px_rgba(0,0,0,.08)]">
              <Check size={14} strokeWidth={2.4} aria-hidden="true" />
            </span>
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

function Notices({ data, onOpen, onClose }: { data: DashboardResponse; onOpen: (service: string) => void; onClose: () => void }) {
  return (
    <div className="absolute bottom-[calc(100%+10px)] left-1/2 w-[min(360px,calc(100vw-24px))] -translate-x-1/2 lg:top-1/2 lg:bottom-auto lg:left-[calc(100%+14px)] lg:translate-x-0 lg:-translate-y-1/2">
      <motion.div
        role="dialog"
        aria-label="Alerts"
        className="cb-float overflow-hidden rounded-[22px] text-[var(--cb-text)]"
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 4, transition: { duration: 0.15 } }}
        transition={{ duration: 0.35, ease: CALM }}
      >
        <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-4 py-3.5">
          <b className="text-sm font-bold">Alerts</b>
          <button type="button" onClick={onClose} aria-label="Close alerts" className="cb-muted grid h-7 w-7 place-items-center rounded-full hover:bg-[var(--cb-well)]">
            <X size={15} aria-hidden="true" />
          </button>
        </div>
        <ul className="m-0 list-none p-0">
          {data.alerts.length === 0 && <li className="cb-muted px-4 py-3 text-[13.5px]">No service is degrading.</li>}
          {data.alerts.map((a, i) => (
            <motion.li key={a.service} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.04, duration: 0.4 }}>
              <button type="button" onClick={() => onOpen(a.service)} className="flex w-full gap-[11px] bg-[color-mix(in_srgb,var(--cb-primary-soft)_55%,transparent)] px-4 py-3 text-left">
                <span className="cb-well grid h-8 w-8 flex-none place-items-center rounded-full text-[var(--cb-down)]">
                  <TriangleAlert size={16} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <p className="text-[13.5px]">{a.service} is degrading</p>
                  <small className="cb-faint text-xs">{a.reasons.join(', ')}</small>
                </span>
              </button>
            </motion.li>
          ))}
          <li className="border-t border-[var(--cb-line)] px-4 py-3 text-[12.5px]">
            <span className="cb-faint">
              {data.issues.length} data fixes applied · data through {shortDate(data.dataRange.to)}
            </span>
          </li>
        </ul>
      </motion.div>
    </div>
  )
}

export default function App() {
  const reduce = useReducedMotion()
  const mainRef = useRef<HTMLElement>(null)
  const [theme, setTheme] = useState<Theme>('light')
  const [view, setView] = useState<View>('dashboard')
  const [query, setQuery] = useState<DashboardQuery>(readQuery)
  const [openService, setOpenService] = useState<string | null>(null)
  const [bell, setBell] = useState(false)
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([])
  const { state, lastData } = useDashboard(query)
  const data = state.kind === 'ready' ? state.data : lastData

  useEffect(() => {
    window.history.replaceState(null, '', `${window.location.pathname}${toSearch(query)}`)
  }, [query])

  useEffect(() => {
    if (!bell) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBell(false)
    }
    const onDown = (e: PointerEvent) => {
      if (e.target instanceof Element && !e.target.closest('[data-cb-bell]')) setBell(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [bell])

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t.slice(-2), { id, text }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2800)
  }, [])

  const go = useCallback((next: View) => {
    setView(next)
    setBell(false)
  }, [])

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 })
  }, [view])

  const focus = useCallback(
    (service: string) => {
      setQuery((q) => ({ ...q, service }))
      go('dashboard')
    },
    [go],
  )

  const setThemeTo = (next: Theme, button: HTMLElement | null) => {
    const flip = () => flushSync(() => setTheme(next))
    if (!('startViewTransition' in document) || reduce || !button) return flip()
    const rect = button.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const end = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
    document
      .startViewTransition(flip)
      .ready.then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
          { duration: 620, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' },
        )
      })
      .catch(() => undefined)
  }

  const exportCsv = useCallback(() => {
    if (!data) return
    const name = `ops-${data.range.from}-to-${data.range.to}${query.service ? `-${query.service}` : ''}.csv`
    const url = URL.createObjectURL(new Blob([toCsv(data)], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast(`Exported ${name}`)
  }, [data, query.service, toast])

  const from = query.from ?? data?.range.from
  const to = query.to ?? data?.range.to
  const period = from && to ? PERIODS.find((p) => p.days === spanDays(from, to))?.id : undefined
  const lastDay = data?.dataRange.to
  const choosePeriod = useCallback(
    (id: Period) => {
      const p = PERIODS.find((x) => x.id === id)
      if (p && lastDay) setQuery((q) => ({ ...q, from: addDays(lastDay, 1 - p.days), to: lastDay }))
    },
    [lastDay],
  )

  const degrading = data?.alerts.length ?? 0
  const tabs: PillItem<View>[] = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'services', label: 'Services', count: data?.byService.length },
    { id: 'fixes', label: 'Data fixes', count: data?.issues.length },
  ]
  const dockButtons: { id: string; label: string; icon: LucideIcon; onClick: (el: HTMLButtonElement) => void; current?: boolean; expanded?: boolean; bell?: boolean }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid, onClick: () => go('dashboard'), current: view === 'dashboard' },
    { id: 'services', label: 'Services', icon: Server, onClick: () => go('services'), current: view === 'services' },
    { id: 'fixes', label: 'Data fixes', icon: Wrench, onClick: () => go('fixes'), current: view === 'fixes' },
    { id: 'bell', label: 'Alerts', icon: Bell, onClick: () => setBell((b) => !b), expanded: bell, bell: true },
    { id: 'theme', label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme', icon: theme === 'dark' ? Sun : Moon, onClick: (el) => setThemeTo(theme === 'dark' ? 'light' : 'dark', el) },
  ]

  return (
    <MotionConfig reducedMotion="user">
      <div data-theme={theme} className="cb relative isolate min-h-svh w-full min-w-0 overflow-x-clip lg:h-[100dvh] lg:overflow-hidden">
        <div className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden lg:absolute" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>

        <div className="relative mx-auto flex w-full max-w-[100rem] flex-col lg:h-full">
          <div className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex justify-center lg:absolute lg:inset-x-auto lg:top-0 lg:bottom-0 lg:left-5 lg:items-center">
            <motion.nav
              aria-label="Sections and tools"
              data-cb-bell=""
              className="relative flex gap-1 rounded-full bg-[var(--cb-dock)] p-1.5 text-[var(--cb-on-dock)] shadow-[0_20px_40px_-18px_rgba(10,20,30,.5)] lg:flex-col lg:p-2 [.cb[data-theme=dark]_&]:shadow-[inset_0_0_0_1px_var(--cb-line),0_20px_40px_-18px_rgba(0,0,0,.6)] [.cb[data-theme=dark]_&]:backdrop-blur-[18px]"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.7, ease: EXPO, delay: 0.1 }}
            >
              {dockButtons.map((b) => (
                <div key={b.id} className="contents">
                  {b.id === 'bell' && <span className="mx-1 my-2.5 w-px bg-white/15 lg:mx-2.5 lg:my-1 lg:h-px lg:w-auto" aria-hidden="true" />}
                  <button
                    type="button"
                    onClick={(e) => b.onClick(e.currentTarget)}
                    aria-label={b.label}
                    aria-current={b.current ? 'page' : undefined}
                    aria-expanded={b.bell ? b.expanded : undefined}
                    aria-haspopup={b.bell ? 'dialog' : undefined}
                    className="cb-dock-btn"
                  >
                    <motion.span
                      key={b.id === 'theme' ? theme : b.id}
                      className="inline-flex"
                      initial={b.id === 'theme' ? { opacity: 0, scale: 0.8 } : false}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.45, ease: CALM }}
                    >
                      <b.icon size={18} aria-hidden="true" />
                    </motion.span>
                    {b.bell && degrading > 0 && <span className="absolute top-[10px] right-[11px] h-2 w-2 rounded-full bg-[var(--cb-down)] shadow-[0_0_0_2px_var(--cb-dock)]" aria-hidden="true" />}
                    <span className="cb-tipr">{b.id === 'theme' ? 'Theme' : b.label}</span>
                  </button>
                </div>
              ))}
              <AnimatePresence>
                {bell && data && (
                  <Notices
                    data={data}
                    onClose={() => setBell(false)}
                    onOpen={(service) => {
                      setBell(false)
                      setOpenService(service)
                    }}
                  />
                )}
              </AnimatePresence>
            </motion.nav>
          </div>

          <motion.header
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 px-4 pt-4 pb-3 sm:px-6 lg:grid-cols-[auto_1fr_auto] lg:gap-5 lg:pt-[22px] lg:pr-7 lg:pb-5 lg:pl-[104px]"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EXPO }}
          >
            <button type="button" onClick={() => go('dashboard')} className="inline-flex min-w-0 items-center gap-2.5 rounded-[14px] text-left" aria-label="Ops overview: dashboard">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-[13px] bg-[var(--cb-pill)] text-[var(--cb-on-pill)]">
                <Logo className="h-5 w-5" />
              </span>
              <span className="grid min-w-0 leading-[1.2]">
                <b className="truncate text-[17px] font-bold tracking-[-0.02em] max-md:text-[15px]">Ops overview</b>
                <small className="cb-muted text-xs whitespace-nowrap max-xl:hidden">8 services, 30 days of usage</small>
              </span>
            </button>
            <div className="relative hidden min-w-0 justify-self-center lg:block">
              <PillTabs<View> label="Primary" value={view} onSelect={go} items={tabs} />
            </div>
            <div className="flex items-center gap-2.5 justify-self-end">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--cb-glass-2)] p-0.5 shadow-[inset_0_0_0_1px_var(--cb-rim)]" title="Operations lead">
                <Avatar label="Ops Lead" size={38} />
                <span className="sr-only">Signed in as the operations lead</span>
              </span>
            </div>
          </motion.header>

          <main ref={mainRef} className="cb-scroll min-w-0 flex-1 px-4 pb-[120px] sm:px-6 lg:overflow-y-auto lg:pr-7 lg:pb-10 lg:pl-[104px]">
            <div className="mb-5 flex min-h-12 flex-wrap items-center gap-x-[clamp(20px,2.4vw,36px)] gap-y-3 max-md:mb-4">
              <RiseTitle key={`${view}-${query.service ?? ''}`} text={query.service && view === 'dashboard' ? query.service : TITLES[view]} />
              {query.service && (
                <motion.button
                  type="button"
                  onClick={() => setQuery((q) => ({ ...q, service: undefined }))}
                  className="cb-btn h-[34px] px-3 text-[12.5px]"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.5, ease: EXPO }}
                >
                  All services
                  <X size={14} aria-hidden="true" />
                </motion.button>
              )}
              {data && (
                <button
                  type="button"
                  onClick={() => (degrading ? setBell(true) : go('services'))}
                  data-cb-bell=""
                  className="ml-auto inline-flex h-[34px] items-center gap-[7px] rounded-full bg-[var(--cb-mint)] pr-[13px] pl-3 text-[13.5px] font-semibold text-[#14202a] [.cb:not([data-theme=dark])_&]:shadow-[inset_0_0_0_1px_var(--cb-line)] [.cb[data-theme=dark]_&]:bg-[var(--cb-glass-2)] [.cb[data-theme=dark]_&]:text-[var(--cb-text)]"
                  title="Services degrading in the last 7 days"
                >
                  <span className="cb-ping relative h-[7px] w-[7px] rounded-full bg-current" aria-hidden="true" />
                  {degrading ? `${data.alerts.map((a) => a.service).join(', ')} degrading` : 'All services healthy'}
                </button>
              )}
            </div>

            {state.kind === 'invalid' && (
              <div className="cb-pane mb-4 p-5 text-[13.5px]">
                <b className="font-semibold">These filters do not work together.</b> {state.problem.details.map((d) => `${d.param} ${d.message}`).join('. ')}.
              </div>
            )}
            {state.kind === 'failed' && (
              <div className="cb-pane mb-4 p-5 text-[13.5px]">
                <b className="font-semibold">The dashboard could not load.</b> {state.message}. Check that the API is running, then reload.
              </div>
            )}
            {!data && state.kind === 'loading' && <div className="cb-pane h-64 animate-pulse" aria-busy="true" aria-label="Loading dashboard" />}

            {data && (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={view} exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }}>
                  {view === 'dashboard' && <DashboardView data={data} period={period} onPeriod={choosePeriod} onGo={go} onFocus={focus} onExport={exportCsv} />}
                  {view === 'services' && <ServicesView data={data} onOpen={setOpenService} />}
                  {view === 'fixes' && <FixesView issues={data.issues} onOpen={setOpenService} />}
                </motion.div>
              </AnimatePresence>
            )}
          </main>
        </div>

        {data && <ServiceSheet data={data} service={openService} onClose={() => setOpenService(null)} onFocus={focus} />}
        <Toasts toasts={toasts} />
      </div>
    </MotionConfig>
  )
}
