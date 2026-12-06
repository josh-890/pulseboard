/**
 * Group confirmation (ADR-0027, plan slice 5) — the first code in this project
 * that writes person attribution at volume.
 *
 * What confirmation does, and deliberately does not do:
 *
 *   DOES  write an `ArchiveFolderAttribution` per (folder, person), and mint a
 *         Contact for an ICG-ID the app does not know yet.
 *   DOES NOT create a Set, a StagingSet or a Person.
 *
 * That split follows from the measured data, not from taste: only 1.7 % of the
 * 28,377 suggestions point at a Person the app already has, and 84.8 % of the
 * suggested identities are unknown entirely. Confirming in bulk is therefore an
 * act of *identity registration*, not of linking — and materialisation belongs to
 * the curated per-person import path, which this table simply lets arrive
 * pre-informed about which folders are whose.
 */
import { prisma } from '@/lib/db'
import { normalizeForSearch } from '@/lib/normalize'
import { buildContactSearchNorm, lookupAids } from '@/lib/services/contact-service'
import type {
  AttributionDecision,
  FolderDevelopStatus,
  FolderIdentityStatus,
  Prisma,
} from '@/generated/prisma/client'
import {
  aggregateAttributionGroups,
  getAttributionGroups,
  type AttributionGroup,
} from '@/lib/services/attribution-suggestion-service'
import {
  archiveFieldsFromFolder,
  confirmArchiveFolderLink,
  dropRivalSuggestions,
  parseFolderParticipantRaw,
} from '@/lib/services/archive-service'
import { buildUrl } from '@/lib/media-url'
import { resolvePersonReferences, type PersonReference } from '@/lib/services/person-reference-service'
import { UNSETTLED_FOLDER } from '@/lib/services/archive-unsettled'
export { candidatesForFolder, type FolderCandidate } from '@/lib/attribution-candidates'
import {
  createStagingSetFromOrphan,
  type StagingSetFromFolderOverrides,
} from '@/lib/services/archive-service'
import {
  addStagingSetParticipant,
  type StagingParticipantInput,
} from '@/lib/services/staging-set-participants'
import { loadCasts } from '@/lib/services/set-cast-service'
import { archivePeopleMissingFromCast } from '@/lib/archive-cast-gap'

export type ConfirmResult = {
  groupKey: string
  /** Folders that received at least one attribution. */
  attributedFolders: number
  attributionRows: number
  /**
   * Folders in the group that suggested none of the confirmed persons.
   *
   * Never attributed by association: in `MPL | nata` 80 folders name Nata and 3
   * name someone else entirely. Sweeping those 3 along would be the one way this
   * feature puts a person into a career they were never part of.
   */
  dissentingFolders: number
  /** Folders with no suggestion at all — untouched, still unexplained. */
  silentFolders: number
  contactsCreated: number
  personsLinked: number
}

/** Resolve an ICG-ID to a curated Person, or mint/refresh the ghost Contact. */
async function resolveIdentity(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  icgId: string,
  name: string,
): Promise<{ personId: string | null; contactId: string | null; created: boolean }> {
  const person = await tx.person.findUnique({ where: { icgId }, select: { id: true } })
  if (person) return { personId: person.id, contactId: null, created: false }

  const existing = await tx.contact.findUnique({ where: { icgId }, select: { id: true } })
  if (existing) return { personId: null, contactId: existing.id, created: false }

  // `source: 'import'` — the enum has only import|manual, and this identity did
  // come from an import file (the catalogue's), just by way of the archive.
  const contact = await tx.contact.create({
    data: {
      icgId,
      name,
      nameNorm: normalizeForSearch(name),
      searchNorm: buildContactSearchNorm({ name, icgId }),
      source: 'import',
    },
    select: { id: true },
  })
  return { personId: null, contactId: contact.id, created: true }
}

export type GroupMember = {
  id: string
  suggestions: { icgId: string; name: string }[]
}

export type AttributionPlan = {
  /** folderId → the confirmed ICG-IDs that folder actually suggested. */
  perFolder: Map<string, string[]>
  /** Folders that suggested someone, but none of the confirmed people. */
  dissenting: string[]
  /** Folders with no suggestion at all. */
  silent: string[]
}

/**
 * Decide what a confirmation writes — pure, so the one rule that keeps this
 * feature safe is testable without a database.
 *
 * **A folder is attributed to exactly the confirmed people it itself suggested.**
 * Never to the group's verdict as such. In `MPL | nata` 80 folders name Nata and
 * 3 name someone else; sweeping those 3 along on the group's say-so is the one
 * way this feature could put a person into a career they were never part of.
 * They are counted and left for individual review instead.
 */
export function planAttributions(members: GroupMember[], icgIds: string[]): AttributionPlan {
  const wanted = new Set(icgIds)
  const perFolder = new Map<string, string[]>()
  const dissenting: string[] = []
  const silent: string[] = []

  for (const m of members) {
    if (m.suggestions.length === 0) {
      silent.push(m.id)
      continue
    }
    const matching = [...new Set(m.suggestions.map((s) => s.icgId))].filter((i) => wanted.has(i))
    if (matching.length === 0) dissenting.push(m.id)
    else perFolder.set(m.id, matching)
  }

  return { perFolder, dissenting, silent }
}

/** The display name for each confirmed person, taken from the suggestions carrying them. */
export function namesForConfirmation(members: GroupMember[], icgIds: string[]): Map<string, string> {
  const wanted = new Set(icgIds)
  const nameOf = new Map<string, string>()
  for (const m of members) {
    for (const s of m.suggestions) {
      if (wanted.has(s.icgId) && !nameOf.has(s.icgId)) nameOf.set(s.icgId, s.name)
    }
  }
  // An ICG-ID nobody named still gets confirmed — it just has no better label.
  for (const icgId of icgIds) if (!nameOf.has(icgId)) nameOf.set(icgId, icgId)
  return nameOf
}

/** The folders behind a `SHORT|alias` key. Recomputed, never stored — the key is derived. */
async function membersOfGroup(groupKey: string): Promise<GroupMember[]> {
  const [short] = groupKey.split('|')
  const rows = await prisma.archiveFolder.findMany({
    where: {
      ...UNSETTLED_FOLDER,
      ...(short === '?' ? { parsedShortName: null } : { parsedShortName: { equals: short, mode: 'insensitive' } }),
    },
    select: {
      id: true,
      folderName: true,
      parsedShortName: true,
      suggestions: { select: { icgId: true, name: true } },
    },
  })
  return rows
    .filter((r) => {
      const alias = normalizeForSearch(parseFolderParticipantRaw(r.folderName) ?? '')
      return `${(r.parsedShortName ?? '?').toUpperCase()}|${alias}` === groupKey
    })
    .map((r) => ({ id: r.id, suggestions: r.suggestions }))
}

