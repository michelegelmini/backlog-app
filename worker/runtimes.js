// Durata dei film (per "hours of films" nelle Stats): da Wikipedia → Wikidata (P2047), senza chiavi. Pochi film per volta.
import { today } from '../src/engine/merge'

const UA = { 'user-agent': 'Backlog/1.0 (personal library app)' }
const busy = (r) => { if (r.status === 429) throw new Error('busy'); return r }

async function runtimeOf(i) {
  const t = i.title
  const cands = [i.year && `${t} (${i.year} film)`, `${t} (film)`, t].filter(Boolean)
  const r = busy(await fetch(`https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageprops&ppprop=wikibase_item|disambiguation&titles=${encodeURIComponent(cands.join('|'))}`, { headers: UA }))
  if (!r.ok) return null
  const q = (await r.json()).query ?? {}
  const to = (x) => { for (const m of [...(q.normalized ?? []), ...(q.redirects ?? [])]) if (m.from === x) x = m.to; return x }
  const pages = Object.values(q.pages ?? {})
  for (const c of cands) {
    const p = pages.find((p) => p.title === to(c))
    const qid = p?.pageprops?.wikibase_item
    if (!qid || p.pageprops.hasOwnProperty('disambiguation')) continue
    const e = busy(await fetch(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`, { headers: UA }))
    if (!e.ok) continue
    const cl = (await e.json()).entities?.[qid]?.claims ?? {}
    const dur = cl.P2047?.[0]?.mainsnak?.datavalue?.value
    if (!dur) continue
    const years = (cl.P577 ?? []).map((x) => Number(String(x.mainsnak?.datavalue?.value?.time ?? '').slice(1, 5))).filter(Boolean)
    if (i.year && years.length && !years.some((y) => Math.abs(y - i.year) <= 1)) continue // altro film con lo stesso titolo
    let m = Number(dur.amount)
    if (String(dur.unit).endsWith('/Q11574')) m /= 60 // secondi
    else if (String(dur.unit).endsWith('/Q25235')) m *= 60 // ore
    if (m >= 20 && m <= 400) return Math.round(m)
  }
  return null
}

/** Film senza durata (prima quelli visti): restituisce le modifiche */
export async function fillRuntimes(items, max = 25) {
  const now = today()
  const todo = Object.values(items)
    .filter((i) => i.kind === 'film' && !i.deleted && !i.runtime && i.ext?.rtTried !== now && i.ext?.rtTried !== 'none')
    .sort((a, b) => Number(b.status === 'done') - Number(a.status === 'done'))
    .slice(0, max)
  const patch = {}
  for (const i of todo) {
    let m
    try { m = await runtimeOf(i) } catch (e) { if (e.message === 'busy') break; continue }
    patch[i.id] = m ? { ...i, runtime: m } : { ...i, ext: { ...i.ext, rtTried: now } }
  }
  return { patch, left: Object.values(items).filter((i) => i.kind === 'film' && !i.deleted && !i.runtime).length - Object.values(patch).filter((v) => v.runtime).length }
}
