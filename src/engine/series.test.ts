import { describe, expect, it } from 'vitest'
import { applyShow, seasonsOf, seenBy } from './series'
import type { Item } from './types'

const base: Item = { id: 'series-x', kind: 'series', title: 'X', status: 'done', addedAt: '2026-12-25', t: 0 }

describe('serie', () => {
  it('conta solo gli episodi già usciti e non gli speciali', () => {
    expect(seasonsOf([{ season: 1, number: 1, airdate: '2020-01-01' }, { season: 1, number: null, airdate: '2020-01-02' }, { season: 2, number: 1, airdate: '2030-01-01' }, { season: 2, number: 2, airdate: '' }], '2026-12-25')).toEqual([1])
  })
  it('regole dei visti', () => {
    expect(seenBy('all', [10, 10, 8])).toBe(28)
    expect(seenBy({ upTo: 2 }, [10, 10, 8])).toBe(20)
    expect(seenBy({ allBut: 1 }, [10, 10, 8])).toBe(20)
    expect(seenBy('none', [10])).toBe(0)
  })
  it('la regola vale una volta, poi i nuovi episodi diventano avviso', () => {
    const first = applyShow({ ...base, ext: { seenRule: 'all' } }, { id: 1, name: 'X', seasons: [10, 10] })
    expect(first.patch.ep).toEqual({ seen: 20, total: 20 })
    expect(first.fresh).toBe(0)
    expect(first.patch.ext?.seenRule).toBeUndefined()
    const later = applyShow({ ...base, ...first.patch } as Item, { id: 1, name: 'X', seasons: [10, 11] })
    expect(later.patch.ep).toEqual({ seen: 20, total: 21 })
    expect(later.fresh).toBe(1)
    expect(later.patch.status).toBeUndefined() // lo stato scelto da Michele non cambia
  })
})

import { isSeen, seasonSeen, setSeason, toggleEp } from './series'
describe('episodi uno per uno', () => {
  const s: Item = { ...base, seasons: [3, 2], ep: { seen: 4, total: 5 } }
  it('senza mappa vale il conteggio in ordine', () => {
    expect(isSeen(s, 1, 3)).toBe(true); expect(isSeen(s, 2, 1)).toBe(true); expect(isSeen(s, 2, 2)).toBe(false)
  })
  it('un episodio in ordine sparso', () => {
    const p = toggleEp(s, 1, 2)
    expect(p.epMap).toEqual({ 1: '101', 2: '10' })
    expect(p.ep?.seen).toBe(3)
    const q = toggleEp({ ...s, ...p } as Item, 2, 2)
    expect(q.ep?.seen).toBe(4)
    expect(seasonSeen({ ...s, ...q } as Item, 2)).toBe(2)
  })
  it('stagione intera', () => {
    expect(setSeason(s, 2, false).ep?.seen).toBe(3)
  })
})
