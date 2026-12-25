// Serie TV da TVmaze (API pubblica, gratis, senza chiavi; limite 20 richieste ogni 10 secondi): stagioni, episodi usciti,
// prossimo episodio. Non usa Streaming Availability.
import { applyShow, seasonsOf } from '../src/engine/series'

const API = 'https://api.tvmaze.com'
const strip = (h) => String(h ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 600) || undefined

async function show(i, today) {
  const q = 'embed[]=episodes&embed[]=nextepisode'
  const url = i.ext?.tvmazeId ? `${API}/shows/${i.ext.tvmazeId}?${q}` : `${API}/singlesearch/shows?q=${encodeURIComponent(i.ext?.tvq || i.title)}&${q}`
  const r = await fetch(url, { headers: { 'user-agent': 'Backlog personal app' } })
  if (r.status === 404) return null
  if (!r.ok) throw new Error('TVmaze HTTP ' + r.status)
  const s = await r.json()
  const n = s._embedded?.nextepisode
  return {
    id: s.id, name: s.name, year: Number(String(s.premiered ?? '').slice(0, 4)) || undefined,
    cover: s.image?.original?.startsWith('https://') ? s.image.original : undefined, about: strip(s.summary),
    genres: Array.isArray(s.genres) && s.genres.length ? s.genres.slice(0, 4) : undefined,
    seasons: seasonsOf(s._embedded?.episodes ?? [], today),
    next: n?.airdate ? { date: n.airdate, s: n.season, e: n.number ?? 0 } : undefined,
  }
}

/** Serie da aggiornare: quelle mai collegate (una prova al giorno) e, a giro, le altre ogni 3 giorni */
export async function fillShows(items, max, today) {
  const old = (d) => !d || d < new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10)
  const list = Object.values(items).filter((i) => i.kind === 'series' && !i.deleted && i.status !== 'hidden' && (i.ext?.seenRule || i.ext?.showTried !== today) && (!i.ext?.tvmazeId || i.ext?.seenRule || old(i.ext?.showTried)))
    .sort((a, b) => Number(!!a.ext?.tvmazeId) - Number(!!b.ext?.tvmazeId))
    .slice(0, max)
  const patch = {}, alerts = []
  for (const i of list) {
    try {
      const s = await show(i, today)
      if (!s) { patch[i.id] = { ...i, ext: { ...i.ext, showTried: today } }; continue }
      const { patch: p, fresh } = applyShow(i, s)
      patch[i.id] = { ...i, ...p, ext: { ...p.ext, showTried: today } }
      if (fresh) alerts.push({ id: i.id, title: i.title, service: '', link: '', text: `${fresh} new episode${fresh > 1 ? 's' : ''} of ${i.title}` })
    } catch (e) { console.log('tvmaze', i.title, e.message); break }
  }
  return { patch, alerts }
}

/** Elenco degli episodi (titolo e data) da TVmaze */
export async function episodeList(tvmazeId) {
  const r = await fetch(`${API}/shows/${tvmazeId}/episodes`, { headers: { 'user-agent': 'Backlog personal app' } })
  if (!r.ok) throw new Error('TVmaze HTTP ' + r.status)
  return (await r.json()).filter((e) => e.number != null && e.season).map((e) => ({ s: e.season, e: e.number, name: String(e.name ?? '').slice(0, 120), date: e.airdate || '', ...(/^https:\/\//.test(e.image?.medium ?? '') ? { img: e.image.medium } : {}) }))
}