/**
 * Confirm ONE folder as the given people — the unit of decision.
 *
 * The group-level confirm this replaces could attach a person to 204 folders at
 * once, and `AA | Anna` proved the group mixes distinct people under one alias.
 * The same failure is documented in Apple Photos, where confirming a single face
 * pulls in look-alikes and merges two people into one album, and FamilySearch —
 * the closest analogue in kind and in stakes — offers no bulk accept at all.
 *
 * Multi-folder confirmation still exists, but only through
 * `confirmFoldersIdentity` over a selection the operator built by hand. Nothing
 * is ever pre-selected.
 */
export async function confirmFolderIdentity(
  folderId: string,
  icgIds: string[],
  names?: Record<string, string>,
): Promise<ConfirmResult> {
  return confirmFoldersIdentity([folderId], icgIds, names)
}

/**
 * Confirm a hand-built selection of folders as the given people.
 *
 * Unlike the group confirm it replaces, every folder here was individually
 * selected, so attribution is unconditional: the operator has already said "these
 * ones". The safety property moves from the write to the selection.
 */
export async function confirmFoldersIdentity(
  folderIds: string[],
  icgIds: string[],
  names?: Record<string, string>,
): Promise<ConfirmResult> {
  if (icgIds.length === 0) throw new Error('Confirming needs at least one person')
  if (folderIds.length === 0) throw new Error('Confirming needs at least one folder')

  const folders = await prisma.archiveFolder.findMany({
    where: { id: { in: folderIds } },
    select: { id: true, suggestions: { select: { icgId: true, name: true } } },
  })
  if (folders.length === 0) throw new Error('No such folder')

  // A name may come from the caller (the picker knows it), otherwise from the
  // folder's own suggestions, otherwise the ICG-ID stands for itself.
  const nameOf = namesForConfirmation(
    folders.map((f) => ({ id: f.id, suggestions: f.suggestions })),
    icgIds,
  )
  for (const [icgId, name] of Object.entries(names ?? {})) {
    if (name) nameOf.set(icgId, name)
  }

  return prisma.$transaction(async (tx) => {
    const identity = new Map<string, { personId: string | null; contactId: string | null }>()
    let contactsCreated = 0
    let personsLinked = 0
    for (const icgId of icgIds) {
      const r = await resolveIdentity(tx, icgId, nameOf.get(icgId)!)
      identity.set(icgId, { personId: r.personId, contactId: r.contactId })
      if (r.created) contactsCreated++
      if (r.personId) personsLinked++
    }

    let attributionRows = 0
    for (const f of folders) {
      for (const icgId of icgIds) {
        const id = identity.get(icgId)!
        // Upsert: re-confirming after an undo must converge rather than throw.
        await tx.archiveFolderAttribution.upsert({
          where: { archiveFolderId_icgId: { archiveFolderId: f.id, icgId } },
          create: {
            archiveFolderId: f.id,
            icgId,
            name: nameOf.get(icgId)!,
            personId: id.personId,
            contactId: id.contactId,
          },
          update: { personId: id.personId, contactId: id.contactId, name: nameOf.get(icgId)! },
        })
        attributionRows++
      }
      await setReview(tx, f.id, { identity: 'CONFIRMED' })
    }

    return {
      groupKey: '',
      attributedFolders: folders.length,
      attributionRows,
      dissentingFolders: 0,
      silentFolders: 0,
      contactsCreated,
      personsLinked,
    }
  })
}

/** Write the per-folder review state, creating the row on first touch. */
async function setReview(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  folderId: string,
  data: { identity?: FolderIdentityStatus; develop?: FolderDevelopStatus },
): Promise<void> {
  const now = new Date()
  await tx.archiveFolderReview.upsert({
    where: { archiveFolderId: folderId },
    create: {
      archiveFolderId: folderId,
      ...(data.identity ? { identity: data.identity, identityAt: now } : {}),
      ...(data.develop ? { develop: data.develop, developAt: now } : {}),
    },
    update: {
      ...(data.identity ? { identity: data.identity, identityAt: now } : {}),
      ...(data.develop ? { develop: data.develop, developAt: now } : {}),
    },
  })
}

/**
 * "Not this person" — the folder leaves the open queue without an attribution.
 *
 * Rejecting is not the same as skipping: reject records a judgement (the
 * suggestion is wrong), skip records a deferral. Both remove the folder from the
 * open list, and neither writes an attribution.
 */
export async function rejectFolderIdentity(folderId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.archiveFolderAttribution.deleteMany({ where: { archiveFolderId: folderId } })
    await setReview(tx, folderId, { identity: 'REJECTED' })
  })
}

export async function skipFolderIdentity(folderId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await setReview(tx, folderId, { identity: 'SKIPPED' })
  })
}

/**
 * Undo one folder's identity decision.
 *
 * digiKam's People view has no undo for a wrong confirm and its users say so; a
 * keyboard that writes on a single keystroke has no business lacking one.
 */
export async function undoFolderIdentity(folderId: string): Promise<{ removedAttributions: number }> {
  return prisma.$transaction(async (tx) => {
    const removed = await tx.archiveFolderAttribution.deleteMany({ where: { archiveFolderId: folderId } })
    await tx.archiveFolderReview.deleteMany({ where: { archiveFolderId: folderId } })
    return { removedAttributions: removed.count }
  })
}

/**
 * Take one person off a folder.
 *
 * The counterpart of adding one: without it, correcting a cast of four meant
 * `U`, which drops all four, and typing the other three again. Removing the last
 * one leaves the folder unanswered — the state `U` produces, so no new one is
 * invented.
 *
 * The ghost `Contact` minted when the person was first attributed stays. It is
 * shared: other folders may rest on it, and deleting it here would take their
 * identity with it (the group undo settled this the same way).
 */
export async function removeFolderAttribution(
  folderId: string,
  icgId: string,
): Promise<{ removed: boolean; remaining: number }> {
  return prisma.$transaction(async (tx) => {
    const removed = await tx.archiveFolderAttribution.deleteMany({
      where: { archiveFolderId: folderId, icgId },
    })
    const remaining = await tx.archiveFolderAttribution.count({ where: { archiveFolderId: folderId } })
    if (remaining === 0) {
      await tx.archiveFolderReview.deleteMany({ where: { archiveFolderId: folderId } })
    }
    return { removed: removed.count > 0, remaining }
  })
}

/**
 * Rule a group out without attributing anyone.
 *
 * `NOT_A_PERSON` is not polish. The single largest group in the archive is
 * `W4B | w4b magazine` — 204 folders whose "alias" is a magazine title — and
 * `MPL | mpl studios` is the channel's own name. Without a way to say so, those
 * sit at the top of the queue forever.
 */
