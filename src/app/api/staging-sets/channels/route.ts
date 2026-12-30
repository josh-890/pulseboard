import { NextResponse } from 'next/server'
import { withTenantFromHeaders } from '@/lib/tenant-context'
import { brandOf } from '@/lib/services/brand-of'
import { getStagingChannelOptions } from '@/lib/services/import/staging-set-service'

/** The staged view's Channel filter: every channel with staged sets — id, name, mark, count (2026-12-30) */
export async function GET() {
  return withTenantFromHeaders(async () => {
    try {
      const options = await getStagingChannelOptions()
      return NextResponse.json(
        options.map((c) => ({ id: c.id, name: c.name, shortName: c.shortName, count: c.count, brand: brandOf(c) })),
      )
    } catch (err) {
      console.error('Staging channel options error:', err)
      return NextResponse.json({ error: 'Failed to load channels' }, { status: 500 })
    }
  })
}
