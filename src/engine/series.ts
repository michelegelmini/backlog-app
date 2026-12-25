// Serie TV: episodi per stagione (da TVmaze, gratis e senza chiavi), episodi visti, avviso quando ne escono di nuovi.
import type { Item } from './types'

export interface ShowInfo { id: number; name: string; year?: number; cover?: string; about?: string; genres?: string[]; seasons: number[]; next?: { date: string; s: number; e: number } }
/** Regola per gli episodi visti, usata una volta al primo collegamento: tutto, niente, o fino alla stagione n (o tutte tranne le ultime k) */
export type SeenRule = 'all' | 'none' | { upTo: number } | { allBut: number }

/** Dagli episodi di TVmaze: quanti episodi già usciti per stagione (gli speciali senza numero non contano) */
export function seasonsOf(eps: { season: number; number: number | null; airdate?: string }[], today: string): number[] {
  const out: number[] = []
  for (const e of eps) {
    if (e.number == null || !e.season || !e.airdate || e.airdate > today) continue
    out[e.season - 1] = (out[e.season - 1] ?? 0) + 1
  }
  return Array.from(out, (n) => n ?? 0)
}

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
export function seenBy(rule: SeenRule, seasons: number[]) {
  if (rule === 'all') return sum(seasons)
  if (rule === 'none') return 0
  if ('upTo' in rule) return sum(seasons.slice(0, rule.upTo))
  return sum(seasons.slice(0, Math.max(0, seasons.length - rule.allBut)))
}

/** Aggiorna una serie con i dati nuovi; torna la modifica e quanti episodi nuovi sono usciti da avvisare */
export function applyShow(i: Item, s: ShowInfo): { patch: Partial<Item>; fresh: number } {
  const total = sum(s.seasons)
  const before = i.ep?.total
  const rule = i.ext?.seenRule as SeenRule | undefined
  const seen = rule ? seenBy(rule, s.seasons) : i.epMap ? Object.values(i.epMap).reduce((a, v) => a + [...v].filter((c) => c === '1').length, 0) : Math.min(i.ep?.seen ?? 0, total)
  const ext: Item['ext'] = { ...i.ext, tvmazeId: s.id }
  delete ext.seenRule
  const patch: Partial<Item> = { seasons: s.seasons, next: s.next, ep: { seen, total }, ext }
  if (!i.cover && s.cover) patch.cover = s.cover
  if (!i.year && s.year) patch.year = s.year
  if (!i.about && s.about) patch.about = s.about
  if (!i.genres?.length && s.genres?.length) patch.genres = s.genres
  // avviso solo per le serie che seguo (non nascoste, già collegate prima) e solo per episodi davvero nuovi
  const fresh = !rule && before != null && total > before && i.status !== 'hidden' ? total - before : 0
  return { patch, fresh }
}

/** Testo breve dei progressi: "S3 · 12/30 episodes" */
export function progress(i: Item) {
  if (!i.ep?.total) return ''
  const left = i.ep.total - (i.ep.seen ?? 0)
  return left > 0 ? `${i.ep.seen}/${i.ep.total} episodes · ${left} left` : `All ${i.ep.total} episodes`
}

/** Episodi visti uno per uno: per ogni stagione una stringa di 0/1 ("0110" = visti E2 ed E3).
 *  Senza mappa vale il conteggio in ordine (i primi ep.seen episodi) */
export function isSeen(i: Item, s: number, e: number) {
  const m = i.epMap?.[s]
  if (i.epMap) return m?.[e - 1] === '1'
  const before = (i.seasons ?? []).slice(0, s - 1).reduce((a, b) => a + b, 0)
  return before + e <= (i.ep?.seen ?? 0)
}
const mapOf = (i: Item): Record<number, string> => {
  if (i.epMap) return { ...i.epMap }
  const out: Record<number, string> = {}
  ;(i.seasons ?? []).forEach((n, k) => { out[k + 1] = Array.from({ length: n }, (_, e) => (isSeen(i, k + 1, e + 1) ? '1' : '0')).join('') })
  return out
}
const countOf = (m: Record<number, string>) => Object.values(m).reduce((a, v) => a + [...v].filter((c) => c === '1').length, 0)
/** Segna o toglie un episodio; torna la modifica (mappa e conteggio) */
export function toggleEp(i: Item, s: number, e: number): Partial<Item> {
  const m = mapOf(i), n = i.seasons?.[s - 1] ?? e
  const bits = (m[s] ?? '').padEnd(n, '0').split('')
  bits[e - 1] = bits[e - 1] === '1' ? '0' : '1'
  m[s] = bits.join('')
  return { epMap: m, ep: { ...i.ep, seen: countOf(m) } }
}
/** Stagione intera vista (o non vista) */
export function setSeason(i: Item, s: number, on: boolean): Partial<Item> {
  const m = mapOf(i), n = i.seasons?.[s - 1] ?? 0
  m[s] = (on ? '1' : '0').repeat(n)
  return { epMap: m, ep: { ...i.ep, seen: countOf(m) } }
}
export const seasonSeen = (i: Item, s: number) => { const n = i.seasons?.[s - 1] ?? 0; let c = 0; for (let e = 1; e <= n; e++) if (isSeen(i, s, e)) c++; return c }
