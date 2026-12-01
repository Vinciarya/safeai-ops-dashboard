export type UsageRow = {
  date: string
  service: string
  region: string
  requests: number
  errors: number
  p95Ms: number | null
  costUsd: number | null
}

export type ServiceRef = Pick<UsageRow, 'service' | 'region'>

export type IssueKind =
  | 'invalid_row'
  | 'relabeled'
  | 'duplicate'
  | 'conflict'
  | 'negative_cost'
  | 'missing_p95'
  | 'missing_day'
  | 'unsorted'

export type DataIssue = {
  kind: IssueKind
  date: string
  service: string
  detail: string
}

export type Kpis = {
  requests: number
  errors: number
  errorRate: number
  p95Ms: number | null
  costUsd: number
}

export type Alert = ServiceRef & {
  reasons: string[]
  current: Kpis
  previous: Kpis
}

export type Comparison = {
  current: Kpis
  previous: Kpis | null
}

export type ServiceStatus = 'degrading' | 'ok'

export type ServiceSummary = ServiceRef & Comparison & { status: ServiceStatus }

export type DateRange = {
  from: string
  to: string
}

export type DashboardResponse = {
  dataRange: DateRange
  range: DateRange
  previousRange: DateRange | null
  services: ServiceRef[]
  kpis: Comparison
  byService: ServiceSummary[]
  rows: UsageRow[]
  alerts: Alert[]
  issues: DataIssue[]
}
