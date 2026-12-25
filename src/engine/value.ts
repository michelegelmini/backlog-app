// Valore della libreria e costo per ora di gioco. Importi in centesimi interi.
// Prezzo di un gioco: quanto pagato (campo price, euro, a mano) se c'è, altrimenti il prezzo pieno dello Steam Store italiano.
import type { Item } from './types'

export const CINEMA_PER_HOUR = 475 // biglietto da circa 9,50 € per un film di 2 ore: termine di paragone

/** Centesimi che il gioco è costato, o undefined se non si sa */
export function costOf(i: Item): number | undefined {
  if (i.price != null) return Math.round(i.price * 100)
  if (i.store?.free) return 0
  return i.store?.list
}

/** Centesimi per ora: solo con prezzo noto e almeno mezz'ora giocata */
export function perHour(i: Item): number | undefined {
  const c = costOf(i), m = i.minutes ?? 0
  if (c == null || m < 30) return undefined
  return Math.round((c * 60) / m)
}

/** Ore ancora da giocare per scendere a `target` centesimi l'ora (0 se già sotto) */
export function hoursTo(i: Item, target = 100): number | undefined {
  const c = costOf(i)
  if (c == null || c === 0) return undefined
  return Math.max(0, Math.ceil(c / target - (i.minutes ?? 0) / 60))
}

export interface LibraryValue {
  games: number; priced: number; unknown: number
  spent: number // quanto costano (pagati o prezzo pieno)
  listValue: number // prezzo pieno di tutto quello che ha un prezzo
  nowValue: number // prezzo di oggi (con gli sconti in corso)
  hours: number; perHour?: number
  unplayed: { n: number; value: number } // mai aperti (meno di 30 minuti)
  free: { n: number; hours: number }
  tiers: { label: string; n: number; value: number }[]
  best: Item[]; worst: Item[]; almost: Item[]
  byPlatform: Record<string, { spent: number; hours: number }>
}

export function libraryValue(items: Record<string, Item>): LibraryValue {
  const games = Object.values(items).filter((i) => i.kind === 'game' && !i.deleted && i.status !== 'hidden')
  const priced = games.filter((i) => costOf(i) != null)
  const sum = (l: Item[], f: (i: Item) => number) => l.reduce((a, i) => a + f(i), 0)
  const spent = sum(priced, (i) => costOf(i)!)
  const minutes = sum(priced, (i) => i.minutes ?? 0)
  const unplayed = priced.filter((i) => (i.minutes ?? 0) < 30 && costOf(i)! > 0)
  const free = priced.filter((i) => costOf(i) === 0)
  const paidPlayed = priced.filter((i) => costOf(i)! > 0 && perHour(i) != null)
  const tier = (label: string, f: (c: number) => boolean) => { const l = paidPlayed.filter((i) => f(perHour(i)!)); return { label, n: l.length, value: sum(l, (i) => costOf(i)!) } }
  const byPlatform: LibraryValue['byPlatform'] = {}
  for (const i of priced) {
    const p = (byPlatform[i.platform ?? 'other'] ??= { spent: 0, hours: 0 })
    p.spent += costOf(i)!; p.hours += (i.minutes ?? 0) / 60
  }
  return {
    games: games.length, priced: priced.length, unknown: games.length - priced.length,
    spent,
    listValue: sum(priced, (i) => (i.store?.free ? 0 : i.store?.list ?? costOf(i)!)),
    nowValue: sum(priced, (i) => (i.store?.free ? 0 : i.store?.now ?? i.store?.list ?? costOf(i)!)),
    hours: Math.round(minutes / 60),
    perHour: minutes >= 60 ? Math.round((spent * 60) / minutes) : undefined,
    unplayed: { n: unplayed.length, value: sum(unplayed, (i) => costOf(i)!) },
    free: { n: free.length, hours: Math.round(sum(free, (i) => i.minutes ?? 0) / 60) },
    tiers: [tier('Under €1 an hour', (c) => c < 100), tier('€1 to €5 an hour', (c) => c >= 100 && c <= 500), tier('Over €5 an hour', (c) => c > 500)],
    best: paidPlayed.filter((i) => (i.minutes ?? 0) >= 120).sort((a, b) => perHour(a)! - perHour(b)!).slice(0, 5),
    worst: paidPlayed.length > 5 ? [...paidPlayed].sort((a, b) => perHour(b)! - perHour(a)!).slice(0, 5) : [],
    // in corso o da finire, a poche ore dall'euro l'ora
    byPlatform,
    almost: paidPlayed.filter((i) => ['playing', 'backlog', 'endless'].includes(i.status) && perHour(i)! > 100 && hoursTo(i)! <= 10).sort((a, b) => hoursTo(a)! - hoursTo(b)!).slice(0, 5),
  }
}

const EUR = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' })
const EUR0 = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
/** € 12.99 (o € 1,234 senza decimali per le somme grandi) */
export const money = (c: number, round = false) => (round ? EUR0 : EUR).format(c / 100)
