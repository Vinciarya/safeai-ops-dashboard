import { useLayoutEffect, useRef, type KeyboardEvent } from 'react'

type Item<T extends string> = { value: T; label: string }

export function SlidingTabs<T extends string>({
  items,
  value,
  onChange,
  label,
  disabled = false,
}: {
  items: Item<T>[]
  value: T | undefined
  onChange: (value: T) => void
  label: string
  disabled?: boolean
}) {
  const barRef = useRef<HTMLDivElement>(null)
  const pillRef = useRef<HTMLSpanElement>(null)
  const placed = useRef(false)

  const move = (animate: boolean) => {
    const bar = barRef.current
    const pill = pillRef.current
    if (!bar || !pill) return
    const tab = bar.querySelector<HTMLButtonElement>('[aria-selected="true"]')
    const apply = () => {
      pill.style.transform = `translateX(${tab ? tab.offsetLeft : 0}px)`
      pill.style.width = `${tab ? tab.offsetWidth : 0}px`
    }
    if (animate) return apply()
    const previous = pill.style.transition
    pill.style.transition = 'none'
    apply()
    void pill.offsetWidth
    pill.style.transition = previous
  }

  useLayoutEffect(() => {
    move(placed.current)
    placed.current = true
  })

  useLayoutEffect(() => {
    const bar = barRef.current
    if (!bar) return
    let first = true
    const observer = new ResizeObserver(() => {
      if (first) {
        first = false
        return
      }
      move(false)
    })
    observer.observe(bar)
    return () => observer.disconnect()
  }, [])

  const step = (event: KeyboardEvent<HTMLDivElement>) => {
    const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (offset === 0) return
    event.preventDefault()
    const current = items.findIndex((item) => item.value === value)
    const next = items[(current + offset + items.length) % items.length]
    if (!next) return
    onChange(next.value)
    barRef.current?.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus()
  }

  return (
    <div ref={barRef} className="t-tabs" role="tablist" aria-label={label} onKeyDown={step}>
      <span ref={pillRef} className="t-tabs-pill" aria-hidden="true" />
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          data-value={item.value}
          className="t-tab"
          aria-selected={item.value === value}
          tabIndex={item.value === value || (value === undefined && item === items[0]) ? 0 : -1}
          disabled={disabled}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
