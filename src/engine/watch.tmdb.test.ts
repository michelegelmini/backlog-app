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
  it('un link diretto confermato non sparisce se TMDB non lo elenca; una pagina sì', () => {
    expect(mergeTmdb([{ service: 'disney', name: 'Disney+', type: 'subscription', link: 'https://www.disneyplus.com/x' }], {}, 'p')).toHaveLength(1)
    expect(mergeTmdb([{ service: 'disney', name: 'Disney+', type: 'subscription', link: 'https://www.themoviedb.org/tv/1/watch' }], {}, 'p')).toEqual([])
  })
})

import { onMyServices } from './watch'
describe('solo abbonamento', () => {
  it('un canale extra dentro Prime non conta come mio', () => {
    expect(onMyServices([{ service: 'prime', name: 'Prime Video', type: 'addon', link: 'https://x' }], ['prime'])).toHaveLength(0)
    expect(onMyServices([{ service: 'prime', name: 'Prime Video', type: 'subscription', link: 'https://x' }], ['prime'])).toHaveLength(1)
  })
})

import { tvLink } from './watch'
describe('Apple TV', () => {
  it('link diretto del servizio, Netflix ripulito, mai la pagina TMDB', () => {
    expect(tvLink([{ service: 'netflix', name: 'Netflix', type: 'subscription', link: 'https://www.netflix.com/it/title/80100172?source=35' }], ['netflix'])?.url).toBe('https://www.netflix.com/title/80100172')
    expect(tvLink([{ service: 'disney', name: 'Disney+', type: 'subscription', link: 'https://www.themoviedb.org/movie/1/watch' }], ['disney'])).toBeNull()
    expect(tvLink([{ service: 'prime', name: 'Prime Video', type: 'addon', link: 'https://www.primevideo.com/detail/X' }], ['prime'])).toBeNull()
  })
})
