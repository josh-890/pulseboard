/**
 * The full refresh of every open staged set — participant statuses + Set matches — run in the
 * background (2026-12-28, agreed with the user). It replaced the daily refresh on page load: the
 * targeted refreshes (promote, Set edit / delete / merge, person create / delete / re-key, alias)
 * keep the caches current; the full run is the safety net — weekly in the night and on the
 * Refresh button.
 *
 * Never two at once per tenant: "running" lives in memory (one app container), so a restart or a
 * deploy that ended a run frees it. Kept on globalThis — the instrumentation bundle (night run)
 * and the route bundle (button) must see the same state.
 */

import { runWithTenant } from '@/lib/tenant-context'
import { refreshAllParticipantStatuses } from './participant-status-service'
import { refreshAllMatches } from './match-refresh-service'
import { claimStaleRefresh } from './refresh-claim'

export type FullRefreshReason = 'manual' | 'night'
export type FullRefreshRun = {
  reason: FullRefreshReason
  startedAt: string
  finishedAt?: string
  statuses?: number
  matches?: number
  error?: string
}
export type FullRefreshState = { running: FullRefreshRun | null; last: FullRefreshRun | null }

type Store = Map<string, FullRefreshState>
const g = globalThis as unknown as { __pulseboardStagingFullRefresh?: Store }
const store = (): Store => (g.__pulseboardStagingFullRefresh ??= new Map())

export function getFullRefreshState(tenantId: string): FullRefreshState {
  return store().get(tenantId) ?? { running: null, last: null }
}

/**
 * Start the full refresh for `tenantId` in the background. Returns at once; `started` is false
 * when one is already running (the state says since when).
 * `work` is the refresh itself — replaceable in tests.
 */
export function startFullRefresh(
  tenantId: string,
  reason: FullRefreshReason,
  work: () => Promise<{ statuses: number; matches: number }> = defaultWork,
): { started: boolean; state: FullRefreshState } {
  const current = getFullRefreshState(tenantId)
  if (current.running) return { started: false, state: current }
  const run: FullRefreshRun = { reason, startedAt: new Date().toISOString() }
  store().set(tenantId, { running: run, last: current.last })
  void runWithTenant(tenantId, async () => {
    try {
      const { statuses, matches } = await work()
      Object.assign(run, { statuses, matches })
    } catch (err) {
      console.error(`Staging full refresh (${tenantId}, ${reason}) failed:`, err)
      run.error = String(err)
    } finally {
      run.finishedAt = new Date().toISOString()
      store().set(tenantId, { running: null, last: run })
    }
  })
  return { started: true, state: getFullRefreshState(tenantId) }
}

async function defaultWork() {
  const [statuses, matches] = await Promise.all([refreshAllParticipantStatuses(), refreshAllMatches()])
  return { statuses, matches }
}

// ─── The weekly night run ─────────────────────────────────────────────────

export const NIGHT_RUN_KEY = 'staging.fullRefresh.lastNightRun'
/** a little under a week, so the hourly check catches the same night window each week */
export const NIGHT_RUN_EVERY_HOURS = 6 * 24 + 12
const NIGHT_FROM = 2
const NIGHT_TO = 5
const NIGHT_TZ = 'Europe/Berlin'

/** 02:00 ≤ local time < 05:00 (Europe/Berlin — the container may run on UTC) */
export function inNightWindow(now: Date): boolean {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: NIGHT_TZ }).format(now))
  return hour >= NIGHT_FROM && hour < NIGHT_TO
}

/**
 * The hourly check: in the night window, with nothing running and the last night run older than
 * ~a week (claimed atomically in `Setting`), start the full refresh. True when it started one.
 */
export async function maybeStartNightRun(
  tenantId: string,
  now: Date = new Date(),
  work?: () => Promise<{ statuses: number; matches: number }>,
): Promise<boolean> {
  if (!inNightWindow(now)) return false
  if (getFullRefreshState(tenantId).running) return false
  const claimed = await runWithTenant(tenantId, () => claimStaleRefresh(NIGHT_RUN_KEY, NIGHT_RUN_EVERY_HOURS))
  if (!claimed) return false
  return startFullRefresh(tenantId, 'night', work).started
}
