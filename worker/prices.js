// Prezzi dello Steam Store italiano (senza chiave): prezzo pieno e di oggi, in centesimi.
// appdetails accetta più giochi insieme solo col filtro price_overview. Data vuota: gratis oppure
// non più in vendita (es. WWE 2K23), lo dice is_free, un gioco per volta; tolto dallo store: success false.
import { today } from '../src/engine/merge'

const STALE_DAYS = 45

export async function fillPrices(items, max = 300) {
  const now = today()
  const old = (at) => !at || (Date.parse(now) - Date.parse(at)) / 864e5 > STALE_DAYS
  const todo = Object.values(items).filter((i) => i.kind === 'game' && !i.deleted && i.ext?.steamAppId && old(i.store?.at)).slice(0, max)
  const patch = {}
  let checks = 20 // richieste singole per giro (limite di Cloudflare)
  for (let k = 0; k < todo.length; k += 40) {
    const batch = todo.slice(k, k + 40)
    const r = await fetch(`https://store.steampowered.com/api/appdetails?appids=${batch.map((i) => i.ext.steamAppId).join(',')}&cc=it&filters=price_overview`)
    if (!r.ok) break // troppe richieste: si riprende la notte dopo
    const j = await r.json().catch(() => ({}))
    for (const i of batch) {
      const d = j[i.ext.steamAppId]
      if (!d) continue
      const p = d.success ? d.data?.price_overview : undefined
      let free = false
      if (d.success && Array.isArray(d.data)) {
        if (checks-- <= 0) continue // al prossimo giro
        free = await isFree(i.ext.steamAppId)
        if (free == null) continue
      }
      const price = !d.success ? { at: now, gone: true } : p && p.currency === 'EUR' ? { list: p.initial, now: p.final, at: now } : free ? { at: now, free: true } : Array.isArray(d.data) ? { at: now, gone: true } : { at: now }
      // un gioco tolto dallo store tiene l'ultimo prezzo conosciuto
      patch[i.id] = { ...i, store: price.gone && i.store?.list ? { ...i.store, at: now, gone: true } : price }
    }
  }
  return patch
}

/** true/false, null se lo store non risponde */
async function isFree(appid) {
  const r = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appid}&cc=it&filters=basic`)
  if (!r.ok) return null
  const d = (await r.json().catch(() => null))?.[appid]
  return d?.success ? !!d.data?.is_free : null
}
