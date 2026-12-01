import { CalendarDays } from 'lucide-react'
import { useState } from 'react'
import type { DateRange as PickerRange } from 'react-day-picker'
import type { DateRange } from '../../../server/src/types.ts'
import { buttonVariants } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { shortDate } from './metrics'

function toDate(iso: string): Date {
  const [year = 1970, month = 1, day = 1] = iso.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function toIso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function DateRangePicker({
  range,
  bounds,
  onChange,
}: {
  range: DateRange | null
  bounds: DateRange | null
  onChange: (range: DateRange) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<PickerRange | undefined>(undefined)
  const selected: PickerRange | undefined = draft ?? (range ? { from: toDate(range.from), to: toDate(range.to) } : undefined)
  const label = range ? `${shortDate(range.from)} – ${shortDate(range.to)}` : 'Pick dates'

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setDraft(undefined)
      }}
    >
      <PopoverTrigger
        className={cn(buttonVariants({ variant: 'outline' }), 'motion-press h-11 min-w-44 justify-start gap-2 font-normal sm:h-9')}
        aria-label={`Date range, ${label}`}
      >
        <CalendarDays className="text-muted-foreground size-4" aria-hidden />
        <span className="tabular-nums">{label}</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto p-0">
        <Calendar
          mode="range"
          numberOfMonths={1}
          selected={selected}
          defaultMonth={selected?.from ?? (bounds ? toDate(bounds.to) : undefined)}
          startMonth={bounds ? toDate(bounds.from) : undefined}
          endMonth={bounds ? toDate(bounds.to) : undefined}
          disabled={bounds ? [{ before: toDate(bounds.from) }, { after: toDate(bounds.to) }] : undefined}
          onSelect={(_next, day) => {
            const start = draft?.from
            if (!start || draft?.to) {
              setDraft({ from: day, to: undefined })
              return
            }
            const [from, to] = start <= day ? [start, day] : [day, start]
            onChange({ from: toIso(from), to: toIso(to) })
            setOpen(false)
            setDraft(undefined)
          }}
        />
        {bounds && (
          <p className="text-muted-foreground border-t px-3 py-2 text-xs">
            Data covers {shortDate(bounds.from)} – {shortDate(bounds.to)}. Pick a start, then an end.
          </p>
        )}
      </PopoverContent>
    </Popover>
  )
}
