// Copertine per i titoli che non ce l'hanno (REGOLA di Michele: ogni titolo deve avere un'immagine, mai l'iniziale).
// Film e serie: locandina di Streaming Availability (se collegato), poi iTunes, poi Wikipedia.
// Giochi: Steam Store con lo stesso titolo, poi Wikipedia. Tutto senza chiavi, pochi titoli per volta.
import { normTitle, today } from '../src/engine/merge'
import { hitOf } from '../src/engine/watch'

const https = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : undefined)
const UA = { 'user-agent': 'Backlog/1.0 (personal library app)' }

async function itunes(i) {
  const media = i.kind === 'film' ? 'movie' : 'tvShow'
  const entity = i.kind === 'film' ? 'movie' : 'tvSeason'
  const r = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(i.title)}&media=${media}&entity=${entity}&country=IT&limit=10`)
  if (!r.ok) return null
  const want = normTitle(i.title)
  const x = ((await r.json()).results ?? []).find((x) => {
    const y = x.releaseDate ? Number(x.releaseDate.slice(0, 4)) : 0
    return normTitle((i.kind === 'film' ? x.trackName : x.collectionName) ?? '').startsWith(want) && (!i.year || !y || Math.abs(y - i.year) <= 1)
  })
  return https(x?.artworkUrl100)?.replace(/\/\d+x\d+bb\./, '/600x900bb.') ?? null
}

async function steam(i) {
  const r = await fetch(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(i.title)}&l=english&cc=IT`)
  if (!r.ok) return null
  const want = normTitle(i.title)
  const g = ((await r.json()).items ?? []).find((x) => normTitle(x.name) === want)
  if (!g) return null
  const tall = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${g.id}/library_600x900.jpg`
  const h = await fetch(tall, { method: 'HEAD' }).catch(() => null)
  return h?.ok ? tall : `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${g.id}/header.jpg`
}

async function wiki(i) {
  const t = i.title
  const cands = i.kind === 'game' ? [`${t} (video game)`, t] : i.kind === 'film' ? [i.year && `${t} (${i.year} film)`, `${t} (film)`, t].filter(Boolean) : [`${t} (TV series)`, t]
  const r = await fetch(`https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages|pageprops&ppprop=disambiguation&pithumbsize=600&titles=${encodeURIComponent(cands.join('|'))}`, { headers: UA })
  if (!r.ok) return null
  const q = (await r.json()).query ?? {}
  const to = (x) => { for (const m of [...(q.normalized ?? []), ...(q.redirects ?? [])]) if (m.from === x) x = m.to; return x }
  const pages = Object.values(q.pages ?? {})
  for (const c of cands) {
    const p = pages.find((p) => p.title === to(c))
    if (p && !p.pageprops?.hasOwnProperty('disambiguation') && https(p.thumbnail?.source)) return p.thumbnail.source
  }
  return null
}

async function motn(key, id) {
  const r = await fetch(`https://api.movieofthenight.com/v4/shows/${encodeURIComponent(id)}?country=it`, { headers: { 'X-API-Key': key } })
  return r.ok ? hitOf(await r.json())?.cover ?? null : null
}

/** Cerca la copertina di al massimo `max` titoli che non l'hanno. `force` riprova anche quelli già tentati */
export async function fillCovers(items, motnKey, max = 10, force = false) {
  const month = today().slice(0, 7)
  const todo = Object.values(items)
    .filter((i) => !i.deleted && !https(i.cover) && (force || i.ext?.coverTried !== month))
    .sort((a, b) => Number(a.status === 'hidden') - Number(b.status === 'hidden') || Number(b.kind !== 'game') - Number(a.kind !== 'game'))
  const patch = {}
  for (const i of todo.slice(0, max)) {
    let cover = null
    const tries = i.kind === 'game' ? [() => steam(i), () => wiki(i)] : [() => (motnKey && i.ext?.motnId ? motn(motnKey, i.ext.motnId) : null), () => itunes(i), () => wiki(i)]
    for (const f of tries) { try { cover = await f() } catch { cover = null } if (cover) break }
    patch[i.id] = { ...i, ...(cover ? { cover } : {}), ext: { ...i.ext, coverTried: month } }
  }
  return { patch, left: Math.max(0, todo.length - max) }
}
