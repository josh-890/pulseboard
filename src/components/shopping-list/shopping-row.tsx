'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import {
  Check, CheckCircle2, ExternalLink, Film, FolderSearch, MoreHorizontal, StickyNote, Star, Trash2, X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ShoppingItem } from '@/lib/services/shopping-list-service'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { CoverThumbnail } from '@/components/staging-sets/cover-thumbnail'
import { ParticipantAvatar } from '@/components/staging-sets/participant-avatar'
import { ShoppingFolderSearch } from './shopping-folder-search'
import { ShoppingNoteEditor } from './shopping-note-editor'

export type ShoppingRowProps = {
  item: ShoppingItem
  onStar: (item: ShoppingItem) => void
  onPurchased: (item: ShoppingItem) => void
  onRemove: (item: ShoppingItem) => void
  onNote: (item: ShoppingItem, note: string | null) => void
  /** Confirm the proposed archive folder — the set is done */
  onConfirm: (item: ShoppingItem) => Promise<void>
  onReject: (item: ShoppingItem) => Promise<void>
  /** a folder was linked by hand or by the re-match — reload */
  onLinked: () => void
}

const MAX_PERSONS = 3

const isoDay = (d: Date | null) => (d ? new Date(d).toISOString().slice(0, 10) : '????-??-??')

