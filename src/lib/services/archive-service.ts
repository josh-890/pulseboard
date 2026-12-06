/**
 * Archive service — manages physical media archive path tracking
 * and the media queue for both StagingSet and Set records.
 *
 * The archive path points to the physical folder on the local filesystem
 * (e.g. x:\Sites\MA-MySite\2012\2012-08-08-MA Jane - Waterworld\).
 * A separate scan script reads the filesystem and calls ingestScanResults()
 * via the /api/archive/ingest API route.
 */

import { randomUUID } from 'crypto'
import { prisma } from '@/lib/db'
import { getSetting, setSetting } from '@/lib/services/setting-service'
import { normalizeForSearch } from '@/lib/normalize'
import { buildUrl } from '@/lib/media-url'
import { loadCasts } from '@/lib/services/set-cast-service'
import { escapeLike } from '@/lib/prisma-like'
import { toArchiveStub } from '@/lib/archive-stub'
import { reconcileStubsFromScan } from '@/lib/services/archive-stub-service'
import { getFolderTagViews, reconcileFolderTagsFromScan, type FolderTagsView, type TagScanCounts } from '@/lib/services/archive-tag-service'
import { findTagMatchIds, resolveTagFilterParam } from '@/lib/services/tag-filter-service'
import { isEmptyResolved } from '@/lib/tag-query'
import type { StubScanCounts } from '@/lib/services/archive-stub-service'
import type { ArchiveStub } from '@/lib/archive-stub'
import { ArchiveLinkStatus, Prisma } from '@/generated/prisma/client'
import type { ArchiveStatus, DatePrecision } from '@/generated/prisma/client'

// ─── Constants ────────────────────────────────────────────────────────────────

export const ARCHIVE_PHOTOSET_ROOT_KEY = 'archive.photosetRoot'
export const ARCHIVE_VIDEOSET_ROOT_KEY = 'archive.videosetRoot'
export const ARCHIVE_LAST_SCAN_KEY = 'archive.lastScan'
export const ARCHIVE_LAST_SCAN_SUMMARY_KEY = 'archive.lastScanSummary'

// ─── Archive match scoring ──────────────────────────────────────────────────
//
// As the archive grows, more folders share the coarse key the matcher keys on
// (releaseDate + channel shortName + isVideo). Title similarity alone (top-1, no
// floor) produced confident false positives. The canonical folder name encodes
// the participant — `YYYY-MM-DD-CODE Person - Title` — which is a strong
// disambiguator, so we factor a person-name match in alongside a title floor.

/**
 * The channel codes that count as the same producer as `code` (ADR-0020): every
 * channel sharing its owning Label, or the channel alone when it has none. A
 * subquery yielding lower-cased `shortName`s, for `LOWER(x) IN (…)`.
 *
 * The folder code names the disk branch, not the publication channel — Nubiles
 * files its NubileFilms sets under `NBL-Nubiles`, so a NubileFilms (`NBLF`) staged
 * set and its `NBL` folder only meet through the Label. Matching on code equality
 * made that pair unreachable to the matcher and to the manual picker alike.
 *
 * The matcher only lets a sibling code in on the exact release day. On xpulse the
 * year-wide title window across a Label added 1,076 pairs, mostly generic titles
 * months apart ("Pretty" ↔ "Pretty Girl"); the exact day adds 161, nearly all the
 * same set under two channel names.
 */
export function sameLabelChannelCodes(code: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`
    SELECT LOWER(sib."shortName")
    FROM   "Channel" own
    JOIN   "Channel" sib
           ON sib.id = own.id OR (own."labelId" IS NOT NULL AND sib."labelId" = own."labelId")
    WHERE  LOWER(own."shortName") = LOWER(${code})
      AND  sib."shortName" IS NOT NULL`
}

/** Title trigram floor to suggest at HIGH confidence on title alone. */
export const HIGH_TITLE_THRESHOLD = 0.6
/** Title trigram floor for a MEDIUM suggestion. */
export const MEDIUM_TITLE_THRESHOLD = 0.4

/**
 * Extract the participant (person) segment from a canonical archive folder name
 * `YYYY-MM-DD-CODE Person - Title`, returning it normalized (normalizeForSearch),
 * or null when the name isn't in canonical form. Mirrors Parse-FolderName
 * Pattern 1 in scripts/archive-scan.ps1 (group 3, the person).
 */
export function parseFolderParticipant(folderName: string): string | null {
  const m = folderName.match(/^\d{4}-\d{2}-\d{2}-[A-Za-z0-9]+\s+(.+?)\s+[-–—]\s+.+$/)
  if (!m || !m[1]) return null
  const norm = normalizeForSearch(m[1])
  return norm || null
}

/**
 * Like {@link parseFolderParticipant} but returns the RAW (un-normalized) person
 * segment, for pre-filling the editable "used name" field on a set's participant
 * (ADR-0024). The raw string is a hint the user can accept, fix (archive typos),
 * or replace — it is never the authority. Returns null when not in canonical form.
 */
export function parseFolderParticipantRaw(folderName: string): string | null {
  const m = folderName.match(/^\d{4}-\d{2}-\d{2}-[A-Za-z0-9]+\s+(.+?)\s+[-–—]\s+.+$/)
  if (!m || !m[1]) return null
  const raw = m[1].trim()
  return raw || null
}

function _nameTokens(s: string): string[] {
  return s.split(/[^a-z0-9]+/i).filter(Boolean)
}

/**
 * Whether the folder's (normalized) person segment matches any of the entity's
 * participant name-norms. Matches on full equality or a token-subset either way,
 * so "anna y" matches "anna-y" and a single-name alias "anna". Tolerant by design:
 * the folder person may be an alias not listed under the common name, and may not
 * be a recorded alias at all (then it simply doesn't match — never excludes).
 */
export function folderPersonMatches(folderPersonNorm: string | null, entityNameNorms: string[]): boolean {
  if (!folderPersonNorm) return false
  const fTokens = _nameTokens(folderPersonNorm)
  if (fTokens.length === 0) return false
  const fSet = new Set(fTokens)
  for (const n of entityNameNorms) {
    if (!n) continue
    if (n === folderPersonNorm) return true
    const nTokens = _nameTokens(n)
    if (nTokens.length === 0) continue
    const nSet = new Set(nTokens)
    if (fTokens.every((t) => nSet.has(t)) || nTokens.every((t) => fSet.has(t))) return true
  }
  return false
}

export type ArchiveMatchConfidence = 'HIGH' | 'MEDIUM' | null

/**
 * Gate an archive folder↔entity candidate to a suggestion confidence.
 *
 * A participant-name match is the strongest signal and lifts to HIGH even when
 * the title barely matches (the folder person may not be a recorded alias yet,
 * and titles drift). Absent a name match we fall back to title trigram
 * similarity. Below the MEDIUM floor with no name match → no suggestion — this
 * is what kills the "any same date+channel set" false positives.
 */
/**
 * Gate a candidate. **Every suggestion must agree with the folder in at least one
 * hard field — the exact day or the title.** A participant name alone is not
 * evidence.
 *
 * Measured on 2,733 live suggestions before this rule existed: 14% agreed on
 * neither date nor title, and MEDIUM was 95% noise. Both followed from the two
 * holes closed here:
 *
 *   - `nameMatch` used to return HIGH on its own. Inside a channel+year window one
 *     model has dozens of sets, so an arbitrary one of them was reported as a
 *     confident match — "Feel Good" → "Feels Good", five months apart, HIGH.
 *   - MEDIUM used to need no date at all: same channel, same year, trigram ≥ 0.4.
 *     That is precisely where generic titles live ("Presenting" occurs 757 times
 *     in the archive), so it matched "Presenting" to "Presenting Bogdana".
 *
 * The name keeps its job — it *promotes* an otherwise weak same-day match, and it
 * still breaks same-day collisions between two people. It just cannot carry a
 * suggestion by itself.
 */
export function scoreArchiveMatch(args: {
  titleSim: number
  nameMatch: boolean
  isExactDay: boolean
  /**
   * The candidate's channel is another channel of the folder's Label. The day
   * alone says little there: a Label publishes several sets a day, and on xpulse
   * `2017-10-05-MA Nancy A - Artica` went to GoddessNudes' "Set 8" and
   * `SA … Hitchhikers` to MetArt's "Hallou" on nothing but the day (2026-10-25).
   * So a sibling needs the person or the title too — it is never MEDIUM.
   */
  isSibling?: boolean
}): ArchiveMatchConfidence {
  const strongTitle = args.titleSim >= HIGH_TITLE_THRESHOLD

  if (args.isExactDay) {
    // The day already agrees; a name or a decent title makes it confident.
    if (args.nameMatch || strongTitle) return 'HIGH'
    return args.isSibling ? null : 'MEDIUM'
  }

  // No date agreement — the title has to carry it alone, and weakly is not enough.
  if (strongTitle) return 'HIGH'
  return null
}

/** A scored candidate considered for a SUGGESTED archive link. */
export type ScoredArchiveCandidate = {
  id: string
  titleSim: number
  nameMatch: boolean
  /** Exact release-date == folder date match (preferred tiebreaker over the year window). */
  isExactDay: boolean
  /** Another channel of the folder's Label — needs the person or the title (see scoreArchiveMatch) */
  isSibling?: boolean
  /**
   * The candidate credits somebody you confirmed on this folder (by ICG-ID).
   *
   * A tiebreaker only, never a promotion: measured on 2,841 live suggestions,
   * every one carrying such evidence already scored HIGH on date and name, so a
   * scoring rule would move nothing today while being free to misfire later.
   * Where it does decide something is a genuine tie — two folders, same day,
   * same title similarity — and there your own statement is the better answer.
   */
  personConfirmed?: boolean
}

/**
 * Pick the best candidate: highest confidence, then exact-day over year-window,
 * then highest title similarity. Returns null when none clears the gate.
 */
export function pickBestArchiveCandidate(
  candidates: ScoredArchiveCandidate[],
): { id: string; confidence: 'HIGH' | 'MEDIUM' } | null {
  let best:
    | { id: string; confidence: 'HIGH' | 'MEDIUM'; rank: number; exact: number; person: number; sim: number }
    | null = null
  for (const c of candidates) {
    const conf = scoreArchiveMatch({ titleSim: c.titleSim, nameMatch: c.nameMatch, isExactDay: c.isExactDay, isSibling: c.isSibling })
    if (!conf) continue
    const rank = conf === 'HIGH' ? 1 : 0
    const exact = c.isExactDay ? 1 : 0
    const person = c.personConfirmed ? 1 : 0
    if (
      !best ||
      rank > best.rank ||
      (rank === best.rank && exact > best.exact) ||
      // Ranked above title similarity: a confirmed person is a statement, a
      // trigram score is a coincidence waiting to happen.
      (rank === best.rank && exact === best.exact && person > best.person) ||
      (rank === best.rank && exact === best.exact && person === best.person && c.titleSim > best.sim)
    ) {
      best = { id: c.id, confidence: conf, rank, exact, person, sim: c.titleSim }
    }
  }
  return best ? { id: best.id, confidence: best.confidence } : null
}

/**
 * May a challenger take a staged set that another folder already holds?
 *
 * The matcher streams folder by folder and, until now, skipped any set already
 * carrying a link — so the *first* folder to arrive kept it, however badly it
 * fitted. Measured on xpulse: of 2,837 suggested links, **550 hold a set whose
 * day they do not even share**, and for **271** of those a folder that does share
 * the day is sitting unlinked. Two of the four blocked cases found by hand were
 * five months and four months off.
 *
 * Only a **categorical** improvement displaces an incumbent, in this order:
 *
 *   - the challenger shares the release day and the incumbent does not, or
 *   - the day is equally (un)matched and the challenger carries a person you
 *     confirmed while the incumbent does not, or
 *   - day and person are equal and the challenger is HIGH where the incumbent is
 *     MEDIUM. On the same day that is the difference between "the person or the
 *     title agrees" and "nothing but the day does" — not a few trigram points.
 *     Without it the first same-day folder to arrive kept the set: on xpulse
 *     `2017-10-05-MA Ginger Frost - Chilea` held the staged set *Artica* (Nancy A,
 *     same day) against `2017-10-05-MA Nancy A - Artica`, and that folder was
 *     pushed onto another set or left with none (2026-10-25).
 *
 * A better title similarity never displaces anything. That is the signal this
 * codebase has already been burned by — "Feel Good" against "Feels Good", five
 * months apart — and swapping one guess for a slightly higher-scoring guess is
 * churn, not progress. A CONFIRMED link is never contested at all.
 *
 * Equal evidence leaves the incumbent in place, which also makes the pass
 * order-independent: no pair can take a set back and forth.
 */
export function beatsIncumbent(
  challenger: { isExactDay: boolean; personConfirmed?: boolean; confidence?: ArchiveMatchConfidence },
  incumbent: { isExactDay: boolean; personConfirmed?: boolean; confidence?: ArchiveMatchConfidence },
): boolean {
  if (challenger.isExactDay !== incumbent.isExactDay) return challenger.isExactDay
  if (!!challenger.personConfirmed !== !!incumbent.personConfirmed) return !!challenger.personConfirmed
  return challenger.confidence === 'HIGH' && incumbent.confidence === 'MEDIUM'
}

/**
 * Candidates best-first, by the same order `pickBestArchiveCandidate` picks with.
 *
 * Exposed because a contested candidate may have to be passed over: if the best
 * one is held by a folder that cannot be beaten, the second best is still worth
 * having, and giving up entirely is how a folder ends with no suggestion while a
 * free set sat one line below.
 */
export function rankArchiveCandidates(
  candidates: ScoredArchiveCandidate[],
): { id: string; confidence: 'HIGH' | 'MEDIUM'; isExactDay: boolean; personConfirmed: boolean }[] {
  return candidates
    .flatMap((c) => {
      const conf = scoreArchiveMatch({ titleSim: c.titleSim, nameMatch: c.nameMatch, isExactDay: c.isExactDay, isSibling: c.isSibling })
      return conf
        ? [{
            id: c.id,
            confidence: conf,
            isExactDay: c.isExactDay,
            personConfirmed: !!c.personConfirmed,
            titleSim: c.titleSim,
          }]
        : []
    })
    .sort(
      (a, b) =>
        (b.confidence === 'HIGH' ? 1 : 0) - (a.confidence === 'HIGH' ? 1 : 0) ||
        Number(b.isExactDay) - Number(a.isExactDay) ||
        Number(b.personConfirmed) - Number(a.personConfirmed) ||
        b.titleSim - a.titleSim,
    )
    .map(({ id, confidence, isExactDay, personConfirmed }) => ({ id, confidence, isExactDay, personConfirmed }))
}

/**
 * The best candidate this folder may actually claim.
 *
 * A candidate already held by another folder's *suggestion* is contested rather
 * than skipped, and only a categorical improvement wins it (`beatsIncumbent`).
 * When the best is unwinnable the next one is tried: giving up on the whole
 * folder is how it ends with no suggestion while a free set sits one line below.
 */
async function firstClaimable(
  ranked: { id: string; confidence: 'HIGH' | 'MEDIUM'; isExactDay: boolean; personConfirmed: boolean }[],
  rows: {
    id: string
    release_date: Date | null
    participant_icg_ids: string[]
    held_by: string | null
    held_confidence: string | null
  }[],
): Promise<{ id: string; confidence: 'HIGH' | 'MEDIUM' } | null> {
  const rowById = new Map(rows.map((r) => [r.id, r]))
  const contestedFolderIds = [
    ...new Set(
      ranked
        .map((c) => rowById.get(c.id)?.held_by)
        .filter((id): id is string => !!id),
    ),
  ]

  // One query for every incumbent in play, and only when something is contested.
  const incumbents = contestedFolderIds.length
    ? await prisma.archiveFolder.findMany({
        where: { id: { in: contestedFolderIds } },
        select: { id: true, parsedDate: true, attributions: { select: { icgId: true } } },
      })
    : []
  const incumbentById = new Map(incumbents.map((f) => [f.id, f]))

  const sameDay = (a: Date | null, b: Date | null) =>
    !!a && !!b && a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10)

  for (const candidate of ranked) {
    const row = rowById.get(candidate.id)
    if (!row) continue
    if (!row.held_by) return { id: candidate.id, confidence: candidate.confidence }

    const incumbent = incumbentById.get(row.held_by)
    // An incumbent we cannot read is left alone: silence is not evidence.
    if (!incumbent) continue

    const claims = new Set(incumbent.attributions.map((a) => a.icgId))
    const beaten = beatsIncumbent(candidate, {
      isExactDay: sameDay(incumbent.parsedDate, row.release_date),
      personConfirmed: (row.participant_icg_ids ?? []).some((icg) => claims.has(icg)),
      confidence: row.held_confidence === 'HIGH' || row.held_confidence === 'MEDIUM' ? row.held_confidence : null,
    })
    if (beaten) return { id: candidate.id, confidence: candidate.confidence }
  }
  return null
}

/** Split a comma-joined participantNamesNorm into individual normalized names. */
function _splitNamesNorm(participantNamesNorm: string | null): string[] {
  if (!participantNamesNorm) return []
  return participantNamesNorm.split(',').map((s) => s.trim()).filter(Boolean)
}

/** Map ICG ID → all alias name-norms, for resolving staging participants to known aliases. */
async function _aliasNormsByIcgId(icgIds: string[]): Promise<Map<string, string[]>> {
  const ids = [...new Set(icgIds.filter(Boolean))]
  const map = new Map<string, string[]>()
  if (ids.length === 0) return map
  const rows = await prisma.personAlias.findMany({
    where: { nameNorm: { not: null }, person: { icgId: { in: ids } } },
    select: { nameNorm: true, person: { select: { icgId: true } } },
  })
  for (const r of rows) {
    if (!r.nameNorm) continue
    const arr = map.get(r.person.icgId) ?? []
    arr.push(r.nameNorm)
    map.set(r.person.icgId, arr)
  }
  return map
}

/** Map Set ID → all participant alias name-norms (via SetParticipant → person → aliases). */
async function _aliasNormsBySetId(setIds: string[]): Promise<Map<string, string[]>> {
  const ids = [...new Set(setIds)]
  const map = new Map<string, string[]>()
  if (ids.length === 0) return map
  const rows = await prisma.setParticipant.findMany({
    where: { setId: { in: ids } },
    select: {
      setId: true,
      person: { select: { aliases: { where: { nameNorm: { not: null } }, select: { nameNorm: true } } } },
    },
  })
  for (const r of rows) {
    const arr = map.get(r.setId) ?? []
    for (const a of r.person.aliases) if (a.nameNorm) arr.push(a.nameNorm)
    map.set(r.setId, arr)
  }
  return map
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type ArchivePathEntry = {
  archiveLinkId: string
  path: string
  isVideo: boolean
  /** The expected video file name (without extension) for videosets */
  folderName: string
  /** Previously confirmed video filename — scan should respect this choice */
  confirmedVideoFilename: string | null
}

export type ScanResult = {
  archiveLinkId: string
  path: string
  exists: boolean
  fileCount: number | null
  videoPresent: boolean | null
  /** All video files found in the folder root (basenames with extension) */
  videoFiles: string[] | null
  error: string | null
}

export type ArchiveSuggestion = {
  folderId: string
  folderName: string
  fullPath: string
  fileCount: number | null
  confidence: 'HIGH' | 'MEDIUM'
}

export type MediaQueueItem = {
  id: string
  type: 'staging' | 'set'
  title: string
  channelName: string | null
  channelShortName: string | null
  notes: string | null
  releaseDate: Date | null
  isVideo: boolean
  mediaPriority: number
  mediaQueueAt: Date
  archivePath: string | null
  archiveStatus: ArchiveStatus
  archiveFileCount: number | null
  archiveVideoPresent: boolean | null
  /** Non-null when an ArchiveFolder has been suggested but not yet confirmed */
  archiveSuggestion: ArchiveSuggestion | null
}

// Silence unused import warning — ArchiveLinkStatus is re-exported for callers
export type { ArchiveLinkStatus }

// ─── Multi-root helpers ───────────────────────────────────────────────────────

/**
 * Parse an archive root setting value into a list of root paths.
 * Supports both legacy single-string format ("D:\\Sites\\") and
 * new JSON array format (["D:\\Sites\\","E:\\Sites\\"]).
 */
export function parseRoots(value: string | null): string[] {
  if (!value) return []
  const trimmed = value.trim()
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) return parsed.filter((v): v is string => typeof v === 'string' && v.length > 0)
    } catch {
      // fall through to legacy
    }
  }
  return [trimmed]
}

