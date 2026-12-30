import { describe, expect, it } from 'vitest'
import { groupShoppingList, isStarred } from '../shopping-list'

const item = (id: string, ch: string, o: { star?: boolean; date?: string | null; bought?: string } = {}) => ({
  id,
  starred: !!o.star,
  releaseDate: o.date === undefined ? '2024-01-01' : o.date,
  purchasedAt: o.bought ?? null,
  channel: { key: ch, name: ch },
})

describe('groupShoppingList', () => {
  it('groups by channel: ★ groups first, then most open, then name', () => {
    const groups = groupShoppingList([
      item('a1', 'Alpha'),
      item('b1', 'Beta'),
      item('b2', 'Beta'),
      item('c1', 'Gamma', { star: true }),
      item('d1', 'Delta'),
    ])
    expect(groups.map((g) => g.name)).toEqual(['Gamma', 'Beta', 'Alpha', 'Delta'])
    expect(groups[0].stars).toBe(1)
  })

  it('inside a group: ★ first, then by date, undated last; bought apart', () => {
    const [g] = groupShoppingList([
      item('x', 'A', { date: null }),
      item('y', 'A', { date: '2024-05-01' }),
      item('z', 'A', { date: '2024-01-01' }),
      item('s', 'A', { star: true, date: '2025-01-01' }),
      item('b', 'A', { bought: '2026-12-30' }),
    ])
    expect(g.open.map((i) => i.id)).toEqual(['s', 'z', 'y', 'x'])
    expect(g.bought.map((i) => i.id)).toEqual(['b'])
  })

  it('bought sets do not count towards the order, nor a bought ★', () => {
    const groups = groupShoppingList([
      item('a1', 'A', { bought: '2026-12-30', star: true }),
      item('a2', 'A', { bought: '2026-12-30' }),
      item('b1', 'B'),
    ])
    expect(groups.map((g) => g.name)).toEqual(['B', 'A'])
    expect(groups[1].stars).toBe(0)
  })

  it('★ is priority 1 only', () => {
    expect([1, 2, 3, null].map(isStarred)).toEqual([true, false, false, false])
  })
})