export async function decideAttributionGroup(
  groupKey: string,
  decision: Extract<AttributionDecision, 'NOT_A_PERSON' | 'SKIPPED'>,
  note?: string,
): Promise<{ groupKey: string; folderCount: number }> {
  const members = await membersOfGroup(groupKey)
  await prisma.attributionGroupDecision.upsert({
    where: { groupKey },
    create: { groupKey, decision, icgIds: [], folderCount: members.length, note: note ?? null },
    update: { decision, icgIds: [], folderCount: members.length, note: note ?? null },
  })
  return { groupKey, folderCount: members.length }
}

/**
 * Undo a decision: drop the verdict and every attribution it wrote.
 *
 * Contacts minted along the way are deliberately kept. They are a deduplicated
 * ghost register keyed on ICG-ID, harmless when unreferenced, and deleting one
 * could strip edges another confirmation or import has since attached to it.
 */
export async function undoAttributionGroup(groupKey: string): Promise<{ removedAttributions: number }> {
  return prisma.$transaction(async (tx) => {
    const removed = await tx.archiveFolderAttribution.deleteMany({ where: { groupKey } })
    await tx.attributionGroupDecision.deleteMany({ where: { groupKey } })
    return { removedAttributions: removed.count }
  })
}

export type AttributionQueueGroup = AttributionGroup & {
  decision: AttributionDecision | null
  decidedIcgIds: string[]
  /** Folders in the group that already carry an attribution. */
  attributedFolders: number
  /** Folders nobody has ruled on yet — the actual work left in this group. */
  openFolders: number
}

export type AttributionQueue = {
  groups: AttributionQueueGroup[]
  counts: {
    total: number
    open: number
    unanimous: number
    conflicted: number
    silent: number
    decided: number
    /** Groups holding at least one folder marked by hand. */
    marked: number
    notAPerson: number
    /** Folders still awaiting a decision, across every group. */
    openFolders: number
  }
}

/**
 * The work queue, ordered by leverage (folder count).
 *
 * Decided groups are filtered out by default rather than deleted: a decision must
 * survive the agent's next run, which rewrites every suggestion.
 */
export type AttributionView = 'open' | 'conflicted' | 'decided' | 'marked'

export async function getAttributionQueue(
  opts: { limit?: number; view?: AttributionView } = {},
): Promise<AttributionQueue> {
  const [groups, decisions, reviewed, unclaimedMarkers] = await Promise.all([
    getAttributionGroups(),
    prisma.attributionGroupDecision.findMany({
      select: { groupKey: true, decision: true, icgIds: true },
    }),
    // Per-folder progress is what the row reports now, so the operator can see at
    // a glance which groups still hold work rather than which were "confirmed".
    prisma.archiveFolderReview.findMany({
      where: { identity: { not: 'OPEN' } },
      select: { archiveFolderId: true, identity: true },
    }),
    // Folders carrying a hand marker nobody has confirmed yet. A marker written
    // *after* the folder was answered is new work, and counting it as answered
    // hid it everywhere: the folder is ruled on, so it left every view, while the
    // person on disk was never recorded (seen with "Gina Gerson" on a folder
    // whose other two people had just been confirmed).
    prisma.$queryRaw<{ archiveFolderId: string }[]>`
      SELECT DISTINCT s."archiveFolderId"
      FROM archive_folder_suggestion s
      WHERE s.source = 'FOLDER_ATTRIBUTION'
        AND NOT EXISTS (
          SELECT 1 FROM archive_folder_attribution a
          WHERE a."archiveFolderId" = s."archiveFolderId" AND a."icgId" = s."icgId"
        )
    `,
  ])

  const decisionOf = new Map(decisions.map((d) => [d.groupKey, d]))
  const ruledOn = new Set(reviewed.map((r) => r.archiveFolderId))
  const unclaimed = new Set(unclaimedMarkers.map((r) => r.archiveFolderId))
  const confirmed = new Set(reviewed.filter((r) => r.identity === 'CONFIRMED').map((r) => r.archiveFolderId))

  const enriched: AttributionQueueGroup[] = groups.map((g) => {
    const d = decisionOf.get(g.key)
    return {
      ...g,
      decision: d?.decision ?? null,
      decidedIcgIds: d?.icgIds ?? [],
      attributedFolders: g.folderIds.filter((id) => confirmed.has(id)).length,
      openFolders: g.folderIds.filter((id) => !ruledOn.has(id)).length,
      unclaimedMarked: g.folderIds.filter((id) => unclaimed.has(id)).length,
    }
  })

  const isOpen = (g: AttributionQueueGroup) => !g.decision && g.openFolders > 0
  const counts = {
    total: enriched.length,
    open: enriched.filter(isOpen).length,
    unanimous: enriched.filter((g) => isOpen(g) && g.votedFolders > 0 && g.unanimous).length,
    conflicted: enriched.filter((g) => isOpen(g) && g.votedFolders > 0 && !g.unanimous).length,
    silent: enriched.filter((g) => isOpen(g) && g.votedFolders === 0).length,
    decided: enriched.filter((g) => !isOpen(g)).length,
    // Groups holding a marker nobody has confirmed — deliberately NOT gated on
    // the group being otherwise open. A marker added to a folder you already
    // answered is exactly the case that had nowhere to appear.
    marked: enriched.filter((g) => (g.unclaimedMarked ?? 0) > 0).length,
    notAPerson: enriched.filter((g) => g.decision === 'NOT_A_PERSON').length,
    openFolders: enriched.reduce((n, g) => n + (g.decision ? 0 : g.openFolders), 0),
  }

  const view = opts.view ?? 'open'
  const visible =
    view === 'decided'
      ? enriched.filter((g) => !isOpen(g))
      : view === 'conflicted'
        ? enriched.filter((g) => isOpen(g) && g.votedFolders > 0 && !g.unanimous)
        : view === 'marked'
          // Most-marked first: the order that matches how the markers were made —
          // one person across a run of folders.
          ? enriched
              .filter((g) => (g.unclaimedMarked ?? 0) > 0)
              .sort((a, b) => (b.unclaimedMarked ?? 0) - (a.unclaimedMarked ?? 0))
          : enriched.filter(isOpen)

  return { groups: opts.limit ? visible.slice(0, opts.limit) : visible, counts }
}

/**
 * Folders in a group, with cover and current attribution — the confirmation view.
 *
 * `coverUrl` is resolved HERE, server-side. `buildUrl` reads the tenant bucket
 * through AsyncLocalStorage, so handing a client component the raw key and
 * letting it build the URL drags `node:async_hooks` into the browser bundle and
 * 500s the page — a mistake this codebase has already made once.
 */
export async function getGroupFoldersWithReferences(groupKey: string) {
  const folders = await getGroupFolders(groupKey)
  const icgIds = [
    ...new Set(folders.flatMap((f) => [...f.suggestions.map((s) => s.icgId), ...f.attributions.map((a) => a.icgId)])),
  ]
  const refs = await resolvePersonReferences(icgIds)
  // Sent as an array: a Map does not survive the server/client boundary.
  return { folders, references: [...refs.values()] }
}

