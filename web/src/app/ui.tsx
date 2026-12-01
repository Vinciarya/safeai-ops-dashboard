import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { ArrowUp, Info, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

import { CALM, EXPO, IN_OUT } from './motion'
import { initialsOf } from './text'

export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M4.5 3.5h15v4.2h-4.6v4.4h-4.4v4.4H6.6v4h-2.1z" fill="currentColor" />
    </svg>
  )
}

export function Avatar({ label, size = 36 }: { label: string; size?: number }) {
  return (
    <span className="cb-av" style={{ width: size, height: size, fontSize: size <= 28 ? 11 : 12 }} aria-hidden="true">
      {initialsOf(label)}
    </span>
  )
}

export function Count({ value, format, duration = 1.2, delay = 0 }: { value: number; format: (n: number) => string; duration?: number; delay?: number }) {
  const reduce = useReducedMotion()
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => format(v))
  useEffect(() => {
    if (reduce) {
      mv.set(value)
      return
    }
    const controls = animate(mv, value, { duration, delay, ease: [0.33, 1, 0.68, 1] })
    return () => controls.stop()
  }, [value, duration, delay, reduce, mv])
  return <motion.span>{text}</motion.span>
}

export type Tone = 'up' | 'down' | 'flat'

export function Delta({ text, tone, direction }: { text: string; tone: Tone; direction: 'up' | 'down' | 'none' }) {
  return (
    <span className={`cb-delta ${tone === 'down' ? 'is-down' : tone === 'flat' ? 'is-flat' : ''}`}>
      {direction !== 'none' && <ArrowUp size={12} strokeWidth={2.4} aria-hidden="true" className={direction === 'down' ? 'rotate-180' : ''} />}
      {text}
    </span>
  )
}

export function InfoDot({ text }: { text: string }) {
  return (
    <span className="cb-faint inline-grid place-items-center rounded-full" tabIndex={0} role="note" aria-label={text} title={text}>
      <Info size={14} aria-hidden="true" />
    </span>
  )
}

