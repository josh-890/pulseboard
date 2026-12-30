'use client'

import { useEffect, useRef, useState } from 'react'
import { Search, CalendarDays, X, HardDrive, CheckCheck, User, Undo2 } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { ChannelTier, StagingSetStatus } from '@/generated/prisma/client'
import type { StagingSetStats } from '@/lib/services/import/staging-set-service'
import { CHANNEL_TIER_CONFIG, DEFAULT_STAGING_TIERS } from '@/lib/constants/channel-tier'
import { TagFilterInline } from '@/components/tags/tag-filter-inline'
import { StagingChannelFilter } from './staging-channel-filter'
import { getTagFacetsAction } from '@/lib/actions/tag-actions'
import type { TagFacetGroup } from '@/lib/services/tag-filter-service'

// ─── Types ─────────────────────────────────────────────────────────────────

export type ArchiveFilterValue = 'hasPath' | 'ok' | 'changed' | 'missing' | 'inQueue' | 'needsMedia'

export type StagingSetFilterState = {
  status: StagingSetStatus[]
  noDate: boolean
  hasDateSuggestion: boolean
  /** The archive names somebody this set does not credit (marker or confirmed claim). */
  archiveNamesOthers: boolean
  /** The suggested folder carries your claim or marker for somebody in the cast. */
  hasPersonEvidence: boolean
  showDuplicates: boolean
  matchType: 'exact' | 'probable' | 'none' | undefined
  search: string
  /** Tag query over the set's archive folder tags (ADR-0034) */
  tags: string
  /** Channels to show (2026-12-30: several, picked in the Channel filter; a deep link from a channel page brings one) */
  channelIds: string[]
  /** Display name of a deep-linked channel until the channel list has loaded; never sent to the API. */
  channelLabel: string | undefined
  channelTier: ChannelTier[]
  dateFrom: string | undefined
  dateTo: string | undefined
  priority: number[]
  batchId: string | undefined
  archiveFilter: ArchiveFilterValue | undefined
  readyForPromotion: boolean
  personId: string | undefined
  personLabel: string | undefined
  sort: 'date' | 'title' | 'priority' | 'importDate' | 'undatedFirst'
  sortDir: 'asc' | 'desc'
  groupBy: 'none' | 'channel' | 'person' | 'year' | 'status' | 'channelYear'
}

export const DEFAULT_FILTERS: StagingSetFilterState = {
  status: ['PENDING', 'REVIEWING', 'APPROVED'],
  noDate: false,
  hasDateSuggestion: false,
  archiveNamesOthers: false,
  hasPersonEvidence: false,
  showDuplicates: false,
  matchType: undefined,
  search: '',
  tags: '',
  channelIds: [],
  channelLabel: undefined,
  channelTier: [...DEFAULT_STAGING_TIERS],
  dateFrom: undefined,
  dateTo: undefined,
  priority: [],
  batchId: undefined,
  archiveFilter: undefined,
  readyForPromotion: false,
  personId: undefined,
  personLabel: undefined,
  sort: 'date',
  sortDir: 'asc',
  groupBy: 'none',
}

type StagingSetFilterBarProps = {
  filters: StagingSetFilterState
  onChange: (filters: StagingSetFilterState) => void
  stats: StagingSetStats | null
  /** Set while showing a jump from a person's career — a view that is not saved */
  jumpLabel?: string
  /** Back to the filters you had before the jump */
  onLeaveJump?: () => void
}

// ─── Constants ─────────────────────────────────────────────────────────────

const STATUS_CONFIG: Array<{ value: StagingSetStatus; label: string; dot: string; active: string }> = [
  { value: 'PENDING',   label: 'Pending',   dot: 'bg-blue-500',   active: 'border-blue-500/60 bg-blue-500/15 text-blue-700 dark:text-blue-400' },
  { value: 'REVIEWING', label: 'Reviewing', dot: 'bg-yellow-500', active: 'border-yellow-500/60 bg-yellow-500/15 text-yellow-700 dark:text-yellow-400' },
  { value: 'APPROVED',  label: 'Approved',  dot: 'bg-cyan-500',   active: 'border-cyan-500/60 bg-cyan-500/15 text-cyan-700 dark:text-cyan-400' },
  { value: 'PROMOTED',  label: 'Promoted',  dot: 'bg-green-500',  active: 'border-green-500/60 bg-green-500/15 text-green-700 dark:text-green-400' },
  { value: 'INACTIVE',  label: 'Inactive',  dot: 'bg-gray-400',   active: 'border-gray-400/60 bg-gray-400/15 text-gray-600 dark:text-gray-300' },
  { value: 'SKIPPED',   label: 'Skipped',   dot: 'bg-gray-400',   active: 'border-gray-400/60 bg-gray-400/15 text-gray-600 dark:text-gray-300' },
]

