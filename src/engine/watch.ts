// Dove vedere film e serie (Streaming Availability API, Movie of the Night). Codice puro: lettura delle risposte e avvisi.
import type { Item } from './types'

export interface WatchOpt { service: string; name: string; type: string; link: string }
export interface WatchHit { motnId: string; kind: 'film' | 'series'; title: string; year?: number; cover?: string; opts: WatchOpt[] }

const TYPE_ORDER = ['subscription', 'free', 'addon', 'rent', 'buy']

/** Opzioni di visione di un paese, una per servizio e tipo, prima gli abbonamenti */
export function optsOf(show: any, country = 'it'): WatchOpt[] {
  const seen = new Set<string>()
  const out: WatchOpt[] = []
  for (const o of show?.streamingOptions?.[country] ?? []) {
    const service = o?.service?.id, link = o?.link
    if (typeof service !== 'string' || typeof link !== 'string' || !/^https:\/\//.test(link)) continue
    const type = o.type === 'addon' && o.addon?.name ? 'addon' : String(o.type ?? '')
    const k = service + type
    if (seen.has(k)) continue
    seen.add(k)
    out.push({ service, name: String(o.service.name ?? service), type, link })
  }
  return out.sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type))
}

export function hitOf(show: any, country = 'it'): WatchHit | null {
  if (!show?.id || !show?.title) return null
  const cover = show.imageSet?.verticalPoster?.w480 ?? show.imageSet?.verticalPoster?.w360
  return {
    motnId: String(show.id), kind: show.showType === 'series' ? 'series' : 'film', title: String(show.title),
    year: show.releaseYear ?? show.firstAirYear, cover: typeof cover === 'string' && cover.startsWith('https://') ? cover : undefined,
    opts: optsOf(show, country),
  }
}

/** Visibile con gli abbonamenti scelti da Michele (o gratis). Senza servizi scelti, vale qualsiasi abbonamento */
export const onMyServices = (opts: WatchOpt[] = [], mine: string[] = []) =>
  opts.filter((o) => (o.type === 'subscription' || o.type === 'free') && (!mine.length || mine.includes(o.service) || o.type === 'free'))

export interface Alert { id: string; title: string; service: string; link: string; at: string }

/** Avvisi: titoli che prima non si potevano vedere coi propri servizi e ora sì */
export function newArrivals(before: Item, opts: WatchOpt[], mine: string[], at: string): Alert[] {
  const had = new Set(onMyServices(before.watch?.opts, mine).map((o) => o.service))
  if (before.watch && had.size) return [] // era già visibile: niente avviso
  if (!before.watch) return [] // primo controllo: si salva e basta
  return onMyServices(opts, mine).slice(0, 1).map((o) => ({ id: before.id, title: before.title, service: o.name, link: o.link, at }))
}

export const SERVICES: [string, string][] = [['netflix', 'Netflix'], ['disney', 'Disney+'], ['prime', 'Prime Video'], ['apple', 'Apple TV'], ['paramount', 'Paramount+'], ['now', 'NOW'], ['mubi', 'MUBI']]