/**
 * Coerce a scanner-provided `videoFiles` value into a clean `string[] | null`.
 *
 * The PowerShell scanner serializes its results with `ConvertTo-Json`, which
 * collapses a **single-element array into a scalar** — so a folder with exactly
 * one video file arrives as `"clip.mp4"` instead of `["clip.mp4"]`. Left as-is
 * that scalar gets stored and later `.map()`-ed in the UI, throwing
 * "x.map is not a function". Normalising at the ingest boundary keeps every
 * downstream consumer (status derivation, presence check, storage) array-safe.
 */
export function coerceVideoFiles(value: unknown): string[] | null {
  if (value == null) return null
  const arr = Array.isArray(value) ? value : [value]
  const files = arr.filter((v): v is string => typeof v === 'string' && v.length > 0)
  return files.length > 0 ? files : null
}

/**
 * The same `ConvertTo-Json` hazard, one field over.
 *
 * A folder whose `_people.txt` names exactly **one** person arrives as an object
 * rather than a one-element array — and a single-person set is the common case, so
 * this is not an edge. Coercing at the ingest boundary is why the file on disk is
 * plain text and only the transport is JSON.
 */
export function coerceFolderPeople(value: unknown): { name: string; icgId: string }[] {
  if (value == null) return []
  const arr = Array.isArray(value) ? value : [value]
  return arr.flatMap((v) => {
    if (typeof v !== 'object' || v === null) return []
    const person = v as { name?: unknown; icgId?: unknown }
    if (typeof person.icgId !== 'string' || !person.icgId) return []
    const name = typeof person.name === 'string' && person.name ? person.name : person.icgId
    return [{ name, icgId: person.icgId }]
  })
}

/** Same collapse, for the reported bad lines. */
export function coerceStrings(value: unknown): string[] {
  if (value == null) return []
  const arr = Array.isArray(value) ? value : [value]
  return arr.filter((v): v is string => typeof v === 'string' && v.length > 0)
}

/**
 * Parse a stored `archiveVideoFiles` / `videoFiles` JSON column back into a
 * `string[]`, tolerating legacy rows that were persisted as a scalar (see
 * {@link coerceVideoFiles}) or as a bare unquoted filename.
 */
export function parseVideoFiles(raw: string | null | undefined): string[] | null {
  if (raw == null) return null
  try {
    return coerceVideoFiles(JSON.parse(raw) as unknown)
  } catch {
    // Legacy/garbled value — treat the raw text as a single filename.
    return raw ? [raw] : null
  }
}

// ─── Path Construction ────────────────────────────────────────────────────────

/**
 * Build the expected RELATIVE archive path for a staging set.
 * Relative means: {chanFolder}\{year}\{folderName}\
 * The root (e.g. x:\Sites\) is NOT included — it lives in Settings and may change.
 * Returns null if essential data (shortName, releaseDate) is missing.
 */
export async function buildExpectedPathForStagingSet(stagingSetId: string): Promise<string | null> {
  const ss = await prisma.stagingSet.findUnique({
    where: { id: stagingSetId },
    select: {
      releaseDate: true,
      isVideo: true,
      title: true,
      participants: true,
      channel: { select: { shortName: true, channelFolder: true } },
    },
  })
  if (!ss || !ss.releaseDate || !ss.channel?.shortName) return null

  return _buildRelativePath({
    releaseDate: ss.releaseDate,
    shortName: ss.channel.shortName,
    channelFolder: ss.channel.channelFolder,
    title: ss.title,
    firstParticipantName: _firstParticipant(ss.participants),
  })
}

/**
 * Build the expected RELATIVE archive path for a promoted Set.
 */
export async function buildExpectedPathForSet(setId: string): Promise<string | null> {
  const set = await prisma.set.findUnique({
    where: { id: setId },
    select: {
      releaseDate: true,
      type: true,
      title: true,
      channel: { select: { shortName: true, channelFolder: true } },
      participants: {
        select: { person: { select: { aliases: { where: { isCommon: true }, select: { name: true }, take: 1 } } } },
        take: 1,
      },
    },
  })
  if (!set || !set.releaseDate || !set.channel?.shortName) return null

  const firstParticipantName = set.participants[0]?.person.aliases[0]?.name ?? null

  return _buildRelativePath({
    releaseDate: set.releaseDate,
    shortName: set.channel.shortName,
    channelFolder: set.channel.channelFolder,
    title: set.title,
    firstParticipantName,
  })
}

/**
 * Reconstruct the full filesystem path from a stored relative path.
 * Uses the first configured root. Returns null if no roots are configured.
 */
export async function buildFullPath(relativePath: string, isVideo: boolean): Promise<string | null> {
  const rootKey = isVideo ? ARCHIVE_VIDEOSET_ROOT_KEY : ARCHIVE_PHOTOSET_ROOT_KEY
  const rawRoots = await getSetting(rootKey)
  const roots = parseRoots(rawRoots)
  if (roots.length === 0) return null
  const root = roots[0]!
  const sep = root.includes('/') ? '/' : '\\'
  return root.replace(/[/\\]$/, '') + sep + relativePath
}

/**
 * Build all full paths from a relative path by trying every configured root.
 * Returns one entry per configured root.
 */
export async function buildFullPaths(relativePath: string, isVideo: boolean): Promise<string[]> {
  const rootKey = isVideo ? ARCHIVE_VIDEOSET_ROOT_KEY : ARCHIVE_PHOTOSET_ROOT_KEY
  const rawRoots = await getSetting(rootKey)
  const roots = parseRoots(rawRoots)
  return roots.map((root) => {
    const sep = root.includes('/') ? '/' : '\\'
    return root.replace(/[/\\]$/, '') + sep + relativePath
  })
}

function _buildRelativePath(args: {
  releaseDate: Date
  shortName: string
  channelFolder: string | null
  title: string
  firstParticipantName: string | null
}): string {
  const dateStr = args.releaseDate.toISOString().split('T')[0] // yyyy-mm-dd
  const year = dateStr.slice(0, 4)
  const chanFolder = args.channelFolder ?? `${args.shortName}-unknown`
  const folderName = buildFolderName(dateStr, args.shortName, args.firstParticipantName, args.title)
  // Use backslash as separator — Windows paths; normalised by the scan script on other OS
  return `${chanFolder}\\${year}\\${folderName}\\`
}

/**
 * Build the set folder name segment: "yyyy-mm-dd-{shortName} {participant} - {title}"
 * Safe to call without an async context — used in the UI for auto-suggestion.
 */
export function buildFolderName(
  dateStr: string,
  shortName: string,
  firstParticipantName: string | null,
  title: string,
): string {
  const participant = firstParticipantName ?? 'Unknown'
  return `${dateStr}-${shortName} ${participant} - ${title}`
}

function _firstParticipant(participants: unknown): string | null {
  if (!Array.isArray(participants) || participants.length === 0) return null
  const p = participants[0] as { name?: string }
  return p.name ?? null
}

// ─── Archive Link Management ──────────────────────────────────────────────────

/**
 * Remove all ArchiveLinks for a given folder (confirmed or suggested).
 */
export async function unlinkArchiveFolder(folderId: string): Promise<void> {
  await prisma.archiveLink.deleteMany({ where: { archiveFolderId: folderId } })
}

/**
 * Confirm a specific video file as the correct one for a videoset.
 * Sets archiveVideoPresent=true, archiveVideoFilename=filename, archiveStatus=OK.
 * The filename is persisted so future scans respect the user's choice (as long
 * as the file is still on disk at the time of the next scan).
 */
export async function confirmVideoFile(
  archiveLinkId: string,
  filename: string,
): Promise<void> {
  const link = await prisma.archiveLink.findUnique({
    where: { id: archiveLinkId },
    select: { setId: true, stagingSetId: true },
  })
  if (!link) return
  await prisma.archiveLink.update({
    where: { id: archiveLinkId },
    data: { archiveVideoPresent: true, archiveVideoFilename: filename, archiveStatus: 'OK' },
  })
  // Clear media queue on the linked entity
  if (link.setId) {
    await prisma.set.update({ where: { id: link.setId }, data: { mediaQueueAt: null, mediaPriority: null } })
  } else if (link.stagingSetId) {
    await prisma.stagingSet.update({ where: { id: link.stagingSetId }, data: { mediaQueueAt: null, mediaPriority: null } })
  }
}

// ─── Scan API Support ─────────────────────────────────────────────────────────

/**
 * Returns all CONFIRMED ArchiveLinks with a recorded archivePath, for the scan script.
 * The `path` field is the FULL filesystem path (root + relative) reconstructed
 * from current Settings. Entries whose root is not configured are excluded.
 */
/**
 * Build a scan-path entry for a CONFIRMED ArchiveLink, resolving the path to check.
 *
 * Precedence: the folder's absolute fullPath → reconstruct from relative path
 * (link.archivePath → folder.relativePath) against the first configured root.
 *
 * fullPath is preferred because it is the real absolute path recorded by the last
 * full-walk scan and is therefore correct regardless of which configured root the
 * folder lives under — essential for multi-root archives, where reconstructing from
 * a relative path against `roots[0]` would point at the wrong root. The full-walk
 * re-records fullPath every run, so a root remap self-corrects on the next full scan.
 * Relative reconstruction remains only as a fallback for the (schema-wise impossible
 * but defensive) case of a missing fullPath, and covers legacy links confirmed
 * before the archivePath backfill (commit c20bf61).
 *
 * Pure: `toFullPath` (root reconstruction) is injected so this is unit-testable.
 */
export function buildArchivePathEntry(
  link: {
    id: string
    archivePath: string | null
    archiveVideoFilename: string | null
    archiveFolder: { isVideo: boolean; folderName: string; relativePath: string | null; fullPath: string }
  },
  toFullPath: (relativePath: string, isVideo: boolean) => string | null,
): ArchivePathEntry | null {
  const isVideo = link.archiveFolder.isVideo
  let path: string | null
  let folderName: string
  if (link.archiveFolder.fullPath) {
    path = link.archiveFolder.fullPath
    folderName = link.archiveFolder.folderName
  } else {
    // No recorded absolute path — reconstruct from the relative path against the root.
    const relPath = link.archivePath ?? link.archiveFolder.relativePath
    path = relPath ? toFullPath(relPath, isVideo) : null
    folderName = relPath
      ? (relPath.replace(/[/\\]$/, '').split(/[/\\]/).pop() ?? '')
      : link.archiveFolder.folderName
  }
  if (!path) return null
  return {
    archiveLinkId: link.id,
    path,
    isVideo,
    folderName,
    confirmedVideoFilename: link.archiveVideoFilename ?? null,
  }
}

export async function getArchivePaths(): Promise<ArchivePathEntry[]> {
  const [rawPhotoRoots, rawVideoRoots, links] = await Promise.all([
    getSetting(ARCHIVE_PHOTOSET_ROOT_KEY),
    getSetting(ARCHIVE_VIDEOSET_ROOT_KEY),
    prisma.archiveLink.findMany({
      where: { status: 'CONFIRMED' },
      select: {
        id: true,
        archivePath: true,
        archiveVideoFilename: true,
        archiveFolder: { select: { isVideo: true, folderName: true, relativePath: true, fullPath: true } },
      },
    }),
  ])

  const photoRoots = parseRoots(rawPhotoRoots)
  const videoRoots = parseRoots(rawVideoRoots)

  function toFullPath(relativePath: string, isVideo: boolean): string | null {
    const roots = isVideo ? videoRoots : photoRoots
    if (roots.length === 0) return null
    const root = roots[0]!
    const sep = root.includes('/') ? '/' : '\\'
    return root.replace(/[/\\]$/, '') + sep + relativePath
  }

  const results: ArchivePathEntry[] = []
  for (const link of links) {
    const entry = buildArchivePathEntry(link, toFullPath)
    if (entry) results.push(entry)
  }
  return results
}

/** Called by the ingest API route to store scan results. */
/**
 * Take the reported counts as the new normal instead of reading a difference as
 * damage.
 *
 * `CHANGED` means "the set on disk is not the set we recorded", and it is derived
 * purely from the file count moving. That inference only holds while the two counts
 * were produced by the same rule — so when the rule itself changes (media-only
 * counting, 2026-08-08), every link would report a drop and be flagged as edited.
 * 276 sets were marked that way by nothing more than a people file appearing.
 *
 * Used once after such a change, with `archive-scan.ps1 -Baseline`.
 */
export type IngestOptions = { baseline?: boolean }

export async function ingestScanResults(
  results: ScanResult[],
  options: IngestOptions = {},
): Promise<void> {
  const now = new Date()
  const counts = { ok: 0, changed: 0, missing: 0, incomplete: 0, errors: 0 }

  for (const r of results) {
    // Normalise the PowerShell single-element-array quirk before any consumer
    // (status derivation, presence check, JSON store) touches videoFiles.
    r.videoFiles = coerceVideoFiles(r.videoFiles)
    const status = _deriveStatus(r)

    // Count for summary
    if (status === 'OK') counts.ok++
    else if (status === 'CHANGED') counts.changed++
    else if (status === 'MISSING') counts.missing++
    else if (status === 'INCOMPLETE') counts.incomplete++
    if (r.error) counts.errors++

    const current = await prisma.archiveLink.findUnique({
      where: { id: r.archiveLinkId },
      select: {
        archiveFileCount: true, archiveVideoFilename: true, archivePath: true,
        setId: true, stagingSetId: true,
        archiveFolder: { select: { isVideo: true, relativePath: true, fullPath: true } },
      },
    })
    if (!current) continue

    // Backfill archivePath for legacy null-path links (confirmed before commit
    // c20bf61). The verify scan can now reach them (see buildArchivePathEntry),
    // but without persisting a path the set-detail panel's `hasPath` check stays
    // false. Mirror the relativePath → fullPath precedence used on manual confirm.
    let archivePathBackfill: string | undefined
    if (current.archivePath == null) {
      archivePathBackfill =
        current.archiveFolder.relativePath
        ?? (await _computeRelativePath(current.archiveFolder.fullPath, current.archiveFolder.isVideo))
        ?? current.archiveFolder.fullPath
    }

    const prevCount = current.archiveFileCount ?? null
    const derivedStatus: ArchiveStatus =
      !options.baseline &&
      status === 'OK' &&
      prevCount !== null &&
      r.fileCount !== null &&
      r.fileCount !== prevCount
        ? 'CHANGED'
        : status
    if (derivedStatus === 'CHANGED') { counts.changed++; counts.ok-- }

    const { videoPresent, videoFilename } = _resolveVideoPresence(r, current.archiveVideoFilename ?? null)
    const clearQueue = ['OK', 'CHANGED'].includes(derivedStatus)

    await prisma.archiveLink.update({
      where: { id: r.archiveLinkId },
      data: {
        archiveStatus: derivedStatus,
        archiveLastChecked: now,
        archiveFileCount: r.fileCount,
        archiveFileCountPrev: prevCount,
        archiveVideoPresent: videoPresent,
        archiveVideoFiles: r.videoFiles != null ? JSON.stringify(r.videoFiles) : undefined,
        archiveVideoFilename: videoFilename,
        ...(archivePathBackfill !== undefined ? { archivePath: archivePathBackfill } : {}),
        ...(derivedStatus === 'OK' ? { lastVerifiedAt: now } : {}),
      },
    })

    if (clearQueue) {
      if (current.setId) {
        await prisma.set.update({ where: { id: current.setId }, data: { mediaQueueAt: null, mediaPriority: null } })
      } else if (current.stagingSetId) {
        await prisma.stagingSet.update({ where: { id: current.stagingSetId }, data: { mediaQueueAt: null, mediaPriority: null } })
      }
    }
  }

  // Record last scan timestamp and summary
  const summary = `${results.length} checked — OK: ${counts.ok}, Changed: ${counts.changed}, Missing: ${counts.missing}, Incomplete: ${counts.incomplete}${counts.errors > 0 ? `, Errors: ${counts.errors}` : ''}`
  await setSetting(ARCHIVE_LAST_SCAN_KEY, now.toISOString())
  await setSetting(ARCHIVE_LAST_SCAN_SUMMARY_KEY, summary)
}

function _deriveStatus(r: ScanResult): ArchiveStatus {
  if (r.error || !r.exists) return 'MISSING'
  // videoPresent=false (no match) OR null (files found but no auto-match and no confirmation) → INCOMPLETE
  if (r.videoPresent === false || r.videoPresent === null && r.videoFiles != null) return 'INCOMPLETE'
  return 'OK'
  // Note: CHANGED is set separately after comparing prev/current counts in the update
}

/**
 * Resolve the effective videoPresent flag and filename for a scan result,
 * taking into account any previously confirmed filename.
 *
 * Rules:
 * - If scan already found a confirmed exact match (videoPresent=true): keep it, auto-detect filename
 * - If a confirmedFilename is stored and that file is still in videoFiles: override to present=true
 * - If a confirmedFilename is stored but the file is gone: reset confirmation (return null filename)
 * - Otherwise: use raw videoPresent from scan
 */
function _resolveVideoPresence(
  r: ScanResult,
  storedConfirmed: string | null,
): { videoPresent: boolean | null; videoFilename: string | null } {
  if (!r.exists) return { videoPresent: null, videoFilename: null }

  const files = r.videoFiles ?? []

  // If scan detected an exact name match, auto-fill the filename
  if (r.videoPresent === true) {
    // Find which file matched (scan computed it, but didn't tell us which — derive from folderName)
    // The auto-matched filename is already in videoFiles: just return videoPresent=true, filename=stored or auto
    // If there's a stored confirmed name that's still present, keep it; else keep null (PS1 auto-matched)
    const confirmedStillPresent = storedConfirmed && files.includes(storedConfirmed)
    return { videoPresent: true, videoFilename: confirmedStillPresent ? storedConfirmed : (storedConfirmed ?? null) }
  }

  // No exact auto-match — check if a previously confirmed filename is still on disk
  if (storedConfirmed) {
    if (files.includes(storedConfirmed)) {
      // Confirmed file still present
      return { videoPresent: true, videoFilename: storedConfirmed }
    }
    // Confirmed file disappeared — reset
    return { videoPresent: false, videoFilename: null }
  }

  // No confirmation, no auto-match
  return { videoPresent: r.videoPresent, videoFilename: null }
}

// ─── Media Queue ──────────────────────────────────────────────────────────────