const MATCH_TYPES: Array<{ value: 'exact' | 'probable' | 'none'; label: string }> = [
  { value: 'exact', label: 'Exact match' },
  { value: 'probable', label: 'Probable' },
  { value: 'none', label: 'No match' },
]

const SORT_OPTIONS = [
  { value: 'date', label: 'Date' },
  { value: 'title', label: 'Title' },
  { value: 'priority', label: 'Priority' },
  { value: 'importDate', label: 'Import Date' },
  { value: 'undatedFirst', label: 'Undated First' },
] as const

const ARCHIVE_FILTERS: Array<{ value: ArchiveFilterValue; label: string; dot?: string; active: string }> = [
  { value: 'hasPath',    label: 'Has path',    dot: 'bg-blue-400',   active: 'border-blue-500/50 bg-blue-500/15 text-blue-700 dark:text-blue-400' },
  { value: 'ok',        label: 'Verified',    dot: 'bg-green-500',  active: 'border-green-500/50 bg-green-500/15 text-green-700 dark:text-green-400' },
  { value: 'changed',   label: 'Changed',     dot: 'bg-amber-500',  active: 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-400' },
  { value: 'missing',   label: 'Missing',     dot: 'bg-red-500',    active: 'border-red-500/50 bg-red-500/15 text-red-700 dark:text-red-400' },
  { value: 'inQueue',   label: 'In queue',                          active: 'border-violet-500/50 bg-violet-500/15 text-violet-700 dark:text-violet-400' },
  { value: 'needsMedia', label: 'Needs media',                      active: 'border-orange-500/50 bg-orange-500/15 text-orange-700 dark:text-orange-400' },
]

const GROUP_OPTIONS = [
  { value: 'none', label: 'No grouping' },
  { value: 'channel', label: 'By Channel' },
  { value: 'channelYear', label: 'Channel → Year' },
  { value: 'person', label: 'By Person' },
  { value: 'year', label: 'By Year' },
  { value: 'status', label: 'By Status' },
] as const

// ─── Component ─────────────────────────────────────────────────────────────

type PersonResult = { id: string; displayName: string; icgId: string; matchedAlias?: string | null }

export function StagingSetFilterBar({ filters, onChange, stats, jumpLabel, onLeaveJump }: StagingSetFilterBarProps) {
  // Tag facets of archive folders — a staged set answers through its folder (ADR-0034)
  const [tagFacets, setTagFacets] = useState<TagFacetGroup[]>([])
  useEffect(() => {
    let alive = true
    getTagFacetsAction('ARCHIVE_FOLDER')
      .then((f) => { if (alive) setTagFacets(f) })
      .catch(() => {})
    return () => { alive = false }
  }, [])
  const [searchInput, setSearchInput] = useState(filters.search)
  const [prevCommittedSearch, setPrevCommittedSearch] = useState(filters.search)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  const [personSearch, setPersonSearch] = useState('')
  const [personSuggestions, setPersonSuggestions] = useState<PersonResult[]>([])
  const [personDropdownOpen, setPersonDropdownOpen] = useState(false)
  const personDebounceRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  const personContainerRef = useRef<HTMLDivElement>(null)

  // Sync local input when filters.search changes externally (sessionStorage restore,
  // clear button, navigation back). React's recommended "derived state during render"
  // pattern — avoids a separate useEffect that would trigger a cascading render.
  if (prevCommittedSearch !== filters.search) {
    setPrevCommittedSearch(filters.search)
    setSearchInput(filters.search)
  }

  // Debounce: propagate typed value up after 300 ms
  useEffect(() => {
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      if (searchInput !== filters.search) {
        onChange({ ...filters, search: searchInput })
      }
    }, 300)
    return () => clearTimeout(debounceRef.current)
  }, [searchInput]) // eslint-disable-line react-hooks/exhaustive-deps

  // Close person dropdown on outside click
  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      if (personContainerRef.current && !personContainerRef.current.contains(e.target as Node)) {
        setPersonDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleMouseDown)
    return () => document.removeEventListener('mousedown', handleMouseDown)
  }, [])

  // Debounce person search — 200 ms. The "clear on empty query" reset
  // here is the canonical debounced-search idiom; see the matching
  // suppression in cover-baskets-section.tsx for the same pattern.
  useEffect(() => {
    clearTimeout(personDebounceRef.current)
    if (!personSearch.trim()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPersonSuggestions([])
      setPersonDropdownOpen(false)
      return
    }
    personDebounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/people/search?q=${encodeURIComponent(personSearch)}`)
        if (res.ok) {
          const data = (await res.json()) as PersonResult[]
          setPersonSuggestions(data)
          setPersonDropdownOpen(data.length > 0)
        }
      } catch {
        // ignore fetch errors
      }
    }, 200)
    return () => clearTimeout(personDebounceRef.current)
  }, [personSearch])

  const toggleStatus = (value: StagingSetStatus) => {
    const next = filters.status.includes(value)
      ? filters.status.filter((s) => s !== value)
      : [...filters.status, value]
    onChange({ ...filters, status: next })
  }

  const toggleMatchType = (value: 'exact' | 'probable' | 'none') => {
    onChange({ ...filters, matchType: filters.matchType === value ? undefined : value })
  }

  const toggleTier = (value: ChannelTier) => {
    const next = filters.channelTier.includes(value)
      ? filters.channelTier.filter((t) => t !== value)
      : [...filters.channelTier, value]
    onChange({ ...filters, channelTier: next })
  }

  // Locale-agnostic ISO (YYYY-MM-DD) date-range inputs. Local drafts hold partial typing;
  // we only commit to the filters when the value is empty or a complete valid ISO date.
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
  const [dateFromDraft, setDateFromDraft] = useState(filters.dateFrom ?? '')
  const [dateToDraft, setDateToDraft] = useState(filters.dateTo ?? '')
  const [dateSync, setDateSync] = useState({ from: filters.dateFrom, to: filters.dateTo })
  if (dateSync.from !== filters.dateFrom || dateSync.to !== filters.dateTo) {
    setDateSync({ from: filters.dateFrom, to: filters.dateTo })
    setDateFromDraft(filters.dateFrom ?? '')
    setDateToDraft(filters.dateTo ?? '')
  }
  const commitDate = (key: 'dateFrom' | 'dateTo', v: string) => {
    if (v === '' || ISO_DATE.test(v)) onChange({ ...filters, [key]: v || undefined })
  }

  const tierDiffersFromDefault =
    filters.channelTier.length !== DEFAULT_STAGING_TIERS.length ||
    !DEFAULT_STAGING_TIERS.every((t) => filters.channelTier.includes(t))

  const hasActiveFilters = filters.search || filters.noDate || filters.archiveNamesOthers || filters.hasPersonEvidence || filters.showDuplicates ||
    filters.matchType || filters.channelIds.length > 0 || filters.dateFrom || filters.dateTo ||
    filters.priority.length > 0 || filters.batchId || tierDiffersFromDefault || !!filters.personId

  return (
    <div className="sticky top-0 z-10 flex flex-col gap-2 border-b border-border/50 bg-background/95 px-4 py-2.5 backdrop-blur-sm">
      {/* Row 1: Status chips + match chips + no-date + clear */}
      <div className="flex flex-wrap items-center gap-1.5">
        {STATUS_CONFIG.map(({ value, label, dot, active }) => {
          const isActive = filters.status.includes(value)
          const count = stats?.byStatus[value] ?? 0
          return (
            <button
              key={value}
              onClick={() => toggleStatus(value)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors',
                isActive
                  ? active
                  : 'border-slate-200 bg-slate-50 text-muted-foreground hover:bg-slate-100 hover:text-foreground dark:border-border/50 dark:bg-muted/50 dark:hover:border-border dark:hover:bg-muted',
              )}
            >
              <span className={cn('inline-block h-1.5 w-1.5 rounded-full', dot)} />
              {label}
              {count > 0 && <span className="text-[10px] text-muted-foreground">{count}</span>}
            </button>
          )
        })}

        <span className="mx-1 h-4 w-px bg-border/50" />

        {MATCH_TYPES.map(({ value, label }) => {
          const isActive = filters.matchType === value
          return (
            <button
              key={value}
              onClick={() => toggleMatchType(value)}
              className={cn(
                'rounded-full border px-2 py-1 text-xs transition-colors',
                isActive
                  ? 'border-purple-500/50 bg-purple-500/15 text-purple-700 dark:text-purple-400'
                  : 'border-slate-200 bg-slate-50 text-muted-foreground hover:bg-slate-100 hover:text-foreground dark:border-border/50 dark:bg-muted/50 dark:hover:border-border dark:hover:bg-muted',
              )}
            >
              {label}
            </button>
          )
        })}

        <button
          onClick={() => onChange({ ...filters, noDate: !filters.noDate })}
          className={cn(
            'flex items-center gap-1 rounded-full border px-2 py-1 text-xs transition-colors',
            filters.noDate
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-400'
              : 'border-slate-200 bg-slate-50 text-muted-foreground hover:bg-slate-100 hover:text-foreground dark:border-border/50 dark:bg-muted/50 dark:hover:border-border dark:hover:bg-muted',
          )}
        >
          No date
          {(stats?.noDateCount ?? 0) > 0 && (
            <span className="text-[10px] text-muted-foreground">{stats!.noDateCount}</span>
          )}
        </button>

        <button
          onClick={() => onChange({ ...filters, hasDateSuggestion: !filters.hasDateSuggestion })}
          className={cn(
            'flex items-center gap-1 rounded-full border px-2 py-1 text-xs transition-colors',
            filters.hasDateSuggestion
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-400'
              : 'border-slate-200 bg-slate-50 text-muted-foreground hover:bg-slate-100 hover:text-foreground dark:border-border/50 dark:bg-muted/50 dark:hover:border-border dark:hover:bg-muted',
          )}
        >
          Date suggested
          {(stats?.dateSuggestionCount ?? 0) > 0 && (
            <span className="text-[10px] text-muted-foreground">{stats!.dateSuggestionCount}</span>
          )}
        </button>

        {/* The proposal is backed by your own statement about that folder — the
            fastest yes in the list. */}
        <button
          onClick={() => onChange({ ...filters, hasPersonEvidence: !filters.hasPersonEvidence })}
          title="The suggested archive folder carries a person you confirmed or marked, and this set credits them"
          className={cn(
            'flex items-center gap-1 rounded-full border px-2 py-1 text-xs transition-colors',
            filters.hasPersonEvidence
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
              : 'border-slate-200 bg-slate-50 text-muted-foreground hover:bg-slate-100 hover:text-foreground dark:border-border/50 dark:bg-muted/50 dark:hover:border-border dark:hover:bg-muted',
          )}
        >
          Person confirmed
        </button>

        {/* The archive disagrees with the cast — your own statement about the
            folder (marker or confirmed) names somebody the set does not credit. */}
        <button
          onClick={() => onChange({ ...filters, archiveNamesOthers: !filters.archiveNamesOthers })}
          title="The linked archive folder names somebody this set does not credit"
          className={cn(
            'flex items-center gap-1 rounded-full border px-2 py-1 text-xs transition-colors',
            filters.archiveNamesOthers
              ? 'border-violet-500/50 bg-violet-500/15 text-violet-700 dark:text-violet-400'
              : 'border-slate-200 bg-slate-50 text-muted-foreground hover:bg-slate-100 hover:text-foreground dark:border-border/50 dark:bg-muted/50 dark:hover:border-border dark:hover:bg-muted',
          )}
        >
          Archive names others
        </button>

        <button
          onClick={() => onChange({ ...filters, showDuplicates: !filters.showDuplicates })}
          className={cn(
            'flex items-center gap-1 rounded-full border px-2 py-1 text-xs transition-colors',
            filters.showDuplicates
              ? 'border-orange-500/50 bg-orange-500/15 text-orange-700 dark:text-orange-400'
              : 'border-slate-200 bg-slate-50 text-muted-foreground hover:bg-slate-100 hover:text-foreground dark:border-border/50 dark:bg-muted/50 dark:hover:border-border dark:hover:bg-muted',
          )}
        >
          Duplicates
          {(stats?.duplicateCount ?? 0) > 0 && (
            <span className="text-[10px] text-muted-foreground">{stats!.duplicateCount}</span>
          )}
        </button>

        <span className="mx-1 h-4 w-px bg-border/50" />

        {CHANNEL_TIER_CONFIG.map(({ value, letter, dot, border, bg, text }) => {
          const isActive = filters.channelTier.includes(value)
          return (
            <button
              key={value}
              onClick={() => toggleTier(value)}
              className={cn(
                'flex items-center gap-1 rounded-full border px-2 py-1 text-xs transition-colors',
                isActive
                  ? cn(border, bg, text)
                  : 'border-slate-200 bg-slate-50 text-muted-foreground hover:bg-slate-100 hover:text-foreground dark:border-border/50 dark:bg-muted/50 dark:hover:border-border dark:hover:bg-muted',
              )}
            >
              <span className={cn('inline-block h-1.5 w-1.5 rounded-full', dot)} />
              {letter}
            </button>
          )
        })}

        <StagingChannelFilter
          value={filters.channelIds}
          fallbackLabel={filters.channelLabel}
          onChange={(channelIds) => onChange({ ...filters, channelIds, channelLabel: undefined })}
        />

        {jumpLabel && onLeaveJump && (
          <button
            type="button"
            onClick={onLeaveJump}
            title="This view is not saved — your own filters come back"
            className="flex items-center gap-1.5 rounded-full border border-amber-500/50 bg-amber-500/15 px-2.5 py-1 text-xs text-amber-700 transition-colors hover:bg-amber-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-amber-400"
          >
            <Undo2 size={10} aria-hidden="true" />
            From {jumpLabel}&apos;s career · Back to my filters
          </button>
        )}

        {filters.personId && (
          <button
            onClick={() => onChange({ ...filters, personId: undefined, personLabel: undefined })}
            className="flex items-center gap-1.5 rounded-full border border-violet-500/50 bg-violet-500/15 px-2.5 py-1 text-xs text-violet-700 transition-colors hover:bg-violet-500/25 dark:text-violet-400"
          >
            <User size={10} />
            {filters.personLabel}
            <X size={10} />
          </button>
        )}

        {hasActiveFilters && (
          <button
            onClick={() => {
              setSearchInput('')
              setPersonSearch('')
              setPersonSuggestions([])
              setPersonDropdownOpen(false)
              onChange({ ...DEFAULT_FILTERS, status: filters.status })
            }}
            className="ml-1 flex items-center gap-1 rounded-full border border-border/40 bg-muted/30 px-2 py-1 text-xs text-muted-foreground hover:border-border hover:bg-muted/60 hover:text-foreground"
          >
            <X size={10} />
            Clear
          </button>
        )}
      </div>

      {/* Row 1b: Archive filter chips + Ready for promotion */}
      <div className="flex flex-wrap items-center gap-1.5">
        <HardDrive size={13} className="shrink-0 text-muted-foreground" />
        {ARCHIVE_FILTERS.map(({ value, label, dot, active }) => {
          const isActive = filters.archiveFilter === value
          return (
            <button
              key={value}
              onClick={() => onChange({ ...filters, archiveFilter: isActive ? undefined : value })}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors',
                isActive
                  ? active
                  : 'border-slate-200 bg-slate-50 text-muted-foreground hover:bg-slate-100 hover:text-foreground dark:border-border/50 dark:bg-muted/50 dark:hover:border-border dark:hover:bg-muted',
              )}
            >
              {dot && <span className={cn('inline-block h-1.5 w-1.5 rounded-full', dot)} />}
              {label}
            </button>
          )
        })}

        <span className="mx-1 h-4 w-px bg-border/50" />

        <button
          onClick={() => onChange({ ...filters, readyForPromotion: !filters.readyForPromotion })}
          className={cn(
            'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
            filters.readyForPromotion
              ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
              : 'border-slate-200 bg-slate-50 text-muted-foreground hover:bg-slate-100 hover:text-foreground dark:border-border/50 dark:bg-muted/50 dark:hover:border-border dark:hover:bg-muted',
          )}
        >
          <CheckCheck size={12} />
          Ready to promote
        </button>
      </div>

      {/* Row 2: Search + date range + sort + group by */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Search */}
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search title, channel, artist, name..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="h-8 w-52 pl-8 pr-7 text-xs"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => { setSearchInput(''); onChange({ ...filters, search: '' }) }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground/50 hover:text-foreground transition-colors"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Person filter */}
        <div ref={personContainerRef} className="relative">
          <User size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Filter by person..."
            value={filters.personId ? (filters.personLabel ?? '') : personSearch}
            readOnly={!!filters.personId}
            onChange={(e) => { if (!filters.personId) setPersonSearch(e.target.value) }}
            onFocus={() => { if (!filters.personId && personSuggestions.length > 0) setPersonDropdownOpen(true) }}
            className="h-8 w-44 pl-8 pr-7 text-xs"
          />
          {(personSearch || filters.personId) && (
            <button
              type="button"
              onClick={() => {
                setPersonSearch('')
                setPersonSuggestions([])
                setPersonDropdownOpen(false)
                if (filters.personId) onChange({ ...filters, personId: undefined, personLabel: undefined })
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground/50 transition-colors hover:text-foreground"
            >
              <X size={13} />
            </button>
          )}
          {personDropdownOpen && personSuggestions.length > 0 && (
            <div className="absolute left-0 top-full z-50 mt-1 w-64 overflow-hidden rounded-md border border-border bg-popover shadow-md">
              {personSuggestions.map((person) => (
                <button
                  key={person.id}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    onChange({ ...filters, personId: person.id, personLabel: person.displayName })
                    setPersonSearch('')
                    setPersonSuggestions([])
                    setPersonDropdownOpen(false)
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-muted"
                >
                  <span className="font-medium">
                    {person.displayName}
                    {person.matchedAlias && (
                      <span className="font-normal text-muted-foreground"> (a.k.a.: {person.matchedAlias})</span>
                    )}
                  </span>
                  <span className="text-muted-foreground">#{person.icgId}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Date range — ISO (YYYY-MM-DD), locale-agnostic */}
        <div className="flex items-center gap-1">
          <CalendarDays size={13} className="text-muted-foreground" />
          <input
            type="text"
            inputMode="numeric"
            placeholder="YYYY-MM-DD"
            value={dateFromDraft}
            onChange={(e) => { setDateFromDraft(e.target.value); commitDate('dateFrom', e.target.value) }}
            className="h-8 w-[110px] rounded-md border border-input bg-background px-2 text-xs"
          />
          <span className="text-xs text-muted-foreground">–</span>
          <input
            type="text"
            inputMode="numeric"
            placeholder="YYYY-MM-DD"
            value={dateToDraft}
            onChange={(e) => { setDateToDraft(e.target.value); commitDate('dateTo', e.target.value) }}
            className="h-8 w-[110px] rounded-md border border-input bg-background px-2 text-xs"
          />
        </div>

        <span className="ml-auto" />

        {/* Group by */}
        <select
          value={filters.groupBy}
          onChange={(e) => onChange({ ...filters, groupBy: e.target.value as StagingSetFilterState['groupBy'] })}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
        >
          {GROUP_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>

        {/* Sort */}
        <select
          value={filters.sort}
          onChange={(e) => onChange({ ...filters, sort: e.target.value as StagingSetFilterState['sort'] })}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
        >
          {SORT_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>Sort: {label}</option>
          ))}
        </select>
      </div>

      {/* Row 3: tags of the linked archive folder (ADR-0034) */}
      <TagFilterInline
        entityType="ARCHIVE_FOLDER"
        facets={tagFacets}
        value={filters.tags}
        onChange={(tags) => onChange({ ...filters, tags })}
        countNoun="folders"
      />
    </div>
  )
}

/**
 * Filters read back from sessionStorage or older code: before 2026-12-30 one `channelId` (string) stood where
 * `channelIds` now is.
 */
export function normalizeStagingFilters(raw: Partial<StagingSetFilterState> & { channelId?: string }): StagingSetFilterState {
  const { channelId, ...rest } = raw
  const merged = { ...DEFAULT_FILTERS, ...rest } as StagingSetFilterState
  if (!Array.isArray(merged.channelIds)) merged.channelIds = []
  if (channelId && merged.channelIds.length === 0) merged.channelIds = [channelId]
  return merged
}
