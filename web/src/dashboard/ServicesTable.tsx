import { Search } from 'lucide-react'
import { useState } from 'react'
import type { ServiceSummary, UsageRow } from '../../../server/src/types.ts'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { Change } from './Change'
import { formatCount, formatDollars, formatMs, formatPercent, rowValue } from './metrics'
import { SubtleNumber } from './motion/SubtleNumber'
import { Sparkline } from './Sparkline'

function Status({ status }: { status: ServiceSummary['status'] }) {
  return (
    <span className="bg-surface-2 text-ink-muted inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs">
      <span className={cn('size-1.5 rounded-full', status === 'degrading' ? 'bg-destructive' : 'bg-success')} aria-hidden />
      {status === 'degrading' ? 'Degrading' : 'Healthy'}
    </span>
  )
}

export function ServicesTable({
  services,
  rows,
  focused,
  onPick,
}: {
  services: ServiceSummary[]
  rows: UsageRow[]
  focused: string | undefined
  onPick: (service: string) => void
}) {
  const [search, setSearch] = useState('')
  const needle = search.trim().toLowerCase()
  const shown = services.filter((s) => `${s.service} ${s.region}`.toLowerCase().includes(needle))

  return (
    <section className="bg-card rounded-card border" aria-labelledby="services-heading">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <div>
          <h2 id="services-heading" className="text-base font-semibold">
            Services
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">Worst first. Select a row to focus the page on it.</p>
        </div>
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Search services or regions</span>
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
          <Input
            placeholder="Search services or regions"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-11 pl-9 sm:h-9"
          />
        </label>
      </header>
      <Table>
        <TableHeader>
          <TableRow className="text-ink-tertiary hover:bg-transparent [&_th]:text-xs [&_th]:font-medium [&_th]:text-muted-foreground">
            <TableHead className="pl-5">Service</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="hidden text-right md:table-cell">Requests</TableHead>
            <TableHead className="text-right">Error rate</TableHead>
            <TableHead className="hidden text-right sm:table-cell">Avg p95</TableHead>
            <TableHead className="hidden text-right lg:table-cell">Cost</TableHead>
            <TableHead className="hidden pr-5 lg:table-cell">Error rate trend</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((s) => (
            <TableRow
              key={s.service}
              tabIndex={0}
              aria-selected={focused === s.service}
              className={cn('motion-row h-16 cursor-pointer', focused === s.service && 'bg-muted/60')}
              onClick={() => onPick(s.service)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onPick(s.service)
                }
              }}
            >
              <TableCell className="pl-5">
                <p className="font-medium">{s.service}</p>
                <p className="text-muted-foreground text-xs">{s.region}</p>
              </TableCell>
              <TableCell>
                <Status status={s.status} />
              </TableCell>
              <TableCell className="hidden text-right tabular-nums md:table-cell"><SubtleNumber value={s.current.requests} text={formatCount(s.current.requests)} /></TableCell>
              <TableCell className="text-right">
                <p className="tabular-nums">
                  <SubtleNumber value={s.current.errorRate} text={formatPercent(s.current.errorRate)} />
                </p>
                <Change metric="errorRate" now={s.current.errorRate} before={s.previous?.errorRate ?? null} />
              </TableCell>
              <TableCell className="hidden text-right sm:table-cell">
                <p className="tabular-nums">
                  {s.current.p95Ms === null ? 'n/a' : <SubtleNumber value={s.current.p95Ms} text={formatMs(s.current.p95Ms)} />}
                </p>
                <Change metric="p95Ms" now={s.current.p95Ms} before={s.previous?.p95Ms ?? null} />
              </TableCell>
              <TableCell className="hidden text-right tabular-nums lg:table-cell"><SubtleNumber value={s.current.costUsd} text={formatDollars(s.current.costUsd)} /></TableCell>
              <TableCell className="hidden pr-5 lg:table-cell">
                <Sparkline
                  values={rows.filter((row) => row.service === s.service).map((row) => rowValue('errorRate', row))}
                  label={`${s.service} error rate per day`}
                  emphasis={s.status === 'degrading'}
                />
              </TableCell>
            </TableRow>
          ))}
          {shown.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="text-muted-foreground h-24 text-center text-base">
                No service or region matches "{search}".
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </section>
  )
}
