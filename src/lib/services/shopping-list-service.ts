import { prisma } from '@/lib/db'
import type { EntityBrand } from '@/lib/brand-mark'
import { RECENTLY_DONE_DAYS, isStarred } from '@/lib/shopping-list'
import { brandOf } from './brand-of'
import { getSuggestedFoldersForSets, getSuggestedFoldersForStagingSets } from './archive-service'
import type { SuggestedFolderInfo } from './archive-service'
import { getHeadshotsForPersons } from './media-service'

// The Shopping List (2026-12-30, rebuilt with the user): every set flagged "must buy" in the staged view (or on a set
// page), grouped by channel on the page. What it needs to buy and to recognise a set — cover, date, the full title,
// the cast, the image count — and its state: open · bought (purchasedAt) · done (shoppingDoneAt, when the archive has
// it — see settleShoppingEntry in archive-service). No paging: the list is a few hundred at most.

export type ShoppingPerson = {
  name: string
  icgId: string
  personId: string | null
  thumbnailUrl: string | null
  status: 'known' | 'candidate' | 'new'
}

export type ShoppingChannel = {
  /** the channel's id, else its imported name — the group key */
  key: string
  id: string | null
  name: string
  shortName: string | null
  url: string | null
  brand: EntityBrand | null
}

export type ShoppingSuggestion = Pick<SuggestedFolderInfo, 'folderId' | 'folderName' | 'fullPath' | 'fileCount' | 'confidence'>

export type ShoppingItem = {
  id: string
  type: 'staging' | 'set'
  title: string
  releaseDate: Date | null
  isVideo: boolean
  imageCount: number | null
  coverUrl: string | null
  starred: boolean
  purchasedAt: Date | null
  doneAt: Date | null
  notes: string | null
  persons: ShoppingPerson[]
  channel: ShoppingChannel
  /** an archive folder proposed for it — "In the archive?" on open sets, Confirm / Reject on bought ones */
  suggestion: ShoppingSuggestion | null
}

const CHANNEL_SELECT = { id: true, name: true, shortName: true, url: true, logoKey: true, markFont: true, markColor: true } as const

type ChannelRow = { id: string; name: string; shortName: string | null; url: string | null; logoKey: string | null; markFont: string | null; markColor: string | null }

const channelOf = (ch: ChannelRow | null, fallbackName: string | null): ShoppingChannel =>
  ch
    ? { key: ch.id, id: ch.id, name: ch.name, shortName: ch.shortName, url: ch.url, brand: brandOf(ch) }
    : { key: `name:${(fallbackName ?? '?').toLowerCase()}`, id: null, name: fallbackName ?? 'Unknown channel', shortName: null, url: null, brand: null }

type RawPerson = { name: string; icgId: string; personId?: string; status?: ShoppingPerson['status'] }

const rawPersons = (json: unknown): RawPerson[] =>
  (Array.isArray(json) ? json : []).filter(
    (p): p is RawPerson => !!p && typeof p === 'object' && typeof (p as RawPerson).name === 'string' && typeof (p as RawPerson).icgId === 'string',
  )

/** A staged set's own cover is local media only (it holds "/staging/"); a harvested URL is never shown */
const localCover = (url: string | null): string | null => (url && url.includes('/staging/') ? url : null)

const STAGING_SELECT = {
  id: true,
  title: true,
  channelName: true,
  channel: { select: CHANNEL_SELECT },
  releaseDate: true,
  isVideo: true,
  imageCount: true,
  coverImageUrl: true,
  participantStatuses: true,
  mediaPriority: true,
  purchasedAt: true,
  shoppingDoneAt: true,
  mediaQueueAt: true,
  notes: true,
} as const

