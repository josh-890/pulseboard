'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import {
  Loader2,
  Check,
  X,
  Archive,
  CheckSquare,
  RefreshCw,
  Upload,
  Plus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { StagingSetGrid } from './staging-set-grid'
import { BatchCoverUploadSheet } from './batch-cover-upload-sheet'
import { CreateKnownSetSheet } from './create-known-set-sheet'
import { CoverBasketsTab } from './cover-baskets-tab'
import { StagingSetFilterBar, DEFAULT_FILTERS, normalizeStagingFilters } from './staging-set-filter-bar'
import { StagingSetSlidePanel } from './staging-set-slide-panel'
import { BulkTagControls } from '@/components/tags/bulk-tag-controls'
import { useGridKeyboardNav } from '@/hooks/use-grid-keyboard-nav'
import type { StagingSetFilterState } from './staging-set-filter-bar'
import type { StagingSetWithRelations, StagingSetStats } from '@/lib/services/import/staging-set-service'
import type { ChannelTier, StagingSetStatus } from '@/generated/prisma/client'
import { CHANNEL_TIER_VALUES } from '@/lib/constants/channel-tier'
import { setShoppingStarAction, toggleMediaQueueAction } from '@/lib/actions/archive-actions'

// ─── Types ─────────────────────────────────────────────────────────────────

type FetchResult = {
  items: StagingSetWithRelations[]
  total: number
  nextCursor: string | null
}

// ?channelTier=LOW,TRASH → the known tiers it names; null when absent or unusable.
function parseTierParam(value: string | null): ChannelTier[] | null {
  if (!value) return null
  const tiers = value.split(',').filter((t): t is ChannelTier => (CHANNEL_TIER_VALUES as string[]).includes(t))
  return tiers.length > 0 ? tiers : null
}

// ─── Component ─────────────────────────────────────────────────────────────

