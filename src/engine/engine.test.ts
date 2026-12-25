import { describe, expect, it } from 'vitest'
import { cleanupPsn, dedupePsn, isMediaApp, isoDurationToMinutes, mergeImport, neverOpened, normTitle, psnPlatform, snapshotOf, type Imported } from './merge'
import { estimateYear, playInYear, summary, wrap } from './stats'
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

describe('PlayStation', () => {
  it('niente app multimediali', () => {
    expect(isMediaApp('YouTube')).toBe(true)
    expect(isMediaApp('Netflix')).toBe(true)
    expect(isMediaApp('Disney+')).toBe(true)
    expect(isMediaApp('Spotify™')).toBe(true)
    expect(isMediaApp('Nowhere Prophet')).toBe(false)
    expect(isMediaApp('Max Payne 3')).toBe(false)
    expect(isMediaApp('Netflix ')).toBe(true)
    expect(isMediaApp('Assassin\'s Creed IV Black Flag')).toBe(false)
  })
  it('piattaforma dal titleId', () => {
    expect(psnPlatform('CUSA01234_00', 'unknown')).toBe('ps4')
    expect(psnPlatform('PPSA01234_00')).toBe('ps5')
    expect(psnPlatform(undefined, 'PS5')).toBe('ps5')
  })
  it('doppioni: tiene la voce con le ore e toglie YouTube', () => {
    const out = dedupePsn([
      g({ id: 'psn-1', title: "Assassin's Creed® IV Black Flag", platform: 'ps4', minutes: 2580, lastPlayed: '2020-01-01', ext: { psnTitleId: 'CUSA00001_00' } }),
      g({ id: 'psn-CUSA9', title: "Assassin's Creed IV Black Flag", platform: 'ps4', minutes: 0, cover: 'https://x/c.jpg', ext: { psnTitleId: 'CUSA00009_00', psPlus: true } }),
      g({ id: 'psn-yt', title: 'YouTube', platform: 'ps5', minutes: 900 }),
      g({ id: 'psn-2', title: 'Astro Bot', platform: 'ps5', minutes: 0 }),
    ])
    expect(out.map((x) => x.id).sort()).toEqual(['psn-1', 'psn-2'])
    const ac = out.find((x) => x.id === 'psn-1')!
    expect(ac.minutes).toBe(2580)
    expect(ac.cover).toBe('https://x/c.jpg')
    expect(ac.ext?.psPlus).toBe(true)
  })
  it('pulizia: ciò che l\'import non manda più sparisce, le scelte di Michele restano', () => {
    const base = { kind: 'game' as const, status: 'backlog' as const, addedAt: '2026-12-22', t: 0 }
    const items: Record<string, Item> = {
      'psn-1': { ...base, id: 'psn-1', title: 'AC™', platform: 'other', minutes: 100, ext: { psnTitleId: 'CUSA1_00' } },
      'psn-dup': { ...base, id: 'psn-dup', title: 'AC', platform: 'ps4', minutes: 0 },
      'psn-yt': { ...base, id: 'psn-yt', title: 'YouTube', platform: 'ps5', minutes: 900 },
      'psn-mine': { ...base, id: 'psn-mine', title: 'X', platform: 'ps5', minutes: 0, statusByUser: true },
      'steam-1': { ...base, id: 'steam-1', title: 'AC', platform: 'steam', minutes: 0 },
    }
    const c = cleanupPsn(items, [g({ id: 'psn-1', title: 'AC', platform: 'ps4', minutes: 100 })], 9)
    expect(c['psn-dup'].deleted).toBe(true)
    expect(c['psn-yt'].deleted).toBe(true)
    expect(c['psn-mine']).toBeUndefined()
    expect(c['steam-1']).toBeUndefined()
    expect(c['psn-1'].platform).toBe('ps4')
    expect(c['psn-1'].title).toBe('AC')
    expect(cleanupPsn(items, [], 9)).toEqual({})
  })
  it('doppioni con lo stesso codice ma titolo diverso, PS4 + PS5, contenuti extra', () => {
    const out = dedupePsn([
      g({ id: 'psn-201930', title: 'Grand Theft Auto V (PlayStation®5)', platform: 'ps4', minutes: 1152, ext: { psnTitleId: 'CUSA00411_00' } }),
      g({ id: 'psn-CUSA00411_00', title: 'Grand Theft Auto V', platform: 'ps4', minutes: 0, ext: { psnTitleId: 'CUSA00411_00' } }),
      g({ id: 'psn-CUSA16746_00', title: 'It Takes Two', platform: 'ps4', minutes: 0, ext: { psnTitleId: 'CUSA16746_00' } }),
      g({ id: 'psn-PPSA02343_00', title: 'It Takes Two', platform: 'ps5', minutes: 0, ext: { psnTitleId: 'PPSA02343_00' } }),
      g({ id: 'psn-234689', title: 'It Takes Two PS4™ e PS5™', platform: 'ps5', minutes: 606, ext: { psnTitleId: 'PPSA02343_00' } }),
      g({ id: 'psn-CUSA18353_00', title: 'Ghost of Tsushima - Contenuti extra', platform: 'ps4', minutes: 0 }),
    ])
    expect(out.map((x) => [x.id, x.title, x.minutes])).toEqual([['psn-201930', 'Grand Theft Auto V', 1152], ['psn-234689', 'It Takes Two', 606]])
  })
})

