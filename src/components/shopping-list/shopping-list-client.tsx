'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { CheckCircle2, ChevronDown, ShoppingCart, Star } from 'lucide-react'
import { cn, formatRelativeTime } from '@/lib/utils'
import { groupShoppingList, RECENTLY_DONE_DAYS } from '@/lib/shopping-list'
import type { ShoppingItem } from '@/lib/services/shopping-list-service'
import {
  confirmArchiveFolderLinkAction,
  rejectArchiveSuggestionAction,
  setShoppingPurchasedAction,
  setShoppingStarAction,
  toggleMediaQueueAction,
} from '@/lib/actions/archive-actions'
import { ShoppingGroupSection } from './shopping-group'

export type ShoppingListClientProps = {
  open: ShoppingItem[]
  done: ShoppingItem[]
}

const COLLAPSE_KEY = 'shopping-list-collapsed'
const fmt = new Intl.NumberFormat('en-US')
const same = (a: ShoppingItem, b: ShoppingItem) => a.id === b.id && a.type === b.type

function readCollapsed(): Set<string> {
  try {
    const raw = localStorage.getItem(COLLAPSE_KEY)
    return new Set(raw ? (JSON.parse(raw) as string[]) : [])
  } catch {
    return new Set()
  }
}

// The Shopping List (rebuilt 2026-12-30 with the user): one group per channel — buy channel after channel. ★ groups
// first, then the most open sets; channel chips on top jump to a group and filter; "Bought" waits for the archive,
// which settles the set by itself ("Recently done", 14 days, at the bottom).
export function ShoppingListClient({ open: initialOpen, done: initialDone }: ShoppingListClientProps) {
  const router = useRouter()
  const [items, setItems] = useState(initialOpen)
  const [done, setDone] = useState(initialDone)
  const [only, setOnly] = useState<Set<string>>(new Set())
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  // per browser, after hydration (the server knows nothing of it)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring a stored per-browser view state once
    setCollapsed(readCollapsed())
  }, [])
  const [doneOpen, setDoneOpen] = useState(false)

  // a server refresh (after linking) brings new props — take them over
  const [seen, setSeen] = useState({ initialOpen, initialDone })
  if (seen.initialOpen !== initialOpen || seen.initialDone !== initialDone) {
    setSeen({ initialOpen, initialDone })
    setItems(initialOpen)
    setDone(initialDone)
  }

  const groups = useMemo(() => groupShoppingList(items), [items])
  const shown = only.size > 0 ? groups.filter((g) => only.has(g.key)) : groups
  const openCount = items.filter((i) => !i.purchasedAt).length
  const boughtCount = items.length - openCount
  const openChannels = groups.filter((g) => g.open.length > 0).length
  const images = items.filter((i) => !i.purchasedAt).reduce((n, i) => n + (i.imageCount ?? 0), 0)

  const patch = (item: ShoppingItem, change: Partial<ShoppingItem>) =>
    setItems((prev) => prev.map((i) => (same(i, item) ? { ...i, ...change } : i)))

  const toggleCollapsed = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      try {
        localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...next]))
      } catch {}
      return next
    })

  const toggleOnly = (key: string) =>
    setOnly((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const onStar = (item: ShoppingItem) => {
    patch(item, { starred: !item.starred })
    void setShoppingStarAction(item.id, item.type, !item.starred)
  }

  const onPurchased = (item: ShoppingItem) => {
    const bought = !item.purchasedAt
    patch(item, { purchasedAt: bought ? new Date() : null })
    void setShoppingPurchasedAction(item.id, item.type, bought)
    if (bought) {
      toast(`Bought: ${item.title}`, {
        action: {
          label: 'Undo',
          onClick: () => {
            patch(item, { purchasedAt: null })
            void setShoppingPurchasedAction(item.id, item.type, false)
          },
        },
      })
    }
  }

  const onRemove = (item: ShoppingItem) => {
    setItems((prev) => prev.filter((i) => !same(i, item)))
    void toggleMediaQueueAction(item.id, item.type)
    toast(`Removed from the list: ${item.title}`)
  }

  const onNote = (item: ShoppingItem, note: string | null) => patch(item, { notes: note })

  const onConfirm = async (item: ShoppingItem) => {
    if (!item.suggestion) return
    const res = await confirmArchiveFolderLinkAction(item.suggestion.folderId, item.id, item.type)
    if (!res.success) {
      toast.error(res.error ?? 'Could not link the folder')
      return
    }
    setItems((prev) => prev.filter((i) => !same(i, item)))
    setDone((prev) => [{ ...item, doneAt: new Date(), suggestion: null }, ...prev])
    toast.success(`In the archive — done: ${item.title}`)
  }

  const onReject = async (item: ShoppingItem) => {
    if (!item.suggestion) return
    await rejectArchiveSuggestionAction(item.suggestion.folderId)
    patch(item, { suggestion: null })
  }

  const rowHandlers = { onStar, onPurchased, onRemove, onNote, onConfirm, onReject, onLinked: () => router.refresh() }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <ShoppingCart size={22} aria-hidden="true" /> Shopping List
          </h1>
          <p className="mt-1 text-sm text-muted-foreground" data-testid="shopping-summary">
            {openCount} to buy in {openChannels} {openChannels === 1 ? 'channel' : 'channels'} · {fmt.format(images)} images
            {boughtCount > 0 && <> · {boughtCount} bought, waiting for the archive</>}
          </p>
        </div>
      </header>

      {groups.length > 0 && (
        <nav aria-label="Channels" className="sticky top-0 z-10 -mx-1 flex flex-wrap gap-1.5 bg-background/95 px-1 py-2 backdrop-blur-sm">
          <button
            type="button"
            onClick={() => setOnly(new Set())}
            aria-pressed={only.size === 0}
            className={cn(
              'rounded-full border px-2.5 py-1 text-xs transition-colors',
              only.size === 0
                ? 'border-primary/50 bg-primary/15 text-foreground'
                : 'border-slate-200 bg-slate-50 text-muted-foreground hover:text-foreground dark:border-border/50 dark:bg-muted/50',
            )}
          >
            All
          </button>
          {groups.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => toggleOnly(g.key)}
              aria-pressed={only.has(g.key)}
              data-testid={`shopping-chip-${g.name}`}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors',
                only.has(g.key)
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-400'
                  : 'border-slate-200 bg-slate-50 text-muted-foreground hover:text-foreground dark:border-border/50 dark:bg-muted/50',
              )}
            >
              {g.stars > 0 && <Star size={10} className="fill-current text-amber-500" aria-hidden="true" />}
              {g.name}
              <span className="tabular-nums text-[10px] opacity-70">{g.open.length}</span>
            </button>
          ))}
        </nav>
      )}

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border/60 py-16 text-center text-muted-foreground">
          <ShoppingCart size={28} aria-hidden="true" />
          <p className="text-sm">Nothing to buy.</p>
          <p className="text-xs">Flag a set in the staged view (⚑) to put it here.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {shown.map((g) => (
            <ShoppingGroupSection key={g.key} group={g} collapsed={collapsed.has(g.key)} onToggle={() => toggleCollapsed(g.key)} {...rowHandlers} />
          ))}
        </div>
      )}

      {done.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-border/40" data-testid="shopping-done">
          <button
            type="button"
            onClick={() => setDoneOpen((o) => !o)}
            aria-expanded={doneOpen}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronDown size={16} className={cn('text-muted-foreground transition-transform motion-reduce:transition-none', !doneOpen && '-rotate-90')} aria-hidden="true" />
            <CheckCircle2 size={15} className="text-green-600 dark:text-green-500" aria-hidden="true" />
            Recently done
            <span className="text-xs font-normal text-muted-foreground">
              {done.length} in the last {RECENTLY_DONE_DAYS} days — the archive has them
            </span>
          </button>
          {doneOpen && (
            <ul className="flex flex-col divide-y divide-border/40 px-3 pb-2 text-sm">
              {done.map((i) => (
                <li key={`${i.type}:${i.id}`} className="flex flex-wrap items-baseline gap-x-2 py-1.5" data-testid={`shopping-done-${i.id}`}>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {i.releaseDate ? new Date(i.releaseDate).toISOString().slice(0, 10) : '????-??-??'}
                  </span>
                  <span className="text-xs text-muted-foreground">{i.channel.name}</span>
                  <span className="min-w-0 flex-1 break-words">{i.title}</span>
                  {i.doneAt && <span className="text-xs text-muted-foreground">{formatRelativeTime(new Date(i.doneAt))}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
