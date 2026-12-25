// Suggerimenti di film e serie da TMDB (token di lettura gratuito, incollato in Settings; solo uso personale).
// Parte dai titoli che l'utente ha amato (voto 8+) o visto di recente; esclude quelli già in libreria e l'horror.
import { normTitle } from '../src/engine/merge'

const API = 'https://api.themoviedb.org/3'
const IMG = 'https://image.tmdb.org/t/p/w342'
const HORROR = 27

async function get(token, path) {
  const r = await fetch(API + path, { headers: { authorization: 'Bearer ' + token, accept: 'application/json' } })
  if (r.status === 401) throw new Error('TMDB: the token was not accepted')
  if (!r.ok) throw new Error('TMDB: HTTP ' + r.status)
  return r.json()
}

const kindOf = (t) => (t === 'tv' ? 'series' : 'film')
const typeOf = (k) => (k === 'series' ? 'tv' : 'movie')
const yearOf = (x) => Number(String(x.release_date ?? x.first_air_date ?? '').slice(0, 4)) || undefined

export async function findId(token, i) {
  const q = `/search/${typeOf(i.kind)}?language=en-US&query=${encodeURIComponent(i.title)}${i.year ? (i.kind === 'series' ? `&first_air_date_year=${i.year}` : `&year=${i.year}`) : ''}`
  const r = await get(token, q)
  return r.results?.[0]?.id
}

export async function suggest(token, items, max = 40) {
  const all = Object.values(items).filter((i) => !i.deleted)
  const known = new Set(all.map((i) => normTitle(i.title)))
  const seeds = all.filter((i) => i.kind !== 'game' && (i.status === 'done' || i.status === 'playing'))
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''))
    .slice(0, 10)
  const score = new Map()
  for (const s of seeds) {
    let id
    try { id = s.ext?.tmdbId ?? await findId(token, s) } catch (e) { if (/token/.test(e.message)) throw e; continue }
    if (!id) continue
    const r = await get(token, `/${typeOf(s.kind)}/${id}/recommendations?language=en-US`).catch(() => null)
    for (const [n, x] of (r?.results ?? []).slice(0, 12).entries()) {
      const title = x.title ?? x.name
      if (!title || known.has(normTitle(title)) || x.genre_ids?.includes(HORROR) || x.adult) continue
      const key = (x.media_type ?? typeOf(s.kind)) + x.id
      const cur = score.get(key) ?? { tmdbId: x.id, kind: kindOf(x.media_type ?? typeOf(s.kind)), title, year: yearOf(x), about: (x.overview ?? '').slice(0, 500), cover: x.poster_path ? IMG + x.poster_path : undefined, because: [], score: 0 }
      cur.score += (12 - n) * ((s.rating ?? 7) / 7) + (x.vote_average ?? 0)
      if (cur.because.length < 2 && !cur.because.includes(s.title)) cur.because.push(s.title)
      score.set(key, cur)
    }
  }
  return [...score.values()].sort((a, b) => b.score - a.score).slice(0, max)
}

/** Film di una raccolta TMDB (per l'avviso quando ne annunciano uno nuovo) */
export async function collectionParts(token, query) {
  const r = await get(token, `/search/collection?language=en-US&query=${encodeURIComponent(query)}`)
  const c = r.results?.[0]
  if (!c) return []
  const d = await get(token, `/collection/${c.id}?language=en-US`)
  return (d.parts ?? []).map((p) => ({ tmdbId: p.id, title: p.title, year: yearOf(p), date: p.release_date || '', cover: p.poster_path ? IMG + p.poster_path : undefined, about: p.overview || undefined }))
}

/** Dove si vede in Italia (dati JustWatch): { flatrate, free, ads, rent, buy, link } oppure null */
export async function providers(token, kind, tmdbId) {
  const r = await get(token, `/${typeOf(kind)}/${tmdbId}/watch/providers`)
  return r.results?.IT ?? {}
}