describe('titoli tolti che tornano', () => {
  it("se l'import rimanda un titolo tolto, torna in libreria", () => {
    const old: Item = { id: 'psn-1', kind: 'game', title: 'Max Payne 3', platform: 'ps4', status: 'backlog', minutes: 0, addedAt: '2026-12-22', deleted: true, t: 1 }
    const c = mergeImport({ 'psn-1': old }, [g({ id: 'psn-1', title: 'Max Payne 3', platform: 'ps4', minutes: 0 })], '2026-12-23', 5)
    expect(c['psn-1']).toBeDefined()
    expect(c['psn-1'].deleted).toBeUndefined()
  })
})

import { applyFile, parseFile } from './fileimport'
import { computeRating, guessType } from './rating'

describe('import da file', () => {
  const base = { status: 'backlog' as const, addedAt: '2026-12-22', t: 0 }
  const items: Record<string, Item> = {
    'psn-1': { ...base, id: 'psn-1', kind: 'game', title: 'Horizon Zero Dawn™', platform: 'ps4', minutes: 2849 },
    'steam-9': { ...base, id: 'steam-9', kind: 'game', title: 'Horizon Zero Dawn Complete Edition', platform: 'steam', minutes: 10 },
  }
  it('aggiorna il titolo giusto e crea quelli che mancano, senza doppioni se lo rifai', () => {
    const { rows, skipped } = parseFile([
      { kind: 'game', title: 'Horizon Zero Dawn', platform: 'ps4', status: 'done', finishedAt: '2020-10-22', notes: 'Old sheet score: 8.33' },
      { kind: 'game', title: 'The Legend of Zelda: Tears of the Kingdom', platform: 'switch', status: 'done', finishedAt: '2023-05-20' },
      { kind: 'film', title: 'Wall.E', service: 'Disney+', status: 'done', finishedAt: '2026-05-20', rating: 9 },
      { kind: 'boh', title: 'x' },
    ])
    expect(skipped).toBe(1)
    const a = applyFile(items, rows, 5, '2026-12-23')
    expect(a.updated).toBe(1)
    expect(a.created).toBe(2)
    expect(a.changed['psn-1'].status).toBe('done')
    expect(a.changed['psn-1'].statusByUser).toBe(true)
    expect(a.changed['psn-1'].notes).toBe('Old sheet score: 8.33')
    const all = { ...items, ...a.changed }
    const b = applyFile(all, rows, 6, '2026-12-23')
    expect(b.created).toBe(0)
    expect(b.changed['psn-1'].notes).toBe('Old sheet score: 8.33')
    expect(Object.keys({ ...all, ...b.changed }).length).toBe(4)
  })
})

