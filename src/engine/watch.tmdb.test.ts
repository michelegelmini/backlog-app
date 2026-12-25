import { describe, expect, it } from 'vitest'
import { mergeTmdb, serviceOf } from './watch'

describe('disponibilità da TMDB', () => {
  it('riconosce i servizi', () => {
    expect(serviceOf('Netflix basic with Ads')?.service).toBe('netflix')
    expect(serviceOf('Paramount Plus Apple TV Channel')).toEqual({ service: 'paramount', addon: true })
    expect(serviceOf('Amazon Prime Video')?.service).toBe('prime')
    expect(serviceOf('Rakuten TV')?.service).toBe('rakutentv')
    expect(serviceOf('HBO Max')?.service).toBe('hbo')
    expect(serviceOf('MGM Plus Amazon Channel')).toEqual({ service: 'mgmplus', addon: true })
  })
  it('tiene i link diretti già noti e aggiunge la pagina per i nuovi', () => {
    const old = [{ service: 'netflix', name: 'Netflix', type: 'subscription', link: 'https://www.netflix.com/title/1' }, { service: 'apple', name: 'Apple TV', type: 'rent', link: 'https://tv.apple.com/x' }]
    const r = mergeTmdb(old, { flatrate: [{ provider_name: 'Netflix' }, { provider_name: 'Disney Plus' }] }, 'https://www.themoviedb.org/movie/1/watch?locale=IT')
    expect(r.map((o) => o.service + ':' + o.type)).toEqual(['netflix:subscription', 'disney:subscription', 'apple:rent'])
    expect(r[0].link).toContain('netflix.com')
    expect(r[1].link).toContain('themoviedb.org')
  })
  it('se TMDB non lo vede più in abbonamento, sparisce', () => {
    expect(mergeTmdb([{ service: 'netflix', name: 'Netflix', type: 'subscription', link: 'https://www.netflix.com/title/1' }], {}, 'p')).toEqual([])
  })
})
