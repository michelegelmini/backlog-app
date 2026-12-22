import { describe, expect, it } from 'vitest'
import { isoDurationToMinutes, mergeImport, neverOpened, normTitle, snapshotOf, type Imported } from './merge'
import { playInYear, summary, wrap } from './stats'
import type { Item, Snapshot } from './types'

const g = (o: Partial<Imported> & { id: string }): Imported => ({ title: o.id, platform: 'steam', minutes: 0, ext: {}, ...o })

describe('mergeImport', () => {
  it('nuovo gioco mai aperto → backlog, mai aperto', () => {
    const c = mergeImport({}, [g({ id: 'steam-1' })], '2026-12-22', 1)
    expect(c['steam-1'].status).toBe('backlog')
    expect(neverOpened(c['steam-1'])).toBe(true)
  })
  it('giocato negli ultimi 30 giorni → in corso', () => {
    const c = mergeImport({}, [g({ id: 'steam-2', minutes: 300, lastPlayed: '2026-12-10' })], '2026-12-22', 1)
    expect(c['steam-2'].status).toBe('playing')
  })
  it('giocato tanto tempo fa → backlog da smistare', () => {
    const c = mergeImport({}, [g({ id: 'steam-3', minutes: 300, lastPlayed: '2024-01-10' })], '2026-12-22', 1)
    expect(c['steam-3'].status).toBe('backlog')
  })
  it('lo stato scelto da Michele non cambia, le ore sì', () => {
    const old: Item = { id: 'steam-4', kind: 'game', title: 'X', status: 'done', statusByUser: true, minutes: 100, addedAt: '2026-01-01', t: 0 }
    const c = mergeImport({ 'steam-4': old }, [g({ id: 'steam-4', minutes: 160 })], '2026-12-22', 5)
    expect(c['steam-4'].status).toBe('done')
    expect(c['steam-4'].minutes).toBe(160)
  })
  it('backlog automatico che cresce → in corso', () => {
    const old: Item = { id: 'steam-5', kind: 'game', title: 'X', status: 'backlog', minutes: 0, addedAt: '2026-01-01', t: 0 }
    const c = mergeImport({ 'steam-5': old }, [g({ id: 'steam-5', minutes: 30 })], '2026-12-22', 5)
    expect(c['steam-5'].status).toBe('playing')
    expect(c['steam-5'].startedAt).toBe('2026-12-22')
  })
  it('niente cambiato → niente da salvare', () => {
    const old: Item = { id: 'steam-6', kind: 'game', title: 'X', status: 'backlog', minutes: 50, addedAt: '2026-01-01', ext: {}, t: 0 }
    expect(mergeImport({ 'steam-6': old }, [g({ id: 'steam-6', minutes: 50 })])).toEqual({})
  })
})

describe('utilità', () => {
  it('durata PSN', () => {
    expect(isoDurationToMinutes('PT228H56M33S')).toBe(228 * 60 + 57)
    expect(isoDurationToMinutes('PT45M')).toBe(45)
    expect(isoDurationToMinutes('P1DT2H')).toBe(1560)
    expect(isoDurationToMinutes('boh')).toBe(0)
  })
  it('titoli normalizzati', () => {
    expect(normTitle('Ghost of Tsushima™ Director’s Cut')).toBe(normTitle('Ghost of Tsushima'))
  })
})

describe('statistiche', () => {
  const items: Record<string, Item> = {
    a: { id: 'a', kind: 'game', title: 'A', platform: 'steam', status: 'playing', minutes: 600, addedAt: '2026-01-01', genres: ['RPG'], t: 0 },
    b: { id: 'b', kind: 'game', title: 'B', platform: 'ps5', status: 'done', minutes: 120, finishedAt: '2027-02-10', addedAt: '2027-01-02', t: 0 },
    f: { id: 'f', kind: 'film', title: 'F', status: 'done', finishedAt: '2027-03-01', addedAt: '2027-03-01', t: 0 },
  }
  const snaps: Snapshot[] = [
    { date: '2026-12-31', minutes: { a: 100 } },
    { date: '2027-01-15', minutes: { a: 160, b: 0 } },
    { date: '2027-02-10', minutes: { a: 160, b: 120 } },
    { date: '2027-02-11', minutes: { a: 150, b: 120 } }, // un calo non toglie ore
  ]
  it('ore per mese e per gioco dalle differenze', () => {
    const p = playInYear(snaps, items, 2027)
    expect(p.byMonth[0]).toBe(60)
    expect(p.byMonth[1]).toBe(120)
    expect(p.byGame).toEqual({ a: 60, b: 120 })
    expect(p.byPlatform).toEqual({ steam: 60, ps5: 120 })
  })
  it('riepilogo e Wrap', () => {
    const p = playInYear(snaps, items, 2027)
    const s = summary(items, p, 2027)
    expect(s.finished).toEqual({ games: 1, films: 1, series: 0 })
    expect(s.hours).toBe(3)
    const w = wrap(items, snaps, 2027)
    expect(w[0].big).toBe('3')
    expect(w[1].title).toBe('B')
  })
  it('istantanea solo dei giochi con ore', () => {
    expect(snapshotOf(items, '2027-01-01').minutes).toEqual({ a: 600, b: 120 })
  })
})