export async function getMediaQueue(filters: {
  isVideo?: boolean
  page?: number
  pageSize?: number
}): Promise<{ items: MediaQueueItem[]; total: number }> {
  const page = filters.page ?? 1
  const pageSize = filters.pageSize ?? 50
  const skip = (page - 1) * pageSize

  const videoFilter = filters.isVideo !== undefined
    ? filters.isVideo
    : undefined

  const [stagingSets, sets, stagingTotal, setTotal] = await Promise.all([
    prisma.stagingSet.findMany({
      where: {
        mediaQueueAt: { not: null },
        ...(videoFilter !== undefined ? { isVideo: videoFilter } : {}),
      },
      select: {
        id: true,
        title: true,
        channelName: true,
        channel: { select: { shortName: true } },
        releaseDate: true,
        isVideo: true,
        mediaPriority: true,
        mediaQueueAt: true,
        notes: true,
      },
      orderBy: [{ mediaPriority: 'asc' }, { releaseDate: 'asc' }],
      skip,
      take: pageSize,
    }),
    prisma.set.findMany({
      where: {
        mediaQueueAt: { not: null },
        ...(videoFilter !== undefined ? { type: videoFilter ? ('video' as const) : { not: 'video' as const } } : {}),
      },
      select: {
        id: true,
        title: true,
        channel: { select: { name: true, shortName: true } },
        releaseDate: true,
        type: true,
        mediaPriority: true,
        mediaQueueAt: true,
        notes: true,
      },
      orderBy: [{ mediaPriority: 'asc' }, { releaseDate: 'asc' }],
      skip,
      take: pageSize,
    }),
    prisma.stagingSet.count({
      where: {
        mediaQueueAt: { not: null },
        ...(videoFilter !== undefined ? { isVideo: videoFilter } : {}),
      },
    }),
    prisma.set.count({
      where: {
        mediaQueueAt: { not: null },
        ...(videoFilter !== undefined ? { type: videoFilter ? ('video' as const) : { not: 'video' as const } } : {}),
      },
    }),
  ])

  // Fetch CONFIRMED archive links for all returned IDs
  const [stagingLinks, setLinks] = await Promise.all([
    prisma.archiveLink.findMany({
      where: { stagingSetId: { in: stagingSets.map((s) => s.id) }, status: 'CONFIRMED' },
      select: { stagingSetId: true, archivePath: true, archiveStatus: true, archiveFileCount: true, archiveVideoPresent: true, archiveFolder: { select: { id: true } } },
    }),
    prisma.archiveLink.findMany({
      where: { setId: { in: sets.map((s) => s.id) }, status: 'CONFIRMED' },
      select: { setId: true, archivePath: true, archiveStatus: true, archiveFileCount: true, archiveVideoPresent: true, archiveFolder: { select: { id: true } } },
    }),
  ])
  const stagingLinkMap = new Map(stagingLinks.map((l) => [l.stagingSetId!, l]))
  const setLinkMap = new Map(setLinks.map((l) => [l.setId!, l]))

  // Fetch pending archive suggestions for all items in one pass
  const [stagingSuggestions, setSuggestions] = await Promise.all([
    getSuggestedFoldersForStagingSets(stagingSets.map((s) => s.id)),
    getSuggestedFoldersForSets(sets.map((s) => s.id)),
  ])

  const stagingItems: MediaQueueItem[] = stagingSets.map((ss) => {
    const link = stagingLinkMap.get(ss.id)
    const sug = stagingSuggestions.get(ss.id)
    return {
      id: ss.id,
      type: 'staging' as const,
      title: ss.title,
      channelName: ss.channelName,
      channelShortName: ss.channel?.shortName ?? null,
      notes: ss.notes ?? null,
      releaseDate: ss.releaseDate,
      isVideo: ss.isVideo,
      mediaPriority: ss.mediaPriority ?? 3,
      mediaQueueAt: ss.mediaQueueAt!,
      archivePath: link?.archivePath ?? null,
      archiveStatus: link?.archiveStatus ?? 'UNKNOWN',
      archiveFileCount: link?.archiveFileCount ?? null,
      archiveVideoPresent: link?.archiveVideoPresent ?? null,
      archiveSuggestion: sug
        ? { folderId: sug.folderId, folderName: sug.folderName, fullPath: sug.fullPath, fileCount: sug.fileCount, confidence: sug.confidence }
        : null,
    }
  })

  const setItems: MediaQueueItem[] = sets.map((s) => {
    const link = setLinkMap.get(s.id)
    const sug = setSuggestions.get(s.id)
    return {
      id: s.id,
      type: 'set' as const,
      title: s.title,
      channelName: s.channel?.name ?? null,
      channelShortName: s.channel?.shortName ?? null,
      notes: s.notes ?? null,
      releaseDate: s.releaseDate,
      isVideo: s.type === 'video',
      mediaPriority: s.mediaPriority ?? 3,
      mediaQueueAt: s.mediaQueueAt!,
      archivePath: link?.archivePath ?? null,
      archiveStatus: link?.archiveStatus ?? 'UNKNOWN',
      archiveFileCount: link?.archiveFileCount ?? null,
      archiveVideoPresent: link?.archiveVideoPresent ?? null,
      archiveSuggestion: sug
        ? { folderId: sug.folderId, folderName: sug.folderName, fullPath: sug.fullPath, fileCount: sug.fileCount, confidence: sug.confidence }
        : null,
    }
  })

  // Merge and re-sort by priority then date
  const items = [...stagingItems, ...setItems].sort((a, b) => {
    if (a.mediaPriority !== b.mediaPriority) return a.mediaPriority - b.mediaPriority
    const da = a.releaseDate?.getTime() ?? 0
    const db = b.releaseDate?.getTime() ?? 0
    return da - db
  })

  return { items, total: stagingTotal + setTotal }
}

export async function toggleStagingSetMediaQueue(
  id: string,
  priority?: number,
): Promise<void> {
  const ss = await prisma.stagingSet.findUnique({
    where: { id },
    select: { mediaQueueAt: true },
  })
  if (!ss) return

  if (ss.mediaQueueAt) {
    await prisma.stagingSet.update({
      where: { id },
      data: { mediaQueueAt: null, mediaPriority: null },
    })
  } else {
    await prisma.stagingSet.update({
      where: { id },
      data: { mediaQueueAt: new Date(), mediaPriority: priority ?? 2 },
    })
  }
}

export async function toggleSetMediaQueue(id: string, priority?: number): Promise<void> {
  const set = await prisma.set.findUnique({
    where: { id },
    select: { mediaQueueAt: true },
  })
  if (!set) return

  if (set.mediaQueueAt) {
    await prisma.set.update({
      where: { id },
      data: { mediaQueueAt: null, mediaPriority: null },
    })
  } else {
    await prisma.set.update({
      where: { id },
      data: { mediaQueueAt: new Date(), mediaPriority: priority ?? 2 },
    })
  }
}

export async function updateStagingSetMediaPriority(id: string, priority: number): Promise<void> {
  await prisma.stagingSet.update({
    where: { id },
    data: { mediaPriority: priority },
  })
}

export async function updateSetMediaPriority(id: string, priority: number): Promise<void> {
  await prisma.set.update({
    where: { id },
    data: { mediaPriority: priority },
  })
}

// ─── Full-Walk Ingest Types ───────────────────────────────────────────────────

/** Returned by GET /api/archive/folders — used by scan script for preload */
export type ScanPreloadRecord = {
  id: string
  fullPath: string
  contentSignature: string | null
  leafDirModifiedAt: string | null    // ISO string or null
  yearDirModifiedAt: string | null
  chanFolderModifiedAt: string | null
  archiveKey: string                   // stable UUID; generated at first scan time (always present)
}

export type FullIngestItem = {
  action: 'create' | 'update' | 'rename' | 'unchanged'
  fullPath: string
  previousFullPath?: string           // rename only
  isVideo: boolean
  fileCount: number | null
  videoPresent: boolean | null
  /** All video files found in the folder root (basenames with extension) */
  videoFiles: string[] | null
  folderName: string
  contentSignature: string
  leafDirModifiedAt: string           // ISO string
  yearDirModifiedAt: string
  chanFolderModifiedAt: string
  parsedDate: string | null           // "YYYY-MM-DD" or null
  parsedShortName: string | null
  parsedTitle: string | null
  nameFormatOk: boolean               // false = folder name deviates from canonical format
  chanFolderName: string | null       // channel folder name (e.g. "RA-RylskyArt")
  sidecarKey?: string                 // contents of _pulseboard.json archiveKey field, if present
  /** Parsed `_people.txt` entries — the owner's hand-written claims (ADR-0029). */
  folderPeople?: { name: string; icgId: string }[]
  /** Lines of `_people.txt` that were not usable. Reported, never silently dropped. */
  folderPeopleErrors?: string[]
  /**
   * Is `.pb\STUB` there (ADR-0032)? Sent for every leaf of a Full run, so
   * `false` is a statement — a deleted marker ends the stub. Absent (targeted mode,
   * an agent from before stubs) means "not looked", and nothing is reconciled.
   */
  stubOnDisk?: boolean
  /** The text inside `STUB`, if any — becomes the note when the disk sets the stub. */
  stubNote?: string | null
  /**
   * The `.pb\#…` tag marker file names (ADR-0034). Sent for every leaf of a
   * Full run — an empty array is a statement (all markers gone). Absent = not looked.
   */
  tagMarkers?: string[] | string
}

// ─── Archive Workspace Types ──────────────────────────────────────────────────

export type ArchiveFolderEntry = {
  id: string
  fullPath: string
  relativePath: string | null
  isVideo: boolean
  fileCount: number | null
  videoPresent: boolean | null
  folderName: string
  parsedDate: Date | null
  parsedShortName: string | null
  parsedTitle: string | null
  /** Person name parsed from the folder name (for pre-filling a new staging set). */
  parsedParticipant: string | null
  linkedSetId: string | null
  linkedStagingId: string | null
  suggestedSetId: string | null
  suggestedStagingId: string | null
  /** Display fields for the suggested match */
  suggestedSetTitle: string | null
  suggestedStagingTitle: string | null
  suggestedSetDate: Date | null
  suggestedStagingDate: Date | null
  suggestedSetChannel: string | null
  suggestedStagingChannel: string | null
  suggestedSetParticipants: string[]
  suggestedStagingParticipants: string[]
  /**
   * The ICG-IDs the suggested set credits.
   *
   * Names alone cannot be compared with what you established about the folder —
   * identity is the ICG-ID, never a name (the one rule this project does not
   * bend). Carried so the row can say whether the proposal agrees with your own
   * claim or marker *before* it is confirmed.
   */
  suggestedCastIcgIds: string[]
  scannedAt: Date
  lastRenamedAt: Date | null
  lastRenamedFrom: string | null
  nameFormatOk: boolean
  chanFolderName: string | null
  suggestedConfidence: string | null   // 'HIGH' | 'MEDIUM' | null
  /**
   * Cover thumbnail (plan slice 1). A ready MinIO URL, built HERE rather than in
   * the row component: buildUrl resolves the tenant bucket through AsyncLocalStorage,
   * so it is server-only — importing it into a client component drags node:async_hooks
   * into the browser bundle. coverError is the per-folder defect record.
   */
  coverUrl: string | null
  coverError: string | null
  /** A deliberate placeholder copy, upgraded in place later (ADR-0032). */
  stub: ArchiveStub | null
  /**
   * Who this folder is said to hold, from both sides and never merged (ADR-0028).
   *
   * `claims` are yours — `ArchiveFolderAttribution`, written in the workbench or
   * raised from a marker file. `cast` is the credit list of the set behind a
   * confirmed link. A settled folder usually has only the second: its people were
   * settled by the import, and a row showing claims alone would look empty for
   * exactly the folders that are finished.
   *
   * `markers` are hand markers from `.pb\` that nobody has confirmed yet
   * — the work waiting in **My markers**. Kept apart from `claims` because the
   * difference is exactly what the row has to show: recorded, or still asking.
   */
  people: { claims: FolderPerson[]; cast: FolderPerson[]; markers: FolderPerson[] }
  /**
   * Tags (ADR-0034): the folder's own before promotion, its Set's once a
   * confirmed link joins them — plus `.pb\#…` markers the app could not
   * place (unknown name, two of one exclusive group).
   */
  tags: FolderTagsView
}

export type FolderPerson = {
  icgId: string
  name: string
  /** Set on a claim once the ICG-ID resolves to a curated Person; null for a ghost Contact. */
  personId?: string | null
}

export type PhantomEntry = {
  id: string
  type: 'set' | 'staging'
  title: string
  archivePath: string
  archiveStatus: ArchiveStatus
  archiveLastChecked: Date | null
  channelName: string | null
  releaseDate: Date | null
  isVideo: boolean
}

export type UntrackedEntry = {
  id: string
  type: 'set' | 'staging'
  title: string
  channelName: string | null
  releaseDate: Date | null
  isVideo: boolean
}

export type WorkspaceCounts = {
  all: number
  orphan: number
  linked: number
  phantom: number
  untracked: number
  ghost: number
}

export type GhostEntry = {
  id: string
  folderName: string
  fullPath: string
  scannedAt: Date
  isVideo: boolean
  fileCount: number | null
  parsedDate: Date | null
  linkedSetId: string | null
  linkedSetTitle: string | null
  linkedStagingId: string | null
  linkedStagingTitle: string | null
  chanFolderName: string | null
}

export type GroupBy = 'none' | 'channel' | 'year' | 'channelYear'
export type ArchiveSort = 'date' | 'name' | 'fileCount'
export type SortDir = 'asc' | 'desc'

export type ChannelSummary = {
  /** Channel folder name. '(unknown)' for folders with null chanFolderName. */
  chanFolderName: string
  count: number
}

export type WorkspaceFilters = {
  tab: 'all' | 'orphan' | 'linked' | 'phantom' | 'untracked' | 'ghost'
  isVideo?: boolean
  shortName?: string
  year?: number
  hasSuggestion?: boolean
  search?: string
  sort?: ArchiveSort
  sortDir?: SortDir
  groupBy?: GroupBy
  offset?: number
  pageSize?: number
  /** When set, fetch only leaves for this specific channel folder (tree mode). */
  chanFolderName?: string
  /** Tag query (ADR-0033 syntax) over folder tags — own, or the confirmed Set's (ADR-0034) */
  tags?: string
}

export type WorkspacePage = {
  items: ArchiveFolderEntry[] | PhantomEntry[] | UntrackedEntry[] | GhostEntry[]
  total: number
  counts: WorkspaceCounts
  hasMore: boolean
}

// ─── Scan Preload ─────────────────────────────────────────────────────────────

/**
 * Returns all ArchiveFolder records for the current tenant as lightweight
 * preload records — used by the scan script to build its in-memory lookup maps.
 * Cursor-paginated for tenants with > 5,000 folders.
 */
export async function getArchiveFoldersForScan(
  cursor?: string,
  pageSize = 2000,
): Promise<{ records: ScanPreloadRecord[]; nextCursor: string | null }> {
  const rows = await prisma.archiveFolder.findMany({
    take: pageSize,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: { id: 'asc' },
    select: {
      id: true,
      fullPath: true,
      contentSignature: true,
      leafDirModifiedAt: true,
      yearDirModifiedAt: true,
      chanFolderModifiedAt: true,
      archiveKey: true,
    },
  })

  const records: ScanPreloadRecord[] = rows.map((r) => ({
    id: r.id,
    fullPath: r.fullPath,
    contentSignature: r.contentSignature,
    leafDirModifiedAt: r.leafDirModifiedAt?.toISOString() ?? null,
    yearDirModifiedAt: r.yearDirModifiedAt?.toISOString() ?? null,
    chanFolderModifiedAt: r.chanFolderModifiedAt?.toISOString() ?? null,
    archiveKey: r.archiveKey ?? null,
  }))

  return {
    records,
    nextCursor: rows.length === pageSize ? (rows[rows.length - 1]?.id ?? null) : null,
  }
}

// ─── Full-Walk Ingest ─────────────────────────────────────────────────────────

/**
 * Process a batch of smart scan items from a full-walk scan.
 *
 * Action semantics:
 *   create    — new folder, never seen before → insert + run matching
 *   update    — known folder (by fullPath), content changed → update fields, preserve links
 *   rename    — known folder (by previousFullPath), path changed → update path + propagate to linked record
 *   unchanged — mtime identical → only update parent mtime cache fields
 *
 * Returns counts of each action processed.
 */
export type KeyConflict = {
  sidecarKey: string
  conflictingPath: string   // the other on-disk path that already owns this key in the DB
  currentPath: string       // the path being scanned now that also claims this key
}

/**
 * Empty-folder guard predicate (see the `create` branch of upsertArchiveFolders).
 * A brand-new leaf is skipped when it holds no content AND carries no sidecarKey —
 * a maintenance/backup leftover that fits the archive naming scheme but isn't a real
 * set. A sidecarKey means the user already tracked it (or it moved here with its
 * _pulseboard.json), so those are never skipped. fileCount === null (unreadable) is
 * NOT treated as empty — we only skip a confirmed-empty leaf.
 */
export function isSkippableEmptyLeaf(item: {
  contentSignature: string | null
  fileCount: number | null
  sidecarKey?: string | null
  isVideo?: boolean
  videoPresent?: boolean | null
  videoFiles?: unknown
}): boolean {
  // A videoset whose video file is present is NOT empty — its content is the video,
  // not images. The photo-style fileCount/signature come from the (often absent)
  // frames\ subfolder, so a video-only folder would otherwise look empty and be
  // skipped. Don't skip it.
  if (item.isVideo && (item.videoPresent === true || hasVideoFiles(item.videoFiles))) return false
  const isEmpty = item.contentSignature === 'empty' || item.fileCount === 0
  return isEmpty && !item.sidecarKey
}

function hasVideoFiles(v: unknown): boolean {
  if (Array.isArray(v)) return v.length > 0
  if (typeof v === 'string') {
    try {
      const parsed = JSON.parse(v)
      return Array.isArray(parsed) && parsed.length > 0
    } catch {
      return v.trim().length > 0
    }
  }
  return false
}

/**
 * Update-branch hardening predicate. Given an incoming empty/no-sidecar leaf and the
 * record currently stored at its path, decide whether to SKIP the update instead of
 * clobbering content to empty. Skip when:
 *  - the leaf isn't a skippable empty leaf → false (normal update), OR
 *  - no record is at this path anymore (real folder moved away by sidecar this scan;
 *    a plain update would P2025) → true, OR
 *  - the stored record still holds content (had files / a non-empty signature) → true.
 * A record that was ALREADY empty falls through (false) so its scannedAt stays fresh.
 */
export function shouldSkipEmptyUpdate(
  item: { contentSignature: string | null; fileCount: number | null; sidecarKey?: string | null },
  prev: { fileCount: number | null; contentSignature: string | null } | null,
): boolean {
  if (!isSkippableEmptyLeaf(item)) return false
  if (prev == null) return true
  return (
    (prev.fileCount ?? 0) > 0 ||
    (prev.contentSignature != null && prev.contentSignature !== 'empty')
  )
}

