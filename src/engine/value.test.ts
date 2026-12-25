import { describe, expect, test } from 'vitest'
import type { Item } from './types'
import { costOf, hoursTo, libraryValue, perHour } from './value'

const g = (id: string, o: Partial<Item>): Item => ({ id, kind: 'game', title: id, status: 'backlog', addedAt: '2026-01-01', t: 0, platform: 'steam', ...o })

describe('valore', () => {
  test('pagato a mano vince sul prezzo dello store, gratis = 0', () => {
    expect(costOf(g('a', { store: { list: 2999, at: 'x' }, price: 5 }))).toBe(500)
    expect(costOf(g('b', { store: { free: true, at: 'x' } }))).toBe(0)
    expect(costOf(g('c', {}))).toBeUndefined()
  })
  test('costo per ora solo da mezz\'ora in su', () => {
    expect(perHour(g('a', { store: { list: 2000, at: 'x' }, minutes: 600 }))).toBe(200)
    expect(perHour(g('a', { store: { list: 2000, at: 'x' }, minutes: 10 }))).toBeUndefined()
  })
  test('ore per arrivare a 1 € l\'ora', () => {
    expect(hoursTo(g('a', { store: { list: 2000, at: 'x' }, minutes: 600 }))).toBe(10)
    expect(hoursTo(g('a', { store: { list: 2000, at: 'x' }, minutes: 3000 }))).toBe(0)
  })
  test('libreria: totali, mai aperti, fasce', () => {
    const v = libraryValue({
      a: g('a', { store: { list: 2000, now: 1000, at: 'x' }, minutes: 2400 }), // 0,50 €/h
      b: g('b', { store: { list: 6000, at: 'x' }, minutes: 60 }), // 60 €/h
      c: g('c', { store: { list: 1500, at: 'x' } }), // mai aperto
      d: g('d', { store: { free: true, at: 'x' }, minutes: 600 }),
      e: g('e', {}),
      f: g('f', { status: 'hidden', store: { list: 9999, at: 'x' } }),
    })
    expect(v.spent).toBe(9500)
    expect(v.nowValue).toBe(8500)
    expect(v.unplayed).toEqual({ n: 1, value: 1500 })
    expect(v.free).toEqual({ n: 1, hours: 10 })
    expect(v.unknown).toBe(1)
    expect(v.tiers.map((t) => t.n)).toEqual([1, 0, 1])
    expect(v.best[0].id).toBe('a')
    expect(v.worst).toEqual([])
  })
})