export type WorkbenchFolderRow = {
  id: string
  folderName: string
  fullPath: string
  coverUrl: string | null
  isVideo: boolean
  suggestions: { icgId: string; name: string; tier: string; demotions: string[] }[]
  attributions: { icgId: string; name: string }[]
  identity: FolderIdentityStatus
  /** Candidates already dismissed here — X walks down the list, it does not close the card. */
  rejectedIcgIds: string[]
  /**
   * What the archive matcher proposes for this folder, if anything.
   *
   * Shown rather than acted on. A suggestion is a guess: 14% of live ones agreed
   * with their folder on neither date nor title. `agrees` says which hard fields
   * actually line up, so a bad guess is visibly bad instead of quietly blocking.
   */
  matcherSuggestion: {
    kind: 'staging' | 'set'
    id: string
    title: string
    releaseDate: string | null
    channelName: string | null
    confidence: string | null
    agrees: { date: boolean; title: boolean }
  } | null
}

/** Everything a workbench row needs, in one place — see `toWorkbenchFolder`. */
const WORKBENCH_FOLDER_SELECT = {
  id: true,
  folderName: true,
  fullPath: true,
  parsedShortName: true,
  coverKey: true,
  isVideo: true,
  suggestions: { select: { icgId: true, name: true, tier: true, demotions: true } },
  attributions: { select: { icgId: true, name: true } },
  review: { select: { identity: true, rejectedIcgIds: true } },
  parsedDate: true,
  parsedTitle: true,
  archiveLink: {
    select: {
      status: true,
      confidence: true,
      stagingSet: { select: { id: true, title: true, releaseDate: true, channelName: true } },
      set: { select: { id: true, title: true, releaseDate: true, channel: { select: { name: true } } } },
    },
  },
} as const

type WorkbenchFolderSource = Prisma.ArchiveFolderGetPayload<{ select: typeof WORKBENCH_FOLDER_SELECT }>

/** The one place a folder row is shaped, shared by the group and single-folder loaders. */
function toWorkbenchFolder(row: WorkbenchFolderSource): WorkbenchFolderRow {
  const { parsedShortName: _short, coverKey, review, archiveLink, parsedDate, parsedTitle, ...rest } = row
  return {
    ...rest,
    identity: review?.identity ?? ('OPEN' as FolderIdentityStatus),
    rejectedIcgIds: review?.rejectedIcgIds ?? [],
    matcherSuggestion: describeMatcherSuggestion(archiveLink, parsedDate, parsedTitle),
    coverUrl: coverKey ? buildUrl(coverKey) : null,
  }
}

export async function getGroupFolders(groupKey: string): Promise<WorkbenchFolderRow[]> {
  const [short] = groupKey.split('|')
  const rows = await prisma.archiveFolder.findMany({
    // The queue offers work, so a folder somebody has settled is not in it.
    // `getWorkbenchFolder` deliberately does the opposite — see the note there.
    where: {
      ...UNSETTLED_FOLDER,
      ...(short === '?' ? { parsedShortName: null } : { parsedShortName: { equals: short, mode: 'insensitive' } }),
    },
    select: WORKBENCH_FOLDER_SELECT,
    orderBy: { folderName: 'asc' },
  })
  return rows
    .filter((r) => {
      const alias = normalizeForSearch(parseFolderParticipantRaw(r.folderName) ?? '')
      return `${(r.parsedShortName ?? '?').toUpperCase()}|${alias}` === groupKey
    })
    .map(toWorkbenchFolder)
}

/**
 * One folder, whatever state it is in.
 *
 * **This is the only loader that does not apply `UNSETTLED_FOLDER`, and that is
 * the point.** The queue answers "what is still open"; this answers "I mean *this*
 * folder" — reached from the archive list, typically for a folder whose link was
 * confirmed long ago and which therefore cannot be found anywhere else. Wiring it
 * into the queue would put settled folders back in front of the operator as work,
 * so `attribution-confirm-service.test.ts` guards the distinction.
 */
export async function getWorkbenchFolder(folderId: string): Promise<WorkbenchFolderRow | null> {
  const row = await prisma.archiveFolder.findUnique({
    where: { id: folderId },
    select: WORKBENCH_FOLDER_SELECT,
  })
  return row ? toWorkbenchFolder(row) : null
}

export type DevelopCandidate = {
  id: string
  folderName: string
  fullPath: string
  coverUrl: string | null
  isVideo: boolean
  parsedDate: Date | null
  parsedShortName: string | null
  parsedTitle: string | null
  /** A StagingSet this folder almost certainly already is — link, do not duplicate. */
  existingStaging: ExistingStagingMatch | null
}

export type DevelopPerson = {
  icgId: string
  name: string
  personId: string | null
  contactId: string | null
  folders: DevelopCandidate[]
}

/**
 * Stage 2 (plan slice 6): confirmed folders that have no staging set yet.
 *
 * Grouped by PERSON, not by channel, because the question here is about a person
 * — "do I want their sets in the app now, or wait for their import file?" — while
 * stage 1's question was about a channel's alias. Different question, different
 * grouping, separate pass: splitting compound questions this way is what the
 * annotation research measured as the throughput win.
 */
export async function getDevelopQueue(opts: { limit?: number } = {}): Promise<DevelopPerson[]> {
  const rows = await prisma.archiveFolderAttribution.findMany({
    where: {
      archiveFolder: UNSETTLED_FOLDER,
      OR: [{ archiveFolder: { review: null } }, { archiveFolder: { review: { develop: 'PENDING' } } }],
    },
    select: {
      icgId: true,
      name: true,
      personId: true,
      contactId: true,
      archiveFolder: {
        select: {
          id: true,
          folderName: true,
          fullPath: true,
          coverKey: true,
          isVideo: true,
          parsedDate: true,
          parsedShortName: true,
          parsedTitle: true,
        },
      },
    },
    orderBy: { archiveFolder: { folderName: 'asc' } },
  })

  // One batched lookup for sets that already exist, rather than a query per card:
  // a folder may correspond to a StagingSet that arrived through a person's import
  // and was never linked, and developing it again would duplicate curated work.
  const existingByFolder = await findExistingStagingSets(rows.map((r) => r.archiveFolder))

  const byPerson = new Map<string, DevelopPerson>()
  for (const r of rows) {
    let p = byPerson.get(r.icgId)
    if (!p) {
      p = { icgId: r.icgId, name: r.name, personId: r.personId, contactId: r.contactId, folders: [] }
      byPerson.set(r.icgId, p)
    }
    const f = r.archiveFolder
    p.folders.push({
      id: f.id,
      folderName: f.folderName,
      fullPath: f.fullPath,
      coverUrl: f.coverKey ? buildUrl(f.coverKey) : null,
      isVideo: f.isVideo,
      parsedDate: f.parsedDate,
      parsedShortName: f.parsedShortName,
      parsedTitle: f.parsedTitle,
      existingStaging: existingByFolder.get(f.id) ?? null,
    })
  }

  const out = [...byPerson.values()].sort((a, b) => b.folders.length - a.folders.length)
  return opts.limit ? out.slice(0, opts.limit) : out
}