export async function upsertArchiveFolders(
  items: FullIngestItem[],
  tenant: string,
): Promise<{
  created: number
  updated: number
  renamed: number
  unchanged: number
  skipped: number
  errors: number
  keyConflicts: KeyConflict[]
  /** `_people.txt`: entries written as suggestions, and the lines that were not usable. */
  folderPeople: { written: number; badLines: string[] }
  /** `.pb\STUB` reconciliation (ADR-0032). */
  stubs: StubScanCounts
  tags: TagScanCounts
}> {
  const now = new Date()
  const counts = {
    created: 0,
    updated: 0,
    renamed: 0,
    unchanged: 0,
    skipped: 0,
    errors: 0,
    keyConflicts: [] as KeyConflict[],
    folderPeople: { written: 0, badLines: [] as string[] },
    stubs: { markedFromDisk: 0, endedFromDisk: 0, toWrite: 0 } as StubScanCounts,
    tags: { adopted: 0, removed: 0, unknown: 0, conflicts: 0, toWrite: 0 } as TagScanCounts,
  }

  for (const item of items) {
    try {
    // Normalise the PowerShell single-element-array quirk (videoFiles may arrive
    // as a scalar) before any consumer touches it.
    item.videoFiles = coerceVideoFiles(item.videoFiles)
    const parsedDate = item.parsedDate ? new Date(item.parsedDate) : null
    const leafDirModifiedAt = new Date(item.leafDirModifiedAt)
    const yearDirModifiedAt = new Date(item.yearDirModifiedAt)
    const chanFolderModifiedAt = new Date(item.chanFolderModifiedAt)

    if (item.action === 'create') {
      // Empty-folder guard: do NOT register a brand-new ArchiveFolder (with a fresh
      // archiveKey + later a sidecar) for a leaf that holds no content AND carries no
      // sidecarKey. These are maintenance/backup leftovers that match the archive
      // naming scheme but aren't real sets. A sidecarKey means the user already
      // tracked this folder (or it moved here with its _pulseboard.json), so those
      // are never skipped — only truly empty, untracked new leaves. Once such a
      // folder gains content it arrives as a normal create on a later scan.
      if (isSkippableEmptyLeaf(item)) {
        counts.skipped++
        continue
      }

      // Sidecar-key lookup: folder may have moved to a new path (possibly new drive/root).
      // If a sidecarKey is present, try to find the existing ArchiveFolder by archiveKey
      // and update its path in-place rather than creating a duplicate record.
      if (item.sidecarKey) {
        const existingBySidecar = await prisma.archiveFolder.findUnique({
          where: { archiveKey: item.sidecarKey },
          select: { id: true, archiveLink: { select: { id: true, setId: true, stagingSetId: true } } },
        })
        if (existingBySidecar) {
          const newRelative = await _computeRelativePath(item.fullPath, item.isVideo)
          await prisma.archiveFolder.update({
            where: { id: existingBySidecar.id },
            data: {
              fullPath: item.fullPath,
              relativePath: newRelative,
              // A folder can move ACROSS the photo/video boundary (e.g. a set staged
              // under the videoset root before its video exists). The walk knows the
              // correct type from which root it walked — keep the record in sync.
              isVideo: item.isVideo,
              folderName: item.folderName,
              parsedDate,
              parsedShortName: item.parsedShortName,
              parsedTitle: item.parsedTitle,
              nameFormatOk: item.nameFormatOk,
              chanFolderName: item.chanFolderName,
              contentSignature: item.contentSignature,
              fileCount: item.fileCount,
              videoPresent: item.videoPresent,
              videoFiles: item.videoFiles != null ? JSON.stringify(item.videoFiles) : undefined,
              leafDirModifiedAt,
              yearDirModifiedAt,
              chanFolderModifiedAt,
              lastRenamedFrom: item.fullPath,  // record move origin
              lastRenamedAt: now,
              scannedAt: now,
              missingOnDisk: false,
            },
          })
          // Propagate new relativePath to linked ArchiveLink.
          // Use OK + latest file count — the scanner just verified this folder exists.
          if (newRelative && existingBySidecar.archiveLink) {
            await prisma.archiveLink.update({
              where: { id: existingBySidecar.archiveLink.id },
              data: { archivePath: newRelative, archiveStatus: 'OK', archiveFileCount: item.fileCount ?? null, archiveLastChecked: now },
            })
          }
          counts.renamed++
          continue
        }
      }

      await prisma.archiveFolder.create({
        data: {
          fullPath: item.fullPath,
          isVideo: item.isVideo,
          fileCount: item.fileCount,
          videoPresent: item.videoPresent,
          videoFiles: item.videoFiles != null ? JSON.stringify(item.videoFiles) : null,
          folderName: item.folderName,
          parsedDate,
          parsedShortName: item.parsedShortName,
          parsedTitle: item.parsedTitle,
          nameFormatOk: item.nameFormatOk,
          chanFolderName: item.chanFolderName,
          contentSignature: item.contentSignature,
          leafDirModifiedAt,
          yearDirModifiedAt,
          chanFolderModifiedAt,
          scannedAt: now,
          missingOnDisk: false,
          tenant,
          // Prefer sidecarKey if folder was previously known (moved drive); otherwise generate fresh UUID
          archiveKey: item.sidecarKey ?? randomUUID(),
        },
      })
      counts.created++

    } else if (item.action === 'update') {
      // Prefer sidecar-key lookup so that case-only renames are handled correctly.
      // The PS1 script normalises paths to lowercase when building its lookup map, so a
      // case-only rename is invisible to it and arrives here as action='update' with the
      // NEW case as item.fullPath. PostgreSQL is case-sensitive, so WHERE fullPath = newCase
      // would fail with P2025 if the DB still stores the old case. Looking up by archiveKey
      // first and updating by id avoids that problem entirely.
      let targetId: string | undefined
      let correctedArchiveKey: string | undefined

      if (item.sidecarKey) {
        const byKey = await prisma.archiveFolder.findUnique({
          where: { archiveKey: item.sidecarKey },
          select: { id: true, fullPath: true },
        })
        if (byKey && byKey.fullPath.toLowerCase() === item.fullPath.toLowerCase()) {
          // Same folder (possibly just renamed in case) — update by id
          targetId = byKey.id
          correctedArchiveKey = item.sidecarKey
        } else if (byKey) {
          // Different path owns this key — genuine conflict, fall back to fullPath lookup
          counts.keyConflicts.push({
            sidecarKey: item.sidecarKey,
            conflictingPath: byKey.fullPath,
            currentPath: item.fullPath,
          })
        } else {
          // Key not yet in DB — write as a correction
          correctedArchiveKey = item.sidecarKey
        }
      }

      // Update-branch empty guard: a leaf that's now empty AND carries no sidecarKey
      // (isSkippableEmptyLeaf) must never clobber an existing record that still holds
      // content. That pattern is a backup/ghost folder re-created at an OLD path while
      // the real content + its _pulseboard.json now live elsewhere (e.g. after a
      // rename). Skip when the matched record had content, or when no record is here
      // anymore (the real folder already moved away by sidecar this same scan — would
      // otherwise P2025). A record that was ALREADY empty still falls through to a
      // harmless refresh so mark-ghosts keeps treating it as seen. Maintenance-emptied
      // folders keep their sidecar, so they have a sidecarKey and never reach here.
      if (isSkippableEmptyLeaf(item)) {
        const prev = await prisma.archiveFolder.findUnique({
          where: { fullPath: item.fullPath },
          select: { fileCount: true, contentSignature: true },
        })
        if (shouldSkipEmptyUpdate(item, prev)) {
          counts.skipped++
          continue
        }
      }

      await prisma.archiveFolder.update({
        where: targetId ? { id: targetId } : { fullPath: item.fullPath },
        data: {
          ...(targetId ? { fullPath: item.fullPath } : {}),  // fix case when updating by id
          isVideo: item.isVideo,  // heal photo↔video moves (record type follows the walked root)
          fileCount: item.fileCount,
          videoPresent: item.videoPresent,
          videoFiles: item.videoFiles != null ? JSON.stringify(item.videoFiles) : undefined,
          folderName: item.folderName,
          parsedDate,
          parsedShortName: item.parsedShortName,
          parsedTitle: item.parsedTitle,
          nameFormatOk: item.nameFormatOk,
          chanFolderName: item.chanFolderName,
          contentSignature: item.contentSignature,
          leafDirModifiedAt,
          yearDirModifiedAt,
          chanFolderModifiedAt,
          scannedAt: now,
          missingOnDisk: false,
          ...(correctedArchiveKey !== undefined ? { archiveKey: correctedArchiveKey } : {}),
        },
        select: { id: true },
      })
      counts.updated++

    } else if (item.action === 'rename' && item.previousFullPath) {
      // Find existing record by previous path
      const existing = await prisma.archiveFolder.findUnique({
        where: { fullPath: item.previousFullPath },
        select: {
          id: true,
          archiveLink: { select: { id: true } },
          isVideo: true,
          relativePath: true,
        },
      })

      if (existing) {
        // Compute new relative path by stripping root from new fullPath
        const newRelative = await _computeRelativePath(item.fullPath, item.isVideo)

        await prisma.archiveFolder.update({
          where: { id: existing.id },
          data: {
            fullPath: item.fullPath,
            folderName: item.folderName,
            relativePath: newRelative,
            isVideo: item.isVideo,
            parsedDate,
            parsedShortName: item.parsedShortName,
            parsedTitle: item.parsedTitle,
            nameFormatOk: item.nameFormatOk,
            chanFolderName: item.chanFolderName,
            contentSignature: item.contentSignature,
            fileCount: item.fileCount,
            videoPresent: item.videoPresent,
            videoFiles: item.videoFiles != null ? JSON.stringify(item.videoFiles) : undefined,
            leafDirModifiedAt,
            yearDirModifiedAt,
            chanFolderModifiedAt,
            lastRenamedFrom: item.previousFullPath,
            lastRenamedAt: now,
            scannedAt: now,
            missingOnDisk: false,
          },
        })

        // Propagate new relative path to linked ArchiveLink so archivePath stays current.
        // Use OK + latest file count — the scanner just verified this folder exists.
        if (newRelative && existing.archiveLink) {
          await prisma.archiveLink.update({
            where: { id: existing.archiveLink.id },
            data: { archivePath: newRelative, archiveStatus: 'OK', archiveFileCount: item.fileCount ?? null, archiveLastChecked: now },
          })
        }

        counts.renamed++
      } else {
        // Fallback: previous path not found, treat as create
        await prisma.archiveFolder.upsert({
          where: { fullPath: item.fullPath },
          create: {
            fullPath: item.fullPath,
            isVideo: item.isVideo,
            fileCount: item.fileCount,
            videoPresent: item.videoPresent,
            folderName: item.folderName,
            parsedDate,
            parsedShortName: item.parsedShortName,
            parsedTitle: item.parsedTitle,
            nameFormatOk: item.nameFormatOk,
          chanFolderName: item.chanFolderName,
            contentSignature: item.contentSignature,
            leafDirModifiedAt,
            yearDirModifiedAt,
            chanFolderModifiedAt,
            scannedAt: now,
            missingOnDisk: false,
            tenant,
          },
          update: {
            contentSignature: item.contentSignature,
            leafDirModifiedAt,
            yearDirModifiedAt,
            chanFolderModifiedAt,
            scannedAt: now,
            missingOnDisk: false,
          },
        })
        counts.created++
      }

    } else if (item.action === 'unchanged') {
      // Same sidecar-key-first pattern as 'update': a case-only rename arrives here
      // when the leaf mtime didn't change (Windows doesn't update a folder's own mtime
      // on rename). Look up by archiveKey so the case-sensitive WHERE fullPath clause
      // doesn't fail with P2025.
      let targetId: string | undefined
      let correctedArchiveKey: string | undefined

      if (item.sidecarKey) {
        const byKey = await prisma.archiveFolder.findUnique({
          where: { archiveKey: item.sidecarKey },
          select: { id: true, fullPath: true },
        })
        if (byKey && byKey.fullPath.toLowerCase() === item.fullPath.toLowerCase()) {
          targetId = byKey.id
          correctedArchiveKey = item.sidecarKey
        } else if (byKey) {
          counts.keyConflicts.push({
            sidecarKey: item.sidecarKey,
            conflictingPath: byKey.fullPath,
            currentPath: item.fullPath,
          })
        } else {
          correctedArchiveKey = item.sidecarKey
        }
      }

      // Update parent mtime cache + parsed fields (backfills if regex improved) + nameFormatOk
      await prisma.archiveFolder.update({
        where: targetId ? { id: targetId } : { fullPath: item.fullPath },
        data: {
          ...(targetId ? { fullPath: item.fullPath } : {}),  // fix case when updating by id
          isVideo: item.isVideo,  // heal photo↔video moves even on an unchanged (mtime-skip) leaf
          folderName: item.folderName,  // keep DB in sync with actual folder name on disk
          yearDirModifiedAt,
          chanFolderModifiedAt,
          scannedAt: now,
          missingOnDisk: false,
          parsedDate,
          parsedShortName: item.parsedShortName,
          parsedTitle: item.parsedTitle,
          nameFormatOk: item.nameFormatOk,
          chanFolderName: item.chanFolderName,
          ...(correctedArchiveKey !== undefined ? { archiveKey: correctedArchiveKey } : {}),
        },
      })
      counts.unchanged++
    }
    } catch (err) {
      counts.errors++
      console.error(`[archive/upsertArchiveFolders] failed for item ${item.action} ${item.fullPath}:`, err)
    }
  }

  counts.folderPeople = await writeFolderPeopleSuggestions(items)
  counts.stubs = await reconcileStubsFromScan(items)
  counts.tags = await reconcileFolderTagsFromScan(items)

  return counts
}

/**
 * Turn hand-written `_people.txt` entries into suggestions (ADR-0029).
 *
 * They arrive as `FOLDER_ATTRIBUTION` at tier `EXACT`, which puts them above
 * catalogue and registry in the workbench and asks for no group vote — one keystroke
 * confirms them. Not written straight through as attributions on purpose: a mistyped
 * ICG-ID usually points at a *real other person*, and this codebase has shipped
 * polluted ICG-IDs once already.
 *
 * **Additive only.** A person no longer named in the file keeps whatever standing
 * they had: `ArchiveFolderAttribution` records no provenance, so an absent line
 * cannot be told from "was never in the file" — and an unattended scan reading a
 * truncated file would otherwise wipe confirmations made in the workbench.
 */
async function writeFolderPeopleSuggestions(
  items: FullIngestItem[],
): Promise<{ written: number; badLines: string[] }> {
  const badLines: string[] = []
  let written = 0

  for (const item of items) {
    // Both fields pass through the PowerShell JSON collapse — see coerceFolderPeople.
    for (const line of coerceStrings(item.folderPeopleErrors)) {
      badLines.push(`${item.fullPath}: ${line}`)
    }
    const people = coerceFolderPeople(item.folderPeople)
    if (people.length === 0) continue

    const folder = await prisma.archiveFolder.findUnique({
      where: { fullPath: item.fullPath },
      select: { id: true },
    })
    if (!folder) continue

    const res = await prisma.archiveFolderSuggestion.createMany({
      data: people.map((p) => ({
        archiveFolderId: folder.id,
        icgId: p.icgId,
        name: p.name,
        source: 'FOLDER_ATTRIBUTION' as const,
        tier: 'EXACT' as const,
        score: 1,
        demotions: [],
        evidence: { source: '_people.txt' } as never,
      })),
      skipDuplicates: true,
    })
    written += res.count
  }

  return { written, badLines }
}

/**
 * Strip a configured archive root from a full filesystem path to get the
 * relative path stored in the DB. Tries all configured roots; returns the
 * first match. Returns null if no root matches.
 */
async function _computeRelativePath(fullPath: string, isVideo: boolean): Promise<string | null> {
  const rootKey = isVideo ? ARCHIVE_VIDEOSET_ROOT_KEY : ARCHIVE_PHOTOSET_ROOT_KEY
  const rawRoots = await getSetting(rootKey)
  const roots = parseRoots(rawRoots)
  for (const root of roots) {
    const normRoot = root.replace(/[/\\]$/, '')
    if (fullPath.toLowerCase().startsWith(normRoot.toLowerCase())) {
      return fullPath.slice(normRoot.length).replace(/^[/\\]/, '')
    }
  }
  return null
}

/**
 * After upserting ArchiveFolder records, run the matching pass:
 * 1. Compute relativePath for each folder (strip known roots)
 * 2. Try parsedDate + parsedShortName → create SUGGESTED ArchiveLink
 * 3. Try trigram similarity → create SUGGESTED ArchiveLink (MEDIUM confidence)
 *
 * Only processes folders that have no CONFIRMED ArchiveLink yet.
 */
/**
 * Store the matcher's suggestion for a folder — never over a confirmed link.
 *
 * The pass loads its folders once and then works through tens of thousands of
 * them for up to two hours; a link you confirm meanwhile is somebody's decision
 * the pass has not seen. It used to `upsert` blindly and turned 139 confirmed
 * links on xpulse back into suggestions (2026-12-06) — the promoted sets lost
 * their folder and the upload agent passed them by. The write is now conditional
 * in the database: only a SUGGESTED row is updated, and a new row is created only
 * when the folder has none (a confirmed row makes the insert collide). Returns
 * whether the suggestion was stored.
 */
export async function writeArchiveSuggestion(
  folderId: string,
  target: { setId: string } | { stagingSetId: string },
  confidence: string,
  tenant: string,
): Promise<boolean> {
  const data = {
    setId: 'setId' in target ? target.setId : null,
    stagingSetId: 'stagingSetId' in target ? target.stagingSetId : null,
    status: ArchiveLinkStatus.SUGGESTED,
    confidence,
  }
  const { count } = await prisma.archiveLink.updateMany({
    where: { archiveFolderId: folderId, status: ArchiveLinkStatus.SUGGESTED },
    data,
  })
  if (count > 0) return true
  try {
    await prisma.archiveLink.create({ data: { archiveFolderId: folderId, tenant, ...data } })
    return true
  } catch (err) {
    // The folder has a link after all — confirmed since the pass loaded it
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return false
    throw err
  }
}