export function Segmented<T extends string>({
  items,
  value,
  onChange,
  label,
  small = false,
  counts,
}: {
  items: { id: T; label: string }[]
  value: T | undefined
  onChange: (v: T) => void
  label: string
  small?: boolean
  counts?: Partial<Record<T, number>>
}) {
  const index = items.findIndex((x) => x.id === value)
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const n = (Math.max(0, index) + (e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length
    const next = items[n]
    if (!next) return
    onChange(next.id)
    e.currentTarget.querySelectorAll('button')[n]?.focus()
  }
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKey} className="cb-well relative inline-grid auto-cols-fr grid-flow-col rounded-full p-[3px]">
      {index >= 0 && (
        <span className="pointer-events-none absolute inset-y-[3px] left-[3px]" style={{ width: `calc((100% - 6px) / ${items.length})` }} aria-hidden="true">
          <motion.span
            className="block h-full rounded-full bg-[var(--cb-glass-3)] shadow-[0_2px_8px_rgba(20,40,56,.1)] [.cb[data-theme=dark]_&]:bg-white/15"
            initial={false}
            animate={{ x: `${index * 100}%` }}
            transition={{ duration: 0.5, ease: EXPO }}
          />
        </span>
      )}
      {items.map((it) => {
        const on = it.id === value
        const n = counts?.[it.id]
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on || (index < 0 && it === items[0]) ? 0 : -1}
            onClick={() => onChange(it.id)}
            className={`relative z-[1] inline-flex items-center justify-center gap-1.5 rounded-full font-semibold whitespace-nowrap transition-colors ${small ? 'h-7 px-[11px] text-xs' : 'h-8 px-3.5 text-[12.5px]'} ${on ? '' : 'cb-muted hover:text-[var(--cb-text)]'}`}
          >
            {it.label}
            {n !== undefined && (
              <span className={`min-w-5 rounded-full px-1.5 text-center text-[11px] leading-[18px] font-semibold transition-colors ${on ? 'bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]' : 'cb-well cb-faint'}`}>{n}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export interface PillItem<T extends string> {
  id: T
  label: string
  count?: number
  attrs?: ButtonHTMLAttributes<HTMLButtonElement>
}

export function PillTabs<T extends string>({ items, value, onSelect, label }: { items: PillItem<T>[]; value: T | null; onSelect: (v: T) => void; label: string }) {
  const track = useRef<HTMLDivElement>(null)
  const l = useMotionValue(0)
  const r = useMotionValue(0)
  const t = useMotionValue(0)
  const b = useMotionValue(0)
  const op = useMotionValue(0)
  const clip = useTransform(() => `inset(${t.get()}px ${r.get()}px ${b.get()}px ${l.get()}px round 999px)`)
  const prev = useRef<[number, number] | null>(null)
  const reduce = useReducedMotion()
  const place = useCallback(
    (animated: boolean) => {
      const box = track.current
      if (!box) return
      const el = value ? box.querySelector<HTMLElement>(`[data-tab="${value}"]`) : null
      if (!el || !el.offsetWidth) {
        animate(op, 0, { duration: 0.2 })
        prev.current = null
        return
      }
      const width = box.scrollWidth
      const height = box.offsetHeight
      const left = el.offsetLeft
      const right = width - (el.offsetLeft + el.offsetWidth)
      t.set(el.offsetTop)
      b.set(height - (el.offsetTop + el.offsetHeight))
      const p = prev.current
      prev.current = [left, right]
      if (!animated || reduce || !p) {
        l.set(left)
        r.set(right)
        animate(op, 1, { duration: p || !animated ? 0 : 0.25 })
        return
      }
      animate(op, 1, { duration: 0.2 })
      const goingRight = left > p[0]
      animate(l, left, { duration: goingRight ? 0.55 : 0.36, ease: goingRight ? IN_OUT : CALM })
      animate(r, right, { duration: goingRight ? 0.36 : 0.55, ease: goingRight ? CALM : IN_OUT })
    },
    [value, reduce, l, r, t, b, op],
  )
  useLayoutEffect(() => {
    place(true)
  }, [place])
  useEffect(() => {
    const box = track.current
    if (!box) return
    const observer = new ResizeObserver(() => place(false))
    observer.observe(box)
    return () => observer.disconnect()
  }, [place])
  const row = (copy: boolean) =>
    items.map((it) => {
      const on = it.id === value
      const inner = (
        <>
          {it.label}
          {it.count ? (
            <span className={`min-w-5 rounded-full px-1.5 text-center text-[11px] leading-4 font-bold ${copy ? 'bg-white/20 [.cb[data-theme=dark]_&]:bg-black/15' : 'cb-well'}`}>{it.count}</span>
          ) : null}
        </>
      )
      const cls = 'inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[13.5px] font-semibold whitespace-nowrap'
      return copy ? (
        <span key={it.id} className={cls}>
          {inner}
        </span>
      ) : (
        <button
          key={it.id}
          type="button"
          data-tab={it.id}
          aria-current={on ? 'page' : undefined}
          {...it.attrs}
          onClick={() => onSelect(it.id)}
          className={`${cls} relative z-[1] transition-colors ${on ? '' : 'hover:bg-[var(--cb-well)]'}`}
        >
          {inner}
        </button>
      )
    })
  return (
    <nav aria-label={label} className="cb-noscroll max-w-full min-w-0 overflow-x-auto rounded-full bg-[var(--cb-glass)] shadow-[inset_0_0_0_1px_var(--cb-rim)]">
      <div ref={track} className="relative flex w-max gap-0.5 p-1">
        {row(false)}
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[2] flex gap-0.5 bg-[var(--cb-pill)] p-1 text-[var(--cb-on-pill)]"
          style={{ clipPath: clip, opacity: op }}
        >
          {row(true)}
        </motion.span>
      </div>
    </nav>
  )
}

export function RiseTitle({ text }: { text: string }) {
  const words = text.split(' ')
  const offsets = words.map((_, wi) => words.slice(0, wi).reduce((sum, w) => sum + w.length, 0))
  return (
    <h1 aria-label={text} className="text-[28px] leading-[1.04] font-semibold tracking-[-0.025em] whitespace-nowrap lg:text-[clamp(28px,2.4vw,38px)]">
      {words.map((word, wi) => (
        <span key={`${text}-${wi}`} aria-hidden="true">
          <span className="-mb-[.08em] inline-block overflow-hidden pb-[.08em] align-top">
            {[...word].map((char, ci) => (
              <motion.span
                key={ci}
                className="inline-block"
                initial={{ y: '110%' }}
                animate={{ y: 0 }}
                transition={{ duration: 0.8, ease: EXPO, delay: ((offsets[wi] ?? 0) + ci) * 0.02 }}
              >
                {char}
              </motion.span>
            ))}
          </span>
          {wi < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </h1>
  )
}

export function Land({ i = 0, className = '', children, label, id }: { i?: number; className?: string; children: ReactNode; label?: string; id?: string }) {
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

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const timer = window.setTimeout(() => closeRef.current?.focus(), 60)
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
      back?.focus()
    }
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70]">
          <motion.div
            className="absolute inset-0 bg-[rgba(14,24,32,.28)] backdrop-blur-[6px] [.cb[data-theme=dark]_&]:bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="cb-float absolute top-3 right-3 bottom-3 flex w-[min(460px,calc(100vw-24px))] flex-col overflow-hidden rounded-[28px] max-sm:inset-0 max-sm:w-full max-sm:rounded-none"
            initial={{ x: '105%' }}
            animate={{ x: 0 }}
            exit={{ x: '105%' }}
            transition={{ duration: 0.55, ease: EXPO }}
          >
            <div className="flex items-center gap-2.5 border-b border-[var(--cb-line)] px-[22px] py-5">
              <h2 className="text-[22px] font-bold tracking-[-0.02em]">{title}</h2>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="cb-muted ml-auto grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-[var(--cb-well)] hover:text-[var(--cb-text)]"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="cb-scroll grid flex-1 content-start gap-[18px] overflow-y-auto p-[22px]">{children}</div>
            {footer && <div className="flex items-center justify-end gap-2 border-t border-[var(--cb-line)] px-[22px] py-3.5">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
