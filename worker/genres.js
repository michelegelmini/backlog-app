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
  // il primo trailer pubblicato (id più basso), scartando espansioni, DLC e aggiornamenti; Steam mette prima l'ultimo
  const all = (d.data?.movies ?? []).filter((x) => x && (x.mp4 || x.hls_h264)).sort((a, b) => a.id - b.id)
  const m = all.find((x) => !/dlc|expansion|season pass|update|patch|dlc|add-?on|episode|chapter \d|pack\b/i.test(x.name ?? '')) ?? all[0]
  return {
    genres: (d.data?.genres ?? []).map((g) => g.description).filter(Boolean),
    about: plain(d.data?.short_description) || undefined,
    trailer: https(m?.mp4?.max) ?? https(m?.hls_h264) ?? https(m?.mp4?.['480']),
  }
}

// tag degli utenti di Steam (Horror, Gore, Zombies…) da SteamSpy: servono per l'avviso horror
async function steamTags(appid) {
  const r = await fetch(`https://steamspy.com/api.php?request=appdetails&appid=${appid}`)
  if (r.status === 429) throw new Error('busy')
  if (!r.ok) return null
  const t = (await r.json())?.tags
  return t && typeof t === 'object' && !Array.isArray(t) ? Object.keys(t).slice(0, 20) : []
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
  const needInfo = (i) => (!i.genres?.length || !i.about) && i.ext?.infoTried !== month
  const needTags = (i) => !i.stags && i.ext?.tagsTried !== month
  // trailer v2: il primo del gioco invece dell'ultimo (correzione del 23/12)
  const needTrailer = (i) => (i.ext?.steamAppId || i.ext?.steamMatch) && i.ext?.trailerV !== 2 && i.ext?.trailerTried !== month
  const todo = Object.values(items).filter((i) => i.kind === 'game' && !i.deleted && i.status !== 'hidden' && (needInfo(i) || needTags(i) || needTrailer(i)))
  const fresh = (i) => (!i.statusByUser && i.status === 'backlog' ? 1 : 0)
  todo.sort((a, b) => fresh(b) - fresh(a) || (b.minutes ?? 0) - (a.minutes ?? 0))
  const patch = {}
  let budget = 40 // richieste per volta (limite del Worker: 50)
  for (const i of todo) {
    if (budget < 3 || Object.keys(patch).length >= max) break
    let info = null, appid = i.ext?.steamAppId ?? i.ext?.steamMatch
    const fixTrailer = !!needTrailer(i)
    try {
      if (!appid && i.ext?.steamMatch !== 0) { appid = (await findOnSteam(i.title)) ?? 0; budget-- }
      if (needInfo(i) || fixTrailer) {
        if (appid) { info = await steamInfo(appid); budget-- }
        else info = { genres: [] }
        if (info && !info.about && !i.about) { info.about = await wikiAbout(i.title); budget-- }
      } else info = {}
      if (info && needTags(i) && appid) { info.stags = await steamTags(appid); budget-- }
    } catch { break } // "troppe richieste": si riprova più tardi
    if (info === null) continue
    patch[i.id] = {
      ...i,
      ...(info.genres?.length && !i.genres?.length ? { genres: info.genres } : {}),
      ...(info.about && !i.about ? { about: info.about } : {}),
      ...(info.trailer && (!i.trailer || fixTrailer) ? { trailer: info.trailer } : {}),
      ...(info.stags ? { stags: info.stags } : {}),
      ext: { ...i.ext, genresTried: today(), infoTried: month, tagsTried: month, ...(fixTrailer ? { trailerV: 2, trailerTried: month } : {}), ...(!i.ext?.steamAppId ? { steamMatch: appid || 0 } : {}) },
    }
  }
  const left = todo.length - Object.keys(patch).length
  return { patch, left }
}