export async function runMatchingPass(
  tenant: string,
  onProgress?: (p: { processed: number; total: number; suggested: number }) => Promise<void> | void,
): Promise<{ linked: number; suggested: number; cleared: number }> {
  // Load folders that have no CONFIRMED ArchiveLink yet
  const folders = await prisma.archiveFolder.findMany({
    where: {
      tenant,
      OR: [
        { archiveLink: null },
        { archiveLink: { status: ArchiveLinkStatus.SUGGESTED } },
      ],
    },
    select: {
      id: true,
      fullPath: true,
      isVideo: true,
      folderName: true,
      parsedDate: true,
      parsedShortName: true,
      parsedTitle: true,
      relativePath: true,
      // Only confirmed claims — a marker is your word too, but the tiebreaker is
      // reserved for what you have stood behind.
      attributions: { select: { icgId: true } },
    },
  })

  const [rawPhotoRoots, rawVideoRoots] = await Promise.all([
    getSetting(ARCHIVE_PHOTOSET_ROOT_KEY),
    getSetting(ARCHIVE_VIDEOSET_ROOT_KEY),
  ])
  const photoRoots = parseRoots(rawPhotoRoots)
  const videoRoots = parseRoots(rawVideoRoots)

  const linked = 0; let suggested = 0; let cleared = 0

  // Every ~100 folders, which is a few seconds — often enough for a progress bar
  // to move, rare enough that the heartbeat write is noise next to the pass.
  const PROGRESS_EVERY = 100 // heartbeat cadence
  let processed = 0
  await onProgress?.({ processed: 0, total: folders.length, suggested: 0 })

  for (const folder of folders) {
    processed++
    if (processed % PROGRESS_EVERY === 0) {
      await onProgress?.({ processed, total: folders.length, suggested })
    }
    let relativePath = folder.relativePath
    if (!relativePath) {
      const roots = folder.isVideo ? videoRoots : photoRoots
      for (const root of roots) {
        const normRoot = root.replace(/[/\\]$/, '')
        if (folder.fullPath.toLowerCase().startsWith(normRoot.toLowerCase())) {
          relativePath = folder.fullPath.slice(normRoot.length).replace(/^[/\\]/, '')
          await prisma.archiveFolder.update({ where: { id: folder.id }, data: { relativePath } })
          break
        }
      }
    }

    // Person-aware match: search the channel+year window (folder date ± same year),
    // score every candidate by participant-name match and title trigram similarity,
    // and only suggest when the gate clears (see scoreArchiveMatch). The folder
    // person comes from the canonical folder name and disambiguates same-day
    // collisions; absent it we fall back to a title floor.
    if (!folder.parsedDate || !folder.parsedShortName) continue

    const dateStart = new Date(folder.parsedDate)
    dateStart.setHours(0, 0, 0, 0)
    const dateEnd = new Date(dateStart)
    dateEnd.setDate(dateEnd.getDate() + 1)
    const year = folder.parsedDate.getFullYear()
    const ptNorm = folder.parsedTitle ? normalizeForSearch(folder.parsedTitle) : ''
    const folderPersonNorm = parseFolderParticipant(folder.folderName)

    // ── Staging sets first ──
    type StagingCandRow = {
      id: string
      sim: number
      is_exact_day: boolean
      is_sibling: boolean
      participant_names_norm: string | null
      participant_icg_ids: string[]
      release_date: Date | null
      held_by: string | null
      held_confidence: string | null
    }
    const stagingCands = await prisma.$queryRaw<StagingCandRow[]>`
      SELECT ss.id,
             similarity(${ptNorm}, ss."titleNorm") AS sim,
             (ss."releaseDate" >= ${dateStart} AND ss."releaseDate" < ${dateEnd}) AS is_exact_day,
             (LOWER(c."shortName") <> LOWER(${folder.parsedShortName})) AS is_sibling,
             ss."participantNamesNorm" AS participant_names_norm,
             ss."participantIcgIds" AS participant_icg_ids,
             ss."releaseDate" AS release_date,
             (SELECT al."archiveFolderId" FROM "ArchiveLink" al
               WHERE al."stagingSetId" = ss.id
                 AND al.status = 'SUGGESTED'
                 AND al."archiveFolderId" <> ${folder.id}
               LIMIT 1) AS held_by,
             (SELECT al.confidence FROM "ArchiveLink" al
               WHERE al."stagingSetId" = ss.id
                 AND al.status = 'SUGGESTED'
                 AND al."archiveFolderId" <> ${folder.id}
               LIMIT 1) AS held_confidence
      FROM staging_set ss
      JOIN "Channel" c ON c.id = ss."channelId"
      WHERE LOWER(c."shortName") IN (${sameLabelChannelCodes(Prisma.sql`${folder.parsedShortName}`)})
        AND EXTRACT(YEAR FROM ss."releaseDate") = ${year}
        AND ss."isVideo" = ${folder.isVideo}
        AND ss.status NOT IN ('PROMOTED', 'SKIPPED')
        -- A confirmed link is somebody's decision and is never contested; a
        -- merely suggested one is a guess this folder may be able to beat.
        AND NOT EXISTS (
          SELECT 1 FROM "ArchiveLink" al
          WHERE al."stagingSetId" = ss.id
            AND al.status = 'CONFIRMED'
            AND al."archiveFolderId" <> ${folder.id}
        )
        AND (
          (ss."releaseDate" >= ${dateStart} AND ss."releaseDate" < ${dateEnd})
          -- A sibling channel under the same Label has to share the day: across a
          -- whole Label a similar title within the year is mostly noise.
          OR (LOWER(c."shortName") = LOWER(${folder.parsedShortName})
              AND similarity(${ptNorm}, ss."titleNorm") >= ${MEDIUM_TITLE_THRESHOLD})
        )
      ORDER BY is_exact_day DESC, sim DESC
      LIMIT 50
    `

    if (stagingCands.length > 0) {
      const aliasByIcg = await _aliasNormsByIcgId(stagingCands.flatMap((c) => c.participant_icg_ids ?? []))
      const claimed = new Set(folder.attributions.map((a) => a.icgId))
      const scored: ScoredArchiveCandidate[] = stagingCands.map((c) => {
        const names = [
          ..._splitNamesNorm(c.participant_names_norm),
          ...(c.participant_icg_ids ?? []).flatMap((icg) => aliasByIcg.get(icg) ?? []),
        ]
        return {
          id: c.id,
          titleSim: Number(c.sim) || 0,
          nameMatch: folderPersonMatches(folderPersonNorm, names),
          isExactDay: c.is_exact_day === true,
          isSibling: c.is_sibling === true,
          personConfirmed: (c.participant_icg_ids ?? []).some((icg) => claimed.has(icg)),
        }
      })
      const best = await firstClaimable(rankArchiveCandidates(scored), stagingCands)

      if (best) {
        // Confirmed since the pass loaded it: your decision stands, nothing to do
        if (!(await writeArchiveSuggestion(folder.id, { stagingSetId: best.id }, best.confidence, tenant))) continue
        // The displaced folder loses its suggestion here. It keeps whatever else
        // it could match on the next pass; it is not re-queued now, because the
        // pass streams folders once and re-entrancy would buy little: the link it
        // lost was, by the rule above, the worse of the two.
        await prisma.archiveLink.deleteMany({
          where: { stagingSetId: best.id, status: ArchiveLinkStatus.SUGGESTED, archiveFolderId: { not: folder.id } },
        })
        suggested++
        continue
      }
    }

    // ── Promoted sets ──
    const setTypeStr = folder.isVideo ? 'video' : 'photo'
    type SetCandRow = {
      id: string
      sim: number
      is_exact_day: boolean
      is_sibling: boolean
      participant_icg_ids: string[]
      release_date: Date | null
      held_by: string | null
      held_confidence: string | null
    }
    // A set held by another folder's suggestion is contested, as staged sets are
    // (firstClaimable) — it used to be skipped, so the first folder to arrive kept it.
    const setCands = await prisma.$queryRaw<SetCandRow[]>`
      SELECT s.id,
             similarity(${ptNorm}, s."titleNorm") AS sim,
             (s."releaseDate" >= ${dateStart} AND s."releaseDate" < ${dateEnd}) AS is_exact_day,
             (LOWER(c."shortName") <> LOWER(${folder.parsedShortName})) AS is_sibling,
             ARRAY(SELECT p."icgId" FROM "SetParticipant" sp JOIN "Person" p ON p.id = sp."personId"
                   WHERE sp."setId" = s.id) AS participant_icg_ids,
             s."releaseDate" AS release_date,
             (SELECT al."archiveFolderId" FROM "ArchiveLink" al
               WHERE al."setId" = s.id AND al.status = 'SUGGESTED' AND al."archiveFolderId" <> ${folder.id}
               LIMIT 1) AS held_by,
             (SELECT al.confidence FROM "ArchiveLink" al
               WHERE al."setId" = s.id AND al.status = 'SUGGESTED' AND al."archiveFolderId" <> ${folder.id}
               LIMIT 1) AS held_confidence
      FROM "Set" s
      JOIN "Channel" c ON c.id = s."channelId"
      WHERE LOWER(c."shortName") IN (${sameLabelChannelCodes(Prisma.sql`${folder.parsedShortName}`)})
        AND EXTRACT(YEAR FROM s."releaseDate") = ${year}
        AND s.type = ${setTypeStr}::"SetType"
        AND NOT EXISTS (
          SELECT 1 FROM "ArchiveLink" al
          WHERE al."setId" = s.id
            AND al.status = 'CONFIRMED'
            AND al."archiveFolderId" <> ${folder.id}
        )
        AND (
          (s."releaseDate" >= ${dateStart} AND s."releaseDate" < ${dateEnd})
          OR (LOWER(c."shortName") = LOWER(${folder.parsedShortName})
              AND similarity(${ptNorm}, s."titleNorm") >= ${MEDIUM_TITLE_THRESHOLD})
        )
      ORDER BY is_exact_day DESC, sim DESC
      LIMIT 50
    `

    if (setCands.length > 0) {
      const namesBySet = await _aliasNormsBySetId(setCands.map((c) => c.id))
      const claimed = new Set(folder.attributions.map((a) => a.icgId))
      const scored: ScoredArchiveCandidate[] = setCands.map((c) => ({
        id: c.id,
        titleSim: Number(c.sim) || 0,
        nameMatch: folderPersonMatches(folderPersonNorm, namesBySet.get(c.id) ?? []),
        isExactDay: c.is_exact_day === true,
        isSibling: c.is_sibling === true,
        personConfirmed: (c.participant_icg_ids ?? []).some((icg) => claimed.has(icg)),
      }))
      const best = await firstClaimable(rankArchiveCandidates(scored), setCands)
      if (best) {
        if (!(await writeArchiveSuggestion(folder.id, { setId: best.id }, best.confidence, tenant))) continue
        await prisma.archiveLink.deleteMany({
          where: { setId: best.id, status: ArchiveLinkStatus.SUGGESTED, archiveFolderId: { not: folder.id } },
        })
        suggested++
        continue
      }
    }

    // Nothing qualifies any more: a suggestion stored by an earlier pass (or an
    // earlier rule) is a guess the current rules no longer make — drop it, or a
    // stricter rule would never clear what the looser one left (2026-10-25).
    // A CONFIRMED link is not touched (the pass only loads unconfirmed folders).
    const dropped = await prisma.archiveLink.deleteMany({
      where: { archiveFolderId: folder.id, status: ArchiveLinkStatus.SUGGESTED },
    })
    cleared += dropped.count
  }

  await onProgress?.({ processed, total: folders.length, suggested })

  // linked is always 0 now — we no longer do exact path matching
  return { linked, suggested, cleared }
}

function _normPath(p: string): string {
  return p.replace(/[/\\]+/g, '/').replace(/\/$/, '').toLowerCase()
}

// ─── Per-Item Re-Match ────────────────────────────────────────────────────────

/**
 * Run the archive matching pass for a single StagingSet or Set.
 * Inverse of runMatchingPass: given an item, find matching ArchiveFolders.
 *
 * Step 1 (HIGH): exact parsedDate + a folder code under the same owning Label,
 * ordered by title similarity.
 * Step 2 (MEDIUM): same year + the item's own code + trigram similarity ≥ 0.4.
 * A sibling channel's folder must share the day.
 *
 * Clears any existing SUGGESTED link before matching. No-ops if item already has a
 * CONFIRMED link.
 */
export async function runMatchingPassForItem(
  id: string,
  type: 'staging' | 'set',
  tenant: string,
): Promise<{ matched: boolean; confidence?: 'HIGH' | 'MEDIUM' }> {
  let releaseDate: Date | null = null
  let isVideo = false
  let shortName: string | null = null
  let titleNorm: string | null = null
  let alreadyConfirmed = false
  let entityNameNorms: string[] = []
  /** Who this item credits, by ICG-ID — for the confirmed-person tiebreaker. */
  let entityIcgIds: string[] = []

  if (type === 'staging') {
    const ss = await prisma.stagingSet.findUnique({
      where: { id },
      select: {
        releaseDate: true,
        isVideo: true,
        titleNorm: true,
        participantNamesNorm: true,
        participantIcgIds: true,
        channel: { select: { shortName: true } },
        archiveLinks: { where: { status: 'CONFIRMED' }, select: { id: true }, take: 1 },
      },
    })
    if (!ss) return { matched: false }
    alreadyConfirmed = ss.archiveLinks.length > 0
    releaseDate = ss.releaseDate
    isVideo = ss.isVideo
    shortName = ss.channel?.shortName ?? null
    titleNorm = ss.titleNorm ?? null
    const aliasByIcg = await _aliasNormsByIcgId(ss.participantIcgIds ?? [])
    entityNameNorms = [
      ..._splitNamesNorm(ss.participantNamesNorm),
      ...(ss.participantIcgIds ?? []).flatMap((icg) => aliasByIcg.get(icg) ?? []),
    ]
    entityIcgIds = ss.participantIcgIds ?? []
  } else {
    const set = await prisma.set.findUnique({
      where: { id },
      select: {
        releaseDate: true,
        type: true,
        titleNorm: true,
        channel: { select: { shortName: true } },
        archiveLinks: { where: { status: 'CONFIRMED' }, select: { id: true }, take: 1 },
      },
    })
    if (!set) return { matched: false }
    alreadyConfirmed = set.archiveLinks.length > 0
    releaseDate = set.releaseDate
    isVideo = set.type === 'video'
    shortName = set.channel?.shortName ?? null
    titleNorm = set.titleNorm ?? null
    entityNameNorms = (await _aliasNormsBySetId([id])).get(id) ?? []
    entityIcgIds = (
      await prisma.setParticipant.findMany({
        where: { setId: id },
        select: { person: { select: { icgId: true } } },
      })
    ).map((p) => p.person.icgId)
  }

  if (alreadyConfirmed || !releaseDate || !shortName) return { matched: false }

  // Clear existing SUGGESTED link for this item
  if (type === 'staging') {
    await prisma.archiveLink.deleteMany({ where: { stagingSetId: id, status: 'SUGGESTED' } })
  } else {
    await prisma.archiveLink.deleteMany({ where: { setId: id, status: 'SUGGESTED' } })
  }

  const dateStart = new Date(releaseDate)
  dateStart.setHours(0, 0, 0, 0)
  const dateEnd = new Date(dateStart)
  dateEnd.setDate(dateEnd.getDate() + 1)
  const year = releaseDate.getFullYear()
  const titleCmp = titleNorm ?? ''

  // Score candidate folders in the channel+year window by participant-name match
  // (folder name carries the person) and title trigram similarity; gate via
  // scoreArchiveMatch so a same-date collision with a different person/title is
  // no longer auto-suggested as HIGH.
  type FolderCandRow = { id: string; folder_name: string; sim: number; is_exact_day: boolean; is_sibling: boolean }
  const rows = await prisma.$queryRaw<FolderCandRow[]>`
    SELECT af.id,
           af."folderName" AS folder_name,
           similarity(${titleCmp}, COALESCE(af."parsedTitle", '')) AS sim,
           (af."parsedDate" >= ${dateStart} AND af."parsedDate" < ${dateEnd}) AS is_exact_day,
           (LOWER(af."parsedShortName") <> LOWER(${shortName})) AS is_sibling
    FROM archive_folder af
    WHERE af.tenant = ${tenant}
      AND LOWER(af."parsedShortName") IN (${sameLabelChannelCodes(Prisma.sql`${shortName}`)})
      AND EXTRACT(YEAR FROM af."parsedDate") = ${year}
      AND af."isVideo" = ${isVideo}
      AND af."missingOnDisk" = false
      AND NOT EXISTS (
        SELECT 1 FROM "ArchiveLink" al
        WHERE al."archiveFolderId" = af.id AND al.status = 'CONFIRMED'
      )
      AND (
        (af."parsedDate" >= ${dateStart} AND af."parsedDate" < ${dateEnd})
        -- Sibling-coded folders (same Label, other channel) need the exact day.
        OR (LOWER(af."parsedShortName") = LOWER(${shortName})
            AND similarity(${titleCmp}, COALESCE(af."parsedTitle", '')) >= ${MEDIUM_TITLE_THRESHOLD})
      )
    ORDER BY is_exact_day DESC, sim DESC
    LIMIT 50
  `

  // Which of the candidate folders carry a confirmed claim for somebody this
  // item credits. One query for at most 50 folders.
  const confirmedFolderIds = new Set<string>()
  if (entityIcgIds.length > 0 && rows.length > 0) {
    const claims = await prisma.archiveFolderAttribution.findMany({
      where: { archiveFolderId: { in: rows.map((r) => r.id) }, icgId: { in: entityIcgIds } },
      select: { archiveFolderId: true },
    })
    for (const c of claims) confirmedFolderIds.add(c.archiveFolderId)
  }

  const scored: ScoredArchiveCandidate[] = rows.map((r) => ({
    id: r.id,
    titleSim: Number(r.sim) || 0,
    nameMatch: folderPersonMatches(parseFolderParticipant(r.folder_name), entityNameNorms),
    isExactDay: r.is_exact_day === true,
    isSibling: r.is_sibling === true,
    personConfirmed: confirmedFolderIds.has(r.id),
  }))
  const best = pickBestArchiveCandidate(scored)
  if (!best) return { matched: false }

  // The folder may have been confirmed elsewhere since the query: then no match
  const stored = await writeArchiveSuggestion(
    best.id,
    type === 'staging' ? { stagingSetId: id } : { setId: id },
    best.confidence,
    tenant,
  )
  if (!stored) return { matched: false }
  return { matched: true, confidence: best.confidence }
}

// ─── Archive Folder Search ────────────────────────────────────────────────────

export type SearchFolderResult = {
  id: string
  folderName: string
  fullPath: string
  fileCount: number | null
  parsedDate: Date | null
  parsedShortName: string | null
}

/**
 * Search ArchiveFolder records by query string (folderName / fullPath / parsedTitle).
 * Returns up to 20 results that are not CONFIRMED to any item, for manual linking.
 */
export async function searchArchiveFolders(
  query: string,
  isVideo: boolean,
  tenant: string,
): Promise<SearchFolderResult[]> {
  if (!query.trim()) return []
  return prisma.archiveFolder.findMany({
    where: {
      tenant,
      isVideo,
      missingOnDisk: false,
      // Exclude folders already CONFIRMED to another item — they aren't available for linking
      OR: [{ archiveLink: null }, { archiveLink: { status: 'SUGGESTED' } }],
      AND: [
        {
          OR: [
            { folderName: { contains: query, mode: 'insensitive' } },
            // Windows path: LIKE eats backslashes unless they are escaped.
            { fullPath: { contains: escapeLike(query), mode: 'insensitive' } },
            { parsedTitle: { contains: query, mode: 'insensitive' } },
          ],
        },
      ],
    },
    select: {
      id: true,
      folderName: true,
      fullPath: true,
      fileCount: true,
      parsedDate: true,
      parsedShortName: true,
    },
    orderBy: { parsedDate: 'desc' },
    take: 20,
  })
}

// ─── Batch Suggestion Queries ─────────────────────────────────────────────────

export type SuggestedFolderInfo = {
  folderId: string
  folderName: string
  fileCount: number | null
  parsedDate: Date | null
  fullPath: string
  confidence: 'HIGH' | 'MEDIUM'
  /**
   * WHY this matched — computed against the target, never inferred from the
   * confidence.
   *
   * The badge used to read `confidence === 'HIGH' ? 'date+code' : 'title match'`,
   * which is a claim the confidence cannot support: a HIGH can be earned by an
   * exact title alone. That mislabelled a real case as "date+code" when the dates
   * were 2018-02-13 and 2018-02-10 — the operator confirms on trust, and the
   * archive keeps a wrong date nobody noticed.
   */
  dateMatches: boolean
  titleMatches: boolean
  /** Folder date minus target date, in days. Null when either date is missing. */
  dayDelta: number | null
  /**
   * Your own statement about the folder, matched against this set's cast by
   * ICG-ID — the strongest evidence available at the moment of confirming, and
   * of a different kind from the confidence.
   *
   * `confidence` measures structure: does the day agree, does the title. This
   * says *you have established who is in that folder*, and the set credits them.
   * A folder name that merely resembles a name is not this — identity is the
   * ICG-ID, never a string (the one rule this project does not bend).
   *
   * Kept out of the score on purpose. Measured on 2,841 live suggestions: 68
   * carry a confirmed claim and 30 a marker, and **not one of them would change
   * tier** — where you have recorded a person, day and name already agree. A
   * rule that moves nothing today but can misfire tomorrow is a bad trade; this
   * earns its place by being *shown*, not by re-ranking.
   */
  personEvidence: { kind: 'claim' | 'marker'; names: string[] } | null
}


const MS_PER_DAY = 86_400_000

/** Day difference between two dates, ignoring time of day. Null if either is missing. */
function dayDeltaBetween(a: Date | null, b: Date | null): number | null {
  if (!a || !b) return null
  const da = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const db = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((da - db) / MS_PER_DAY)
}

/** Compare a folder against the entity it was suggested for, and say what agrees. */
function describeAgreement(
  folder: { parsedDate: Date | null; parsedTitle: string | null },
  target: { releaseDate: Date | null; titleNorm: string | null; title: string },
): { dateMatches: boolean; titleMatches: boolean; dayDelta: number | null } {
  const delta = dayDeltaBetween(folder.parsedDate, target.releaseDate)
  const targetNorm = target.titleNorm ?? normalizeForSearch(target.title)
  return {
    dateMatches: delta === 0,
    titleMatches: !!folder.parsedTitle && normalizeForSearch(folder.parsedTitle) === targetNorm,
    dayDelta: delta,
  }
}

/**
 * For a batch of staging set IDs, find any SUGGESTED ArchiveLink.
 * Returns a Map<stagingSetId, SuggestedFolderInfo>.
 */
/**
 * Does this folder carry your own statement about somebody the set credits?
 *
 * A confirmed claim outranks a marker: both are yours, but one you have already
 * stood behind. Only the people the set actually credits count — a claim naming
 * somebody else says nothing in favour of *this* match (and is reported as a
 * disagreement elsewhere).
 */
function describePersonEvidence(
  folder: {
    attributions: { icgId: string; name: string }[]
    suggestions: { icgId: string; name: string }[]
  },
  castIcgIds: string[],
): { kind: 'claim' | 'marker'; names: string[] } | null {
  const cast = new Set(castIcgIds.filter(Boolean))
  const claims = folder.attributions.filter((a) => cast.has(a.icgId))
  if (claims.length > 0) return { kind: 'claim', names: claims.map((c) => c.name) }
  const marks = folder.suggestions.filter((s) => cast.has(s.icgId))
  if (marks.length > 0) return { kind: 'marker', names: marks.map((m) => m.name) }
  return null
}

export async function getSuggestedFoldersForStagingSets(
  ids: string[],
): Promise<Map<string, SuggestedFolderInfo>> {
  if (ids.length === 0) return new Map()

  // Promotion moves the archive link from the StagingSet to the Set. Looking only
  // at stagingSetId therefore finds nothing for a promoted row — which then reads
  // as "not in archive" while a HIGH-confidence proposal sits on the Set, with no
  // way to act on it. Measured: "Set 383932 AMATEURS" had exactly that.
  const promoted = await prisma.stagingSet.findMany({
    where: { id: { in: ids }, promotedSetId: { not: null } },
    select: { id: true, promotedSetId: true },
  })
  const stagingIdBySetId = new Map(promoted.map((p) => [p.promotedSetId!, p.id]))

  const links = await prisma.archiveLink.findMany({
    where: {
      status: 'SUGGESTED',
      OR: [{ stagingSetId: { in: ids } }, { setId: { in: [...stagingIdBySetId.keys()] } }],
    },
    select: {
      stagingSetId: true, setId: true, confidence: true,
      archiveFolder: {
        select: {
          id: true, folderName: true, fileCount: true, parsedDate: true, parsedTitle: true, fullPath: true,
          attributions: { select: { icgId: true, name: true } },
          suggestions: { where: { source: 'FOLDER_ATTRIBUTION' }, select: { icgId: true, name: true } },
        },
      },
      stagingSet: { select: { releaseDate: true, titleNorm: true, title: true, participantIcgIds: true } },
      set: {
        select: {
          releaseDate: true, titleNorm: true, title: true,
          participants: { select: { person: { select: { icgId: true } } } },
        },
      },
    },
  })
  return new Map(
    links.flatMap((l) => {
      // Key on the staging set either way: the caller asked about staging rows.
      const key = l.stagingSetId ?? (l.setId ? stagingIdBySetId.get(l.setId) : undefined)
      if (!key) return []
      const target = l.stagingSet ?? l.set
      return [[
      key,
      {
        folderId: l.archiveFolder.id,
        folderName: l.archiveFolder.folderName,
        fileCount: l.archiveFolder.fileCount,
        parsedDate: l.archiveFolder.parsedDate,
        fullPath: l.archiveFolder.fullPath,
        confidence: (l.confidence as 'HIGH' | 'MEDIUM') ?? 'HIGH',
        ...(target
          ? describeAgreement(l.archiveFolder, target)
          : { dateMatches: false, titleMatches: false, dayDelta: null }),
        personEvidence: describePersonEvidence(
          l.archiveFolder,
          l.stagingSet?.participantIcgIds ??
            l.set?.participants.map((p) => p.person.icgId) ??
            [],
        ),
      },
    ] as const]
    }),
  )
}