/**
 * Develop one confirmed folder into a StagingSet with its participant attached.
 *
 * Reuses the paths that already exist: `createStagingSetFromOrphan` builds the
 * set and the CONFIRMED archive link, and the participant is written with its
 * ICG-ID so slice 2's promote path can carry the identity through to a Contact
 * credit even though the person is not curated yet.
 */
export async function developFolder(
  folderId: string,
): Promise<{
  stagingSetId: string
  participants: number
  linkedExisting: boolean
  /** Claims the set's own cast contradicts — written nowhere, surfaced instead. */
  withheld: WithheldClaim[]
}> {
  const attributions = await prisma.archiveFolderAttribution.findMany({
    where: { archiveFolderId: folderId },
    select: { icgId: true, name: true, personId: true },
  })
  if (attributions.length === 0) {
    throw new Error('Only a confirmed folder can be developed')
  }

  return createStagingSetFromFolder(folderId, {
    participants: attributions.map((a) => ({
      name: a.name,
      icgId: a.icgId,
      ...(a.personId ? { personId: a.personId } : {}),
    })),
  })
}

/**
 * Turn one archive folder into a staged set — the single path, whatever the entry.
 *
 * The develop queue calls it with the folder's confirmed attributions and no
 * overrides (one click). The archive row's dialogue calls it with whatever the
 * operator corrected and whichever people they settled on. Everything else —
 * reusing an existing staged set instead of creating a twin, the cover, the
 * CONFIRMED link, the review state, `PENDING` — happens here, once, so the two
 * entry points cannot drift the way they had:
 *
 *   the dialogue built its own StagingSet and produced one with the participant
 *   unresolved (it searched the folder-name alias instead of reading the
 *   attribution), no cover, no duplicate guard, no review state, and APPROVED.
 */
export async function createStagingSetFromFolder(
  folderId: string,
  input: {
    participants: StagingParticipantInput[]
    overrides?: StagingSetFromFolderOverrides
    /**
     * The operator saw the possible matches (`findStagingCandidatesForFolder`)
     * and chose a new set: no silent reuse of the exact match behind their back.
     */
    createNew?: boolean
  },
): Promise<{
  stagingSetId: string
  participants: number
  linkedExisting: boolean
  withheld: WithheldClaim[]
}> {
  // Never create a set that already exists — unless the operator was shown it. We come at the archive from the disk
  // side now, so a folder may well correspond to a StagingSet that arrived through
  // a person's import and was simply never linked — measured at 106 such folders
  // on xpulse. Creating a second one would be a duplicate of curated work.
  const existing = input.createNew ? null : await findExistingStagingSet(folderId)
  if (existing) {
    const { added, withheld } = await linkFolderToStagingSet(folderId, existing.id)
    return { stagingSetId: existing.id, participants: added, linkedExisting: true, withheld }
  }

  const { stagingSetId } = await createStagingSetFromOrphan(folderId, input.overrides)

  // Participants are written through the staging service's own shape so the
  // derived fields (participantIcgIds, participantNamesNorm, statuses) stay
  // consistent with every other path that touches a staging set.
  let added = 0
  for (const p of input.participants) {
    const res = await addStagingSetParticipant(stagingSetId, p)
    if (res.added) added++
  }

  await prisma.$transaction(async (tx) => {
    await setReview(tx, folderId, { develop: 'DEVELOPED' })
  })
  // A set built from this folder starts with no cast of its own, so there is
  // nothing here that the given people could contradict.
  return { stagingSetId, participants: added, linkedExisting: false, withheld: [] }
}

export type ExistingStagingMatch = {
  id: string
  title: string
  releaseDate: string | null
  channelName: string | null
  /** False when only the date and title line up but the channel disagrees. */
  channelAgrees: boolean
}

/**
 * A StagingSet that is almost certainly this folder, and is not linked to any
 * folder yet.
 *
 * Exact date + exact normalised title. The channel is reported, not required:
 * folder codes and staging channel names diverge legitimately (`W4B` ↔
 * `WATCH4BEAUTY`), but a genuine disagreement (`AA Mirka` against
 * `MELENA MARIA RYA`) means the key coincided and the operator must look.
 */
export async function findExistingStagingSet(folderId: string): Promise<ExistingStagingMatch | null> {
  const folder = await prisma.archiveFolder.findUnique({
    where: { id: folderId },
    select: { parsedDate: true, parsedTitle: true, parsedShortName: true, isVideo: true },
  })
  if (!folder?.parsedDate || !folder.parsedTitle) return null

  const start = new Date(folder.parsedDate)
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)

  const candidates = await prisma.stagingSet.findMany({
    where: {
      releaseDate: { gte: start, lt: end },
      isVideo: folder.isVideo,
      archiveLinks: { none: {} },
    },
    select: {
      id: true,
      title: true,
      titleNorm: true,
      releaseDate: true,
      channelName: true,
      channel: { select: { shortName: true } },
    },
  })

  const wanted = normalizeForSearch(folder.parsedTitle)
  const hit = candidates.find((c) => (c.titleNorm ?? normalizeForSearch(c.title)) === wanted)
  if (!hit) return null

  return {
    id: hit.id,
    title: hit.title,
    releaseDate: isoDay(hit.releaseDate),
    channelName: hit.channelName,
    channelAgrees:
      !folder.parsedShortName ||
      (hit.channel?.shortName ?? '').toLowerCase() === folder.parsedShortName.toLowerCase(),
  }
}

/** A claim the linked set's cast does not name, and which was therefore not written. */
export type WithheldClaim = { icgId: string; name: string }

/**
 * Attach the folder to a StagingSet that already exists, and top up its cast from
 * the confirmed attributions — but only where that is not an argument.
 *
 * The link is CONFIRMED because the operator pressed the key — the same standing
 * as confirming a suggestion in the archive workspace.
 *
 * A folder carries **claims**; a set has a **cast** (ADR-0028). This used to fold
 * the first into the second unconditionally, so developing a folder attributed to
 * P onto an imported set credited to {A, B} quietly produced a three-person set
 * that nobody had agreed to. Now the claims are written only when the cast is
 * **empty** — pure enrichment, which is what the develop path is for — or when
 * the person already stands in it, which is a no-op. Where the set names a
 * different cast, the claim is withheld and returned, so the disagreement stays
 * visible instead of being resolved by whoever wrote last.
 *
 * Emptiness is decided ONCE, before anything is written: evaluating it per person
 * would let the first claim fill the cast and then block the second.
 */
