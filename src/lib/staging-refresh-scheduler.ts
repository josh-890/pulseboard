import { getAllTenants } from '@/lib/tenants'
import { maybeStartNightRun } from '@/lib/services/import/staging-full-refresh'

// The weekly night run of the staged-set full refresh (2026-12-28): once an hour the server asks,
// per tenant, whether it is night (02:00–05:00 Europe/Berlin) and the last run is ~a week old.
// Started once per server from src/instrumentation.ts (Node runtime only).

const HOUR = 60 * 60 * 1000
const g = globalThis as unknown as { __pulseboardStagingRefreshScheduler?: ReturnType<typeof setInterval> }

export function startStagingRefreshScheduler(): void {
  if (g.__pulseboardStagingRefreshScheduler) return
  const tick = () => {
    for (const t of getAllTenants()) {
      maybeStartNightRun(t.id).catch((err) => console.error(`Staging night run check (${t.id}) failed:`, err))
    }
  }
  g.__pulseboardStagingRefreshScheduler = setInterval(tick, HOUR)
  g.__pulseboardStagingRefreshScheduler.unref?.()
}