describe('voto per criteri', () => {
  it('tutto 5 = 10, tutto 1 = 0, tutto 3 = 5', () => {
    const v = (n: number) => ({ gameplay: n, story: n, world: n, audio: n, tech: n })
    expect(computeRating({ type: 'action', v: v(5) })).toBe(10)
    expect(computeRating({ type: 'action', v: v(1) })).toBe(0)
    expect(computeRating({ type: 'action', v: v(3) })).toBe(5)
  })
  it('il tipo cambia i pesi: un puzzle senza storia non viene penalizzato', () => {
    const v = { gameplay: 5, story: 1, world: 4, audio: 4, tech: 5 }
    expect(computeRating({ type: 'puzzle', v })!).toBeGreaterThan(computeRating({ type: 'narrative', v })!)
  })
  it('correzione a pelle al massimo ±0,5', () => {
    const v = { gameplay: 4, story: 4, world: 4, audio: 4, tech: 4 }
    expect(computeRating({ type: 'action', v, gut: 2 })).toBe(8)
    expect(computeRating({ type: 'action', v: {} })).toBeUndefined()
  })
  it('tipo proposto dai generi', () => {
    expect(guessType(['Puzzle', 'Indie'])).toBe('puzzle')
    expect(guessType(['Massively Multiplayer'])).toBe('multiplayer')
    expect(guessType(['Action', 'Adventure'])).toBe('action')
  })
})

import { newArrivals, onMyServices, optsOf, pickHit, streamable } from './watch'

describe('dove vederlo', () => {
  const show = { id: '82', title: 'Train Dreams', showType: 'movie', streamingOptions: { it: [
    { service: { id: 'netflix', name: 'Netflix' }, type: 'subscription', link: 'https://www.netflix.com/title/1' },
    { service: { id: 'netflix', name: 'Netflix' }, type: 'subscription', link: 'https://www.netflix.com/title/1' },
    { service: { id: 'apple', name: 'Apple TV' }, type: 'rent', link: 'https://tv.apple.com/x' },
    { service: { id: 'bad', name: 'Bad' }, type: 'subscription', link: 'javascript:alert(1)' },
  ] } }
  it('legge le opzioni: niente doppioni, solo link https, abbonamenti prima', () => {
    expect(optsOf(show).map((o) => o.service + ':' + o.type)).toEqual(['netflix:subscription', 'apple:rent'])
  })
  it('avviso solo quando arriva su un suo abbonamento, mai per altri servizi, noleggio o acquisto', () => {
    const base = { id: 'film-1', kind: 'film' as const, title: 'Train Dreams', status: 'backlog' as const, addedAt: '', t: 0 }
    const opts = optsOf(show)
    const rentOnly = opts.filter((o) => o.type === 'rent')
    expect(newArrivals({ ...base, watch: { at: '2026-12-20', opts: [] } }, opts, ['netflix'], '2026-12-23')).toHaveLength(1)
    expect(newArrivals({ ...base, watch: { at: '2026-12-20', opts: [] } }, opts, ['disney'], '2026-12-23')).toHaveLength(0)
    expect(newArrivals({ ...base, watch: { at: '2026-12-20', opts: [] } }, rentOnly, ['apple'], '2026-12-23')).toHaveLength(0)
    expect(newArrivals({ ...base, watch: { at: '2026-12-20', opts: rentOnly } }, opts, ['netflix'], '2026-12-23')).toHaveLength(1)
    expect(streamable([{ service: 'now', name: 'NOW', type: 'addon', link: 'https://x' }])).toHaveLength(1)
    expect(newArrivals({ ...base, watch: { at: '2026-12-20', opts } }, opts, ['netflix'], '2026-12-23')).toHaveLength(0)
    expect(newArrivals(base, opts, ['netflix'], '2026-12-23')).toHaveLength(0)
    expect(onMyServices(opts, ['apple'])).toHaveLength(0)
  })
})

