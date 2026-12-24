// Dove vedere film e serie (Streaming Availability API, Movie of the Night). Codice puro: lettura delle risposte e avvisi.
import type { Item } from './types'

export interface WatchOpt { service: string; name: string; type: string; link: string }
export interface WatchHit { motnId: string; kind: 'film' | 'series'; title: string; year?: number; cover?: string; opts: WatchOpt[]; genres?: string[]; runtime?: number; about?: string }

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
    genres: Array.isArray(show.genres) ? show.genres.map((g: any) => String(g?.name ?? '')).filter(Boolean).slice(0, 4) : undefined,
    runtime: typeof show.runtime === 'number' && show.runtime > 0 ? show.runtime : undefined,
    about: typeof show.overview === 'string' ? show.overview.slice(0, 600) : undefined,
  }
}

// REGOLA di Michele (23/12): conta solo lo streaming in Italia con un abbonamento (incluso, gratis o canale aggiuntivo),
// su qualsiasi servizio. Noleggio e acquisto non si segnalano mai. I suoi abbonamenti servono solo a metterli per primi.
export const STREAM_TYPES = ['subscription', 'free', 'addon']
export const streamable = (opts: WatchOpt[] = [], mine: string[] = []) =>
  opts.filter((o) => STREAM_TYPES.includes(o.type))
    .sort((a, b) => Number(mine.includes(b.service)) - Number(mine.includes(a.service)) || STREAM_TYPES.indexOf(a.type) - STREAM_TYPES.indexOf(b.type))
/** Solo quelli nei servizi scelti da Michele (per l'etichetta "yours") */
export const onMyServices = (opts: WatchOpt[] = [], mine: string[] = []) => streamable(opts, mine).filter((o) => o.type === 'free' || mine.includes(o.service))

/** Scelta automatica nel catalogo: stesso titolo (o titolo che inizia uguale) e anno ±1; a parità, quello con più opzioni */
export function pickHit(hits: WatchHit[], title: string, year?: number, kind?: string): WatchHit | null {
  const n = norm(title)
  const ok = hits.filter((h) => (!kind || h.kind === kind) && norm(h.title) === n && (!year || !h.year || Math.abs(h.year - year) <= 1))
  return ok.sort((a, b) => streamable(b.opts).length - streamable(a.opts).length || b.opts.length - a.opts.length || Number(!!b.cover) - Number(!!a.cover))[0] ?? null
}
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim()

export interface Alert { id: string; title: string; service: string; link: string; at: string }

/** Avvisi: titoli che prima non erano in streaming in abbonamento in Italia e ora sì (qualsiasi servizio) */
export function newArrivals(before: Item, opts: WatchOpt[], mine: string[], at: string): Alert[] {
  if (!before.watch) return [] // primo controllo: si salva e basta
  if (streamable(before.watch.opts).length) return [] // era già in streaming: niente avviso
  return streamable(opts, mine).slice(0, 1).map((o) => ({ id: before.id, title: before.title, service: o.name, link: o.link, at }))
}

export const SERVICES: [string, string][] = [['netflix', 'Netflix'], ['disney', 'Disney+'], ['prime', 'Prime Video'], ['apple', 'Apple TV'], ['paramount', 'Paramount+'], ['now', 'NOW'], ['mubi', 'MUBI']]
