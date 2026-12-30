'use client'

import Link from 'next/link'
import { ChevronDown, ExternalLink, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ShoppingGroup } from '@/lib/shopping-list'
import type { ShoppingItem } from '@/lib/services/shopping-list-service'
import { EntityMark } from '@/components/shared/entity-mark'
import { ShoppingRow, type ShoppingRowProps } from './shopping-row'

export type ShoppingGroupSectionProps = {
  group: ShoppingGroup<ShoppingItem>
  collapsed: boolean
  onToggle: () => void
} & Omit<ShoppingRowProps, 'item'>

const fmt = new Intl.NumberFormat('en-US')

// One channel of the Shopping List — the shop you buy in (2026-12-30): its mark, name, what is open and bought, the
// images to come, the ★ count, the channel page and its website; open sets first, bought ones greyed at the end.
export function ShoppingGroupSection({ group, collapsed, onToggle, ...rowProps }: ShoppingGroupSectionProps) {
  const first = group.open[0] ?? group.bought[0]
  const channel = first?.channel
  const images = group.open.reduce((n, i) => n + (i.imageCount ?? 0), 0)
  const bodyId = `shopping-group-${group.key}`

  return (
    <section
      id={`channel-${group.key}`}
      data-testid={`shopping-group-${group.name}`}
      className="scroll-mt-28 rounded-2xl border border-slate-200 bg-white/40 backdrop-blur-sm dark:border-border/40 dark:bg-card/30"
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-controls={bodyId}
          className="flex min-w-0 flex-1 basis-48 items-center gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronDown
            size={16}
            className={cn('shrink-0 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none', collapsed && '-rotate-90')}
            aria-hidden="true"
          />
          {channel?.brand && <EntityMark brand={channel.brand} variant="tile" size="sm" />}
          <h2 className="truncate text-base font-semibold">{group.name}</h2>
          {group.stars > 0 && (
            <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-amber-600 dark:text-amber-400" title={`${group.stars} must buy`}>
              <Star size={12} className="fill-current" aria-hidden="true" />
              {group.stars}
            </span>
          )}
        </button>
        <span className="text-xs tabular-nums text-muted-foreground" data-testid="shopping-group-counts">
          {group.open.length} open
          {group.bought.length > 0 && <> · {group.bought.length} bought</>}
          {images > 0 && <> · {fmt.format(images)} images</>}
        </span>
        <span className="flex items-center gap-2 text-xs">
          {channel?.id && (
            <Link href={`/channels/${channel.id}`} className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
              Channel
            </Link>
          )}
          {channel?.url && (
            <a
              href={channel.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              Website <ExternalLink size={11} aria-hidden="true" />
            </a>
          )}
        </span>
      </header>
      {!collapsed && (
        <ul id={bodyId} className="flex flex-col gap-2 px-3 pb-3">
          {[...group.open, ...group.bought].map((item) => (
            <ShoppingRow key={`${item.type}:${item.id}`} item={item} {...rowProps} />
          ))}
        </ul>
      )}
    </section>
  )
}