export async function linkFolderToStagingSet(
  folderId: string,
  stagingSetId: string,
): Promise<{ added: number; withheld: WithheldClaim[] }> {
  const folder = await prisma.archiveFolder.findUnique({
    where: { id: folderId },
    select: {
      relativePath: true, fullPath: true, fileCount: true,
      videoPresent: true, missingOnDisk: true, tenant: true,
    },
  })
  if (!folder) throw new Error('Archive folder not found')

  // The link inherits what the scan already established about the folder, rather
  // than reporting PENDING until some later scan repeats it — see
  // `archiveFieldsFromFolder`.
  const archiveFields = archiveFieldsFromFolder(folder)

  await prisma.archiveLink.upsert({
    where: { archiveFolderId: folderId },
    create: {
      archiveFolderId: folderId,
      stagingSetId,
      status: 'CONFIRMED',
      confirmedAt: new Date(),
      tenant: folder.tenant,
      ...archiveFields,
    },
    update: {
      stagingSetId,
      setId: null,
      status: 'CONFIRMED',
      confirmedAt: new Date(),
      // replaces a SUGGESTED link: its confidence was the matcher's
      confidence: null,
      ...archiveFields,
    },
  })
  await dropRivalSuggestions(folderId, { setId: null, stagingSetId })

  const [attributions, staging] = await Promise.all([
    prisma.archiveFolderAttribution.findMany({
      where: { archiveFolderId: folderId },
      select: { icgId: true, name: true, personId: true },
    }),
    prisma.stagingSet.findUnique({
      where: { id: stagingSetId },
      select: { participantIcgIds: true, participants: true },
    }),
  ])

  const cast = new Set(staging?.participantIcgIds ?? [])
  // A cast can name people without an ICG-ID, and those still make it a cast.
  const castNamesSomebody =
    cast.size > 0 || (Array.isArray(staging?.participants) && staging.participants.length > 0)

  let added = 0
  const withheld: WithheldClaim[] = []
  for (const a of attributions) {
    if (castNamesSomebody && !cast.has(a.icgId)) {
      withheld.push({ icgId: a.icgId, name: a.name })
      continue
    }
    const res = await addStagingSetParticipant(stagingSetId, {
      name: a.name,
      icgId: a.icgId,
      ...(a.personId ? { personId: a.personId } : {}),
    })
    if (res.added) added++
  }

  await prisma.$transaction(async (tx) => {
    await setReview(tx, folderId, { develop: 'DEVELOPED' })
  })
  return { added, withheld }
}

/**
 * The operator picked one of the possible matches in the "Add known set" sheet:
 * attach the folder to it instead of creating a new staged set. A promoted one is
 * linked to its Set (`confirmArchiveFolderLink` follows the promotion). A set that
 * is already CONFIRMED to another folder cannot take a second one — said plainly
 * rather than tripping the partial unique index.
 */
export async function linkFolderToCandidate(
  folderId: string,
  stagingSetId: string,
): Promise<{ added: number; withheld: WithheldClaim[]; promoted: boolean }> {
  const ss = await prisma.stagingSet.findUnique({
    where: { id: stagingSetId },
    select: { status: true, promotedSetId: true },
  })
  if (!ss) throw new Error('Staging set not found')
  const promotedSetId = ss.status === 'PROMOTED' ? ss.promotedSetId : null
  const taken = await prisma.archiveLink.findFirst({
    where: {
      status: 'CONFIRMED',
      archiveFolderId: { not: folderId },
      OR: [{ stagingSetId }, ...(promotedSetId ? [{ setId: promotedSetId }] : [])],
    },
    select: { archiveFolder: { select: { folderName: true } } },
  })
  if (taken) throw new Error(`That set already has its folder: ${taken.archiveFolder.folderName}`)

  if (promotedSetId) {
    await confirmArchiveFolderLink(folderId, stagingSetId, 'staging')
    await prisma.$transaction(async (tx) => {
      await setReview(tx, folderId, { develop: 'DEVELOPED' })
    })
    return { added: 0, withheld: [], promoted: true }
  }
  return { ...(await linkFolderToStagingSet(folderId, stagingSetId)), promoted: false }
}

/** Park a confirmed folder: the set will arrive via the person's import instead. */
export async function waitOnFolder(folderId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await setReview(tx, folderId, { develop: 'WAITING' })
  })
}

const isoDay = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null)

type LinkShape = {
  status: string
  confidence: string | null
  stagingSet: { id: string; title: string; releaseDate: Date | null; channelName: string | null } | null
  set: { id: string; title: string; releaseDate: Date | null; channel: { name: string } | null } | null
} | null

/** Describe the matcher's guess and say plainly which hard fields it agrees on. */
function describeMatcherSuggestion(link: LinkShape, folderDate: Date | null, folderTitle: string | null) {
  if (!link || link.status === 'CONFIRMED') return null
  const t = link.stagingSet
    ? {
        kind: 'staging' as const,
        id: link.stagingSet.id,
        title: link.stagingSet.title,
        releaseDate: link.stagingSet.releaseDate,
        channelName: link.stagingSet.channelName,
      }
    : link.set
      ? {
          kind: 'set' as const,
          id: link.set.id,
          title: link.set.title,
          releaseDate: link.set.releaseDate,
          channelName: link.set.channel?.name ?? null,
        }
      : null
  if (!t) return null
  return {
    kind: t.kind,
    id: t.id,
    title: t.title,
    releaseDate: isoDay(t.releaseDate),
    channelName: t.channelName,
    confidence: link.confidence,
    agrees: {
      date: !!folderDate && isoDay(folderDate) === isoDay(t.releaseDate),
      title: !!folderTitle && normalizeForSearch(folderTitle) === normalizeForSearch(t.title),
    },
  }
}

/**
 * Batched counterpart of `findExistingStagingSet` for the develop queue.
 *
 * Same rule — exact date, exact normalised title, no archive link yet — resolved
 * for many folders in two queries instead of two per card.
 */
async function findExistingStagingSets(
  folders: { id: string; parsedDate: Date | null; parsedTitle: string | null; parsedShortName: string | null; isVideo: boolean }[],
): Promise<Map<string, ExistingStagingMatch>> {
  const out = new Map<string, ExistingStagingMatch>()
  const dated = folders.filter((f) => f.parsedDate && f.parsedTitle)
  if (dated.length === 0) return out

  const times = dated.map((f) => f.parsedDate!.getTime())
  const lo = new Date(Math.min(...times))
  lo.setHours(0, 0, 0, 0)
  const hi = new Date(Math.max(...times))
  hi.setDate(hi.getDate() + 1)

  const candidates = await prisma.stagingSet.findMany({
    where: { releaseDate: { gte: lo, lt: hi }, archiveLinks: { none: {} } },
    select: {
      id: true,
      title: true,
      titleNorm: true,
      releaseDate: true,
      isVideo: true,
      channelName: true,
      channel: { select: { shortName: true } },
    },
  })

  const byKey = new Map<string, typeof candidates>()
  for (const c of candidates) {
    const key = `${isoDay(c.releaseDate)}|${c.isVideo}|${c.titleNorm ?? normalizeForSearch(c.title)}`
    const b = byKey.get(key)
    if (b) b.push(c)
    else byKey.set(key, [c])
  }

  for (const f of dated) {
    const key = `${isoDay(f.parsedDate)}|${f.isVideo}|${normalizeForSearch(f.parsedTitle!)}`
    const hit = byKey.get(key)?.[0]
    if (!hit) continue
    out.set(f.id, {
      id: hit.id,
      title: hit.title,
      releaseDate: isoDay(hit.releaseDate),
      channelName: hit.channelName,
      channelAgrees:
        !f.parsedShortName ||
        (hit.channel?.shortName ?? '').toLowerCase() === f.parsedShortName.toLowerCase(),
    })
  }
  return out
}