/**
 * For a batch of Set IDs, find any SUGGESTED ArchiveLink.
 * Returns a Map<setId, SuggestedFolderInfo>.
 */
export async function getSuggestedFoldersForSets(
  ids: string[],
): Promise<Map<string, SuggestedFolderInfo>> {
  if (ids.length === 0) return new Map()
  const links = await prisma.archiveLink.findMany({
    where: { setId: { in: ids }, status: 'SUGGESTED' },
    select: {
      setId: true, confidence: true,
      archiveFolder: {
        select: {
          id: true, folderName: true, fileCount: true, parsedDate: true, parsedTitle: true, fullPath: true,
          attributions: { select: { icgId: true, name: true } },
          suggestions: { where: { source: 'FOLDER_ATTRIBUTION' }, select: { icgId: true, name: true } },
        },
      },
      set: {
        select: {
          releaseDate: true, titleNorm: true, title: true,
          participants: { select: { person: { select: { icgId: true } } } },
        },
      },
    },
  })
  return new Map(
    links.map((l) => [
      l.setId!,
      {
        folderId: l.archiveFolder.id,
        folderName: l.archiveFolder.folderName,
        fileCount: l.archiveFolder.fileCount,
        parsedDate: l.archiveFolder.parsedDate,
        fullPath: l.archiveFolder.fullPath,
        confidence: (l.confidence as 'HIGH' | 'MEDIUM') ?? 'HIGH',
        ...(l.set
          ? describeAgreement(l.archiveFolder, l.set)
          : { dateMatches: false, titleMatches: false, dayDelta: null }),
        personEvidence: describePersonEvidence(
          l.archiveFolder,
          l.set?.participants.map((p) => p.person.icgId) ?? [],
        ),
      },
    ]),
  )
}

/** Why a staging set can get no suggestion: its folder is spoken for. */
export type BlockingFolderInfo = {
  /** The taken folder that fits the set (her name or its title); null when none of that day's does. */
  folderName: string | null
  /** The title it is CONFIRMED to, so the operator can go and look at it. */
  linkedToTitle: string | null
  linkedToKind: 'staging' | 'set' | null
  linkedToId: string | null
  /** How many folders that day and channel there are — all of them confirmed to something else. */
  dayFolders: number
}

/** What the archive holds on a staging set's day, for a set with no link of its own. */
export type DayFolderInfo =
  | ({ kind: 'taken' } & BlockingFolderInfo)
  /** At least one folder of that day is not confirmed to anything: it may be this one. */
  | { kind: 'free'; folderNames: string[] }

/**
 * For a batch of staging set IDs without a link of their own, the folders of their
 * day and channel (same Label's codes).
 *
 * "Taken" only when EVERY folder of that day is confirmed to something else — a
 * channel that released three sets on one day has three folders, and the one
 * linked to a sibling says nothing about this set. The folder named is the taken
 * one that fits the set (a cast name in the folder name, or the exact title), so
 * the operator looks where the mistake most likely is; when none fits, only the
 * count is given. When a folder of that day is still free, that is said instead.
 */