export function StagingSetsWorkspace() {
  const searchParams = useSearchParams()
  const router = useRouter()

  // ── Tab state ─────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<'photo' | 'video' | 'missing-cover' | 'cover-baskets'>(
    searchParams.get('type') === 'video' ? 'video' : 'photo',
  )

  // ── Known set creation ────────────────────────────────────────────────
  const [createKnownSetOpen, setCreateKnownSetOpen] = useState(false)

  // ── Missing cover upload tracking ──────────────────────────────────────
  const [batchSheetOpen, setBatchSheetOpen] = useState(false)
  const [uploadedCovers, setUploadedCovers] = useState<Map<string, string>>(new Map())
  const [acceptedCovers, setAcceptedCovers] = useState<Set<string>>(new Set())
  const [hideDone, setHideDone] = useState(false)

  // ── Filter state (persisted to sessionStorage) ─────────────────────────
  const FILTER_STORAGE_KEY = 'staging-sets-filters'
  // Initialize with defaults to avoid hydration mismatch (sessionStorage only on client)
  const [filters, setFilters] = useState<StagingSetFilterState>(() => {
    // URL params take priority (e.g. deep link with ?status=PROMOTED). A bare
    // ?select=<id> does not: it opens that set over the filters you had, which
    // it used to reset to the defaults (and save over yours) — 2026-10-16
    const statusParam = searchParams.get('status')
    const batchId = searchParams.get('batchId') || undefined
    // A jump from a person's career (?jump=person): that person's staged sets,
    // every tier — a Low/Trash channel must not hide the set. Never saved.
    if (searchParams.get('jump') === 'person' && searchParams.get('personId')) {
      return {
        ...DEFAULT_FILTERS,
        personId: searchParams.get('personId') || undefined,
        personLabel: searchParams.get('personLabel') || undefined,
        channelTier: [...CHANNEL_TIER_VALUES],
      }
    }
    if (statusParam || batchId) {
      return {
        ...DEFAULT_FILTERS,
        status: statusParam
          ? (statusParam.split(',') as StagingSetStatus[])
          : DEFAULT_FILTERS.status,
        batchId,
        search: searchParams.get('search') || '',
        sort: (searchParams.get('sort') as StagingSetFilterState['sort']) || 'date',
        groupBy: (searchParams.get('groupBy') as StagingSetFilterState['groupBy']) || 'none',
        personId: searchParams.get('personId') || undefined,
        personLabel: searchParams.get('personLabel') || undefined,
        channelIds: searchParams.get('channelIds')?.split(',').filter(Boolean) ?? (searchParams.get('channelId') ? [searchParams.get('channelId')!] : []),
        channelLabel: searchParams.get('channelLabel') || undefined,
        // A deep link to one channel carries that channel's tier: the default
        // tier filter (A/B/C) would otherwise hide every set of a D/E channel.
        channelTier: parseTierParam(searchParams.get('channelTier')) ?? DEFAULT_FILTERS.channelTier,
        dateFrom: searchParams.get('dateFrom') || undefined,
        dateTo: searchParams.get('dateTo') || undefined,
      }
    }
    return {
      ...DEFAULT_FILTERS,
      search: searchParams.get('search') || '',
      sort: (searchParams.get('sort') as StagingSetFilterState['sort']) || 'date',
      groupBy: (searchParams.get('groupBy') as StagingSetFilterState['groupBy']) || 'none',
    }
  })

  // The temporary view of a jump from a person's career: shown, never saved. The
  // first filter change ends it (and is saved, as always); the chip in the filter
  // bar goes back to the filters you had.
  const [jump, setJump] = useState<{ label: string } | null>(() =>
    searchParams.get('jump') === 'person' && searchParams.get('personId')
      ? { label: searchParams.get('personLabel') || 'this person' }
      : null,
  )
  const changeFilters = useCallback((next: StagingSetFilterState) => {
    setJump(null)
    setFilters(next)
  }, [])
  const leaveJump = useCallback(() => {
    let saved: StagingSetFilterState = DEFAULT_FILTERS
    try {
      const raw = sessionStorage.getItem(FILTER_STORAGE_KEY)
      if (raw) saved = normalizeStagingFilters(JSON.parse(raw))
    } catch {}
    setJump(null)
    setFilters(saved)
    setSelectedId(null)
    router.replace('/staging-sets')
  }, [router])

  // Restore from sessionStorage after hydration (avoids server/client mismatch)
  const filtersRestoredRef = useRef(false)
  // Gates the first data fetch until the sessionStorage restore has run. Without
  // it the mount fetch fired with default filters and then raced the
  // restored-filter fetch; the unfiltered (larger, slower) response often landed
  // last and overwrote the filtered list, so the filter fields showed the saved
  // values while the list stayed unfiltered.
  const [filtersReady, setFiltersReady] = useState(false)
  useEffect(() => {
    if (filtersRestoredRef.current) return
    filtersRestoredRef.current = true
    // Skip restoring when URL params drive the view (status/batch) — those
    // already seeded the filter state in useState above.
    const fromUrl = searchParams.get('status') || searchParams.get('batchId') || searchParams.get('jump')
    if (!fromUrl) {
      try {
        const saved = sessionStorage.getItem(FILTER_STORAGE_KEY)
        if (saved) {
          setFilters(normalizeStagingFilters(JSON.parse(saved)))
        }
      } catch {}
    }
    setFiltersReady(true)
  }, [searchParams])

  // Persist filter changes to sessionStorage — not a jump's temporary view
  useEffect(() => {
    if (jump) return
    try {
      sessionStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filters))
    } catch {}
  }, [filters, jump])

  // ── Data state ────────────────────────────────────────────────────────
  const [data, setData] = useState<FetchResult | null>(null)
  const [stats, setStats] = useState<StagingSetStats | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)


  // ── Selection state ───────────────────────────────────────────────────
  const selectParam = searchParams.get('select')
  const [selectedId, setSelectedId] = useState<string | null>(selectParam)
  // Follow ?select=<id> changes after mount so in-app deep links (e.g. the
  // duplicate-sibling "Open" link in the slide panel) switch the open panel.
  useEffect(() => {
    if (selectParam) setSelectedId(selectParam)
  }, [selectParam])
  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false)
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set())
  const [isProcessing, setIsProcessing] = useState(false)

  const isPanelOpen = selectedId !== null
  // Cache keeps the panel open (with last-known data) while a refresh is in-flight
  // and prevents it closing if the selected item temporarily falls off the loaded page.
  const selectedSetCacheRef = useRef<StagingSetWithRelations | null>(null)
  useEffect(() => {
    if (!selectedId) { selectedSetCacheRef.current = null; return }
    const found = data?.items.find((s) => s.id === selectedId)
    if (found) selectedSetCacheRef.current = found
  }, [selectedId, data])

  // On-demand fetch for a selected set that isn't in the current filtered page —
  // e.g. opening a duplicate counterpart whose status is filtered out. Without
  // this the panel would fall back to the previously-shown set.
  const [fetchedSet, setFetchedSet] = useState<StagingSetWithRelations | null>(null)
  useEffect(() => {
    if (!selectedId || data?.items.some((s) => s.id === selectedId)) return
    let cancelled = false
    fetch(`/api/staging-sets/${selectedId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((s: StagingSetWithRelations | null) => { if (!cancelled && s?.id === selectedId) setFetchedSet(s) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [selectedId, data])

  const selectedSet = useMemo(() => {
    if (!selectedId) return null
    return (
      data?.items.find((s) => s.id === selectedId)
      ?? (fetchedSet?.id === selectedId ? fetchedSet : null)
      ?? selectedSetCacheRef.current
    )
  }, [selectedId, data, fetchedSet])

  // A deep link to a video set lands on the Video tab (and a photo set on Photo),
  // so the list behind the panel is the one the set belongs to
  const deepLinkTabRef = useRef<string | null>(null)
  useEffect(() => {
    if (!selectParam || deepLinkTabRef.current === selectParam) return
    if (fetchedSet?.id !== selectParam) return
    deepLinkTabRef.current = selectParam
    const tab = fetchedSet.isVideo ? 'video' : 'photo'
    if ((activeTab === 'photo' || activeTab === 'video') && activeTab !== tab) setActiveTab(tab)
  }, [selectParam, fetchedSet, activeTab])

  // ── Grid ref for keyboard nav ─────────────────────────────────────────
  const gridRef = useRef<HTMLDivElement | null>(null)
  const scrollToIdRef = useRef<((id: string, align?: 'auto' | 'center') => boolean) | null>(null)

  // ── Scroll position persistence ──────────────────────────────────────
  const SCROLL_STORAGE_KEY = 'pulseboard-staging-scroll'
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Save scroll position on scroll (debounced)
  useEffect(() => {
    const el = gridRef.current
    if (!el) return
    const handleScroll = () => {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current)
      scrollTimerRef.current = setTimeout(() => {
        try {
          sessionStorage.setItem(SCROLL_STORAGE_KEY, String(el.scrollTop))
        } catch {}
      }, 200)
    }
    el.addEventListener('scroll', handleScroll, { passive: true })
    return () => el.removeEventListener('scroll', handleScroll)
  }, [isLoading]) // re-attach after loading completes and grid mounts

  // Restore scroll position after initial data load
  const scrollRestoredRef = useRef(false)
  useEffect(() => {
    if (isLoading || scrollRestoredRef.current || !data) return
    scrollRestoredRef.current = true
    if (selectParam) return  // a deep link scrolls to its set instead
    try {
      const saved = sessionStorage.getItem(SCROLL_STORAGE_KEY)
      if (saved) {
        const scrollTop = parseInt(saved, 10)
        if (scrollTop > 0) {
          requestAnimationFrame(() => {
            gridRef.current?.scrollTo({ top: scrollTop })
          })
        }
      }
    } catch {}
  }, [isLoading, data, selectParam])

  // ── Fetch data ────────────────────────────────────────────────────────
  // Monotonic request id — only the latest in-flight fetch may write state, so a
  // slower earlier response (e.g. an unfiltered query) can't overwrite a newer one.
  const fetchSeqRef = useRef(0)
  const fetchData = useCallback(async (append?: boolean, _cursor?: string, offset?: number, limitOverride?: number) => {
    // Cover baskets tab has its own data fetching — skip the staging sets API
    if (activeTab === 'cover-baskets') { setIsLoading(false); return }
    const seq = ++fetchSeqRef.current
    if (!append) setIsLoading(true)
    else setIsLoadingMore(true)

    const params = new URLSearchParams()
    // Missing-cover tab ignores the status chip filter — it shows all sets that
    // need a cover regardless of workflow status (service excludes PROMOTED/INACTIVE).
    if (filters.status.length && activeTab !== 'missing-cover') params.set('status', filters.status.join(','))
    if (filters.search) params.set('search', filters.search)
    if (filters.tags) params.set('tags', filters.tags)
    if (filters.batchId) params.set('batchId', filters.batchId)
    if (filters.noDate) params.set('noDate', 'true')
    if (filters.archiveNamesOthers) params.set('archiveNamesOthers', 'true')
    if (filters.hasPersonEvidence) params.set('hasPersonEvidence', 'true')
    if (filters.hasDateSuggestion) params.set('hasDateSuggestion', 'true')
    if (filters.showDuplicates) params.set('showDuplicates', 'true')
    if (filters.matchType === 'exact') params.set('matchType', 'exact')
    else if (filters.matchType === 'probable') params.set('matchType', 'probable')
    else if (filters.matchType === 'none') params.set('hasMatch', 'false')
    if (filters.dateFrom) params.set('dateFrom', filters.dateFrom)
    if (filters.dateTo) params.set('dateTo', filters.dateTo)
    if (filters.priority.length) params.set('priority', filters.priority.join(','))
    if (filters.archiveFilter) params.set('archiveFilter', filters.archiveFilter)
    if (filters.readyForPromotion) params.set('readyForPromotion', 'true')
    if (filters.channelIds.length) params.set('channelIds', filters.channelIds.join(','))
    if (filters.personId) params.set('personId', filters.personId)
    // Channels picked by hand show whatever their tier — the tier chips would otherwise hide a D / E channel you chose
    if (filters.channelTier?.length && filters.channelIds.length === 0) params.set('channelTier', filters.channelTier.join(','))
    if (activeTab === 'missing-cover') {
      params.set('noCover', 'true')
    } else {
      params.set('isVideo', activeTab === 'video' ? 'true' : 'false')
    }
    params.set('sort', filters.sort)
    params.set('limit', String(limitOverride ?? 50))
    if (offset != null) params.set('offset', String(offset))

    try {
      const [listRes, statsRes] = await Promise.all([
        fetch(`/api/staging-sets?${params}`),
        // Stats should reflect all items, not just current page
        !append ? fetch(`/api/staging-sets/stats${filters.batchId ? `?batchId=${filters.batchId}` : ''}`) : Promise.resolve(null),
      ])
      // fetch() does not throw on 5xx: without this the error body ({ error })
      // would be stored as the list and wipe the grid instead of reporting.
      if (!listRes.ok) throw new Error(`staging-sets ${listRes.status}`)
      const listData = (await listRes.json()) as FetchResult

      // A newer fetch started while this one was in flight — discard this result.
      if (seq !== fetchSeqRef.current) return

      if (append) {
        setData((prev) => {
          if (!prev) return listData
          // Deduplicate: offset pagination can return overlapping items if data shifts
          const existingIds = new Set(prev.items.map((i) => i.id))
          const newItems = listData.items.filter((i) => !existingIds.has(i.id))
          return {
            items: [...prev.items, ...newItems],
            total: listData.total,
            nextCursor: listData.nextCursor,
          }
        })
      } else {
        setData(listData)
      }

      if (statsRes) {
        const statsData = (await statsRes.json()) as StagingSetStats
        setStats(statsData)
      }
    } catch (err) {
      // Never silently: a dropped refresh left the row showing its old state,
      // which reads as "the click did nothing" even though the write landed.
      if (seq === fetchSeqRef.current) {
        console.error('Staging sets fetch failed', err)
        toast.error('Could not refresh the list — reload the page to see the current state')
      }
    } finally {
      // Only the latest fetch clears the loading flags, so a superseded response
      // can't switch the skeleton off while a newer fetch is still running.
      if (seq === fetchSeqRef.current) {
        setIsLoading(false)
        setIsLoadingMore(false)
      }
    }
  }, [filters, activeTab])

  useEffect(() => {
    if (!filtersReady) return
    fetchData()
  }, [fetchData, filtersReady])

  // The full refresh (statuses + matches) runs in the background on the server — the Refresh
  // button or the weekly night run (2026-12-28). While one runs the button shows since when;
  // when it ends with this tab open, the list reloads.
  const [refreshSince, setRefreshSince] = useState<string | null>(null)
  const pollFullRefresh = useCallback(async () => {
    try {
      const r = await fetch('/api/staging-sets/full-refresh', { cache: 'no-store' })
      if (!r.ok) return null
      return (await r.json()) as { running: { startedAt: string } | null }
    } catch {
      return null
    }
  }, [])
  useEffect(() => {
    if (!refreshSince) return
    const timer = setInterval(async () => {
      const s = await pollFullRefresh()
      if (s && !s.running) {
        setRefreshSince(null)
        fetchDataPreservingScroll(false)
      }
    }, 15_000)
    return () => clearInterval(timer)
  }, [refreshSince, pollFullRefresh]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    void pollFullRefresh().then((s) => { if (s?.running) setRefreshSince(s.running.startedAt) })
  }, [pollFullRefresh])
  const startFullRefresh = async () => {
    try {
      const r = await fetch('/api/staging-sets/full-refresh', { method: 'POST' })
      if (!r.ok) return
      const s = (await r.json()) as { running: { startedAt: string } | null }
      if (s.running) setRefreshSince(s.running.startedAt)
    } catch { /* the button stays as it was */ }
  }
  const refreshSinceLabel = refreshSince
    ? new Date(refreshSince).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null

  // ── Scroll-preserving fetch (for operations that must refetch) ──────
  const fetchDataPreservingScroll = useCallback(async (_append = false) => {
    const grid = gridRef.current
    const limitOverride = Math.max(50, data?.items.length ?? 0)

    // Anchor by item ID — more robust than raw pixel offset when DOM size changes
    let anchorId: string | null = null
    if (grid) {
      const scrollTop = grid.scrollTop
      const rows = grid.querySelectorAll<HTMLElement>('[data-staging-id]')
      for (const row of rows) {
        if (row.offsetTop >= scrollTop - 8) {
          anchorId = row.dataset.stagingId ?? null
          break
        }
      }
    }
    const pixelFallback = grid?.scrollTop ?? 0

    await fetchData(false, undefined, undefined, limitOverride)

    requestAnimationFrame(() => {
      if (!grid) return
      if (anchorId) {
        const el = grid.querySelector<HTMLElement>(`[data-staging-id="${anchorId}"]`)
        if (el) { el.scrollIntoView({ block: 'start', behavior: 'instant' }); return }
      }
      grid.scrollTo({ top: pixelFallback })
    })
  }, [fetchData, data])

  // ── Actions ───────────────────────────────────────────────────────────
  const handleStatusChange = useCallback(async (id: string, status: StagingSetStatus) => {
    // Capture old status for revert + stats update
    const oldStatus = data?.items.find((s) => s.id === id)?.status
    // Optimistic update — no refetch needed
    setData((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.id === id ? { ...item, status } : item,
        ),
      }
    })
    // Optimistic stats update
    if (oldStatus && oldStatus !== status) {
      setStats((prev) => {
        if (!prev) return prev
        const byStatus = { ...prev.byStatus }
        byStatus[oldStatus] = Math.max(0, (byStatus[oldStatus] ?? 0) - 1)
        byStatus[status] = (byStatus[status] ?? 0) + 1
        return { ...prev, byStatus }
      })
    }
    try {
      await fetch(`/api/staging-sets/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
    } catch {
      // Revert optimistic update on error
      if (oldStatus) {
        setData((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            items: prev.items.map((item) =>
              item.id === id ? { ...item, status: oldStatus } : item,
            ),
          }
        })
        setStats((prev) => {
          if (!prev) return prev
          const byStatus = { ...prev.byStatus }
          byStatus[status] = Math.max(0, (byStatus[status] ?? 0) - 1)
          byStatus[oldStatus] = (byStatus[oldStatus] ?? 0) + 1
          return { ...prev, byStatus }
        })
      }
    }
  }, [data?.items])

  const handlePromote = useCallback(async (id: string) => {
    setIsProcessing(true)
    try {
      const res = await fetch(`/api/staging-sets/${id}/promote`, { method: 'POST' })
      const result = await res.json()
      if (!result.success) {
        alert(`Promote failed: ${result.error}`)
      }
      fetchDataPreservingScroll()
    } finally {
      setIsProcessing(false)
    }
  }, [fetchDataPreservingScroll])

  const handleFieldUpdate = useCallback(async (id: string, fields: Record<string, unknown>) => {
    // Optimistic local update — no refetch needed
    setData((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.id === id ? { ...item, ...fields } : item,
        ),
      }
    })
    await fetch(`/api/staging-sets/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    })
  }, [])

  // ── Queue toggle ─────────────────────────────────────────────────────
  const handleQueueToggle = useCallback(async (id: string) => {
    // Optimistic toggle — flip mediaQueueAt locally so icon updates instantly
    setData((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        items: prev.items.map((item) =>
          item.id === id
            ? { ...item, mediaQueueAt: item.mediaQueueAt ? null : new Date(), mediaPriority: null, purchasedAt: null }
            : item,
        ),
      }
    })
    await toggleMediaQueueAction(id, 'staging')
  }, [])

  // ★ "must buy" on a flagged set (2026-12-30)
  const handleStarToggle = useCallback(async (id: string, starred: boolean) => {
    setData((prev) =>
      prev ? { ...prev, items: prev.items.map((i) => (i.id === id ? { ...i, mediaPriority: starred ? 1 : null } : i)) } : prev,
    )
    await setShoppingStarAction(id, 'staging', starred)
  }, [])

  // ── Bulk actions ──────────────────────────────────────────────────────
  // The archive folders behind the checked sets — what bulk tagging writes to
  const checkedFolderIds = useMemo(() => {
    const ids: string[] = []
    for (const item of data?.items ?? []) {
      if (!checkedIds.has(item.id)) continue
      const link = item.status === 'PROMOTED'
        ? (item.promotedSet?.archiveLinks?.find((l) => l.status === 'CONFIRMED') ?? item.archiveLinks?.find((l) => l.status === 'CONFIRMED'))
        : item.archiveLinks?.find((l) => l.status === 'CONFIRMED')
      if (link?.archiveFolder) ids.push(link.archiveFolder.id)
    }
    return ids
  }, [data, checkedIds])

  const handleBulkStatus = useCallback(async (status: StagingSetStatus) => {
    if (checkedIds.size === 0) return
    setIsProcessing(true)
    try {
      await fetch('/api/staging-sets/bulk-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(checkedIds), status }),
      })
      setCheckedIds(new Set())
      setIsMultiSelectMode(false)
      fetchDataPreservingScroll()
    } finally {
      setIsProcessing(false)
    }
  }, [checkedIds, fetchDataPreservingScroll])

  const handleBulkPromote = useCallback(async () => {
    if (checkedIds.size === 0) return
    setIsProcessing(true)
    try {
      const res = await fetch('/api/staging-sets/bulk-promote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(checkedIds) }),
      })
      const result = await res.json()
      if (result.failed?.length > 0) {
        alert(`${result.failed.length} failed to promote`)
      }
      setCheckedIds(new Set())
      setIsMultiSelectMode(false)
      fetchDataPreservingScroll()
    } finally {
      setIsProcessing(false)
    }
  }, [checkedIds, fetchDataPreservingScroll])

  const toggleCheck = useCallback((id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const selectAll = useCallback(() => {
    if (!data) return
    setCheckedIds(new Set(data.items.map((s) => s.id)))
  }, [data])

  // ── Keyboard navigation ───────────────────────────────────────────────
  const visibleIds = useMemo(
    () => data?.items.map((i) => i.id) ?? [],
    [data],
  )

  const keyboardActions = useMemo(() => {
    const getId = () => visibleIds[keyNav.focusedIndex] ?? null
    return [
      {
        key: 'a',
        action: () => {
          const id = getId()
          if (id) handleStatusChange(id, 'APPROVED')
        },
      },
      {
        key: 's',
        action: () => {
          const id = getId()
          if (id) handleStatusChange(id, 'SKIPPED')
        },
      },
      {
        key: 'i',
        action: () => {
          const id = getId()
          if (id) handleStatusChange(id, 'INACTIVE')
        },
      },
      {
        key: 'p',
        action: () => {
          const id = getId()
          if (id) handlePromote(id)
        },
      },
    ]
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleIds, handleStatusChange, handlePromote])

  const keyNav = useGridKeyboardNav({
    itemIds: visibleIds,
    gridRef,
    onFocusChange: () => {},
    enabled: !isMultiSelectMode,
    actions: keyboardActions,
    onEscape: () => setSelectedId(null),
    onOpen: (id) => setSelectedId(id),
    onToggle: (id) => toggleCheck(id),
    onScrollToIndex: (index) => { if (visibleIds[index]) scrollToIdRef.current?.(visibleIds[index]) },
  })

  // Deep link (?select=<id>): bring the set into the list — page it in when it is
  // further down than the loaded part (a few large steps, then give up; the
  // panel shows it either way) — then scroll to it and give it the keyboard focus.
  // Keyed by set and tab: a video set switches tabs first, and the new list is
  // searched afresh.
  const revealRef = useRef<{ key: string; steps: number; done: boolean } | null>(null)
  const { setFocusedIndex } = keyNav
  useEffect(() => {
    if (!selectParam || isLoading || isLoadingMore || !data) return
    const key = `${selectParam}:${activeTab}`
    if (revealRef.current?.key !== key) revealRef.current = { key, steps: 0, done: false }
    const r = revealRef.current
    if (r.done) return
    const index = data.items.findIndex((s) => s.id === selectParam)
    if (index >= 0) {
      r.done = true
      setFocusedIndex(index)
      requestAnimationFrame(() => scrollToIdRef.current?.(selectParam, 'center'))
      return
    }
    // Known not to be in this list (its tab or status is filtered out): stop
    const off =
      fetchedSet?.id === selectParam &&
      ((activeTab === 'video') !== fetchedSet.isVideo || !filters.status.includes(fetchedSet.status))
    if (off || data.items.length >= data.total || r.steps >= 5) { r.done = true; return }
    r.steps++
    void fetchData(true, undefined, data.items.length, 200)
  }, [selectParam, activeTab, isLoading, isLoadingMore, data, fetchedSet, filters.status, fetchData, setFocusedIndex])

  // ── Load more ─────────────────────────────────────────────────────────
  const handleLoadMore = useCallback(() => {
    if (!data || data.items.length >= data.total) return
    fetchData(true, undefined, data.items.length)
  }, [data, fetchData])

  // ── Tab change ────────────────────────────────────────────────────────
  const handleTabChange = useCallback((tab: string) => {
    setActiveTab(tab as 'photo' | 'video' | 'missing-cover' | 'cover-baskets')
    setSelectedId(null)
    setCheckedIds(new Set())
    setUploadedCovers(new Map())
    setAcceptedCovers(new Set())
    setHideDone(false)
  }, [])

  // ── Cover action callbacks (missing-cover tab) ────────────────────────
  const handleCoverUploaded = useCallback((stagingSetId: string, url: string) => {
    setUploadedCovers((prev) => new Map(prev).set(stagingSetId, url))
    setStats((prev) => prev ? { ...prev, missingCoverCount: Math.max(0, prev.missingCoverCount - 1) } : prev)
  }, [])

  const handleCoverAccepted = useCallback((stagingSetId: string) => {
    setAcceptedCovers((prev) => new Set(prev).add(stagingSetId))
  }, [])

  const handleCoverDeleted = useCallback((stagingSetId: string) => {
    setUploadedCovers((prev) => { const m = new Map(prev); m.delete(stagingSetId); return m })
    setAcceptedCovers((prev) => { const s = new Set(prev); s.delete(stagingSetId); return s })
    setStats((prev) => prev ? { ...prev, missingCoverCount: prev.missingCoverCount + 1 } : prev)
  }, [])

  const handleCoverRotated = useCallback((stagingSetId: string, url: string) => {
    setUploadedCovers((prev) => new Map(prev).set(stagingSetId, url))
  }, [])

  // ── Render ────────────────────────────────────────────────────────────
  const photoCount = stats?.byType.photo ?? 0
  const videoCount = stats?.byType.video ?? 0
  const missingCoverCount = stats?.missingCoverCount ?? 0

  const visibleItems = useMemo(() => {
    if (activeTab !== 'missing-cover' || !hideDone || !data) return data?.items ?? []
    return data.items.filter((s) => !acceptedCovers.has(s.id))
  }, [activeTab, hideDone, acceptedCovers, data])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Tabs */}
      <div className="flex items-center gap-4 border-b border-border/50 px-4">
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList className="h-10">
            <TabsTrigger value="photo" className="gap-1.5">
              Photo Sets
              <span className="text-[10px] text-muted-foreground">({photoCount})</span>
            </TabsTrigger>
            <TabsTrigger value="video" className="gap-1.5">
              Video Sets
              <span className="text-[10px] text-muted-foreground">({videoCount})</span>
            </TabsTrigger>
            <TabsTrigger value="missing-cover" className="gap-1.5">
              Missing Cover
              {missingCoverCount > 0 && (
                <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-400">
                  {missingCoverCount}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="cover-baskets" className="gap-1.5">
              Cover Baskets
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Missing cover tab actions */}
        {activeTab === 'missing-cover' && (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setBatchSheetOpen(true)}
            >
              <Upload size={14} />
              Batch Upload
            </Button>
            {acceptedCovers.size > 0 && (
              <Button
                variant={hideDone ? 'default' : 'outline'}
                size="sm"
                onClick={() => setHideDone((v) => !v)}
              >
                {hideDone ? 'Show all' : `Hide accepted (${acceptedCovers.size})`}
              </Button>
            )}
          </>
        )}

        <span className="ml-auto" />

        {/* Add manually-known staging set */}
        <Button variant="outline" size="sm" onClick={() => setCreateKnownSetOpen(true)} className="gap-1.5">
          <Plus size={14} />
          Known set
        </Button>

        {/* Refresh participant statuses + staged↔production Set matches.
            Named for what it does: it never touches the archive — that is the
            Re-match button on /archive, and the two were confused in a real
            session, which made a working archive matcher look broken. */}
        {refreshSinceLabel && (
          <span className="text-muted-foreground text-xs tabular-nums" data-testid="staging-full-refresh-running">
            Refresh running since {refreshSinceLabel}
          </span>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          title={refreshSinceLabel
            ? `Refresh running since ${refreshSinceLabel} — the list reloads when it is done`
            : 'Refresh participant statuses and Set matches (not the archive) — runs in the background'}
          aria-label="Refresh participant statuses and Set matches"
          data-testid="staging-full-refresh"
          disabled={refreshSince != null}
          onClick={() => void startFullRefresh()}
        >
          <RefreshCw size={14} className={refreshSince ? 'animate-spin motion-reduce:animate-none' : ''} />
        </Button>

        {/* Multi-select toggle */}
        <Button
          variant={isMultiSelectMode ? 'default' : 'outline'}
          size="sm"
          onClick={() => {
            if (isMultiSelectMode) {
              setIsMultiSelectMode(false)
              setCheckedIds(new Set())
            } else {
              setIsMultiSelectMode(true)
            }
          }}
        >
          <CheckSquare size={14} />
          {isMultiSelectMode ? 'Cancel' : 'Select'}
        </Button>
      </div>

      {/* Filter bar */}
      <StagingSetFilterBar
        filters={filters}
        onChange={changeFilters}
        jumpLabel={jump?.label}
        onLeaveJump={leaveJump}
        stats={stats}
      />

      {/* Summary line */}
      {stats && (
        <div className="flex shrink-0 items-center gap-3 border-b border-border/30 px-4 py-1.5 text-[10px] text-muted-foreground">
          <span>{data?.total ?? 0} items</span>
          {stats.byMatchType.exact > 0 && (
            <span className="flex items-center gap-1">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-purple-500" />
              {stats.byMatchType.exact} exact
            </span>
          )}
          {stats.byMatchType.probable > 0 && (
            <span className="flex items-center gap-1">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500" />
              {stats.byMatchType.probable} probable
            </span>
          )}
        </div>
      )}

      {/* Main content: grid + slide panel */}
      <div className="flex min-h-0 flex-1">
        {/* Cover Baskets tab — own layout, no grid */}
        {activeTab === 'cover-baskets' && (
          <CoverBasketsTab personId={filters.personId} importLinkPersonLabel={filters.personLabel ?? filters.personId} />
        )}

        {/* Grid area (photo / video / missing-cover tabs) */}
        <div className={`flex-1 overflow-y-auto p-4${activeTab === 'cover-baskets' ? ' hidden' : ''}`} ref={gridRef}>
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={24} className="animate-spin text-muted-foreground" />
            </div>
          ) : (
            <StagingSetGrid
              items={visibleItems}
              groupBy={filters.groupBy}
              focusedId={keyNav.focusedId}
              selectedId={selectedId}
              isMultiSelectMode={isMultiSelectMode}
              checkedIds={checkedIds}
              onSelect={(id) => setSelectedId(id === selectedId ? null : id)}
              onToggleCheck={toggleCheck}
              onQueueToggle={handleQueueToggle}
              onStarToggle={handleStarToggle}
              onArchiveChange={() => fetchDataPreservingScroll()}
              onStatusChange={handleStatusChange}
              onPromote={handlePromote}
              onLoadMore={handleLoadMore}
              hasMore={!!data && data.items.length < data.total}
              isLoadingMore={isLoadingMore}
              total={data?.total ?? 0}
              scrollRef={gridRef}
              onVirtualizerReady={(fn) => { scrollToIdRef.current = fn }}
              inlineCoverUpload={activeTab === 'missing-cover' ? {
                uploadedCovers,
                acceptedCovers,
                onUploaded: handleCoverUploaded,
                onAccepted: handleCoverAccepted,
                onDeleted: handleCoverDeleted,
                onRotated: handleCoverRotated,
              } : undefined}
            />
          )}
        </div>

        {/* Slide-out detail panel (hidden on cover-baskets tab) */}
        {activeTab !== 'cover-baskets' && <StagingSetSlidePanel
          stagingSet={selectedSet}
          isOpen={isPanelOpen}
          onClose={() => setSelectedId(null)}
          onStatusChange={handleStatusChange}
          onPromote={handlePromote}
          onFieldUpdate={handleFieldUpdate}
          onRefresh={() => fetchDataPreservingScroll()}
          isProcessing={isProcessing}
        />}
      </div>

      {/* Bulk action bar */}
      {isMultiSelectMode && checkedIds.size > 0 && (
        <div className="flex shrink-0 items-center gap-3 border-t border-border/50 bg-muted/50 px-4 py-2">
          <button
            onClick={selectAll}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            {checkedIds.size === data?.items.length ? 'Deselect all' : 'Select all'}
          </button>
          <span className="text-xs font-medium">{checkedIds.size} selected</span>
          {/* Tags go on the archive folder of each set (ADR-0034) */}
          <BulkTagControls entityType="ARCHIVE_FOLDER" entityIds={checkedFolderIds} />
          {checkedIds.size > checkedFolderIds.length && (
            <span className="text-[11px] text-muted-foreground" title="Tags live on the archive folder — link a folder to tag these">
              {checkedIds.size - checkedFolderIds.length} without folder — not tagged
            </span>
          )}
          <div className="ml-auto flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => handleBulkStatus('APPROVED')} disabled={isProcessing}>
              <Check size={14} /> Approve
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleBulkStatus('INACTIVE')} disabled={isProcessing}>
              <Archive size={14} /> Inactive
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleBulkStatus('SKIPPED')} disabled={isProcessing}>
              <X size={14} /> Skip
            </Button>
            <Button size="sm" onClick={handleBulkPromote} disabled={isProcessing}>
              {isProcessing ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              Promote
            </Button>
          </div>
        </div>
      )}

      {/* Batch cover upload */}
      <BatchCoverUploadSheet
        open={batchSheetOpen}
        onClose={() => setBatchSheetOpen(false)}
        missingSets={data?.items.filter((s) => (!s.coverImageUrl || !s.coverImageUrl.includes('/staging/')) && !uploadedCovers.has(s.id)) ?? []}
        onBatchUploaded={(results) => {
          for (const { id, url } of results) handleCoverUploaded(id, url)
          setBatchSheetOpen(false)
        }}
      />

      <CreateKnownSetSheet
        open={createKnownSetOpen}
        onOpenChange={setCreateKnownSetOpen}
        onCreated={() => fetchDataPreservingScroll(false)}
      />
    </div>
  )
}