/**
 * Dismiss one candidate for one folder.
 *
 * digiKam's behaviour, and the reason for it: rejecting a suggestion answers
 * "not this person" while leaving "then who?" wide open. Closing the card there
 * loses the operator's place in the very question they were working on. So the
 * candidate is dropped, the card stays, and only when nothing is left does the
 * folder become REJECTED.
 *
 * Returns whether the folder ran out of candidates, so the caller knows whether
 * to advance the focus.
 */
export async function rejectCandidate(
  folderId: string,
  icgId: string,
  remainingCandidates: number,
): Promise<{ exhausted: boolean }> {
  const exhausted = remainingCandidates <= 1
  await prisma.$transaction(async (tx) => {
    const existing = await tx.archiveFolderReview.findUnique({
      where: { archiveFolderId: folderId },
      select: { rejectedIcgIds: true },
    })
    const rejected = [...new Set([...(existing?.rejectedIcgIds ?? []), icgId])]
    const now = new Date()
    await tx.archiveFolderReview.upsert({
      where: { archiveFolderId: folderId },
      create: {
        archiveFolderId: folderId,
        rejectedIcgIds: rejected,
        ...(exhausted ? { identity: 'REJECTED' as FolderIdentityStatus, identityAt: now } : {}),
      },
      update: {
        rejectedIcgIds: rejected,
        ...(exhausted ? { identity: 'REJECTED' as FolderIdentityStatus, identityAt: now } : {}),
      },
    })
    // A dismissed person must also lose any attribution they held here, or the
    // card would keep showing them as confirmed while the candidate is gone.
    await tx.archiveFolderAttribution.deleteMany({ where: { archiveFolderId: folderId, icgId } })
  })
  return { exhausted }
}

export type AssignablePerson = {
  icgId: string
  name: string
  kind: 'person' | 'contact'
  avatarUrl: string | null
  personId: string | null
  /** Set for a Contact — her page is /people/contacts/{contactId} */
  contactId: string | null
  /** Lookup aids from her catalogue file, e.g. "UKR · 1998" (ADR-0038) — tells namesakes apart */
  aids: string | null
}

/**
 * Search people the operator may assign — the gap Immich's users complain about
 * loudest: a suggestion list is not an identity list, and sooner or later the
 * right person is simply not among the proposals.
 *
 * Persons and Contacts both, because 98% of what this workbench deals with are
 * Contacts. Name, alias and ICG-ID are all searchable; a bare name is not an
 * identity, so every row carries its key.
 *
 * No creation path. An ICG-ID must come from a real record, and a keyboard flow
 * built for speed is the wrong place to mint one.
 */
export async function searchAssignablePeople(q: string, limit = 20): Promise<AssignablePerson[]> {
  const term = q.trim()
  if (term.length < 2) return []

  const [persons, contacts] = await Promise.all([
    prisma.person.findMany({
      where: {
        OR: [
          { icgId: { contains: term, mode: 'insensitive' } },
          { aliases: { some: { name: { contains: term, mode: 'insensitive' } } } },
        ],
      },
      select: {
        id: true,
        icgId: true,
        aliases: { where: { isCommon: true }, take: 1, select: { name: true } },
      },
      take: limit,
    }),
    prisma.contact.findMany({
      where: {
        ignoredAt: null,
        OR: [
          // name, AKA, channel aliases, ICG-ID (ADR-0038)
          { searchNorm: { contains: normalizeForSearch(term) } },
          { icgId: { contains: term, mode: 'insensitive' } },
          { name: { contains: term, mode: 'insensitive' } },
        ],
      },
      select: { id: true, icgId: true, name: true, birthYear: true, nationality: true, portraitKey: true },
      orderBy: { nameNorm: 'asc' },
      take: limit,
    }),
  ])

  const icgIds = [
    ...persons.map((p) => p.icgId),
    ...contacts.map((c) => c.icgId).filter((x): x is string => !!x),
  ]
  const refs = await resolvePersonReferences(icgIds)

  // A curated Person wins over a Contact carrying the same ICG-ID; the contact is
  // a ghost of exactly that person and showing both would be a false choice.
  const seen = new Set<string>()
  const out: AssignablePerson[] = []
  for (const p of persons) {
    seen.add(p.icgId)
    out.push({
      icgId: p.icgId,
      name: p.aliases[0]?.name ?? p.icgId,
      kind: 'person',
      avatarUrl: refs.get(p.icgId)?.avatarUrl ?? null,
      personId: p.id,
      contactId: null,
      aids: null,
    })
  }
  for (const c of contacts) {
    if (!c.icgId || seen.has(c.icgId)) continue
    seen.add(c.icgId)
    out.push({
      icgId: c.icgId,
      name: c.name,
      kind: 'contact',
      // A portrait the user chose wins over the catalogue one
      avatarUrl: c.portraitKey ? buildUrl(c.portraitKey) : (refs.get(c.icgId)?.avatarUrl ?? null),
      personId: null,
      contactId: c.id,
      aids: lookupAids(c),
    })
  }
  return out.slice(0, limit)
}

export type WorkbenchGroup = {
  /** `null` for a single-folder session: there is no group, and nothing may pretend there is. */
  key: string | null
  channelShortName: string | null
  aliasToken: string | null
  votes: { icgId: string; name: string; folders: number }[]
  votedFolders: number
  folders: WorkbenchFolderRow[]
  references: PersonReference[]
  /** The next group with work left, so a finished session need not return to the queue. */
  nextGroupKey: string | null
}

/**
 * Everything one workbench session needs, in one call.
 *
 * The queue hands over a group and the workbench takes the whole screen from
 * there; making it assemble its own state from three round trips would put a
 * visible stutter exactly where the flow is supposed to feel immediate.
 */
export async function getWorkbenchGroup(groupKey: string): Promise<WorkbenchGroup | null> {
  const [{ folders, references }, queue] = await Promise.all([
    getGroupFoldersWithReferences(groupKey),
    getAttributionQueue(),
  ])
  const group = queue.groups.find((g) => g.key === groupKey)
  if (!group && folders.length === 0) return null

  return {
    key: groupKey,
    channelShortName: group?.channelShortName ?? groupKey.split('|')[0] ?? null,
    aliasToken: group?.aliasToken ?? null,
    votes: group?.votes ?? [],
    votedFolders: group?.votedFolders ?? 0,
    folders,
    references,
    nextGroupKey: nextOpenGroupKey(queue.groups.map((g) => g.key), groupKey),
  }
}