export async function getConflictingLinks(ids: string[]): Promise<Map<string, DayFolderInfo>> {
  if (ids.length === 0) return new Map()
  const idList = Prisma.join(ids.map((id) => Prisma.sql`${id}`))
  type Row = {
    id: string
    title: string
    title_norm: string | null
    participants: Prisma.JsonValue
    folder_name: string
    parsed_title: string | null
    confirmed: boolean
    staging_title: string | null
    staging_id: string | null
    set_title: string | null
    set_id: string | null
  }
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT ss.id::text        AS id,
           ss.title           AS title,
           ss."titleNorm"     AS title_norm,
           ss.participants    AS participants,
           af."folderName"    AS folder_name,
           af."parsedTitle"   AS parsed_title,
           (al2.status = 'CONFIRMED') IS TRUE AS confirmed,
           ss2.title          AS staging_title,
           ss2.id::text       AS staging_id,
           st.title           AS set_title,
           st.id::text        AS set_id
    FROM   staging_set ss
    JOIN   "Channel" c ON c.id = ss."channelId"
    JOIN   "archive_folder" af
           ON  af."parsedDate" >= DATE_TRUNC('day', ss."releaseDate")
           AND af."parsedDate" <  DATE_TRUNC('day', ss."releaseDate") + INTERVAL '1 day'
           AND LOWER(af."parsedShortName") IN (${sameLabelChannelCodes(Prisma.sql`c."shortName"`)})
           AND af."missingOnDisk" = false
    LEFT JOIN "ArchiveLink" al2 ON al2."archiveFolderId" = af.id
    LEFT JOIN staging_set ss2 ON ss2.id = al2."stagingSetId" AND al2.status = 'CONFIRMED'
    LEFT JOIN "Set" st ON st.id = al2."setId" AND al2.status = 'CONFIRMED'
    WHERE  ss.id::text IN (${idList})
      AND  ss."releaseDate" IS NOT NULL
      AND  c."shortName" IS NOT NULL
      -- must have no existing link on this staging set
      AND  NOT EXISTS (
             SELECT 1 FROM "ArchiveLink" al
             WHERE  al."stagingSetId" = ss.id
               AND  al.status IN ('CONFIRMED', 'SUGGESTED')
           )
    ORDER BY ss.id, af."folderName"
  `
  const bySet = new Map<string, Row[]>()
  for (const r of rows) bySet.set(r.id, [...(bySet.get(r.id) ?? []), r])

  const out = new Map<string, DayFolderInfo>()
  for (const [id, day] of bySet) {
    const free = day.filter((r) => !r.confirmed)
    if (free.length > 0) {
      out.set(id, { kind: 'free', folderNames: free.map((r) => r.folder_name) })
      continue
    }
    const first = day[0]
    const titleNorm = first.title_norm ?? normalizeForSearch(first.title)
    const cast = Array.isArray(first.participants)
      ? first.participants
          .map((p) => (p && typeof p === 'object' && !Array.isArray(p) && typeof p.name === 'string' ? normalizeForSearch(p.name) : ''))
          .filter(Boolean)
      : []
    const fits = day.find((r) => {
      const person = parseFolderParticipant(r.folder_name)
      if (person && cast.some((n) => person.includes(n) || n.includes(person))) return true
      return !!r.parsed_title && normalizeForSearch(r.parsed_title) === titleNorm
    })
    out.set(id, {
      kind: 'taken',
      folderName: fits?.folder_name ?? null,
      linkedToTitle: fits ? (fits.staging_title ?? fits.set_title) : null,
      linkedToKind: fits ? (fits.staging_id ? 'staging' : fits.set_id ? 'set' : null) : null,
      linkedToId: fits ? (fits.staging_id ?? fits.set_id) : null,
      dayFolders: day.length,
    })
  }
  return out
}

// ─── Archive Workspace Queries ────────────────────────────────────────────────

/**
 * Returns tab counts + paginated items for the /archive workspace page.
 */
/**
 * Fill in `people` for a page of folder rows.
 *
 * A post-step over the finished list rather than three more `include`s: the entry
 * is assembled at three call sites (one per tab), and the cast cannot be reached
 * by a join anyway — it lives behind the link, in one of two shapes, which
 * `loadCasts` already reconciles.
 *
 * Two queries for up to 200 rows. Nothing is merged: claims and cast stay apart,
 * because a claim the cast does not name is a contradiction to decide, not a
 * duplicate to fold away (ADR-0028).
 */
type FolderEntryBase = Omit<ArchiveFolderEntry, 'people' | 'tags'>

async function attachFolderPeople(items: FolderEntryBase[]): Promise<ArchiveFolderEntry[]> {
  if (items.length === 0) return []
  const ids = items.map((i) => i.id)

  const [attributions, markerRows, links, tagViews] = await Promise.all([
    prisma.archiveFolderAttribution.findMany({
      where: { archiveFolderId: { in: ids } },
      // personId rides along so the create-set dialogue can mark the person
      // *known* instead of searching for their name again and finding nothing.
      select: { archiveFolderId: true, icgId: true, name: true, personId: true },
      orderBy: { confirmedAt: 'asc' },
    }),
    prisma.archiveFolderSuggestion.findMany({
      where: { archiveFolderId: { in: ids }, source: 'FOLDER_ATTRIBUTION' },
      select: { archiveFolderId: true, icgId: true, name: true },
    }),
    prisma.archiveLink.findMany({
      where: { archiveFolderId: { in: ids }, status: 'CONFIRMED' },
      select: { archiveFolderId: true, stagingSetId: true, setId: true },
    }),
    getFolderTagViews(ids),
  ])

  const casts = await loadCasts(
    links.map((l) => l.stagingSetId).filter((id): id is string => !!id),
    links.map((l) => l.setId).filter((id): id is string => !!id),
  )

  const claimsBy = new Map<string, FolderPerson[]>()
  for (const a of attributions) {
    const list = claimsBy.get(a.archiveFolderId) ?? []
    list.push({ icgId: a.icgId, name: a.name, personId: a.personId })
    claimsBy.set(a.archiveFolderId, list)
  }

  const castBy = new Map<string, FolderPerson[]>()
  for (const l of links) {
    const targetId = l.stagingSetId ?? l.setId
    const entry = targetId ? casts.get(targetId) : undefined
    if (!entry) continue
    castBy.set(
      l.archiveFolderId,
      entry.cast
        .filter((p) => p.icgId)
        .map((p) => ({ icgId: p.icgId!, name: p.name })),
    )
  }

  // A marker already confirmed is a claim, and showing it twice would make the
  // row say "still asking" about something already settled.
  const markersBy = new Map<string, FolderPerson[]>()
  for (const m of markerRows) {
    const claimed = new Set((claimsBy.get(m.archiveFolderId) ?? []).map((c) => c.icgId))
    if (claimed.has(m.icgId)) continue
    const list = markersBy.get(m.archiveFolderId) ?? []
    if (list.some((p) => p.icgId === m.icgId)) continue
    list.push({ icgId: m.icgId, name: m.name })
    markersBy.set(m.archiveFolderId, list)
  }

  return items.map((item) => ({
    ...item,
    people: {
      claims: claimsBy.get(item.id) ?? [],
      cast: castBy.get(item.id) ?? [],
      markers: markersBy.get(item.id) ?? [],
    },
    tags: tagViews.get(item.id) ?? { owner: { type: 'ARCHIVE_FOLDER', id: item.id }, tags: [], unknown: [], conflicts: [] },
  }))
}

/**
 * The folders a tag query admits, as a where-clause fragment; null when the query
 * filters nothing (empty, or only names no tag answers to — those are reported
 * by the filter bar, not silently turned into "everything" or "nothing").
 */
async function archiveTagScope(tags: string | undefined): Promise<Prisma.ArchiveFolderWhereInput | null> {
  const filter = await resolveTagFilterParam(tags, 'ARCHIVE_FOLDER')
  if (!filter || isEmptyResolved(filter.resolved)) return null
  return { id: { in: await findTagMatchIds('ARCHIVE_FOLDER', filter.resolved) } }
}

export async function getArchiveWorkspace(filters: WorkspaceFilters): Promise<WorkspacePage> {
  const pageSize = filters.pageSize ?? 200
  const offset = filters.offset ?? 0
  const tagScope = filters.tab === 'all' || filters.tab === 'orphan' || filters.tab === 'linked'
    ? await archiveTagScope(filters.tags)
    : null

  // Always compute all tab counts together
  const [allCount, orphanCount, linkedCount, phantomCount, untrackedCount, ghostCount] = await Promise.all([
    prisma.archiveFolder.count({ where: { missingOnDisk: false } }),
    prisma.archiveFolder.count({
      where: {
        missingOnDisk: false,
        OR: [
          { archiveLink: null },
          { archiveLink: { status: ArchiveLinkStatus.SUGGESTED } },
        ],
      },
    }),
    prisma.archiveFolder.count({
      where: { archiveLink: { status: ArchiveLinkStatus.CONFIRMED }, missingOnDisk: false },
    }),
    prisma.archiveLink.count({ where: { status: 'CONFIRMED', archiveStatus: 'MISSING' } }),
    Promise.all([
      prisma.set.count({ where: { archiveLinks: { none: { status: ArchiveLinkStatus.CONFIRMED } } } }),
      prisma.stagingSet.count({ where: { archiveLinks: { none: { status: ArchiveLinkStatus.CONFIRMED } }, status: { not: 'PROMOTED' } } }),
    ]).then(([a, b]) => a + b),
    prisma.archiveFolder.count({ where: { missingOnDisk: true } }),
  ])

  const counts: WorkspaceCounts = {
    all: allCount,
    orphan: orphanCount,
    linked: linkedCount,
    phantom: phantomCount,
    untracked: untrackedCount,
    ghost: ghostCount,
  }

  // Build orderBy for archive folder tabs based on groupBy + sort preferences
  function buildOrderBy(groupBy: GroupBy | undefined, sort: ArchiveSort | undefined, sortDir: SortDir | undefined) {
    const dir = sortDir ?? 'desc'
    const channelFirst = [
      { chanFolderName: 'asc' as const },
      { parsedDate: 'desc' as const },
      { folderName: 'asc' as const },
    ]
    if (groupBy === 'channel' || groupBy === 'channelYear') return channelFirst
    if (groupBy === 'year') return [
      { parsedDate: dir },
      { parsedShortName: 'asc' as const },
      { folderName: 'asc' as const },
    ]
    // groupBy = none: user-selected sort
    if (sort === 'name') return [{ folderName: dir }, { parsedDate: 'desc' as const }]
    if (sort === 'fileCount') return [{ fileCount: dir }, { parsedDate: 'desc' as const }]
    return [{ parsedDate: dir }, { folderName: 'asc' as const }]
  }

  const folderSelect = {
    id: true,
    fullPath: true,
    relativePath: true,
    isVideo: true,
    fileCount: true,
    videoPresent: true,
    folderName: true,
    parsedDate: true,
    parsedShortName: true,
    parsedTitle: true,
    archiveLink: { select: { status: true, setId: true, stagingSetId: true, confidence: true } },
    scannedAt: true,
    lastRenamedAt: true,
    lastRenamedFrom: true,
    nameFormatOk: true,
    chanFolderName: true,
    coverKey: true,
    coverError: true,
    stubSince: true,
    stubReason: true,
    stubNote: true,
  } satisfies Prisma.ArchiveFolderSelect

  // Helper to map archiveLink fields to ArchiveFolderEntry link fields
  function mapLinkFields(r: { archiveLink: { status: string; setId: string | null; stagingSetId: string | null; confidence: string | null } | null }) {
    const linkedSetId = r.archiveLink?.status === 'CONFIRMED' ? (r.archiveLink.setId ?? null) : null
    const linkedStagingId = r.archiveLink?.status === 'CONFIRMED' ? (r.archiveLink.stagingSetId ?? null) : null
    const suggestedSetId = r.archiveLink?.status === 'SUGGESTED' ? (r.archiveLink.setId ?? null) : null
    const suggestedStagingId = r.archiveLink?.status === 'SUGGESTED' ? (r.archiveLink.stagingSetId ?? null) : null
    const suggestedConfidence = r.archiveLink?.status === 'SUGGESTED' ? (r.archiveLink.confidence ?? null) : null
    return { linkedSetId, linkedStagingId, suggestedSetId, suggestedStagingId, suggestedConfidence }
  }

  if (filters.tab === 'all') {
    const where: Prisma.ArchiveFolderWhereInput = {
      missingOnDisk: false,
      ...(tagScope ?? {}),
      ...(filters.isVideo !== undefined ? { isVideo: filters.isVideo } : {}),
      ...(filters.shortName ? { parsedShortName: { equals: filters.shortName, mode: 'insensitive' as const } } : {}),
      ...(filters.year ? {
        parsedDate: {
          gte: new Date(`${filters.year}-01-01`),
          lt: new Date(`${filters.year + 1}-01-01`),
        },
      } : {}),
      ...(filters.hasSuggestion ? {
        archiveLink: { status: ArchiveLinkStatus.SUGGESTED },
      } : {}),
      ...(filters.search ? {
        OR: [
          { folderName: { contains: filters.search, mode: 'insensitive' as const } },
          { parsedTitle: { contains: filters.search, mode: 'insensitive' as const } },
        ],
      } : {}),
      ...(filters.chanFolderName !== undefined
        ? filters.chanFolderName === '(unknown)'
          ? { chanFolderName: null }
          : { chanFolderName: filters.chanFolderName }
        : {}),
    }

    const paginate = filters.chanFolderName === undefined
    const [total, rows] = await Promise.all([
      prisma.archiveFolder.count({ where }),
      prisma.archiveFolder.findMany({
        where,
        orderBy: buildOrderBy(filters.groupBy, filters.sort, filters.sortDir),
        ...(paginate ? { take: pageSize, skip: offset } : {}),
        select: folderSelect,
      }),
    ])

    // Enrich suggestion fields for rows with suggestions
    const suggestedSetIds = rows.map((r) => r.archiveLink?.status === 'SUGGESTED' ? r.archiveLink.setId : null).filter(Boolean) as string[]
    const suggestedStagingIds = rows.map((r) => r.archiveLink?.status === 'SUGGESTED' ? r.archiveLink.stagingSetId : null).filter(Boolean) as string[]

    type SuggestedSetAll = {
      id: string; title: string; releaseDate: Date | null
      channel: { name: string } | null
      participants: { person: { icgId: string; aliases: { name: string }[] } }[]
    }
    type SuggestedStagingAll = {
      id: string; title: string; releaseDate: Date | null; channelName: string; artist: string | null
      participantIcgIds: string[]
    }

    const [suggestedSets, suggestedStagings] = await Promise.all([
      suggestedSetIds.length > 0
        ? prisma.set.findMany({
            where: { id: { in: suggestedSetIds } },
            select: {
              id: true, title: true, releaseDate: true,
              channel: { select: { name: true } },
              participants: {
                take: 4,
                select: { person: { select: { icgId: true, aliases: { where: { isCommon: true }, select: { name: true }, take: 1 } } } },
              },
            },
          }) as Promise<SuggestedSetAll[]>
        : Promise.resolve([] as SuggestedSetAll[]),
      suggestedStagingIds.length > 0
        ? prisma.stagingSet.findMany({
            where: { id: { in: suggestedStagingIds } },
            select: { id: true, title: true, releaseDate: true, channelName: true, artist: true, participantIcgIds: true },
          }) as Promise<SuggestedStagingAll[]>
        : Promise.resolve([] as SuggestedStagingAll[]),
    ])

    const setMapAll = new Map<string, SuggestedSetAll>(suggestedSets.map((s) => [s.id, s]))
    const stagingMapAll = new Map<string, SuggestedStagingAll>(suggestedStagings.map((s) => [s.id, s]))

    const items: FolderEntryBase[] = rows.map((r) => {
      const { linkedSetId, linkedStagingId, suggestedSetId, suggestedStagingId, suggestedConfidence } = mapLinkFields(r)
      const ss = suggestedSetId ? setMapAll.get(suggestedSetId) : undefined
      const sg = suggestedStagingId ? stagingMapAll.get(suggestedStagingId) : undefined
      return {
        id: r.id,
        fullPath: r.fullPath,
        relativePath: r.relativePath,
        isVideo: r.isVideo,
        fileCount: r.fileCount,
        videoPresent: r.videoPresent,
        folderName: r.folderName,
        parsedDate: r.parsedDate,
        parsedShortName: r.parsedShortName,
        parsedTitle: r.parsedTitle,
        parsedParticipant: parseFolderParticipantRaw(r.folderName),
        linkedSetId,
        linkedStagingId,
        suggestedSetId,
        suggestedStagingId,
        scannedAt: r.scannedAt,
        lastRenamedAt: r.lastRenamedAt,
        lastRenamedFrom: r.lastRenamedFrom,
        nameFormatOk: r.nameFormatOk,
        chanFolderName: r.chanFolderName,
        suggestedConfidence,
        suggestedSetTitle: ss?.title ?? null,
        suggestedStagingTitle: sg?.title ?? null,
        suggestedSetDate: ss?.releaseDate ?? null,
        suggestedStagingDate: sg?.releaseDate ?? null,
        suggestedSetChannel: ss?.channel?.name ?? null,
        suggestedStagingChannel: sg?.channelName ?? null,
        suggestedSetParticipants: ss
          ? ss.participants.map((p) => p.person.aliases[0]?.name).filter(Boolean) as string[]
          : [],
        suggestedStagingParticipants: sg?.artist ? [sg.artist] : [],
        suggestedCastIcgIds: ss
          ? ss.participants.map((p) => p.person.icgId).filter(Boolean)
          : (sg?.participantIcgIds ?? []),
        coverUrl: r.coverKey ? buildUrl(r.coverKey) : null,
        coverError: r.coverError,
        stub: toArchiveStub(r),
      }
    })

    return { items: await attachFolderPeople(items), total, counts, hasMore: paginate && rows.length === pageSize }
  }

  if (filters.tab === 'orphan') {
    const andClauses: Prisma.ArchiveFolderWhereInput[] = [
      {
        OR: [
          { archiveLink: null },
          { archiveLink: { status: ArchiveLinkStatus.SUGGESTED } },
        ],
      },
    ]
    if (filters.hasSuggestion) andClauses.push({ archiveLink: { status: ArchiveLinkStatus.SUGGESTED } })
    if (tagScope) andClauses.push(tagScope)
    if (filters.search) {
      andClauses.push({
        OR: [
          { folderName: { contains: filters.search, mode: 'insensitive' } },
          { parsedTitle: { contains: filters.search, mode: 'insensitive' } },
        ],
      })
    }
    const where: Prisma.ArchiveFolderWhereInput = {
      missingOnDisk: false,
      AND: andClauses,
      ...(filters.isVideo !== undefined ? { isVideo: filters.isVideo } : {}),
      ...(filters.shortName ? { parsedShortName: { equals: filters.shortName, mode: 'insensitive' as const } } : {}),
      ...(filters.year ? {
        parsedDate: {
          gte: new Date(`${filters.year}-01-01`),
          lt: new Date(`${filters.year + 1}-01-01`),
        },
      } : {}),
      ...(filters.chanFolderName !== undefined
        ? filters.chanFolderName === '(unknown)'
          ? { chanFolderName: null }
          : { chanFolderName: filters.chanFolderName }
        : {}),
    }

    const paginate = filters.chanFolderName === undefined
    const [total, rows] = await Promise.all([
      prisma.archiveFolder.count({ where }),
      prisma.archiveFolder.findMany({
        where,
        orderBy: buildOrderBy(filters.groupBy, filters.sort, filters.sortDir),
        ...(paginate ? { take: pageSize, skip: offset } : {}),
        select: folderSelect,
      }),
    ])

    // Fetch suggestion detail fields for display
    const suggestedSetIds = rows.map((r) => r.archiveLink?.status === 'SUGGESTED' ? r.archiveLink.setId : null).filter(Boolean) as string[]
    const suggestedStagingIds = rows.map((r) => r.archiveLink?.status === 'SUGGESTED' ? r.archiveLink.stagingSetId : null).filter(Boolean) as string[]

    type SuggestedSet = {
      id: string
      title: string
      releaseDate: Date | null
      channel: { name: string } | null
      participants: { person: { icgId: string; aliases: { name: string }[] } }[]
    }
    type SuggestedStaging = {
      id: string
      title: string
      releaseDate: Date | null
      channelName: string
      artist: string | null
      participantIcgIds: string[]
    }

    const [suggestedSets, suggestedStagings] = await Promise.all([
      suggestedSetIds.length > 0
        ? prisma.set.findMany({
            where: { id: { in: suggestedSetIds } },
            select: {
              id: true,
              title: true,
              releaseDate: true,
              channel: { select: { name: true } },
              participants: {
                take: 4,
                select: {
                  person: {
                    select: {
                      icgId: true,
                      aliases: {
                        where: { isCommon: true },
                        select: { name: true },
                        take: 1,
                      },
                    },
                  },
                },
              },
            },
          }) as Promise<SuggestedSet[]>
        : Promise.resolve([] as SuggestedSet[]),
      suggestedStagingIds.length > 0
        ? prisma.stagingSet.findMany({
            where: { id: { in: suggestedStagingIds } },
            select: {
              id: true,
              title: true,
              releaseDate: true,
              channelName: true,
              artist: true,
              participantIcgIds: true,
            },
          }) as Promise<SuggestedStaging[]>
        : Promise.resolve([] as SuggestedStaging[]),
    ])

    const setMap = new Map<string, SuggestedSet>(suggestedSets.map((s) => [s.id, s]))
    const stagingMap = new Map<string, SuggestedStaging>(suggestedStagings.map((s) => [s.id, s]))

    const items: FolderEntryBase[] = rows.map((r) => {
      const { linkedSetId, linkedStagingId, suggestedSetId, suggestedStagingId, suggestedConfidence } = mapLinkFields(r)
      const ss = suggestedSetId ? setMap.get(suggestedSetId) : undefined
      const sg = suggestedStagingId ? stagingMap.get(suggestedStagingId) : undefined
      return {
        id: r.id,
        fullPath: r.fullPath,
        relativePath: r.relativePath,
        isVideo: r.isVideo,
        fileCount: r.fileCount,
        videoPresent: r.videoPresent,
        folderName: r.folderName,
        parsedDate: r.parsedDate,
        parsedShortName: r.parsedShortName,
        parsedTitle: r.parsedTitle,
        parsedParticipant: parseFolderParticipantRaw(r.folderName),
        linkedSetId,
        linkedStagingId,
        suggestedSetId,
        suggestedStagingId,
        scannedAt: r.scannedAt,
        lastRenamedAt: r.lastRenamedAt,
        lastRenamedFrom: r.lastRenamedFrom,
        nameFormatOk: r.nameFormatOk,
        chanFolderName: r.chanFolderName,
        suggestedConfidence,
        suggestedSetTitle: ss?.title ?? null,
        suggestedStagingTitle: sg?.title ?? null,
        suggestedSetDate: ss?.releaseDate ?? null,
        suggestedStagingDate: sg?.releaseDate ?? null,
        suggestedSetChannel: ss?.channel?.name ?? null,
        suggestedStagingChannel: sg?.channelName ?? null,
        suggestedSetParticipants: ss
          ? ss.participants.map((p) => p.person.aliases[0]?.name).filter(Boolean) as string[]
          : [],
        suggestedStagingParticipants: sg?.artist ? [sg.artist] : [],
        suggestedCastIcgIds: ss
          ? ss.participants.map((p) => p.person.icgId).filter(Boolean)
          : (sg?.participantIcgIds ?? []),
        coverUrl: r.coverKey ? buildUrl(r.coverKey) : null,
        coverError: r.coverError,
        stub: toArchiveStub(r),
      }
    })

    return { items: await attachFolderPeople(items), total, counts, hasMore: paginate && rows.length === pageSize }
  }

  if (filters.tab === 'linked') {
    const where: Prisma.ArchiveFolderWhereInput = {
      archiveLink: { status: ArchiveLinkStatus.CONFIRMED },
      missingOnDisk: false,
      ...(tagScope ?? {}),
      ...(filters.isVideo !== undefined ? { isVideo: filters.isVideo } : {}),
      ...(filters.shortName ? { parsedShortName: { equals: filters.shortName, mode: 'insensitive' as const } } : {}),
      ...(filters.year ? {
        parsedDate: {
          gte: new Date(`${filters.year}-01-01`),
          lt: new Date(`${filters.year + 1}-01-01`),
        },
      } : {}),
      ...(filters.search ? {
        OR: [
          { folderName: { contains: filters.search, mode: 'insensitive' as const } },
          { parsedTitle: { contains: filters.search, mode: 'insensitive' as const } },
        ],
      } : {}),
      ...(filters.chanFolderName !== undefined
        ? filters.chanFolderName === '(unknown)'
          ? { chanFolderName: null }
          : { chanFolderName: filters.chanFolderName }
        : {}),
    }

    const paginate = filters.chanFolderName === undefined
    const [total, rows] = await Promise.all([
      prisma.archiveFolder.count({ where }),
      prisma.archiveFolder.findMany({
        where,
        orderBy: buildOrderBy(filters.groupBy, filters.sort, filters.sortDir),
        ...(paginate ? { take: pageSize, skip: offset } : {}),
        select: folderSelect,
      }),
    ])

    const items: FolderEntryBase[] = rows.map((r) => {
      const { linkedSetId, linkedStagingId } = mapLinkFields(r)
      return {
        id: r.id,
        fullPath: r.fullPath,
        relativePath: r.relativePath,
        isVideo: r.isVideo,
        fileCount: r.fileCount,
        videoPresent: r.videoPresent,
        folderName: r.folderName,
        parsedDate: r.parsedDate,
        parsedShortName: r.parsedShortName,
        parsedTitle: r.parsedTitle,
        parsedParticipant: parseFolderParticipantRaw(r.folderName),
        linkedSetId,
        linkedStagingId,
        suggestedSetId: null,
        suggestedStagingId: null,
        scannedAt: r.scannedAt,
        lastRenamedAt: r.lastRenamedAt,
        lastRenamedFrom: r.lastRenamedFrom,
        nameFormatOk: r.nameFormatOk,
        chanFolderName: r.chanFolderName,
        suggestedConfidence: null,
        suggestedSetTitle: null,
        suggestedStagingTitle: null,
        suggestedSetDate: null,
        suggestedStagingDate: null,
        suggestedSetChannel: null,
        suggestedStagingChannel: null,
        suggestedSetParticipants: [],
        coverUrl: r.coverKey ? buildUrl(r.coverKey) : null,
        coverError: r.coverError,
        stub: toArchiveStub(r),
        suggestedStagingParticipants: [],
        suggestedCastIcgIds: [],
      }
    })

    return { items: await attachFolderPeople(items), total, counts, hasMore: paginate && rows.length === pageSize }
  }

  if (filters.tab === 'phantom') {
    const videoWhere = filters.isVideo !== undefined
      ? (filters.isVideo ? ({ archiveFolder: { isVideo: true } }) : ({ archiveFolder: { isVideo: false } }))
      : {}

    const linkWhere = {
      status: 'CONFIRMED' as const,
      archiveStatus: 'MISSING' as const,
      ...videoWhere,
    }

    const [total, links] = await Promise.all([
      prisma.archiveLink.count({ where: linkWhere }),
      prisma.archiveLink.findMany({
        where: linkWhere,
        select: {
          id: true, archivePath: true, archiveStatus: true, archiveLastChecked: true,
          setId: true, stagingSetId: true,
          set: { select: { id: true, title: true, releaseDate: true, type: true, channel: { select: { name: true } } } },
          stagingSet: { select: { id: true, title: true, releaseDate: true, isVideo: true, channelName: true } },
          archiveFolder: { select: { isVideo: true } },
        },
        orderBy: { archiveLastChecked: 'desc' },
        take: pageSize,
        skip: offset,
      }),
    ])

    const items: PhantomEntry[] = links.map((l) => ({
      id: l.setId ?? l.stagingSetId ?? l.id,
      type: l.setId ? 'set' as const : 'staging' as const,
      title: l.set?.title ?? l.stagingSet?.title ?? '(unknown)',
      archivePath: l.archivePath ?? '',
      archiveStatus: l.archiveStatus,
      archiveLastChecked: l.archiveLastChecked,
      channelName: l.set?.channel?.name ?? l.stagingSet?.channelName ?? null,
      releaseDate: l.set?.releaseDate ?? l.stagingSet?.releaseDate ?? null,
      isVideo: l.setId ? l.set?.type === 'video' : (l.stagingSet?.isVideo ?? l.archiveFolder.isVideo),
    }))

    return { items, total, counts, hasMore: false }
  }

  if (filters.tab === 'ghost') {
    const paginate = pageSize > 0
    const rows = await prisma.archiveFolder.findMany({
      where: { missingOnDisk: true },
      select: {
        id: true, folderName: true, fullPath: true, scannedAt: true,
        isVideo: true, fileCount: true, parsedDate: true,
        chanFolderName: true,
        archiveLink: {
          select: {
            status: true, setId: true, stagingSetId: true,
            set: { select: { title: true } },
            stagingSet: { select: { title: true } },
          },
        },
      },
      orderBy: [
        { scannedAt: 'desc' },
      ],
      ...(paginate ? { take: pageSize, skip: offset } : {}),
    })
    const total = await prisma.archiveFolder.count({ where: { missingOnDisk: true } })
    const items: GhostEntry[] = rows.map((r) => {
      const linkedSetId = r.archiveLink?.status === 'CONFIRMED' ? (r.archiveLink.setId ?? null) : null
      const linkedStagingId = r.archiveLink?.status === 'CONFIRMED' ? (r.archiveLink.stagingSetId ?? null) : null
      return {
        id: r.id, folderName: r.folderName, fullPath: r.fullPath,
        scannedAt: r.scannedAt, isVideo: r.isVideo, fileCount: r.fileCount,
        parsedDate: r.parsedDate,
        linkedSetId,
        linkedSetTitle: linkedSetId ? (r.archiveLink?.set?.title ?? null) : null,
        linkedStagingId,
        linkedStagingTitle: linkedStagingId ? (r.archiveLink?.stagingSet?.title ?? null) : null,
        chanFolderName: r.chanFolderName,
      }
    })
    return { items, total, counts, hasMore: paginate && rows.length === pageSize }
  }

  // tab === 'untracked'
  const videoWhere = filters.isVideo !== undefined
    ? (filters.isVideo ? ({ type: 'video' as const }) : ({ type: { not: 'video' as const } }))
    : {}

  const [sets, stagings, setTotal, stagingTotal] = await Promise.all([
    prisma.set.findMany({
      where: { archiveLinks: { none: { status: ArchiveLinkStatus.CONFIRMED } }, ...videoWhere },
      select: { id: true, title: true, releaseDate: true, type: true, channel: { select: { name: true } } },
      orderBy: { releaseDate: 'desc' },
      take: pageSize,
      skip: offset,
    }),
    prisma.stagingSet.findMany({
      where: { archiveLinks: { none: { status: ArchiveLinkStatus.CONFIRMED } }, status: { not: 'PROMOTED' }, ...(filters.isVideo !== undefined ? { isVideo: filters.isVideo } : {}) },
      select: { id: true, title: true, releaseDate: true, isVideo: true, channelName: true },
      orderBy: { releaseDate: 'desc' },
      take: pageSize,
      skip: offset,
    }),
    prisma.set.count({ where: { archiveLinks: { none: { status: ArchiveLinkStatus.CONFIRMED } }, ...videoWhere } }),
    prisma.stagingSet.count({ where: { archiveLinks: { none: { status: ArchiveLinkStatus.CONFIRMED } }, status: { not: 'PROMOTED' }, ...(filters.isVideo !== undefined ? { isVideo: filters.isVideo } : {}) } }),
  ])

  const items: UntrackedEntry[] = [
    ...sets.map((s) => ({
      id: s.id, type: 'set' as const, title: s.title,
      channelName: s.channel?.name ?? null, releaseDate: s.releaseDate, isVideo: s.type === 'video',
    })),
    ...stagings.map((s) => ({
      id: s.id, type: 'staging' as const, title: s.title,
      channelName: s.channelName, releaseDate: s.releaseDate, isVideo: s.isVideo,
    })),
  ].sort((a, b) => (b.releaseDate?.getTime() ?? 0) - (a.releaseDate?.getTime() ?? 0))

  return { items, total: setTotal + stagingTotal, counts, hasMore: false }
}

// ─── Workspace Actions ────────────────────────────────────────────────────────

/** What a link can say about the folder behind it, the moment the link is made. */
export type FolderArchiveFacts = {
  relativePath: string | null
  fullPath: string
  fileCount: number | null
  videoPresent: boolean | null
  missingOnDisk: boolean
}

/**
 * The archive fields a new link inherits from its folder.
 *
 * `PENDING` means "a path was recorded, nothing has looked at it yet" — true of a
 * path that came from an import file, never of an `ArchiveFolder`: that row exists
 * *because* a scan created it (`scannedAt` is non-nullable) and it carries the file
 * count. Linking to one and then reporting PENDING states less than the app knows,
 * and it reads as "this link is unconfirmed" on the set page, where the only
 * remedy on offer — a confirm button — is absent, because the link *is* confirmed.
 * Seen on "Exploring Myself Color": developed from its folder, 105 files counted,
 * displayed as pending until the next targeted scan happened to run.
 *
 * A folder the last full scan could not find is reported as MISSING, not OK. The
 * link may well be right; the folder is still gone, and that is what the status
 * describes.
 */
export function archiveFieldsFromFolder(folder: FolderArchiveFacts): {
  archivePath: string
  archiveStatus: ArchiveStatus
  archiveFileCount: number | null
  archiveVideoPresent: boolean | null
} {
  return {
    // Fall back to fullPath when no configured root matched: verbose but truthful,
    // and the matcher pass tightens it on the next scan.
    archivePath: folder.relativePath ?? folder.fullPath,
    archiveStatus: folder.missingOnDisk ? 'MISSING' : 'OK',
    archiveFileCount: folder.fileCount ?? null,
    archiveVideoPresent: folder.videoPresent ?? null,
  }
}

/**
 * Confirm a suggested (or manually chosen) link between an ArchiveFolder and a DB set.
 * Creates/updates a CONFIRMED ArchiveLink record and writes archive fields into it.
 */
export async function confirmArchiveFolderLink(
  folderId: string,
  targetId: string,
  type: 'set' | 'staging',
  /** Marks each step's end, for the caller's timing log */
  step: (name: string) => void = () => {},
): Promise<void> {
  const folder = await prisma.archiveFolder.findUnique({
    where: { id: folderId },
    select: { relativePath: true, fullPath: true, isVideo: true, fileCount: true, videoPresent: true, missingOnDisk: true, tenant: true },
  })
  if (!folder) throw new Error('Archive folder not found')
  step('folder')

  let confirmedSetId: string | null = null
  let confirmedStagingId: string | null = null

  if (type === 'staging') {
    // Guard: if staging set is PROMOTED, redirect to promoted Set
    const ss = await prisma.stagingSet.findUnique({
      where: { id: targetId },
      select: { status: true, promotedSetId: true },
    })
    if (!ss) throw new Error('Staging set not found')
    if (ss.status === 'PROMOTED' && ss.promotedSetId) {
      confirmedSetId = ss.promotedSetId
    } else {
      confirmedStagingId = targetId
    }
  } else {
    confirmedSetId = targetId
  }
  step('target')

  // Backfill relativePath if the scanner didn't compute it (scan pass leaves
  // relativePath null; only the matcher pass strips known roots — see the
  // analogous block in matchArchiveFolders). Without this, the ArchiveLink
  // is created with archivePath=null / archiveStatus=UNKNOWN, breaking the
  // side-panel "linked" indicator and the career-tab archive pill.
  let relativePath = folder.relativePath
  if (!relativePath) {
    const rootKey = folder.isVideo ? ARCHIVE_VIDEOSET_ROOT_KEY : ARCHIVE_PHOTOSET_ROOT_KEY
    const roots = parseRoots(await getSetting(rootKey))
    for (const root of roots) {
      const normRoot = root.replace(/[/\\]$/, '')
      if (folder.fullPath.toLowerCase().startsWith(normRoot.toLowerCase())) {
        relativePath = folder.fullPath.slice(normRoot.length).replace(/^[/\\]/, '')
        await prisma.archiveFolder.update({
          where: { id: folderId },
          data: { relativePath },
        })
        break
      }
    }
  }

  const archiveFields = archiveFieldsFromFolder({ ...folder, relativePath })

  await prisma.archiveLink.upsert({
    where: { archiveFolderId: folderId },
    create: {
      archiveFolderId: folderId,
      setId: confirmedSetId,
      stagingSetId: confirmedStagingId,
      status: 'CONFIRMED',
      confirmedAt: new Date(),
      tenant: folder.tenant,
      ...archiveFields,
    },
    update: {
      setId: confirmedSetId,
      stagingSetId: confirmedStagingId,
      status: 'CONFIRMED',
      confirmedAt: new Date(),
      confidence: null,
      ...archiveFields,
    },
  })
  step('upsert')
  await dropRivalSuggestions(folderId, { setId: confirmedSetId, stagingSetId: confirmedStagingId })
}

/**
 * A confirmed link settles the target: other folders' suggestions for the same
 * set go. Left standing, they travelled with the promotion and the set page hid
 * the confirmed path behind a "possible match" (2026-12-06).
 */
export async function dropRivalSuggestions(
  folderId: string,
  target: { setId: string | null; stagingSetId: string | null },
  db: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<void> {
  const or = [
    ...(target.setId ? [{ setId: target.setId }] : []),
    ...(target.stagingSetId ? [{ stagingSetId: target.stagingSetId }] : []),
  ]
  if (or.length === 0) return
  await db.archiveLink.deleteMany({
    where: { status: ArchiveLinkStatus.SUGGESTED, archiveFolderId: { not: folderId }, OR: or },
  })
}

// ─── Suggestion lookup for Set detail page ──────────────────────────────────

export type ArchiveSuggestionForSet = {
  folderId: string
  folderName: string
  fullPath: string
  relativePath: string | null
  fileCount: number | null
  parsedDate: Date | null
  confidence: string | null
}

/**
 * Returns all pending archive folder suggestions for a given Set, ranked HIGH first.
 * Used by the Set detail page to show an inline confirm/reject list.
 *
 * Also surfaces "stale staging suggestions": folders whose SUGGESTED ArchiveLink still
 * points at the staging set that was promoted to this Set.
 */
export async function getArchiveSuggestionsForSet(
  setId: string,
): Promise<ArchiveSuggestionForSet[]> {
  // A set with a confirmed folder has no open question: a leftover suggestion
  // used to hide the confirmed path on the set page (2026-12-06)
  const confirmed = await prisma.archiveLink.count({ where: { setId, status: ArchiveLinkStatus.CONFIRMED } })
  if (confirmed > 0) return []

  // Direct: folders with SUGGESTED link to this set
  const direct = await prisma.archiveLink.findMany({
    where: { setId, status: 'SUGGESTED' },
    select: {
      archiveFolder: { select: { id: true, folderName: true, fullPath: true, relativePath: true, fileCount: true, parsedDate: true } },
      confidence: true,
    },
    orderBy: { confidence: 'asc' }, // HIGH before MEDIUM alphabetically
    take: 5,
  })

  // Staging-origin fallback: folders with SUGGESTED link to the staging set that promoted to this Set
  const stagingOrigin = await prisma.stagingSet.findFirst({
    where: { promotedSetId: setId, status: 'PROMOTED' },
    select: { id: true },
  })
  const viaStagingOrigin = stagingOrigin
    ? await prisma.archiveLink.findMany({
        where: { stagingSetId: stagingOrigin.id, status: 'SUGGESTED' },
        select: {
          archiveFolder: { select: { id: true, folderName: true, fullPath: true, relativePath: true, fileCount: true, parsedDate: true } },
          confidence: true,
        },
        take: 5,
      })
    : []

  const seen = new Set(direct.map((l) => l.archiveFolder.id))
  const merged = [
    ...direct,
    ...viaStagingOrigin.filter((l) => !seen.has(l.archiveFolder.id)),
  ]

  return merged.slice(0, 5).map((l) => ({
    folderId: l.archiveFolder.id,
    folderName: l.archiveFolder.folderName,
    fullPath: l.archiveFolder.fullPath,
    relativePath: l.archiveFolder.relativePath,
    fileCount: l.archiveFolder.fileCount,
    parsedDate: l.archiveFolder.parsedDate,
    confidence: l.confidence,
  }))
}

/**
 * Dismiss a suggestion — folder remains as an orphan.
 */
export async function rejectArchiveSuggestion(folderId: string): Promise<void> {
  await prisma.archiveLink.deleteMany({
    where: { archiveFolderId: folderId, status: 'SUGGESTED' },
  })
}

/** What the operator may correct before a folder becomes a staged set. */
export type StagingSetFromFolderOverrides = {
  title?: string
  channelId?: string
  releaseDate?: string
  releaseDatePrecision?: DatePrecision
  isVideo?: boolean
  externalId?: string
  notes?: string
}

/**
 * Create a minimal StagingSet from an orphan ArchiveFolder.
 * Pre-populates title (folder name), channelName (parsed short name), releaseDate,
 * and creates a CONFIRMED ArchiveLink for the folder.
 *
 * **The only place a folder becomes a staged set.** Both entry points come
 * through here — the one-click develop queue with no overrides, and the archive
 * row's dialogue with whatever the operator corrected — so the cover, the
 * `titleNorm` a later import needs to recognise the row, the CONFIRMED link and
 * its `archiveFieldsFromFolder` cannot drift apart between them. They did: the
 * dialogue used to build its own StagingSet and produced one without a cover, a
 * duplicate guard, or a review state.
 */
export async function createStagingSetFromOrphan(
  folderId: string,
  overrides: StagingSetFromFolderOverrides = {},
): Promise<{ stagingSetId: string }> {
  const folder = await prisma.archiveFolder.findUnique({ where: { id: folderId } })
  if (!folder) throw new Error('Archive folder not found')

  // Try to find the channel by short name to populate channelName properly
  let channelName = folder.parsedShortName ?? 'Unknown'
  let channelId: string | null = null
  if (folder.parsedShortName) {
    const channel = await prisma.channel.findFirst({
      where: { shortName: { equals: folder.parsedShortName, mode: 'insensitive' } },
      select: { id: true, name: true },
    })
    if (channel) {
      channelName = channel.name
      channelId = channel.id
    }
  }

  // A channel chosen in the dialogue wins over the one parsed from the folder:
  // the operator is looking at the set, the parser at a path fragment.
  if (overrides.channelId) {
    const chosen = await prisma.channel.findUnique({
      where: { id: overrides.channelId },
      select: { id: true, name: true },
    })
    if (chosen) {
      channelId = chosen.id
      channelName = chosen.name
    }
  }

  // titleNorm is not decoration: `findProbableStagingDuplicate` returns null on an
  // empty one, so a staging set created here without it can NEVER be recognised
  // by a later import of the same set — silent twins by construction, one holding
  // the archive link and one holding the import payload (ADR-0028).
  const title = overrides.title?.trim() || folder.parsedTitle || folder.folderName
  const releaseDate = overrides.releaseDate ? new Date(overrides.releaseDate) : folder.parsedDate
  // One link per folder. A CONFIRMED one means the folder already belongs to a
  // set — say so instead of failing on the unique index. A SUGGESTED one is only
  // the matcher's guess (the folder still shows under "No Set") and gives way:
  // making a set from the folder is the operator's answer. 2026-10-16: the guess
  // pointed at another staged set, the create hit the unique index, and the
  // staged set made just before was left behind without its folder.
  const existingLink = await prisma.archiveLink.findUnique({
    where: { archiveFolderId: folderId },
    select: { status: true },
  })
  if (existingLink?.status === 'CONFIRMED') throw new Error('This folder is already linked to a set')

  // Staged set and link together — never one without the other
  return prisma.$transaction(async (tx) => {
    const stagingSet = await tx.stagingSet.create({
      data: {
        title,
        titleNorm: normalizeForSearch(title),
        channelName,
        channelId: channelId ?? null,
        releaseDate: releaseDate ?? undefined,
        // A date without a precision is a date the app refuses to use: the age of a
        // participant is computed from the session or release date and returns
        // nothing when the precision is UNKNOWN, so a set developed from a folder
        // showed no ages at all. Both sources here are day-precise — the folder
        // name carries a full YYYY-MM-DD, and the dialogue's date field is a day.
        releaseDatePrecision: overrides.releaseDatePrecision ?? (releaseDate ? 'DAY' : 'UNKNOWN'),
        isVideo: overrides.isVideo ?? folder.isVideo,
        ...(overrides.externalId ? { externalId: overrides.externalId } : {}),
        ...(overrides.notes ? { notes: overrides.notes } : {}),
        // A set born here has no publisher image, and the picture that belongs to it
        // is already in MinIO under this folder. Writing it now rather than only
        // rendering it means the rest of the pipeline needs no special case: the
        // list shows it, and promotion carries it into the Set through the transfer
        // that already exists.
        coverImageUrl: folder.coverKey ? buildUrl(folder.coverKey) : null,
      },
      select: { id: true },
    })

    // Create CONFIRMED ArchiveLink. The set is being made *from* this folder, so the
    // link inherits what the scan already established about it — see
    // `archiveFieldsFromFolder`.
    const link = {
      setId: null,
      stagingSetId: stagingSet.id,
      status: 'CONFIRMED' as const,
      confirmedAt: new Date(),
      ...archiveFieldsFromFolder(folder),
    }
    await tx.archiveLink.upsert({
      where: { archiveFolderId: folderId },
      create: { archiveFolderId: folderId, tenant: folder.tenant, ...link },
      update: { ...link, confidence: null },
    })

    return { stagingSetId: stagingSet.id }
  })
}

// ─── Folder Name Re-parse ─────────────────────────────────────────────────────

/**
 * Parse a folder name using the same multi-pattern logic as the scan script.
 * Returns parsedDate ("YYYY-MM-DD"), parsedShortName, parsedTitle, nameFormatOk.
 */
function parseFolderName(name: string): {
  parsedDate: Date | null
  parsedShortName: string | null
  parsedTitle: string | null
  nameFormatOk: boolean
} {
  // Pattern 1 — canonical: space + [-–—] + space (exact format)
  let m = name.match(/^(\d{4}-\d{2}-\d{2})-([A-Za-z0-9]+)\s+(.+?)\s+[-–—]\s+(.+)$/)
  if (m) return { parsedDate: new Date(m[1]), parsedShortName: m[2], parsedTitle: m[4], nameFormatOk: true }

  // Pattern 2 — "Name -Title" (space before separator, no space after)
  m = name.match(/^(\d{4}-\d{2}-\d{2})-([A-Za-z0-9]+)\s+(.+?)\s+[-–—](\S.*)$/)
  if (m) return { parsedDate: new Date(m[1]), parsedShortName: m[2], parsedTitle: m[4].trimStart(), nameFormatOk: false }

  // Pattern 3 — "Name- Title" (no space before separator, space after)
  m = name.match(/^(\d{4}-\d{2}-\d{2})-([A-Za-z0-9]+)\s+(.+?)[-–—]\s+(.+)$/)
  if (m) return { parsedDate: new Date(m[1]), parsedShortName: m[2], parsedTitle: m[4], nameFormatOk: false }

  // Pattern 4 — no separator at all
  m = name.match(/^(\d{4}-\d{2}-\d{2})-([A-Za-z0-9]+)\s+(.+)$/)
  if (m) return { parsedDate: new Date(m[1]), parsedShortName: m[2], parsedTitle: m[3], nameFormatOk: false }

  // No pattern matched — cannot extract date or short name
  return { parsedDate: null, parsedShortName: null, parsedTitle: null, nameFormatOk: false }
}

/**
 * Re-parse all ArchiveFolders whose nameFormatOk=false or parsedShortName=null,
 * updating parsedDate, parsedShortName, parsedTitle, nameFormatOk directly.
 * This is a one-shot backfill that runs entirely in the DB — no scan required.
 */
function extractChanFolderName(fullPath: string): string | null {
  const clean = fullPath.replace(/[/\\]+$/, '')
  const parts = clean.split(/[/\\]/)
  return parts[parts.length - 3] ?? null
}

export async function reparseFolderNames(tenant: string): Promise<{ updated: number }> {
  const folders = await prisma.archiveFolder.findMany({
    where: {
      tenant,
      OR: [{ parsedShortName: null }, { nameFormatOk: false }, { chanFolderName: null }],
    },
    select: { id: true, folderName: true, fullPath: true },
  })

  let updated = 0
  for (const folder of folders) {
    const parsed = parseFolderName(folder.folderName)
    await prisma.archiveFolder.update({
      where: { id: folder.id },
      data: {
        parsedDate: parsed.parsedDate,
        parsedShortName: parsed.parsedShortName,
        parsedTitle: parsed.parsedTitle,
        nameFormatOk: parsed.nameFormatOk,
        chanFolderName: extractChanFolderName(folder.fullPath),
      },
    })
    updated++
  }

  return { updated }
}

/**
 * On-demand backfill (ADR-0024): re-parse CONFIRMED archive-folder names and,
 * for single-participant sets whose sole resolved credit is still stored under
 * the common name, capture the folder's used-name onto SetCreditRaw.rawName
 * (auto-pinning to an existing alias on the channel when one matches). Multi-
 * participant / ambiguous folders are skipped — their alignment is positional-
 * unsafe and must be done by hand. Once a used-name is captured it surfaces in
 * the derived promotion queue on the person's alias tab.
 */
export async function scanArchiveForAliases(tenant: string): Promise<{ updated: number }> {
  const links = await prisma.archiveLink.findMany({
    where: { status: 'CONFIRMED', setId: { not: null }, archiveFolder: { tenant } },
    select: {
      archiveFolder: { select: { folderName: true } },
      set: {
        select: {
          channelId: true,
          creditsRaw: {
            where: { resolvedPersonId: { not: null } },
            select: {
              id: true,
              nameNorm: true,
              resolvedPersonId: true,
              resolvedAliasId: true,
              resolvedPerson: {
                select: { aliases: { where: { isCommon: true }, select: { name: true, nameNorm: true }, take: 1 } },
              },
            },
          },
        },
      },
    },
  })

  let updated = 0
  for (const link of links) {
    const folderName = link.archiveFolder?.folderName
    const set = link.set
    if (!folderName || !set) continue

    const parsedRaw = parseFolderParticipantRaw(folderName)
    if (!parsedRaw) continue
    const parsedNorm = normalizeForSearch(parsedRaw)
    if (!parsedNorm) continue

    // Positional safety: only single-participant sets are auto-aligned.
    if (set.creditsRaw.length !== 1) continue
    const credit = set.creditsRaw[0]

    const commonAlias = credit.resolvedPerson?.aliases[0]
    const commonNorm = commonAlias?.nameNorm ?? (commonAlias?.name ? normalizeForSearch(commonAlias.name) : null)
    if (parsedNorm === commonNorm) continue // credited under the common name

    // Don't clobber a used-name that was already captured.
    if (credit.nameNorm && credit.nameNorm !== commonNorm) continue

    // Auto-pin to an existing alias on this channel when one matches.
    let resolvedAliasId = credit.resolvedAliasId
    if (!resolvedAliasId && set.channelId && credit.resolvedPersonId) {
      const alias = await prisma.personAlias.findFirst({
        where: {
          personId: credit.resolvedPersonId,
          nameNorm: parsedNorm,
          channelLinks: { some: { channelId: set.channelId } },
        },
        select: { id: true },
      })
      resolvedAliasId = alias?.id ?? null
    }

    await prisma.setCreditRaw.update({
      where: { id: credit.id },
      data: {
        rawName: parsedRaw,
        nameNorm: parsedNorm,
        ...(resolvedAliasId ? { resolvedAliasId } : {}),
      },
    })
    updated++
  }

  return { updated }
}

export async function deleteArchiveFolder(id: string): Promise<void> {
  await prisma.archiveFolder.delete({ where: { id } })
}

/**
 * Marks all ArchiveFolder records that were not visited in the most recent full scan
 * as missing on disk. Called by the scan script after all batches complete.
 * Records visited in this scan already have missingOnDisk=false (set during upsert).
 */
export async function markGhostFolders(
  scanStartedAt: Date,
  tenant: string,
): Promise<{ marked: number }> {
  const result = await prisma.archiveFolder.updateMany({
    where: { tenant, scannedAt: { lt: scanStartedAt } },
    data: { missingOnDisk: true },
  })
  return { marked: result.count }
}

// ─── Archive Tree: Channel Summaries ─────────────────────────────────────────

/**
 * Returns a lightweight list of channel folder names with leaf counts for the
 * given tab and filters. Used by the archive workspace tree view to populate
 * channel-header rows without loading all leaf folders upfront.
 */
export async function getArchiveChannelSummaries(
  tab: 'all' | 'orphan' | 'linked',
  filters: Pick<WorkspaceFilters, 'isVideo' | 'search' | 'hasSuggestion' | 'tags'>,
): Promise<{ summaries: ChannelSummary[]; counts: WorkspaceCounts }> {
  const tagScope = await archiveTagScope(filters.tags)
  let where: Prisma.ArchiveFolderWhereInput
  if (tab === 'orphan') {
    const andClauses: Prisma.ArchiveFolderWhereInput[] = [
      {
        OR: [
          { archiveLink: null },
          { archiveLink: { status: ArchiveLinkStatus.SUGGESTED } },
        ],
      },
    ]
    if (filters.hasSuggestion) andClauses.push({ archiveLink: { status: ArchiveLinkStatus.SUGGESTED } })
    if (tagScope) andClauses.push(tagScope)
    if (filters.search) {
      andClauses.push({
        OR: [
          { folderName: { contains: filters.search, mode: 'insensitive' } },
          { parsedTitle: { contains: filters.search, mode: 'insensitive' } },
        ],
      })
    }
    where = {
      missingOnDisk: false,
      AND: andClauses,
      ...(filters.isVideo !== undefined ? { isVideo: filters.isVideo } : {}),
    }
  } else if (tab === 'linked') {
    where = {
      archiveLink: { status: ArchiveLinkStatus.CONFIRMED },
      missingOnDisk: false,
      ...(tagScope ?? {}),
      ...(filters.isVideo !== undefined ? { isVideo: filters.isVideo } : {}),
      ...(filters.search ? {
        OR: [
          { folderName: { contains: filters.search, mode: 'insensitive' as const } },
          { parsedTitle: { contains: filters.search, mode: 'insensitive' as const } },
        ],
      } : {}),
    }
  } else {
    where = {
      missingOnDisk: false,
      ...(tagScope ?? {}),
      ...(filters.isVideo !== undefined ? { isVideo: filters.isVideo } : {}),
      ...(filters.search ? {
        OR: [
          { folderName: { contains: filters.search, mode: 'insensitive' as const } },
          { parsedTitle: { contains: filters.search, mode: 'insensitive' as const } },
        ],
      } : {}),
    }
  }

  const [grouped, allCount, orphanCount, linkedCount, phantomCount, untrackedCount, ghostCount] = await Promise.all([
    prisma.archiveFolder.groupBy({
      by: ['chanFolderName'],
      where,
      _count: true,
      orderBy: { chanFolderName: 'asc' },
    }),
    prisma.archiveFolder.count({ where: { missingOnDisk: false } }),
    prisma.archiveFolder.count({
      where: {
        missingOnDisk: false,
        OR: [
          { archiveLink: null },
          { archiveLink: { status: ArchiveLinkStatus.SUGGESTED } },
        ],
      },
    }),
    prisma.archiveFolder.count({
      where: { archiveLink: { status: ArchiveLinkStatus.CONFIRMED }, missingOnDisk: false },
    }),
    prisma.archiveLink.count({ where: { status: 'CONFIRMED', archiveStatus: 'MISSING' } }),
    Promise.all([
      prisma.set.count({ where: { archiveLinks: { none: { status: ArchiveLinkStatus.CONFIRMED } } } }),
      prisma.stagingSet.count({ where: { archiveLinks: { none: { status: ArchiveLinkStatus.CONFIRMED } }, status: { not: 'PROMOTED' } } }),
    ]).then(([a, b]) => a + b),
    prisma.archiveFolder.count({ where: { missingOnDisk: true } }),
  ])

  const summaries: ChannelSummary[] = grouped.map((g) => ({
    chanFolderName: g.chanFolderName ?? '(unknown)',
    count: g._count as number,
  }))

  return {
    summaries,
    counts: {
      all: allCount,
      orphan: orphanCount,
      linked: linkedCount,
      phantom: phantomCount,
      untracked: untrackedCount,
      ghost: ghostCount,
    },
  }
}
