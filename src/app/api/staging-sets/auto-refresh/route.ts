import { NextResponse } from 'next/server'
import { withTenantFromHeaders } from '@/lib/tenant-context'
import { refreshIfStale } from '@/lib/services/import/participant-status-service'
import { refreshMatchesIfStale } from '@/lib/services/import/match-refresh-service'

export const dynamic = 'force-dynamic'

// The 24 h auto-refresh of participant statuses and matches, called once when the Staging
// Sets workspace mounts (2026-12-28). A route, not a server action: Next.js runs a tab's
// server actions one after another, and a full match refresh over every open staged set
// takes long — as an action it held up every later click ("Linking folder…" spun until it
// was done). Each refresh claims its window at the start (claimStaleRefresh), so a reload
// or a second tab during a run starts no second one.
export async function POST() {
  return withTenantFromHeaders(async () => {
    try {
      const [statuses, matches] = await Promise.all([refreshIfStale(), refreshMatchesIfStale()])
      return NextResponse.json({ statuses, matches })
    } catch (err) {
      console.error('Staging sets auto-refresh error:', err)
      return NextResponse.json({ error: 'Auto-refresh failed' }, { status: 500 })
    }
  })
}
