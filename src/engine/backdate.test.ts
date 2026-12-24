import { describe, expect, it } from 'vitest'
import { backdateSnaps } from './merge'
import type { Snapshot } from './types'

describe('backdateSnaps', () => {
  it('sposta al giorno giusto le ore arrivate in ritardo dalla Deck', () => {
    const snaps: Snapshot[] = [
      { date: '2026-12-22', minutes: { 'steam-1': 100, 'psn-x': 50 } },
      { date: '2026-12-23', minutes: { 'steam-1': 100, 'psn-x': 50 } },
      { date: '2026-12-24', minutes: { 'steam-1': 220, 'steam-1#deck': 120, 'psn-x': 50 } },
    ]
    const { put, delta } = backdateSnaps(snaps, '2026-12-09', '2026-12-24')
    expect(delta).toEqual({ 'steam-1': 120, 'steam-1#deck': 120 })
    const by = Object.fromEntries(put.map((s) => [s.date, s.minutes]))
    expect(by['2026-12-08']['steam-1']).toBe(100)
    expect(by['2026-12-09']['steam-1']).toBe(220)
    expect(by['2026-12-22']['steam-1']).toBe(220)
    expect(by['2026-12-23']['steam-1#deck']).toBe(120)
    expect(by['2026-12-24']).toBeUndefined()
  })
  it('niente da fare se non è cambiato nulla', () => {
    const s = [{ date: '2026-12-23', minutes: { 'steam-1': 5 } }, { date: '2026-12-24', minutes: { 'steam-1': 5 } }]
    expect(backdateSnaps(s, '2026-12-09', '2026-12-24').put).toEqual([])
  })
})
