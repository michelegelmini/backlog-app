// Trailer su YouTube senza chiavi: prima il trailer ufficiale da TMDB (se c'è il token), altrimenti il primo risultato
// della ricerca di YouTube. Il video si vede dentro l'app con la pagina /api/player (https, così YouTube ha un referrer).

const ID = /^[A-Za-z0-9_-]{11}$/

async function fromTmdb(token, kind, tmdbId) {
  if (!token || !tmdbId) return null
  const type = kind === 'series' ? 'tv' : 'movie'
  const r = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}/videos?language=en-US`, { headers: { authorization: 'Bearer ' + token, accept: 'application/json' } })
  if (!r.ok) return null
  const vids = ((await r.json()).results ?? []).filter((v) => v.site === 'YouTube' && ID.test(v.key))
  const best = vids.find((v) => v.type === 'Trailer' && v.official) ?? vids.find((v) => v.type === 'Trailer') ?? vids.find((v) => v.type === 'Teaser')
  return best?.key ?? null
}

async function fromYoutube(q) {
  const r = await fetch('https://www.youtube.com/results?hl=en&search_query=' + encodeURIComponent(q), {
    headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', 'accept-language': 'en-US,en;q=0.8', cookie: 'SOCS=CAI; CONSENT=YES+1' },
  })
  if (!r.ok) return null
  const html = await r.text()
  // i risultati veri sono i "videoRenderer" (gli annunci usano altri blocchi)
  const m = /"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{11})"/.exec(html) ?? /"videoId":"([A-Za-z0-9_-]{11})"/.exec(html)
  return m?.[1] ?? null
}

export async function trailer(s, url) {
  const p = url.searchParams
  const title = (p.get('t') ?? '').slice(0, 200).trim()
  const kind = p.get('k') ?? 'film'
  if (!title) throw new Error('Title missing')
  const v = await fromTmdb(await s.secret('tmdb'), kind, Number(p.get('tmdb')) || 0).catch(() => null)
    ?? await fromYoutube([title, p.get('y'), kind === 'game' ? 'game' : kind === 'series' ? 'series' : '', 'official trailer'].filter(Boolean).join(' '))
  return { v }
}

// pagina del lettore: solo l'iframe di YouTube (senza cookie), niente dati dell'utente
export function player(url) {
  const v = url.searchParams.get('v') ?? ''
  if (!ID.test(v)) return new Response('Bad video', { status: 400 })
  // bg=1: sfondo del minigioco Discover, muto, senza comandi, in loop
  const q = url.searchParams.get('bg') === '1' ? `autoplay=1&mute=${url.searchParams.get('m') === '0' ? 0 : 1}&controls=0&loop=1&playlist=${v}&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&disablekb=1` : 'autoplay=1&playsinline=1&rel=0&modestbranding=1'
  const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Trailer</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style>
<iframe src="https://www.youtube-nocookie.com/embed/${v}?${q}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'referrer-policy': 'strict-origin-when-cross-origin', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-src https://www.youtube-nocookie.com https://www.youtube.com", 'cache-control': 'public, max-age=86400' } })
}
