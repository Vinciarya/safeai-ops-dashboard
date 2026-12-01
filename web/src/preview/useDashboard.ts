import { useEffect, useState } from 'react'
import type { DashboardResponse } from '../../../server/src/types.ts'

export type DashboardQuery = { service?: string; from?: string; to?: string }

export type ApiProblem = { error: string; details: { param: string; message: string }[] }

export type DashboardState =
  | { kind: 'loading' }
  | { kind: 'ready'; data: DashboardResponse }
  | { kind: 'invalid'; problem: ApiProblem }
  | { kind: 'failed'; message: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isDashboard(value: unknown): value is DashboardResponse {
  return (
    isRecord(value) &&
    isRecord(value.range) &&
    isRecord(value.kpis) &&
    ['services', 'byService', 'rows', 'alerts', 'issues'].every((key) => Array.isArray(value[key]))
  )
}

function isProblem(value: unknown): value is ApiProblem {
  return isRecord(value) && typeof value.error === 'string' && Array.isArray(value.details)
}

export function toSearch(query: DashboardQuery): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, value)
  }
  const search = params.toString()
  return search ? `?${search}` : ''
}

export function useDashboard(query: DashboardQuery): DashboardState {
  const search = toSearch(query)
  const [settled, setSettled] = useState<{ search: string; state: DashboardState } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const settle = (state: DashboardState) => setSettled({ search, state })
    fetch(`/api/dashboard${search}`, { signal: controller.signal })
      .then(async (res) => {
        const body: unknown = await res.json()
        if (res.ok && isDashboard(body)) return settle({ kind: 'ready', data: body })
        if (res.status === 400 && isProblem(body)) return settle({ kind: 'invalid', problem: body })
        settle({ kind: 'failed', message: `Unexpected response ${res.status}` })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        settle({ kind: 'failed', message: error instanceof Error ? error.message : 'Request failed' })
      })
    return () => controller.abort()
  }, [search])

  return settled?.search === search ? settled.state : { kind: 'loading' }
}
