// Ricerca titoli senza chiavi: Steam Store (giochi) e iTunes Search (film e serie, copertine Apple TV).
const https = (u) => (u && u.startsWith('https://') ? u : undefined)

async function steam(q) {
  const r = await fetch(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(q)}&l=english&cc=IT`)
  if (!r.ok) return []
  const j = await r.json()
  return (j.items ?? []).slice(0, 10).map((g) => ({
    kind: 'game', title: g.name, platform: 'steam', ext: { steamAppId: g.id },
    cover: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${g.id}/library_600x900.jpg`,
  }))
}

async function itunes(q, kind) {
  const entity = kind === 'film' ? 'movie' : 'tvSeason'
  const r = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=${kind === 'film' ? 'movie' : 'tvShow'}&entity=${entity}&country=IT&limit=12`)
  if (!r.ok) return []
  const j = await r.json()
  return (j.results ?? []).map((x) => ({
    kind,
    title: kind === 'film' ? x.trackName : x.collectionName,
    year: x.releaseDate ? Number(x.releaseDate.slice(0, 4)) : undefined,
    genres: x.primaryGenreName ? [x.primaryGenreName] : undefined,
    runtime: x.trackTimeMillis ? Math.round(x.trackTimeMillis / 60000) : undefined,
    ep: kind === 'series' && x.trackCount ? { seen: 0, total: x.trackCount } : undefined,
    cover: https(x.artworkUrl100)?.replace(/\/\d+x\d+bb\./, '/600x600bb.'),
    ext: { itunesId: kind === 'film' ? x.trackId : x.collectionId },
  }))
}

export async function search(request) {
  const u = new URL(request.url)
  const q = (u.searchParams.get('q') ?? '').trim().slice(0, 100)
  const kind = u.searchParams.get('kind')
  if (!q) return Response.json([])
  const res = kind === 'game' ? await steam(q) : kind === 'film' || kind === 'series' ? await itunes(q, kind) : []
  return Response.json(res, { headers: { 'cache-control': 'private, max-age=600' } })
}
