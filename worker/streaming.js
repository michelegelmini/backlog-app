// Dove vedere film e serie: Streaming Availability API (Movie of the Night). Chiave gratuita, incollata in Settings.
import { hitOf, newArrivals, optsOf, pageOnly, pickHit } from '../src/engine/watch'
import { today } from '../src/engine/merge'

const API = 'https://api.movieofthenight.com/v4'
const COUNTRY = 'it'

async function get(key, path) {
  const r = await fetch(API + path, { headers: { 'X-API-Key': key } })
  if (r.status === 401 || r.status === 403) throw new Error('Streaming: the API key was not accepted')
  if (r.status === 429) throw new Error('Streaming: daily limit reached, try again tomorrow')
  if (r.status === 404) return null
  if (!r.ok) throw new Error('Streaming: HTTP ' + r.status)
  return r.json()
}

export async function watchSearch(key, kind, q) {
  const type = kind === 'series' ? 'series' : 'movie'
  const list = await get(key, `/shows/search/title?country=${COUNTRY}&title=${encodeURIComponent(q)}&show_type=${type}&output_language=en`)
  return (Array.isArray(list) ? list : []).map((s) => hitOf(s, COUNTRY)).filter(Boolean).slice(0, 10)
}

export async function watchShow(key, motnId) {
  const show = await get(key, `/shows/${encodeURIComponent(motnId)}?country=${COUNTRY}&output_language=en`)
  return show ? hitOf(show, COUNTRY) : null
}
export async function watchOf(key, motnId) {
  return (await watchShow(key, motnId))?.opts ?? null
}

/** Generi, durata e trama dal catalogo, solo se mancano */
export const extra = (i, h) => ({ ...(!i.genres?.length && h.genres?.length ? { genres: h.genres } : {}), ...(!i.runtime && h.runtime && i.kind === 'film' ? { runtime: h.runtime } : {}), ...(!i.about && h.about ? { about: h.about } : {}) })

/** Collega da solo al catalogo i film e le serie da vedere: stesso titolo e anno ±1 (vedi pickHit). Una ricerca per titolo */
// serve il link diretto: TMDB dice che è su un mio servizio ma il link è solo la pagina del titolo; oppure TMDB non l'ha ancora visto
const needsLink = (i, mine) => !i.ext?.tmdbWatchAt || (i.watch?.opts ?? []).some((o) => pageOnly(o) && (o.type === 'free' || (o.type === 'subscription' && mine.includes(o.service))))
export async function watchAutoLink(key, items, max = 10, mine = []) {
  const now = today()
  const todo = Object.values(items)
    // solo wishlist: i titoli To sort si collegano quando Michele li sceglie (risparmio di richieste, 25/12)
    // le serie anche viste o in corso (si riguardano, e servono i link agli episodi), tranne le nascoste
    .filter((i) => i.kind !== 'game' && !i.deleted && (i.status === 'backlog' || i.status === 'wishlist' || (i.kind === 'series' && i.status !== 'hidden')) && !i.ext?.toSort && !i.ext?.motnId && i.ext?.motnTried !== now && needsLink(i, mine))
    .sort((a, b) => Number(b.status !== 'done') - Number(a.status !== 'done') || (a.ext?.motnTried ?? '').localeCompare(b.ext?.motnTried ?? '')) // a turno: prima quelli provati da più tempo
    .slice(0, max)
  const patch = {}
  for (const i of todo) {
    let hits
    // per le serie con nome italiano si cerca prima il titolo inglese (ext.tvq, es. Money Heist)
    try { hits = await watchSearch(key, i.kind, i.ext?.tvq || i.title) } catch (e) { if (/limit|key/.test(e.message)) break; continue }
    const h = pickHit(hits, i.ext?.tvq || i.title, i.year, i.kind) ?? pickHit(hits, i.title, i.year, i.kind)
    patch[i.id] = h
      ? { ...i, ...extra(i, h), cover: i.cover?.startsWith('https://') ? i.cover : h.cover ?? i.cover, year: i.year ?? h.year, ext: { ...i.ext, motnId: h.motnId, motnTried: now }, watch: { at: now, opts: h.opts } }
      : { ...i, ext: { ...i.ext, motnTried: now } }
  }
  return patch
}

