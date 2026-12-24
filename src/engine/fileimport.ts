// Import da file (JSON): titoli già visti o giocati, da un vecchio foglio o da un'altra app.
// Se il titolo c'è già (stesso tipo e titolo, anche con ™ ® o PS4/PS5) si aggiorna, altrimenti si crea.
// Rifare lo stesso import non crea doppioni.
import { normTitle, today } from './merge'
import { family } from './stats'
import type { Item, Kind, Platform, Status } from './types'

export interface FileRow {
  kind: Kind
  title: string
  aka?: string[] // altri titoli con cui può essere in libreria
  platform?: Platform
  service?: string
  status?: Status
  startedAt?: string
  finishedAt?: string
  rating?: number
  notes?: string
  year?: number
  minutes?: number
  price?: number
  queue?: number // ordine nella coda Up next (1 = primo): si mette dopo quelli già in coda
}

const KINDS: Kind[] = ['game', 'film', 'series']
const STATUSES: Status[] = ['backlog', 'maybe', 'endless', 'playing', 'done', 'dropped', 'wishlist', 'hidden']
const DAY = /^\d{4}-\d{2}-\d{2}$/

// id stabile per i titoli creati dall'import
function hash(s: string) {
  let h = 5381
  for (const c of s) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0
  return h.toString(36)
}

/** Controlla il file: restituisce le righe valide e quante sono state scartate */
export function parseFile(json: unknown): { rows: FileRow[]; skipped: number } {
  const list = Array.isArray(json) ? json : (json as { items?: unknown[] })?.items
  if (!Array.isArray(list)) throw new Error('The file must contain a list of titles')
  const rows: FileRow[] = []
  let skipped = 0
  for (const r of list as Partial<FileRow>[]) {
    if (!r || typeof r.title !== 'string' || !r.title.trim() || !KINDS.includes(r.kind as Kind)) { skipped++; continue }
    rows.push({
      ...r, kind: r.kind as Kind, title: r.title.trim(),
      status: STATUSES.includes(r.status as Status) ? r.status : undefined,
      startedAt: DAY.test(r.startedAt ?? '') ? r.startedAt : undefined,
      finishedAt: DAY.test(r.finishedAt ?? '') ? r.finishedAt : undefined,
      rating: typeof r.rating === 'number' && r.rating >= 0 && r.rating <= 10 ? r.rating : undefined,
    })
  }
  return { rows, skipped }
}

/** Applica le righe alla libreria. Restituisce i titoli cambiati o creati, e i conteggi */
export function applyFile(items: Record<string, Item>, rows: FileRow[], t = Date.now(), now = today()) {
  const changed: Record<string, Item> = {}
  let updated = 0, created = 0
  const live = Object.values(items).filter((i) => !i.deleted)
  const qBase = Math.max(0, ...live.map((i) => i.queue ?? 0))
  const q = (r: FileRow) => (typeof r.queue === 'number' && r.queue > 0 ? { queue: qBase + r.queue } : {})
  for (const r of rows) {
    const keys = new Set([r.title, ...(r.aka ?? [])].map(normTitle))
    const pool = live.filter((i) => i.kind === r.kind && keys.has(normTitle(i.title)))
    // a parità di titolo: prima la stessa famiglia di piattaforme, poi chi ha più ore
    pool.sort((a, b) => Number(r.platform && family(b.platform) === family(r.platform)) - Number(r.platform && family(a.platform) === family(r.platform)) || (b.minutes ?? 0) - (a.minutes ?? 0))
    const old = changed[pool[0]?.id] ?? pool[0]
    const notes = (o?: string) => (!r.notes ? o : o?.includes(r.notes) ? o : [o, r.notes].filter(Boolean).join('\n'))
    if (old) {
      const n: Item = {
        ...old,
        ...(r.status ? { status: r.status, statusByUser: true } : {}),
        startedAt: old.startedAt ?? r.startedAt,
        finishedAt: old.finishedAt ?? r.finishedAt,
        ...(!old.minutes && r.minutes ? { minutes: r.minutes } : {}),
        rating: old.rating ?? r.rating,
        notes: notes(old.notes),
        price: old.price ?? r.price,
        service: old.service ?? r.service,
        year: old.year ?? r.year,
        t,
      }
      if (r.status && r.status !== 'backlog') n.queue = undefined
      else if (old.queue == null) Object.assign(n, q(r))
      changed[old.id] = n; updated++
      continue
    }
    const id = `${r.kind === 'game' ? 'man' : r.kind}-f${hash(r.kind + normTitle(r.title))}`
    if (changed[id] || items[id]) { // stesso titolo due volte nel file, o già importato e poi rimosso
      const base = changed[id] ?? items[id]
      changed[id] = { ...base, deleted: undefined, notes: notes(base.notes), t }
      continue
    }
    changed[id] = {
      id, kind: r.kind, title: r.title, status: r.status ?? 'backlog', statusByUser: true, addedAt: now,
      ...(r.kind === 'game' ? { platform: r.platform ?? 'other' } : { service: r.service }),
      ...(r.minutes ? { minutes: r.minutes } : {}),
      startedAt: r.startedAt, finishedAt: r.finishedAt, rating: r.rating, notes: r.notes, year: r.year, price: r.price, ...q(r), t,
    }
    created++
  }
  return { changed, updated, created }
}
