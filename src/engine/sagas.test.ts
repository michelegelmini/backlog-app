import { describe, expect, it } from 'vitest'
import { planSagas, sameTitle } from './sagas'
import type { Item } from './types'

const it0 = (p: Partial<Item>): Item => ({ id: 'x', kind: 'film', title: '', status: 'done', addedAt: '2026-01-01', t: 0, ...p })

describe('saghe', () => {
  it('riconosce lo stesso film con titoli un po\' diversi, non la serie omonima', () => {
    expect(sameTitle(it0({ title: 'Star Wars: Episode IV – A New Hope', year: 1977 }), { title: 'Star Wars', year: 1977 })).toBe(true)
    expect(sameTitle(it0({ title: 'Star Wars: The Clone Wars', year: 2008, kind: 'series' }), { title: 'Star Wars: The Clone Wars', year: 2008 })).toBe(false)
    expect(sameTitle(it0({ title: 'Thor', year: 2011 }), { title: 'Thor: Ragnarok', year: 2017 })).toBe(false)
  })
  it('tiene lo stato dei film già in libreria e aggiunge i mancanti come da vedere', () => {
    const items = { a: it0({ id: 'a', title: 'Iron Man', year: 2008 }) }
    const out = planSagas(items, { mcu: {} }, '2026-12-25', 1)
    const iron = out.find((i) => i.id === 'a')!
    expect(iron.status).toBe('done'); expect(iron.sagas).toEqual(['mcu'])
    expect(out.find((i) => i.title === 'Avengers: Endgame')!.status).toBe('backlog')
  })
  it('segna come visti i film indicati, le serie no', () => {
    const out = planSagas({}, { starwars: { seen: [0, 1, 2, 3, 4, 5, 9, 11, 15] } }, '2026-12-25', 1)
    expect(out.filter((i) => i.status === 'done').map((i) => i.title)).toHaveLength(9)
    expect(out.find((i) => i.title === 'Andor')!.status).toBe('backlog')
    expect(out.find((i) => i.title === 'Rogue One: A Star Wars Story')!.status).toBe('backlog')
  })
  it('non scambia Part II e Part III usciti a un anno di distanza', () => {
    const out = planSagas({}, { bttf: { seen: [0, 1] } }, '2026-12-25', 1)
    expect(out.map((i) => i.status)).toEqual(['done', 'done', 'backlog'])
  })
})

describe('saghe da smistare', () => {
  it('sort: i titoli nuovi vanno in To sort, quelli già in libreria restano come sono', () => {
    const items = { a: { id: 'a', kind: 'film', title: 'Pulp Fiction', year: 1994, status: 'done', addedAt: 'x', t: 0 } as Item }
    const out = planSagas(items, { tarantino: { sort: true } }, '2026-12-25', 1)
    const pulp = out.find((i) => i.id === 'a')!
    expect(pulp.status).toBe('done')
    const dp = out.find((i) => i.title === 'Death Proof')!
    expect(dp.status).toBe('hidden')
    expect(dp.ext?.toSort).toBe('saghe')
    expect(dp.warn).toBe('horror')
  })
  it('stesso titolo in anni diversi: Ghostbusters 1984 e 2016 restano due film', () => {
    const out = planSagas({}, { ghostbusters: { sort: true } }, '2026-12-25', 1)
    expect(out.filter((i) => i.title === 'Ghostbusters').map((i) => i.year)).toEqual([1984, 2016])
    expect(new Set(out.map((i) => i.id)).size).toBe(5)
  })
})