describe('collegamento automatico al catalogo', () => {
  const h = (motnId: string, title: string, year: number, n: number) => ({ motnId, kind: 'film' as const, title, year, opts: Array.from({ length: n }, (_, k) => ({ service: 's' + k, name: 'S', type: 'rent', link: 'https://x' })) })
  it('stesso titolo e anno; due schede uguali: quella con più opzioni', () => {
    expect(pickHit([h('a', 'Taxi Driver', 1976, 0), h('b', 'Taxi Driver', 1976, 2)], 'Taxi Driver', 1976)?.motnId).toBe('b')
    expect(pickHit([h('a', 'Taxi Driver 2', 1976, 2)], 'Taxi Driver', 1976)).toBeNull()
    expect(pickHit([h('a', 'Sinners', 2007, 2)], 'Sinners', 2025)).toBeNull()
    expect(pickHit([h('a', 'Breakfast at Tiffany’s', 1961, 1)], "Breakfast at Tiffany's", 1961)?.motnId).toBe('a')
  })
})


describe('ore per periodo', () => {
  const it0 = (id: string, addedAt: string) => ({ id, kind: 'game' as const, title: id, platform: 'steam' as const, status: 'backlog' as const, addedAt, t: 0 })
  const items = { 'steam-1': it0('steam-1', '2026-12-01'), 'psn-2': it0('psn-2', '2026-12-21'), 'steam-3': it0('steam-3', '2026-12-21'), 'steam-4': it0('steam-4', '2026-12-01') }
  it('la prima importazione di una fonte e i salti enormi non diventano ore giocate', () => {
    const snaps: Snapshot[] = [
      { date: '2026-12-20', minutes: { 'steam-1': 6000, 'steam-4': 100 } },
      { date: '2026-12-21', minutes: { 'steam-1': 6090, 'steam-4': 100, 'psn-2': 50000, 'steam-3': 30 } },
      { date: '2026-12-22', minutes: { 'steam-1': 6090, 'steam-4': 90000, 'psn-2': 50120, 'steam-3': 30 } },
    ]
    const p = playInYear(snaps, items, 2026)
    expect(p.byGame).toEqual({ 'steam-1': 90, 'steam-3': 30, 'psn-2': 120 })
    expect(p.byMonth[11]).toBe(240)
  })
})

describe('stima delle ore prima delle istantanee', () => {
  const g = (id: string, minutes: number, finishedAt?: string, startedAt?: string) => ({ id, kind: 'game' as const, title: id, platform: 'steam' as const, status: 'done' as const, addedAt: '2026-12-22', t: 0, minutes, finishedAt, startedAt })
  it('ogni gioco dalla fine del precedente alla sua fine; i giochi senza date dell\'anno non contano', () => {
    const items = { a: g('a', 3100, '2026-02-01'), b: g('b', 2800, '2026-03-01'), old: g('old', 9000), c: { ...g('c', 600, undefined, '2026-11-01'), status: 'playing' as const } }
    const e = estimateYear([{ date: '2026-12-01', minutes: { a: 3100, b: 2800, c: 600, old: 9000 } }], items, 2026)
    expect(e.byGame.old).toBeUndefined()
    expect(Math.abs(e.byMonth[0] - 3100)).toBeLessThan(2)
    expect(Math.abs(e.byMonth[1] - 2800)).toBeLessThan(2)
    expect(Math.abs(e.byMonth[10] - 600)).toBeLessThan(2) // da novembre fino alla prima istantanea
    expect(e.byMonth[11]).toBe(0)
  })
  it('ore di tutta la vita in pochi giorni: niente stima; espansioni senza ore allungano il gioco base', () => {
    const items = { f: { ...g('f', 8500, undefined, '2026-11-20'), status: 'playing' as const }, gta: { ...g('gta', 3000, '2026-01-31'), title: 'GTA IV: The Complete Edition' }, ep: { ...g('ep', 0, '2026-03-01'), title: 'GTA IV: The Lost and Damned' } }
    const e = estimateYear([{ date: '2026-12-01', minutes: { f: 8500, gta: 3000 } }], items, 2026)
    expect(e.byGame.f).toBeUndefined()
    expect(e.byMonth[1]).toBeGreaterThan(1000)
  })
})

