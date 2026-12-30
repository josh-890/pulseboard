'use client'

import { useEffect, useState } from 'react'
import { Check, ChevronsUpDown, Radio, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { EntityBrand } from '@/lib/brand-mark'
import { EntityMark } from '@/components/shared/entity-mark'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

type ChannelOption = { id: string; name: string; shortName: string | null; count: number; brand: EntityBrand }

export type StagingChannelFilterProps = {
  value: string[]
  /** a deep-linked channel's name, until the list has loaded */
  fallbackLabel?: string
  onChange: (ids: string[]) => void
}

const fmt = new Intl.NumberFormat('en-US')

// The staged view's Channel filter (2026-12-30, agreed with the user): type to find a channel (name or short name),
// tick several; each picked channel stands as a chip with ×. The list (with each channel's count of staged sets)
// loads once, on first open or when a channel is already picked.
export function StagingChannelFilter({ value, fallbackLabel, onChange }: StagingChannelFilterProps) {
  const [open, setOpen] = useState(false)
  const [options, setOptions] = useState<ChannelOption[] | null>(null)
  const [failed, setFailed] = useState(false)
  const need = open || value.length > 0

  useEffect(() => {
    if (!need || options || failed) return
    let alive = true
    fetch('/api/staging-sets/channels')
      .then((r) => (r.ok ? (r.json() as Promise<ChannelOption[]>) : Promise.reject(new Error(String(r.status)))))
      .then((o) => alive && setOptions(o))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [need, options, failed])

  const byId = new Map((options ?? []).map((o) => [o.id, o]))
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])
  const picked = (options ?? []).filter((o) => value.includes(o.id))

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls="staging-channel-filter-list"
            aria-label="Filter by channel"
            data-testid="staging-channel-filter"
            className={cn(
              'flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              value.length > 0
                ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-400'
                : 'border-slate-200 bg-slate-50 text-muted-foreground hover:bg-slate-100 hover:text-foreground dark:border-border/50 dark:bg-muted/50 dark:hover:bg-muted',
            )}
          >
            <Radio size={10} aria-hidden="true" />
            Channel{value.length > 1 && <span className="tabular-nums"> · {value.length}</span>}
            <ChevronsUpDown size={10} className="opacity-60" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-0" align="start">
          <Command
            filter={(itemValue, search) => {
              const o = byId.get(itemValue)
              const hay = `${o?.name ?? ''} ${o?.shortName ?? ''}`.toLowerCase()
              return hay.includes(search.trim().toLowerCase()) ? 1 : 0
            }}
          >
            <CommandInput placeholder="Find a channel…" />
            <CommandList id="staging-channel-filter-list" className="max-h-72">
              {failed ? (
                <div className="py-6 text-center text-xs text-red-500">Could not load the channels.</div>
              ) : !options ? (
                <div className="py-6 text-center text-xs text-muted-foreground">Loading…</div>
              ) : (
                <>
                  <CommandEmpty>No channel found.</CommandEmpty>
                  <CommandGroup>
                    {options.map((o) => {
                      const on = value.includes(o.id)
                      return (
                        <CommandItem key={o.id} value={o.id} onSelect={() => toggle(o.id)} className="gap-2" data-testid={`staging-channel-option-${o.name}`}>
                          <Check size={14} className={cn('shrink-0', on ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
                          <EntityMark brand={o.brand} variant="tile" size="xs" />
                          <span className="min-w-0 flex-1 truncate">{o.name}</span>
                          <span className="text-[10px] tabular-nums text-muted-foreground">{fmt.format(o.count)}</span>
                        </CommandItem>
                      )
                    })}
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {(picked.length > 0 ? picked.map((o) => ({ id: o.id, label: o.name })) : value.map((id) => ({ id, label: value.length === 1 ? (fallbackLabel ?? '…') : '…' }))).map(
        (c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onChange(value.filter((v) => v !== c.id))}
            aria-label={`Remove channel filter ${c.label}`}
            className="flex items-center gap-1.5 rounded-full border border-sky-500/50 bg-sky-500/15 px-2.5 py-1 text-xs text-sky-700 transition-colors hover:bg-sky-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-sky-400"
          >
            {c.label}
            <X size={10} aria-hidden="true" />
          </button>
        ),
      )}
    </>
  )
}