/**
 * The next group in the queue's own order that still has work.
 *
 * Pure so the wrap-around is testable: after the last group it starts again from
 * the top, and it never returns the group just finished.
 */
/**
 * A workbench session about one folder, reached from the archive list.
 *
 * Same shell, no group: no votes, no group progress, no next group — and no
 * person-led mode, which needs a candidate carrying ≥60 % of a group and is
 * meaningless when the group is one folder.
 */
export async function getWorkbenchFolderSession(folderId: string): Promise<WorkbenchGroup | null> {
  const folder = await getWorkbenchFolder(folderId)
  if (!folder) return null

  // The folder's alias group still votes here.
  //
  // Most folders suggest nobody themselves — "2016-02-06-KC Katya - Ibiza
  // Backstage Part 1" has no suggestion at all, and the candidate the queue
  // offers for it (Katya Clover) comes from the other folders sharing its alias.
  // Opening one folder must not throw that away, or the direct route answers
  // "no candidate" where the queue answers with a name.
  const meta = await prisma.archiveFolder.findUnique({
    where: { id: folderId },
    select: { parsedShortName: true },
  })
  const short = (meta?.parsedShortName ?? '?').toUpperCase()
  const groupKey = `${short}|${normalizeForSearch(parseFolderParticipantRaw(folder.folderName) ?? '')}`

  // Scoped to the channel rather than the whole archive: same aggregation as the
  // queue, a fraction of the rows.
  const siblings = await prisma.archiveFolder.findMany({
    where: {
      ...UNSETTLED_FOLDER,
      ...(short === '?' ? { parsedShortName: null } : { parsedShortName: { equals: short, mode: 'insensitive' } }),
    },
    select: {
      id: true,
      folderName: true,
      parsedShortName: true,
      suggestions: { select: { icgId: true, name: true, demotions: true, source: true } },
    },
  })
  const group = aggregateAttributionGroups(siblings).find((g) => g.key === groupKey) ?? null

  const icgIds = [
    ...new Set([
      ...folder.suggestions.map((s) => s.icgId),
      ...folder.attributions.map((a) => a.icgId),
      ...(group?.votes ?? []).map((v) => v.icgId),
    ]),
  ]
  const refs = await resolvePersonReferences(icgIds)

  return {
    // Null keeps the client in single-folder shape (no progress, no next group);
    // the votes still arrive, so the candidate list is the queue's.
    key: null,
    channelShortName: group?.channelShortName ?? null,
    aliasToken: group?.aliasToken ?? null,
    votes: group?.votes ?? [],
    votedFolders: group?.votedFolders ?? 0,
    folders: [folder],
    references: [...refs.values()],
    nextGroupKey: null,
  }
}

/**
 * Who the set behind this folder credits — the other half of ADR-0028.
 *
 * Read before a claim is written, so a person the set does not name can be
 * queried while the operator is still looking at the cover, rather than turning
 * up in the contradiction session days later.
 */
export async function getFolderCast(folderId: string): Promise<{
  linked: boolean
  setTitle: string | null
  cast: { icgId: string; name: string }[]
}> {
  const link = await prisma.archiveLink.findFirst({
    where: { archiveFolderId: folderId, status: 'CONFIRMED' },
    select: { stagingSetId: true, setId: true },
  })
  if (!link) return { linked: false, setTitle: null, cast: [] }

  const targetId = link.stagingSetId ?? link.setId
  if (!targetId) return { linked: false, setTitle: null, cast: [] }

  const casts = await loadCasts(
    link.stagingSetId ? [link.stagingSetId] : [],
    link.setId ? [link.setId] : [],
  )
  const entry = casts.get(targetId)
  return {
    linked: true,
    setTitle: entry?.title ?? null,
    cast: (entry?.cast ?? []).filter((p): p is { icgId: string; name: string } => !!p.icgId),
  }
}

/**
 * What the archive names for a Set that the Set does not credit.
 *
 * The Set-page counterpart of the staged-sets badge, sharing the same rule. The
 * resolution differs, and the schema decides it: a promoted Set's cast is
 * `SetParticipant`, a cache of `SessionContribution`, and both require a curated
 * `Person`. So a person known only as a `Contact` cannot be added at all — this
 * reports the disagreement and whether that step is even available.
 */
export async function getSetArchiveCastGap(
  setId: string,
): Promise<{ icgId: string; name: string; confirmed: boolean; isPerson: boolean }[]> {
  const link = await prisma.archiveLink.findFirst({
    where: { setId, status: 'CONFIRMED' },
    select: {
      archiveFolder: {
        select: {
          attributions: { select: { icgId: true, name: true } },
          suggestions: { where: { source: 'FOLDER_ATTRIBUTION' }, select: { icgId: true, name: true } },
        },
      },
    },
  })
  if (!link?.archiveFolder) return []

  const archive = [
    ...link.archiveFolder.attributions.map((a) => ({ ...a, confirmed: true })),
    ...link.archiveFolder.suggestions.map((s) => ({ ...s, confirmed: false })),
  ]
  if (archive.length === 0) return []

  const set = await prisma.set.findUnique({
    where: { id: setId },
    select: { participants: { select: { person: { select: { icgId: true } } } } },
  })
  const missing = archivePeopleMissingFromCast(
    archive,
    (set?.participants ?? []).map((p) => ({ icgId: p.person.icgId })),
  )
  if (missing.length === 0) return []

  const persons = await prisma.person.findMany({
    where: { icgId: { in: missing.map((m) => m.icgId) } },
    select: { icgId: true },
  })
  const known = new Set(persons.map((p) => p.icgId))
  return missing.map((m) => ({ ...m, isPerson: known.has(m.icgId) }))
}

/**
 * The people a cast does not name — pure, so the rule is testable without data.
 *
 * An unlinked folder disagrees with nothing: there is no cast to contradict, and
 * treating "no set" as "the set says no" would warn on every orphan.
 */
export function castDisagreement(
  cast: { icgId: string }[],
  icgIds: string[],
  linked: boolean,
): string[] {
  if (!linked) return []
  const known = new Set(cast.map((c) => c.icgId))
  return icgIds.filter((id) => !known.has(id))
}

export function nextOpenGroupKey(openKeys: string[], afterKey: string): string | null {
  const others = openKeys.filter((k) => k !== afterKey)
  if (others.length === 0) return null
  const at = openKeys.indexOf(afterKey)
  if (at === -1) return others[0]
  for (let i = 1; i <= openKeys.length; i++) {
    const candidate = openKeys[(at + i) % openKeys.length]
    if (candidate !== afterKey) return candidate
  }
  return null
}
