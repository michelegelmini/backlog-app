// Generi dei giochi dallo Steam Store (senza chiave). Per i giochi PlayStation si cerca lo stesso titolo su Steam.
// Lo Store limita le richieste: pochi giochi per volta, ogni notte e col pulsante in Settings.
import { normTitle, today } from '../src/engine/merge'

const STORE = 'https://store.steampowered.com'

async function steamGenres(appid) {
  const r = await fetch(`${STORE}/api/appdetails?appids=${appid}&filters=genres&l=english`)
  if (r.status === 429) throw new Error('busy')
  if (!r.ok) return null
  const d = (await r.json())?.[appid]
  return d?.success ? (d.data?.genres ?? []).map((g) => g.description).filter(Boolean) : []
}

async function findOnSteam(title) {
  const r = await fetch(`${STORE}/api/storesearch/?term=${encodeURIComponent(title)}&l=english&cc=IT`)
  if (r.status === 429) throw new Error('busy')
  if (!r.ok) return null
  const want = normTitle(title)
  return ((await r.json())?.items ?? []).find((x) => normTitle(x.name) === want)?.id ?? null
}

/** Cerca i generi di al massimo `max` giochi che non li hanno ancora. Restituisce le modifiche e quanti ne restano */
export async function fillGenres(items, max = 20) {
  const todo = Object.values(items).filter((i) => i.kind === 'game' && !i.deleted && i.status !== 'hidden' && !i.genres?.length && !i.ext?.genresTried)
  // prima quelli giocati di più
  todo.sort((a, b) => (b.minutes ?? 0) - (a.minutes ?? 0))
  const patch = {}
  let budget = 40 // richieste per volta (limite del Worker: 50)
  for (const i of todo) {
    if (budget < 2 || Object.keys(patch).length >= max) break
    let genres = null
    try {
      let appid = i.ext?.steamAppId
      if (!appid) { appid = await findOnSteam(i.title); budget-- }
      if (appid) { genres = await steamGenres(appid); budget-- }
      else genres = []
    } catch { break } // Steam dice "troppe richieste": si riprova più tardi
    if (genres === null) continue
    patch[i.id] = { ...i, ...(genres.length ? { genres } : {}), ext: { ...i.ext, genresTried: today() } }
  }
  const left = todo.length - Object.keys(patch).length
  return { patch, left }
}
