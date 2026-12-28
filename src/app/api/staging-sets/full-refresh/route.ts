import { NextResponse } from 'next/server'
import { withTenantFromHeaders, getCurrentTenantId } from '@/lib/tenant-context'
import { getFullRefreshState, startFullRefresh } from '@/lib/services/import/staging-full-refresh'

export const dynamic = 'force-dynamic'

// The full refresh of every open staged set (participant statuses + Set matches), in the
// background (2026-12-28). GET = is one running, since when, how did the last end; POST = start
// one (the Refresh button) — returns at once, `started: false` while one runs (also the night run).
export async function GET() {
  return withTenantFromHeaders(async () => NextResponse.json(getFullRefreshState(getCurrentTenantId())))
}

export async function POST() {
  return withTenantFromHeaders(async () => {
    const { started, state } = startFullRefresh(getCurrentTenantId(), 'manual')
    return NextResponse.json({ started, ...state })
  })
}
