import { prisma } from '@/lib/db'

/**
 * Claim a throttled full refresh (2026-12-28 — today the weekly night run, staging-full-refresh.ts).
 *
 * Atomically sets the `Setting` timestamp under `key` to now — but only when it is
 * missing or older than `hours`. Returns true for the one caller that won the
 * claim; every other caller (a reload, a second tab, another process) gets false
 * and must not start the refresh. The timestamp is written at the START, so a
 * running refresh is never started twice; a refresh that crashes waits for the
 * next window (the manual Refresh button runs one any time).
 *
 * Values are ISO strings (`toISOString`, always UTC "…Z"), so they compare as text.
 */
export async function claimStaleRefresh(key: string, hours = 24): Promise<boolean> {
  const now = new Date().toISOString()
  const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
  const claimed = await prisma.$executeRaw`
    INSERT INTO "Setting" (key, value, "updatedAt") VALUES (${key}, ${now}, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = now()
    WHERE "Setting".value < ${cutoff}
  `
  return claimed > 0
}
