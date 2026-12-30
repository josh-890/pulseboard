// The Shopping List's order (2026-12-30, agreed with the user): one group per channel — the shop you buy in, one
// channel after the other. Groups holding a ★ come first, then the ones with the most open sets, then by name.
// Inside a group: ★ first, then by release date (oldest first, undated last); bought sets sink to the end, greyed,
// until the archive takes them.
// Pure — shared by the page and its tests.

export type ShoppingOrderItem = {
  id: string
  starred: boolean
  releaseDate: Date | string | null
  purchasedAt: Date | string | null
  channel: { key: string; name: string }
}

export type ShoppingGroup<T extends ShoppingOrderItem> = {
  key: string
  name: string
  /** not bought yet, in order */
  open: T[]
  /** bought, waiting for the archive */
  bought: T[]
  stars: number
}

const time = (d: Date | string | null): number | null => (d == null ? null : new Date(d).getTime())

function byDate(a: ShoppingOrderItem, b: ShoppingOrderItem): number {
  const da = time(a.releaseDate)
  const db = time(b.releaseDate)
  if (da !== db) {
    if (da == null) return 1
    if (db == null) return -1
    return da - db
  }
  return a.id.localeCompare(b.id)
}

export function groupShoppingList<T extends ShoppingOrderItem>(items: readonly T[]): ShoppingGroup<T>[] {
  const groups = new Map<string, ShoppingGroup<T>>()
  for (const item of items) {
    let g = groups.get(item.channel.key)
    if (!g) {
      g = { key: item.channel.key, name: item.channel.name, open: [], bought: [], stars: 0 }
      groups.set(item.channel.key, g)
    }
    if (item.purchasedAt) g.bought.push(item)
    else {
      g.open.push(item)
      if (item.starred) g.stars++
    }
  }
  for (const g of groups.values()) {
    g.open.sort((a, b) => Number(b.starred) - Number(a.starred) || byDate(a, b))
    g.bought.sort((a, b) => (time(a.purchasedAt) ?? 0) - (time(b.purchasedAt) ?? 0) || byDate(a, b))
  }
  return [...groups.values()].sort(
    (a, b) =>
      Number(b.stars > 0) - Number(a.stars > 0) ||
      b.open.length - a.open.length ||
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  )
}

/** Days a settled set stays under "Recently done" */
export const RECENTLY_DONE_DAYS = 14

/** ★ is mediaPriority 1; the retired P2 / P3 read as no star */
export const isStarred = (mediaPriority: number | null | undefined): boolean => mediaPriority === 1
