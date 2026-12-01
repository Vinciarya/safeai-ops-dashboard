import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

function swapDuration(): number {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--text-swap-dur')) || 150
}

export function TextSwap({ text, className }: { text: string; className?: string }) {
  const [initial] = useState(text)
  const ref = useRef<HTMLSpanElement>(null)
  const shown = useRef(text)

  useEffect(() => {
    const el = ref.current
    if (!el || shown.current === text) return
    el.classList.add('is-exit')
    const timer = window.setTimeout(() => {
      el.textContent = text
      shown.current = text
      el.classList.remove('is-exit')
      el.classList.add('is-enter-start')
      void el.offsetHeight
      el.classList.remove('is-enter-start')
    }, swapDuration())
    return () => window.clearTimeout(timer)
  }, [text])

  return (
    <span ref={ref} className={cn('t-text-swap', className)}>
      {initial}
    </span>
  )
}
