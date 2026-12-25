// Dove vedere film e serie: Streaming Availability API (Movie of the Night). Chiave gratuita, incollata in Settings.
import { hitOf, newArrivals, optsOf, pickHit } from '../src/engine/watch'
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
export async function watchAutoLink(key, items, max = 10) {
  const now = today()
  const todo = Object.values(items)
    .filter((i) => i.kind !== 'game' && !i.deleted && (i.status === 'backlog' || i.status === 'wishlist' || i.ext?.toSort) && !i.ext?.motnId && i.ext?.motnTried !== now)
    .sort((a, b) => (a.ext?.motnTried ?? '').localeCompare(b.ext?.motnTried ?? '')) // a turno: prima quelli provati da più tempo
    .slice(0, max)
  const patch = {}
  for (const i of todo) {
    let hits
    try { hits = await watchSearch(key, i.kind, i.title) } catch (e) { if (/limit|key/.test(e.message)) break; continue }
    const h = pickHit(hits, i.title, i.year, i.kind)
    patch[i.id] = h
      ? { ...i, ...extra(i, h), cover: i.cover?.startsWith('https://') ? i.cover : h.cover ?? i.cover, year: i.year ?? h.year, ext: { ...i.ext, motnId: h.motnId, motnTried: now }, watch: { at: now, opts: h.opts } }
      : { ...i, ext: { ...i.ext, motnTried: now } }
  }
  return patch
}

/** Ricontrolla i titoli da vedere collegati (i più vecchi prima). Restituisce le modifiche e gli avvisi */
export async function watchCheck(key, items, mine, max = 20) {
  const now = today()
  const todo = Object.values(items)
    .filter((i) => i.ext?.motnId && !i.deleted && (i.status === 'backlog' || i.status === 'wishlist') && i.watch?.at !== now)
    .sort((a, b) => (a.watch?.at ?? '').localeCompare(b.watch?.at ?? ''))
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
    .filter((i) => i.kind !== 'game' && !i.deleted && !i.genres?.length && i.ext?.wiTried !== now && i.ext?.wiTried !== 'none')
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