// One set on the Shopping List (2026-12-30, agreed with the user): what the staged view shows of it — cover with the
// big preview, ★, date, the full title, the cast as "Name (ICG-ID)", the image count — without the matching tools.
// "Bought" greys it and sends it to the end of its channel; an archive proposal shows on a bought set at once and on
// an open one behind "In the archive?"; folder search, note, open and remove sit in the ⋯ menu.
export function ShoppingRow({ item, onStar, onPurchased, onRemove, onNote, onConfirm, onReject, onLinked }: ShoppingRowProps) {
  const [imgError, setImgError] = useState(false)
  const [panel, setPanel] = useState<'none' | 'search' | 'note' | 'suggestion'>('none')
  const [pending, startTransition] = useTransition()
  const bought = !!item.purchasedAt
  const href = item.type === 'staging' ? `/staging-sets?select=${item.id}` : `/sets/${item.id}`
  const shown = item.persons.slice(0, MAX_PERSONS)
  const more = item.persons.length - shown.length
  const showSuggestion = !!item.suggestion && (bought || panel === 'suggestion')

  return (
    <li
      data-testid={`shopping-row-${item.id}`}
      data-bought={bought || undefined}
      className={cn(
        'rounded-xl border border-slate-200 bg-white/70 px-3 py-2 shadow-sm backdrop-blur-sm transition-opacity duration-200 dark:border-border/40 dark:bg-card/70',
        bought && 'opacity-60 hover:opacity-90',
        pending && 'opacity-50',
      )}
    >
      <div className="flex gap-3">
        <CoverThumbnail
          coverImageUrl={item.coverUrl}
          title={item.title}
          isVideo={item.isVideo}
          imgError={imgError}
          onImgError={() => setImgError(true)}
        />

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {/* Line 1: ★ · date · video — bought · ⋯ */}
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <button
              type="button"
              onClick={() => onStar(item)}
              disabled={bought}
              aria-pressed={item.starred}
              aria-label={item.starred ? 'Must buy — take the star away' : 'Mark as must buy'}
              title={item.starred ? 'Must buy — click to take the star away' : 'Mark as must buy (★)'}
              data-testid="shopping-star"
              className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none',
                item.starred ? 'text-amber-500 hover:bg-amber-500/15' : 'text-muted-foreground/40 hover:bg-muted hover:text-amber-500',
              )}
            >
              <Star size={14} className={item.starred ? 'fill-current' : ''} />
            </button>
            <span className="whitespace-nowrap font-mono tabular-nums">{isoDay(item.releaseDate)}</span>
            {item.isVideo && <Film size={12} className="text-violet-400" aria-label="Video" />}
            <span className="flex-1" />
            <button
              type="button"
              onClick={() => onPurchased(item)}
              aria-pressed={bought}
              data-testid="shopping-bought"
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                bought
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-400'
                  : 'border-slate-200 text-muted-foreground hover:border-emerald-500/50 hover:text-foreground dark:border-border/60',
              )}
            >
              <span
                className={cn(
                  'flex h-3.5 w-3.5 items-center justify-center rounded-sm border',
                  bought ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-muted-foreground/50',
                )}
                aria-hidden="true"
              >
                {bought && <Check size={10} strokeWidth={3} />}
              </span>
              Bought
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`More for ${item.title}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <MoreHorizontal size={15} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setPanel((p) => (p === 'search' ? 'none' : 'search'))}>
                  <FolderSearch size={14} /> Find in archive…
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setPanel((p) => (p === 'note' ? 'none' : 'note'))}>
                  <StickyNote size={14} /> {item.notes ? 'Edit note' : 'Add note'}
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={href}>
                    <ExternalLink size={14} /> {item.type === 'staging' ? 'Open in staged view' : 'Open the set'}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => onRemove(item)} className="text-red-600 focus:text-red-600 dark:text-red-400">
                  <Trash2 size={14} /> Remove from list
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Line 2: the full title */}
          <p className="break-words text-sm font-medium leading-snug" data-testid="shopping-title">{item.title}</p>

          {/* Line 3: the cast and the image count */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {shown.map((p) => (
              <span key={p.icgId} className="inline-flex min-w-0 items-center gap-1.5" title={`${p.name} (${p.icgId})`}>
                <ParticipantAvatar p={p} size="sm" />
                <span className="truncate">
                  {p.name} <span className="text-muted-foreground/70">({p.icgId})</span>
                </span>
              </span>
            ))}
            {more > 0 && (
              <span title={item.persons.slice(MAX_PERSONS).map((p) => `${p.name} (${p.icgId})`).join(', ')}>+{more}</span>
            )}
            {item.imageCount != null && <span className="tabular-nums">{item.imageCount} images</span>}
          </div>

          {/* A note, if any */}
          {item.notes && panel !== 'note' && (
            <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
              <StickyNote size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="break-words">{item.notes}</span>
            </p>
          )}

          {/* An archive proposal: at once on a bought set, behind "In the archive?" on an open one */}
          {item.suggestion && !showSuggestion && (
            <button
              type="button"
              onClick={() => setPanel('suggestion')}
              data-testid="shopping-in-archive"
              className="inline-flex w-fit items-center gap-1.5 rounded-md text-xs text-amber-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-amber-400"
            >
              <FolderSearch size={12} aria-hidden="true" /> In the archive already?
            </button>
          )}
          {item.suggestion && showSuggestion && (
            <div
              className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-2.5 py-1.5"
              data-testid="shopping-suggestion"
            >
              <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                <FolderSearch size={12} aria-hidden="true" /> Archive proposal
              </span>
              <span className="min-w-0 flex-1 break-all font-mono text-[11px] text-muted-foreground" title={item.suggestion.fullPath}>
                {item.suggestion.fullPath}
                {item.suggestion.fileCount != null && <> · {item.suggestion.fileCount} files</>}
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => startTransition(() => onConfirm(item))}
                  className="flex items-center gap-1 rounded bg-green-500/15 px-2 py-1 text-[11px] font-semibold text-green-700 transition-colors hover:bg-green-500/30 disabled:opacity-50 dark:text-green-400"
                >
                  <CheckCircle2 size={11} /> Confirm
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => startTransition(() => onReject(item))}
                  className="flex items-center gap-1 rounded bg-red-500/10 px-2 py-1 text-[11px] font-semibold text-red-600 transition-colors hover:bg-red-500/20 disabled:opacity-50 dark:text-red-400"
                >
                  <X size={11} /> Reject
                </button>
              </span>
            </div>
          )}

          {panel === 'note' && (
            <ShoppingNoteEditor
              itemId={item.id}
              type={item.type}
              initialNote={item.notes}
              onSaved={(note) => { onNote(item, note); setPanel('none') }}
            />
          )}
          {panel === 'search' && (
            <div>
              <ShoppingFolderSearch item={item} onLinked={onLinked} />
              <button
                type="button"
                onClick={() => setPanel('none')}
                className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
              >
                <X size={10} aria-hidden="true" /> Close
              </button>
            </div>
          )}
        </div>
      </div>
    </li>
  )
}
