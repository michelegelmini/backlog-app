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
/** Guardabile davvero con i suoi abbonamenti: incluso nell'abbonamento o gratis. I canali extra (es. dentro Prime Video) si pagano a parte:
 *  non contano (Michele, 25/12) */
export const isMine = (o: WatchOpt, mine: string[] = []) => o.type === 'free' || (o.type === 'subscription' && mine.includes(o.service))
export const onMyServices = (opts: WatchOpt[] = [], mine: string[] = []) => streamable(opts, mine).filter((o) => isMine(o, mine))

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
  if (onMyServices(before.watch.opts, mine).length) return [] // era già sui suoi servizi: niente avviso
  // solo ciò che Michele vede col suo abbonamento (o gratis): niente avvisi per servizi che non ha o canali extra
  return onMyServices(opts, mine).slice(0, 1).map((o) => ({ id: before.id, title: before.title, service: o.name, link: o.link, at }))
}

export const SERVICES: [string, string][] = [['netflix', 'Netflix'], ['disney', 'Disney+'], ['prime', 'Prime Video'], ['apple', 'Apple TV'], ['paramount', 'Paramount+'], ['now', 'NOW'], ['mubi', 'MUBI']]

// ---- disponibilità da TMDB (dati JustWatch, gratis): quali servizi, senza link diretti ----
export interface TmdbProv { provider_name: string }
/** Nome del fornitore TMDB → id del servizio (come in SERVICES); i canali dentro Prime ecc. sono add-on */
export function serviceOf(name: string): { service: string; addon: boolean } | null {
  const n = name.toLowerCase()
  const addon = /channel|amazon channel|apple tv channel/.test(n)
  if (n.includes('netflix')) return { service: 'netflix', addon: false }
  if (n.includes('disney')) return { service: 'disney', addon: false }
  if (n.includes('paramount')) return { service: 'paramount', addon }
  if (n.includes('mubi')) return { service: 'mubi', addon }
  if (/prime video|amazon prime/.test(n) && !addon) return { service: 'prime', addon: false }
  if (/^apple tv/.test(n) && !addon) return { service: 'apple', addon: false }
  if (/^now( tv)?$/.test(n) || n === 'now') return { service: 'now', addon: false }
  // tutti gli altri servizi restano (HBO Max, Infinity, Rakuten, RaiPlay…): Michele vuole vedere dove si trova, anche se non è suo
  if (/hbo/.test(n)) return { service: 'hbo', addon }
  const slug = n.replace(/\b(amazon|apple tv) channel\b/g, '').replace(/[^a-z0-9]+/g, '').slice(0, 20)
  return slug.length >= 2 ? { service: slug, addon } : null
}
/** Unisce: per ogni servizio in abbonamento o gratis secondo TMDB tiene il link diretto già noto (Streaming Availability),
 *  altrimenti un link alla pagina del titolo; noleggio e acquisto restano quelli già noti */
export function mergeTmdb(old: WatchOpt[] = [], prov: { flatrate?: TmdbProv[]; free?: TmdbProv[]; ads?: TmdbProv[] }, page: string): WatchOpt[] {
  const out: WatchOpt[] = []
  const seen = new Set<string>()
  const add = (p: TmdbProv, type: string) => {
    const s = serviceOf(p.provider_name)
    if (!s) return
    const t = s.addon ? 'addon' : type
    if (seen.has(s.service + t)) return
    seen.add(s.service + t)
    const known = old.find((o) => o.service === s.service && o.type === t && !o.link.includes('themoviedb.org'))
    const name = SERVICES.find(([id]) => id === s.service)?.[1] ?? (s.service === 'hbo' ? 'HBO Max' : p.provider_name.replace(/ (Amazon|Apple TV) Channel$/i, ''))
    out.push(known ?? { service: s.service, name, type: t, link: page })
  }
  for (const p of prov.flatrate ?? []) add(p, 'subscription')
  for (const p of [...(prov.free ?? []), ...(prov.ads ?? [])]) add(p, 'free')
  // i link diretti già confermati da Streaming Availability non si tolgono solo perché TMDB non li elenca (dati a volte incompleti):
  // li toglie Streaming Availability stesso, quando /changes segnala che il titolo è uscito dal catalogo
  const kept = old.filter((o) => STREAM_TYPES.includes(o.type) && !pageOnly(o) && !seen.has(o.service + o.type))
  return [...out, ...kept, ...old.filter((o) => !STREAM_TYPES.includes(o.type))]
}
/** Il link è solo la pagina del titolo (manca quello diretto) */
export const pageOnly = (o: WatchOpt) => o.link.includes('themoviedb.org')

/** Link da mandare all'Apple TV (Play on Apple TV): il collegamento diretto del primo servizio guardabile con gli abbonamenti.
 *  L'Apple TV apre i link https dei servizi nella loro app; si toglie solo ciò che non serve (lingua, parametri). */
export function tvLink(opts: WatchOpt[] = [], mine: string[] = []): { name: string; service: string; url: string } | null {
  const o = onMyServices(opts, mine).find((x) => !pageOnly(x) && /^https:\/\//.test(x.link))
  if (!o) return null
  let url = o.link
  const nf = url.match(/netflix\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:title|watch)\/(\d+)/i)
  if (nf) url = `https://www.netflix.com/title/${nf[1]}`
  return { name: o.name, service: o.service, url }
}