export async function getShoppingList(now: Date = new Date()): Promise<{ open: ShoppingItem[]; done: ShoppingItem[] }> {
  const since = new Date(now.getTime() - RECENTLY_DONE_DAYS * 86_400_000)
  const onList = { mediaQueueAt: { not: null } }
  const recentlyDone = { mediaQueueAt: null, shoppingDoneAt: { gte: since } }

  const [stagingSets, sets] = await Promise.all([
    prisma.stagingSet.findMany({ where: { OR: [onList, recentlyDone] }, select: STAGING_SELECT }),
    prisma.set.findMany({
      where: { OR: [onList, recentlyDone] },
      select: {
        id: true,
        title: true,
        type: true,
        channel: { select: CHANNEL_SELECT },
        releaseDate: true,
        imageCount: true,
        mediaPriority: true,
        purchasedAt: true,
        shoppingDoneAt: true,
        notes: true,
        mediaQueueAt: true,
        // a promoted set keeps its staged origin's cover and cast — the same picture as before promotion
        stagingPromotions: { select: { coverImageUrl: true, participantStatuses: true }, take: 1 },
        participants: {
          select: { person: { select: { id: true, icgId: true, aliases: { where: { isCommon: true }, select: { name: true }, take: 1 } } } },
        },
      },
    }),
  ])

  const [stagingSug, setSug] = await Promise.all([
    getSuggestedFoldersForStagingSets(stagingSets.filter((s) => s.mediaQueueAt).map((s) => s.id)),
    getSuggestedFoldersForSets(sets.filter((s) => s.mediaQueueAt).map((s) => s.id)),
  ])

  const setPersons = (s: (typeof sets)[number]): RawPerson[] => {
    const origin = rawPersons(s.stagingPromotions[0]?.participantStatuses)
    if (origin.length > 0) return origin
    const seen = new Set<string>()
    return s.participants.flatMap(({ person }) => {
      if (seen.has(person.id)) return []
      seen.add(person.id)
      return [{ name: person.aliases[0]?.name ?? person.icgId, icgId: person.icgId, personId: person.id, status: 'known' as const }]
    })
  }

  const personIds = [
    ...new Set([...stagingSets.flatMap((s) => rawPersons(s.participantStatuses)), ...sets.flatMap(setPersons)].flatMap((p) => (p.personId ? [p.personId] : []))),
  ]
  const headshots = await getHeadshotsForPersons(personIds)
  const persons = (raw: RawPerson[]): ShoppingPerson[] =>
    raw.map((p) => ({
      name: p.name,
      icgId: p.icgId,
      personId: p.personId ?? null,
      thumbnailUrl: p.personId ? (headshots.get(p.personId)?.thumbUrl ?? null) : null,
      status: p.status ?? 'new',
    }))
  const suggestion = (s: SuggestedFolderInfo | undefined): ShoppingSuggestion | null =>
    s ? { folderId: s.folderId, folderName: s.folderName, fullPath: s.fullPath, fileCount: s.fileCount, confidence: s.confidence } : null

  const items: ShoppingItem[] = [
    ...stagingSets.map((s) => ({
      id: s.id,
      type: 'staging' as const,
      title: s.title,
      releaseDate: s.releaseDate,
      isVideo: s.isVideo,
      imageCount: s.imageCount,
      coverUrl: localCover(s.coverImageUrl),
      starred: isStarred(s.mediaPriority),
      purchasedAt: s.purchasedAt,
      doneAt: s.mediaQueueAt ? null : s.shoppingDoneAt,
      notes: s.notes,
      persons: persons(rawPersons(s.participantStatuses)),
      channel: channelOf(s.channel, s.channelName),
      suggestion: suggestion(stagingSug.get(s.id)),
    })),
    ...sets.map((s) => ({
      id: s.id,
      type: 'set' as const,
      title: s.title,
      releaseDate: s.releaseDate,
      isVideo: s.type === 'video',
      imageCount: s.imageCount,
      coverUrl: localCover(s.stagingPromotions[0]?.coverImageUrl ?? null),
      starred: isStarred(s.mediaPriority),
      purchasedAt: s.purchasedAt,
      doneAt: s.mediaQueueAt ? null : s.shoppingDoneAt,
      notes: s.notes,
      persons: persons(setPersons(s)),
      channel: channelOf(s.channel, null),
      suggestion: suggestion(setSug.get(s.id)),
    })),
  ]

  // on the list = mediaQueueAt set; done = it left the list because the archive has it (within the last 14 days)
  return {
    open: items.filter((i) => i.doneAt == null),
    done: items.filter((i) => i.doneAt != null).sort((a, b) => b.doneAt!.getTime() - a.doneAt!.getTime()),
  }
}
