// Statistiche e Wrap annuale. Le ore per periodo nascono dalle differenze tra istantanee giornaliere.
import type { Item, Platform, Snapshot } from './types'

export interface YearPlay {
  byMonth: number[] // 12 valori, minuti
  byGame: Record<string, number> // id → minuti nell'anno
  byPlatform: Partial<Record<Platform, number>>
  deck: number // minuti su Steam Deck (dentro byPlatform.steam)
  byGenre: Record<string, number>
  firstDay?: string // prima istantanea usata (i dati partono da qui)
}

export function playInYear(snaps: Snapshot[], items: Record<string, Item>, year: number): YearPlay {
  const s = [...snaps].sort((a, b) => a.date.localeCompare(b.date))
  const byMonth = Array(12).fill(0) as number[]
  const byGame: Record<string, number> = {}
  const byPlatform: YearPlay['byPlatform'] = {}
  const byGenre: Record<string, number> = {}
  let deck = 0
  let firstDay: string | undefined
  for (let k = 1; k < s.length; k++) {
    const b = s[k]
    if (Number(b.date.slice(0, 4)) !== year) continue
    const a = s[k - 1]
    firstDay ??= a.date
    const month = Number(b.date.slice(5, 7)) - 1
    const days = Math.max(1, Math.round((Date.parse(b.date) - Date.parse(a.date)) / 864e5))
    // fonti già presenti nell'istantanea precedente (steam, psn): un titolo nuovo conta solo se la sua fonte era già importata
    const known = new Set(Object.keys(a.minutes).map((id) => id.split('-')[0]))
    for (const [id, m] of Object.entries(b.minutes)) {
      const prev = a.minutes[id]
      // titolo che compare ora: è la base di partenza (ore di tutta la vita), non gioco di quel giorno.
      // Conta solo un gioco davvero nuovo, aggiunto in quei giorni, da una fonte già importata.
      if (prev == null) {
        const src = id.split('-')[0], it = items[id.replace(/#deck$/, '')]
        if (!(src === 'steam' || src === 'psn') || !known.has(src) || !it || it.addedAt < a.date) continue
      }
      const d = m - (prev ?? 0)
      // salti impossibili (più di 20 ore al giorno): doppioni uniti o reimport, non gioco vero
      if (d <= 0 || d > days * 20 * 60) continue
      if (id.endsWith('#deck')) { deck += d; continue }
      byMonth[month] += d
      byGame[id] = (byGame[id] ?? 0) + d
      const p = items[id]?.platform ?? 'other'
      byPlatform[p] = (byPlatform[p] ?? 0) + d
      for (const g of items[id]?.genres?.slice(0, 2) ?? []) byGenre[g] = (byGenre[g] ?? 0) + d
    }
  }
  return { byMonth, byGame, byPlatform, deck: Math.min(deck, byPlatform.steam ?? 0), byGenre, firstDay }
}

// STIMA (richiesta di Michele, 23/12): prima delle istantanee le ore per mese si ricostruiscono "a spanne" dalle date
// della dashboard. Solo i giochi con inizio o fine in quell'anno: ognuno occupa il periodo dalla fine del gioco precedente
// (o dal suo inizio, se c'è) alla sua fine, e le sue ore totali si spalmano sui giorni. Dopo la prima istantanea valgono le misure vere.
export interface Estimate { byMonth: number[]; byGame: Record<string, number>; total: number }
const DAY = 864e5
export function estimateYear(snaps: Snapshot[], items: Record<string, Item>, year: number): Estimate {
  const byMonth = Array(12).fill(0) as number[]
  const byGame: Record<string, number> = {}
  const first = [...snaps].map((x) => x.date).sort()[0]
  const y0 = Date.parse(`${year}-01-01`), y1 = Date.parse(`${year + 1}-01-01`)
  const stop = Math.min(y1, first ? Date.parse(first) : y1)
  if (stop <= y0) return { byMonth, byGame, total: 0 }
  const games = Object.values(items)
    .filter((i) => i.kind === 'game' && (inYear(i.finishedAt, year) || inYear(i.startedAt, year)))
    .map((i) => ({ i, end: i.finishedAt ? Date.parse(i.finishedAt) : stop }))
    .sort((a, b) => a.end - b.end)
  // espansioni senza ore proprie (es. GTA IV: The Lost and Damned): le loro ore stanno nel gioco base, che quindi dura fino all'ultima
  const ends = new Map<string, number>()
  for (const g of games) if (!g.i.minutes) {
    // il gioco base può chiamarsi "GTA IV: The Complete Edition": l'edizione non conta nel confronto
    const base = games.find((b) => b.i.minutes && g.i.title.startsWith(b.i.title.replace(/\s*[:–-]?\s+(the\s+)?\w+ edition$/i, '') + ':'))
    if (base) ends.set(base.i.id, Math.max(ends.get(base.i.id) ?? 0, g.end))
  }
  let prev = y0
  for (const g of games) {
    const i = g.i
    let end = g.end
    const mins = [...snaps].sort((a, b) => a.date.localeCompare(b.date)).find((x) => x.minutes[i.id] != null)?.minutes[i.id] ?? i.minutes ?? 0
    let start = i.startedAt ? Date.parse(i.startedAt) : prev
    if (end - start < 7 * DAY) start = Math.max(y0, end - 7 * DAY)
    if (i.finishedAt) prev = Math.max(prev, end)
    if (!mins) continue
    end = Math.max(end, ends.get(i.id) ?? 0)
    const days = Math.max(1, Math.round((end - start) / DAY))
    // più di 5 ore al giorno in media: sono le ore di tutta la vita (es. Factorio "iniziato" a dicembre), non si stimano
    if (mins / days > 300) continue
    // giochi a cavallo di due anni: si contano solo i giorni dentro l'anno
    for (let t = start; t < end; t += DAY) {
      if (t >= stop) break
      if (t < y0) continue
      const d = mins / days
      byMonth[new Date(t).getUTCMonth()] += d
      byGame[i.id] = (byGame[i.id] ?? 0) + d
    }
  }
  for (const k of Object.keys(byGame)) byGame[k] = Math.round(byGame[k])
  const r = byMonth.map(Math.round)
  return { byMonth: r, byGame, total: r.reduce((a, b) => a + b, 0) }
}

/** Ore dell'anno: misure vere dalle istantanee più la stima per il periodo prima (estimated = minuti stimati) */
export function playWithEstimate(snaps: Snapshot[], items: Record<string, Item>, year: number): YearPlay & { estimated: number } {
  const p = playInYear(snaps, items, year)
  const e = estimateYear(snaps, items, year)
  if (!e.total) return { ...p, estimated: 0 }
  const byGame = { ...p.byGame }, byPlatform = { ...p.byPlatform }, byGenre = { ...p.byGenre }
  for (const [id, m] of Object.entries(e.byGame)) {
    byGame[id] = (byGame[id] ?? 0) + m
    const pl = items[id]?.platform ?? 'other'
    byPlatform[pl] = (byPlatform[pl] ?? 0) + m
    for (const g of items[id]?.genres?.slice(0, 2) ?? []) byGenre[g] = (byGenre[g] ?? 0) + m
  }
  return { ...p, byMonth: p.byMonth.map((m, k) => m + e.byMonth[k]), byGame, byPlatform, byGenre, estimated: e.total }
}

const inYear = (d: string | undefined, y: number) => !!d && d.startsWith(String(y))

export interface Summary {
  finished: { games: number; films: number; series: number }
  added: number
  cleared: number // finiti + abbandonati + nascosti nell'anno
  backlogNow: number
  neverOpened: number
  hours: number
  topGenre?: string
}

export function summary(items: Record<string, Item>, play: YearPlay, year: number): Summary {
  const all = Object.values(items)
  const f = (k: Item['kind']) => all.filter((i) => i.kind === k && i.status === 'done' && inYear(i.finishedAt, year)).length
  const genres: Record<string, number> = {}
  for (const i of all) {
    if (!(inYear(i.finishedAt, year) || play.byGame[i.id])) continue
    for (const g of i.genres ?? []) genres[g] = (genres[g] ?? 0) + 1
  }
  const topGenre = Object.entries(genres).sort((a, b) => b[1] - a[1])[0]?.[0]
  return {
    finished: { games: f('game'), films: f('film'), series: f('series') },
    added: all.filter((i) => i.status !== 'hidden' && inYear(i.addedAt, year)).length,
    cleared: all.filter((i) => ['done', 'dropped'].includes(i.status) && inYear(i.finishedAt, year)).length,
    backlogNow: all.filter((i) => i.status === 'backlog').length,
    neverOpened: all.filter((i) => i.kind === 'game' && i.status === 'backlog' && !i.minutes).length,
    hours: Math.round(play.byMonth.reduce((a, b) => a + b, 0) / 60),
    topGenre,
  }
}

export interface Slide { kicker: string; big: string; title: string; body: string; cover?: string }

const n = (k: number, w: string) => `${k} ${w}${k === 1 ? '' : 's'}`
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const PLAT: Record<Platform, string> = { steam: 'Steam', ps5: 'PS5', ps4: 'PS4', switch: 'Switch', pc: 'PC', other: 'Other' }
export const platformName = (p?: Platform) => (p ? PLAT[p] : '')

export function wrap(items: Record<string, Item>, snaps: Snapshot[], year: number): Slide[] {
  const play = playWithEstimate(snaps, items, year)
  const s = summary(items, play, year)
  const slides: Slide[] = []
  const watched = s.finished.films + s.finished.series
  slides.push({
    kicker: `Your ${year} Wrap`, big: String(s.hours), title: s.hours === 1 ? 'hour of play' : 'hours of play',
    body: `${n(s.finished.games, 'game')} finished, ${n(s.finished.films, 'film')} and ${s.finished.series} series watched.` + (play.estimated ? ' Hours before the nightly imports are estimated from your start and finish dates.' : play.firstDay && play.firstDay > `${year}-01-07` ? ` Play time counted from ${play.firstDay}.` : ''),
  })
  const top = Object.entries(play.byGame).sort((a, b) => b[1] - a[1])[0]
  if (top && items[top[0]]) {
    const g = items[top[0]]
    slides.push({ kicker: 'Game of the year', big: `${Math.round(top[1] / 60)} h`, title: g.title, body: `Your longest run of ${year}, on ${platformName(g.platform)}.`, cover: g.cover })
  }
  const plats = Object.entries(play.byPlatform).sort((a, b) => b[1] - a[1]) as [Platform, number][]
  const tot = plats.reduce((a, b) => a + b[1], 0)
  if (plats.length && tot) {
    const [p, m] = plats[0]
    const rest = plats.slice(1).map(([q, n]) => `${platformName(q)} ${Math.round((n / tot) * 100)}%`).join(', ')
    slides.push({ kicker: 'Favourite platform', big: `${Math.round((m / tot) * 100)}%`, title: platformName(p), body: rest ? `Then ${rest}.` : 'The only one you played this year.' })
  }
  const bm = play.byMonth.indexOf(Math.max(...play.byMonth))
  if (tot) slides.push({ kicker: 'Busiest month', big: MONTHS[bm].slice(0, 3), title: `${Math.round(play.byMonth[bm] / 60)} hours`, body: `Your most played month was ${MONTHS[bm]}.` })
  if (s.topGenre) slides.push({ kicker: 'Genre of the year', big: '#1', title: s.topGenre, body: 'The genre you kept coming back to.' })
  const net = s.cleared - s.added
  slides.push({
    kicker: 'Backlog', big: (net > 0 ? '−' : '+') + Math.abs(net), title: net > 0 ? 'titles cleared overall' : 'titles added overall',
    body: `${s.added} added, ${s.cleared} cleared. ${s.neverOpened} games still never opened.`,
  })
  if (watched) slides.push({ kicker: 'On screen', big: String(watched), title: 'films and series', body: `${n(s.finished.films, 'film')} and ${s.finished.series} series finished in ${year}.` })
  const cine = Object.values(items).filter((i) => i.kind !== 'game' && i.status === 'done' && inYear(i.finishedAt, year) && /cinema/i.test(i.service ?? '')).length
  if (cine) slides.push({ kicker: 'At the cinema', big: String(cine), title: cine === 1 ? 'film on the big screen' : 'films on the big screen', body: `Out of ${n(s.finished.films, 'film')} watched in ${year}.` })
  return slides
}

// famiglie di piattaforme, con il loro colore nell'app: PC verde, PlayStation blu, Nintendo rosso
export type Family = 'pc' | 'playstation' | 'nintendo' | 'other'
export const family = (p?: Platform): Family => (p === 'steam' || p === 'pc' ? 'pc' : p === 'ps4' || p === 'ps5' ? 'playstation' : p === 'switch' ? 'nintendo' : 'other')
export const FAMILY_NAME: Record<Family, string> = { pc: 'PC', playstation: 'PlayStation', nintendo: 'Nintendo', other: 'Other' }
