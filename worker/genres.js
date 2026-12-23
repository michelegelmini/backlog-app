// Generi, descrizione breve e trailer dei giochi dallo Steam Store (senza chiave).
// Per i giochi PlayStation e Nintendo si cerca lo stesso titolo su Steam; se non c'è, la descrizione viene da Wikipedia.
// Lo Store limita le richieste: pochi giochi per volta, ogni notte e col pulsante in Settings.
import { normTitle, today } from '../src/engine/merge'

const STORE = 'https://store.steampowered.com'
const https = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : undefined)
// testo semplice: niente HTML dalle descrizioni dello Store
const plain = (s) => (typeof s === 'string' ? s.replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim().slice(0, 600) : '')

async function steamInfo(appid) {
  const r = await fetch(`${STORE}/api/appdetails?appids=${appid}&filters=basic,genres,movies&l=english`)
  if (r.status === 429) throw new Error('busy')
  if (!r.ok) return null
  const d = (await r.json())?.[appid]
  if (!d?.success) return { genres: [] }
  const m = (d.data?.movies ?? [])[0]
  return {
    genres: (d.data?.genres ?? []).map((g) => g.description).filter(Boolean),
    about: plain(d.data?.short_description) || undefined,
    trailer: https(m?.mp4?.max) ?? https(m?.hls_h264) ?? https(m?.mp4?.['480']),
  }
}

async function findOnSteam(title) {
  const r = await fetch(`${STORE}/api/storesearch/?term=${encodeURIComponent(title)}&l=english&cc=IT`)
  if (r.status === 429) throw new Error('busy')
  if (!r.ok) return null
  const want = normTitle(title)
  return ((await r.json())?.items ?? []).find((x) => normTitle(x.name) === want)?.id ?? null
}

async function wikiAbout(title) {
  const cands = [`${title} (video game)`, title]
  const r = await fetch(`https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=extracts|pageprops&ppprop=disambiguation&exintro=1&explaintext=1&exsentences=3&titles=${encodeURIComponent(cands.join('|'))}`, { headers: { 'user-agent': 'Backlog/1.0 (personal library app)' } })
  if (r.status === 429) throw new Error('busy')
  if (!r.ok) return undefined
  const q = (await r.json()).query ?? {}
  const to = (x) => { for (const m of [...(q.normalized ?? []), ...(q.redirects ?? [])]) if (m.from === x) x = m.to; return x }
  const pages = Object.values(q.pages ?? {})
  for (const c of cands) {
    const p = pages.find((p) => p.title === to(c))
    if (p?.extract && !('disambiguation' in (p.pageprops ?? {})) && /game/i.test(p.extract)) return p.extract.slice(0, 600)
  }
  return undefined
}

/** Cerca generi, descrizione e trailer di al massimo `max` giochi che non li hanno. Prima quelli da smistare. */
export async function fillGenres(items, max = 20) {
  const month = today().slice(0, 7)
  const todo = Object.values(items).filter((i) => i.kind === 'game' && !i.deleted && i.status !== 'hidden' && (!i.genres?.length || !i.about) && i.ext?.infoTried !== month)
  const fresh = (i) => (!i.statusByUser && i.status === 'backlog' ? 1 : 0)
  todo.sort((a, b) => fresh(b) - fresh(a) || (b.minutes ?? 0) - (a.minutes ?? 0))
  const patch = {}
  let budget = 40 // richieste per volta (limite del Worker: 50)
  for (const i of todo) {
    if (budget < 3 || Object.keys(patch).length >= max) break
    let info = null
    try {
      let appid = i.ext?.steamAppId
      if (!appid) { appid = await findOnSteam(i.title); budget-- }
      if (appid) { info = await steamInfo(appid); budget-- }
      else info = { genres: [] }
      if (info && !info.about && !i.about) { info.about = await wikiAbout(i.title); budget-- }
    } catch { break } // "troppe richieste": si riprova più tardi
    if (info === null) continue
    patch[i.id] = {
      ...i,
      ...(info.genres?.length && !i.genres?.length ? { genres: info.genres } : {}),
      ...(info.about && !i.about ? { about: info.about } : {}),
      ...(info.trailer && !i.trailer ? { trailer: info.trailer } : {}),
      ext: { ...i.ext, genresTried: today(), infoTried: month },
    }
  }
  const left = todo.length - Object.keys(patch).length
  return { patch, left }
}
