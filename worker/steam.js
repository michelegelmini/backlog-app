// Import da Steam (Web API ufficiale): tutti i giochi posseduti con le ore, compresi quelli mai aperti.
const API = 'https://api.steampowered.com'

export async function resolveSteamId(key, idOrVanity) {
  if (/^\d{17}$/.test(idOrVanity)) return idOrVanity
  const r = await fetch(`${API}/ISteamUser/ResolveVanityURL/v1/?key=${encodeURIComponent(key)}&vanityurl=${encodeURIComponent(idOrVanity)}`)
  if (!r.ok) throw new Error('Steam: HTTP ' + r.status + (r.status === 403 ? ' (check the API key)' : ''))
  const j = await r.json()
  if (j.response?.success !== 1) throw new Error('Steam: profile not found')
  return j.response.steamid
}

const day = (unix) => (unix ? new Date(unix * 1000).toISOString().slice(0, 10) : undefined)

export async function steamGames(key, idOrVanity) {
  const sid = await resolveSteamId(key, idOrVanity)
  const r = await fetch(`${API}/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(key)}&steamid=${sid}&include_appinfo=1&include_played_free_games=1&format=json`)
  if (!r.ok) throw new Error('Steam: HTTP ' + r.status)
  const games = (await r.json()).response?.games
  // con "Game details" privato Steam risponde senza elenco
  if (!games) throw new Error('Steam: no games returned. Set Privacy Settings > Game details to Public')
  return games.map((g) => ({
    id: 'steam-' + g.appid,
    title: g.name,
    platform: 'steam',
    // playtime_disconnected = minuti giocati offline (es. Steam Deck in aereo): Steam li tiene fuori da playtime_forever
    minutes: (g.playtime_forever ?? 0) + (g.playtime_disconnected ?? 0),
    lastPlayed: day(g.rtime_last_played),
    cover: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${g.appid}/library_600x900.jpg`,
    ext: { steamAppId: g.appid },
    // Steam separa il tempo su Deck; il resto (Windows, Mac, Linux) è PC
    ...(g.playtime_deck_forever ? { byDevice: { deck: g.playtime_deck_forever } } : {}),
  }))
}
