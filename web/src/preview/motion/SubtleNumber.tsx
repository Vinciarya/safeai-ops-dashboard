import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { cn } from '@/lib/utils'

type Shown = { value: number; text: string; previous: string | null; direction: 1 | -1 }

type SubtleStyle = CSSProperties & { '--subtle-dir': number }

export function SubtleNumber({ value, text, className }: { value: number; text: string; className?: string }) {
  const [shown, setShown] = useState<Shown>({ value, text, previous: null, direction: 1 })
  if (shown.text !== text) {
    setShown({ value, text, previous: shown.text, direction: value >= shown.value ? 1 : -1 })
  }
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || shown.previous === null) return
    el.classList.remove('is-animating')
    void el.offsetHeight
    el.classList.add('is-animating')
  }, [shown])

  const { previous } = shown
  const sameLength = previous !== null && previous.length === shown.text.length
  const style: SubtleStyle = { '--subtle-dir': shown.direction }
  return (
    <span
      ref={ref}
      className={cn('t-subtle-number', className)}
      style={style}
      aria-label={shown.text}
    >
      {previous === null
        ? shown.text
        : [...shown.text].map((char, i) =>
            sameLength && previous[i] === char ? (
              <span key={`${i}-${char}`} aria-hidden="true">
                {char}
              </span>
            ) : (
              <span key={`${shown.text}-${i}`} className="t-subtle-slot" aria-hidden="true">
                {sameLength && <span className="t-subtle-old">{previous[i]}</span>}
                <span className="t-subtle-new">{char}</span>
              </span>
            ),
          )}
    </span>
  )
}
