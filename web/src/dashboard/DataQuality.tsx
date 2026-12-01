import { ArrowDownUp, CircleOff, Copy, DollarSign, GitMerge, Tag, TimerOff, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { DataIssue, IssueKind } from '../../../server/src/types.ts'
import { shortDate } from './metrics'

const ISSUE_COPY: Record<IssueKind, { title: string; icon: LucideIcon }> = {
  relabeled: { title: 'Mislabeled row corrected', icon: Tag },
  duplicate: { title: 'Duplicate row removed', icon: Copy },
  conflict: { title: 'Conflicting row ignored', icon: GitMerge },
  negative_cost: { title: 'Negative cost left out', icon: DollarSign },
  missing_p95: { title: 'Missing p95 left blank', icon: TimerOff },
  missing_day: { title: 'Day with no data', icon: CircleOff },
  invalid_row: { title: 'Invalid row dropped', icon: TriangleAlert },
  unsorted: { title: 'Rows re-sorted by date', icon: ArrowDownUp },
}

export function DataQuality({ issues }: { issues: DataIssue[] }) {
  return (
    <section className="bg-card rounded-card border" aria-labelledby="quality-heading">
      <header className="border-b px-5 py-4">
        <h2 id="quality-heading" className="text-base font-semibold">
          Data fixes
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">
          {issues.length} {issues.length === 1 ? 'fix' : 'fixes'} applied before any number on this page.
        </p>
      </header>
      <ul className="divide-y">
        {issues.map((issue) => {
          const { title, icon: Icon } = ISSUE_COPY[issue.kind]
          return (
            <li key={`${issue.kind}-${issue.date}-${issue.service}`} className="flex gap-3 px-5 py-3">
              <Icon className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
              <div className="min-w-0">
                <p className="text-sm font-medium">{title}</p>
                <p className="text-muted-foreground text-sm">
                  {issue.service}, {shortDate(issue.date)}. {issue.detail}
                </p>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
