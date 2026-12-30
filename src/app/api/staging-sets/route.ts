import { NextResponse } from 'next/server'
import { withTenantFromHeaders } from '@/lib/tenant-context'
import { buildUrl } from '@/lib/media-url'
import { brandOf } from '@/lib/services/brand-of'
import { archiveCoverKeyFor } from '@/lib/services/import/staging-set-service'
import { getStagingSetsFiltered } from '@/lib/services/import/staging-set-service'
import { getSuggestedFoldersForStagingSets, getConflictingLinks } from '@/lib/services/archive-service'
import { getHeadshotsForPersons } from '@/lib/services/media-service'
import type { ParticipantStatus } from '@/lib/services/import/staging-set-service'
import type { ChannelTier, StagingSetStatus } from '@/generated/prisma/client'
import type { ArchiveFilterValue } from '@/components/staging-sets/staging-set-filter-bar'

export async function GET(request: Request) {
  return withTenantFromHeaders(async () => {
    try {
      const url = new URL(request.url)

      const statusParam = url.searchParams.get('status')
      const status = statusParam
        ? (statusParam.split(',') as StagingSetStatus[])
        : undefined

      const priorityParam = url.searchParams.get('priority')
      const priority = priorityParam
        ? priorityParam.split(',').map(Number)
        : undefined

      const channelTierParam = url.searchParams.get('channelTier')
      const channelTier = channelTierParam
        ? (channelTierParam.split(',') as ChannelTier[])
        : undefined

      const isVideoParam = url.searchParams.get('isVideo')
      const isVideo = isVideoParam === 'true' ? true : isVideoParam === 'false' ? false : undefined
      const noDate = url.searchParams.get('noDate') === 'true' || undefined
      const hasDateSuggestion = url.searchParams.get('hasDateSuggestion') === 'true' || undefined
      const noCover = url.searchParams.get('noCover') === 'true' || undefined
      const archiveNamesOthers = url.searchParams.get('archiveNamesOthers') === 'true' || undefined
      const hasPersonEvidence = url.searchParams.get('hasPersonEvidence') === 'true' || undefined

      const showDuplicates = url.searchParams.get('showDuplicates') === 'true' || undefined

      const result = await getStagingSetsFiltered({
        status,
        hasMatch: url.searchParams.get('hasMatch') === 'true'
          ? true
          : url.searchParams.get('hasMatch') === 'false'
            ? false
            : undefined,
        matchType: (url.searchParams.get('matchType') as 'exact' | 'probable') || undefined,
        showDuplicates,
        isVideo,
        noDate,
        hasDateSuggestion,
        noCover,
        archiveNamesOthers,
        hasPersonEvidence,
        personId: url.searchParams.get('personId') || undefined,
        channelId: url.searchParams.get('channelId') || undefined,
        channelIds: url.searchParams.get('channelIds')?.split(',').filter(Boolean) || undefined,
        channelTier,
        dateFrom: url.searchParams.get('dateFrom') || undefined,
        dateTo: url.searchParams.get('dateTo') || undefined,
        batchId: url.searchParams.get('batchId') || undefined,
        priority,
        archiveFilter: (url.searchParams.get('archiveFilter') as ArchiveFilterValue) || undefined,
        readyForPromotion: url.searchParams.get('readyForPromotion') === 'true' || undefined,
        search: url.searchParams.get('search') || undefined,
        tags: url.searchParams.get('tags') || undefined,
        sort: (url.searchParams.get('sort') as 'date' | 'title' | 'priority' | 'importDate' | 'undatedFirst') || undefined,
        sortDir: (url.searchParams.get('sortDir') as 'asc' | 'desc') || undefined,
        cursor: url.searchParams.get('cursor') || undefined,
        offset: url.searchParams.get('offset') ? Number(url.searchParams.get('offset')) : undefined,
        limit: url.searchParams.get('limit') ? Number(url.searchParams.get('limit')) : undefined,
      })

      // Augment with suggested archive folder info + conflict detection (one batch query each)
      const stagingIds = result.items.map((i) => i.id)
      // The cast's avatars live, not the URL cached in participantStatuses (2026-12-28): a headshot
      // changes in many places and a re-bake gives it a new versioned key — the cache went stale.
      const statusesOf = (item: { participantStatuses: unknown }) =>
        (Array.isArray(item.participantStatuses) ? item.participantStatuses : []) as ParticipantStatus[]
      const castIds = [...new Set(result.items.flatMap((i) => statusesOf(i).flatMap((p) => (p.personId ? [p.personId] : []))))]
      const [suggestions, conflicts, headshots] = await Promise.all([
        getSuggestedFoldersForStagingSets(stagingIds),
        getConflictingLinks(stagingIds),
        getHeadshotsForPersons(castIds),
      ])
      const augmentedItems = result.items.map((item) => ({
        ...item,
        participantStatuses: item.participantStatuses == null
          ? item.participantStatuses
          : statusesOf(item).map((p) => (p.personId ? { ...p, thumbnailUrl: headshots.get(p.personId)?.url } : p)),
        // A set developed from an archive folder has no cover of its own — the one
        // that belongs to it is the folder's, already in MinIO. Resolved here
        // because buildUrl needs the tenant bucket from AsyncLocalStorage.
        archiveCoverUrl: (() => {
          const key = archiveCoverKeyFor(item)
          return key ? buildUrl(key) : null
        })(),
        channelBrand: item.channel ? brandOf(item.channel) : null,
        suggestedArchiveFolder: suggestions.get(item.id) ?? null,
        hasLinkConflict: conflicts.get(item.id)?.kind === 'taken',
        // Which folder blocks it, and what that folder is linked to — a badge
        // saying only "taken" leaves the operator searching the archive by hand
        // for something this query already knows.
        linkConflict: (() => {
          const c = conflicts.get(item.id)
          return c?.kind === 'taken' ? c : null
        })(),
        // A folder of that day no one has confirmed: perhaps hers
        freeDayFolders: (() => {
          const c = conflicts.get(item.id)
          return c?.kind === 'free' ? c.folderNames : null
        })(),
      }))

      return NextResponse.json({ ...result, items: augmentedItems })
    } catch (err) {
      console.error('Staging sets list error:', err)
      return NextResponse.json(
        { error: 'Failed to load staging sets' },
        { status: 500 },
      )
    }
  })
}