import { horrorRisk } from './merge'
describe('avviso horror', () => {
  it('riconosce horror e temi cupi, non i giochi tranquilli', () => {
    expect(horrorRisk({ title: 'Outlast', about: 'A first-person survival horror game.' })?.level).toBe('strong')
    expect(horrorRisk({ title: 'Dying Light', about: 'Survive hordes of zombies in an open world.' })?.level).toBe('mild')
    expect(horrorRisk({ title: 'Stardew Valley', about: 'Build the farm of your dreams.' })).toBeNull()
    expect(horrorRisk({ title: 'MORDHAU', about: 'A brutal medieval slasher.' })).toBeNull()
    expect(horrorRisk({ title: 'Unpacking', about: 'Unpack your possessions.' })).toBeNull()
    expect(horrorRisk({ title: 'Mystery Game', stags: ['Adventure', 'Horror'] })?.level).toBe('strong')
    expect(horrorRisk({ title: 'The Callisto Protocol' })?.level).toBe('strong')
    expect(horrorRisk({ title: 'The Last of Us Part II' })?.level).toBe('mild')
    expect(horrorRisk({ title: 'Chivalry 2', stags: ['Gore', 'Medieval'] })).toBeNull()
    expect(horrorRisk({ title: 'Brawler X', stags: ['Action', 'Beat em up', 'Fighting', 'Gore'] })?.level).toBe('mild')
    expect(horrorRisk({ title: 'Walk Sim', stags: ['Indie', 'Story Rich', 'Atmospheric', 'Psychological Horror'] })?.level).toBe('mild')
  })
})

import { multiOnly } from './merge'
describe('avviso solo multiplayer', () => {
  it('solo online sì, con campagna no', () => {
    expect(multiOnly({ title: 'Arena X', modes: ['Multi-player', 'Online PvP'] })).toBe(true)
    expect(multiOnly({ title: 'Call of Duty', modes: ['Single-player', 'Multi-player', 'Online PvP'] })).toBe(false)
    expect(multiOnly({ title: 'Team Fortress Classic' })).toBe(true)
    expect(multiOnly({ title: 'Portal 2', modes: ['Single-player', 'Online Co-op'] })).toBe(false)
    expect(multiOnly({ title: 'It Takes Two', modes: ['Online Co-op'], stags: ['Co-op', 'Story Rich'] })).toBe(false)
    expect(multiOnly({ title: 'Hell Let Loose', modes: ['Multi-player', 'Online PvP'], stags: ['Singleplayer', 'Multiplayer'] })).toBe(true)
    expect(multiOnly({ title: 'Hidden in Plain Sight', modes: ['Multi-player', 'PvP', 'Shared/Split Screen PvP'] })).toBe(false)
    expect(multiOnly({ title: 'Hunt: Showdown 1896 (Test Server)', modes: ['Family Sharing'] })).toBe(true)
    expect(multiOnly({ title: 'Grand Theft Auto: San Andreas', modes: ['Family Sharing'] })).toBe(false)
  })
})

describe('stima: giochi a cavallo di due anni', () => {
  it('conta solo i giorni dentro l\'anno', () => {
    const items = { r: { id: 'r', kind: 'game' as const, title: 'RDR2', platform: 'ps4' as const, status: 'done' as const, addedAt: '2026-12-22', t: 0, minutes: 6000, startedAt: '2018-11-01', finishedAt: '2019-01-01' } }
    const a = estimateYear([{ date: '2026-12-22', minutes: {} }], items, 2018), b = estimateYear([{ date: '2026-12-22', minutes: {} }], items, 2019)
    expect(Math.abs(a.total - 6000)).toBeLessThan(5)
    expect(b.total).toBe(0)
    expect(a.byMonth[0]).toBe(0)
  })
})