/** Novità sui servizi di Michele dall'ultimo controllo, con /changes: una richiesta per 25 cambi (nuovi arrivi e titoli tolti)
 *  al posto di una richiesta per ogni titolo della wishlist. Torna gli id del catalogo toccati e quante richieste ha usato */
export async function watchChanges(key, mine, since, maxPages = 2) {
  const ids = new Set(), catalogs = mine.filter((x) => /^[a-z0-9]{2,20}$/.test(x)).join(',')
  let used = 0
  if (!catalogs) return { ids, used }
  const from = Math.max(since || 0, Math.floor(Date.now() / 1000) - 30 * 86400)
  for (const type of ['new', 'removed']) {
    let cursor = ''
    for (let p = 0; p < maxPages; p++) {
      const r = await get(key, `/changes?country=${COUNTRY}&change_type=${type}&item_type=show&catalogs=${catalogs}&from=${from}${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`)
      used++
      for (const c of r?.changes ?? []) if (c.showId) ids.add(String(c.showId))
      if (!r?.hasMore || !r.nextCursor) break
      cursor = r.nextCursor
    }
  }
  return { ids, used }
}

/** Ricontrolla i titoli da vedere collegati: prima quelli toccati da /changes, poi a turno quelli non controllati da 30 giorni.
 *  Restituisce le modifiche e gli avvisi */
export async function watchCheck(key, items, mine, max = 20, touched = new Set()) {
  const now = today(), month = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)
  const todo = Object.values(items)
    .filter((i) => i.ext?.motnId && !i.deleted && (i.status === 'backlog' || i.status === 'wishlist' || i.status === 'playing' || (i.kind === 'series' && i.status === 'done' && i.ep?.total && i.ep.seen < i.ep.total)) && i.watch?.at !== now && (touched.has(String(i.ext.motnId)) || (i.ext?.tmdbWatchAt ? needsLink(i, mine) : !i.watch?.at || i.watch.at < month)))
    .sort((a, b) => Number(touched.has(String(b.ext.motnId))) - Number(touched.has(String(a.ext.motnId))) || (a.watch?.at ?? '').localeCompare(b.watch?.at ?? ''))
    .slice(0, max)
  const patch = {}, alerts = []
  for (const i of todo) {
    let h
    try { h = await watchShow(key, i.ext.motnId) } catch (e) { if (/limit|key/.test(e.message)) break; continue }
    if (!h) continue
    alerts.push(...newArrivals(i, h.opts, mine, now))
    patch[i.id] = { ...i, ...extra(i, h), watch: { at: now, opts: h.opts } }
  }
  return { patch, alerts }
}

/** Generi (e durata, trama) per i film e le serie già visti che non li hanno: una richiesta per titolo, pochi per notte */
export async function watchInfo(key, items, max = 15) {
  const now = today()
  const todo = Object.values(items)
    // le serie prendono i generi da TVmaze (gratis): qui solo i film
    .filter((i) => i.kind === 'film' && !i.deleted && !i.genres?.length && i.ext?.wiTried !== now && i.ext?.wiTried !== 'none')
    .slice(0, max)
  const patch = {}
  for (const i of todo) {
    let h = null
    try {
      h = i.ext?.motnId ? await watchShow(key, i.ext.motnId) : pickHit(await watchSearch(key, i.kind, i.title), i.title, i.year, i.kind)
    } catch (e) { if (/limit|key/.test(e.message)) break; continue }
    const add = h ? extra(i, h) : {}
    patch[i.id] = Object.keys(add).length ? { ...i, ...add } : { ...i, ext: { ...i.ext, wiTried: h ? 'none' : now } }
  }
  return patch
}

/** Link diretti agli episodi di una serie (una richiesta): { "s-e": [{ service, name, type, link }] } */
export async function episodeLinks(key, motnId) {
  const show = await get(key, `/shows/${encodeURIComponent(motnId)}?country=${COUNTRY}&series_granularity=episode&output_language=en`)
  const out = {}
  ;(show?.seasons ?? []).forEach((se, k) => (se.episodes ?? []).forEach((ep, n) => {
    const opts = (ep.streamingOptions?.[COUNTRY] ?? []).filter((o) => typeof o.link === 'string' && o.link.startsWith('https://'))
      .map((o) => ({ service: o.service?.id, name: o.service?.name, type: o.type, link: o.link }))
    if (opts.length) out[`${k + 1}-${n + 1}`] = opts
  }))
  return out
}
