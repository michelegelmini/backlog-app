// Fusione degli import (Steam, PSN) con la libreria. Regola chiave: lo stato scelto da Michele non si tocca mai.
import type { Item, Platform, Snapshot, Status } from './types'

export interface Imported {
  id: string
  title: string
  platform: Platform
  minutes: number
  lastPlayed?: string
  cover?: string
  ext: Item['ext']
}

export const today = (d = new Date()) => {
  const z = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400e3)

// stato iniziale di un gioco appena importato
export function guessStatus(g: Imported, now: string): Status {
  if (!g.minutes) return 'backlog' // mai aperto
  if (g.lastPlayed && daysBetween(g.lastPlayed, now) <= 30) return 'playing'
  return 'backlog' // giocato in passato: da smistare
}

export const neverOpened = (i: Item) => i.kind === 'game' && !i.minutes && i.status === 'backlog'
// giochi importati che Michele non ha ancora guardato uno per uno
export const untriaged = (i: Item) => i.kind === 'game' && !i.statusByUser && i.status === 'backlog'

export function mergeImport(items: Record<string, Item>, imported: Imported[], now = today(), t = Date.now()) {
  const changed: Record<string, Item> = {}
  for (const g of imported) {
    const old = items[g.id]
    if (!old) {
      const status = guessStatus(g, now)
      changed[g.id] = {
        id: g.id, kind: 'game', title: g.title, platform: g.platform, status, minutes: g.minutes,
        lastPlayed: g.lastPlayed, cover: g.cover, ext: g.ext, addedAt: now,
        ...(status === 'playing' ? { startedAt: g.lastPlayed } : {}), t,
      }
      continue
    }
    const next: Item = { ...old, minutes: Math.max(old.minutes ?? 0, g.minutes), lastPlayed: g.lastPlayed ?? old.lastPlayed, cover: old.cover ?? g.cover, ext: { ...g.ext, ...old.ext } }
    // un gioco nel backlog che ricomincia a crescere diventa "in corso", se lo stato non l'ha scelto Michele
    if (!old.statusByUser && old.status === 'backlog' && next.minutes! > (old.minutes ?? 0)) {
      next.status = 'playing'
      next.startedAt = old.startedAt ?? now
    }
    if (next.minutes !== old.minutes || next.lastPlayed !== old.lastPlayed || next.status !== old.status || next.cover !== old.cover) {
      changed[g.id] = { ...next, t }
    }
  }
  return changed
}

export function snapshotOf(items: Record<string, Item>, date = today()): Snapshot {
  const minutes: Record<string, number> = {}
  for (const i of Object.values(items)) if (i.kind === 'game' && i.minutes) minutes[i.id] = i.minutes
  return { date, minutes }
}

// "PT228H56M33S" → minuti
export function isoDurationToMinutes(s?: string): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(s ?? '')
  if (!m) return 0
  return Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) + Math.round(Number(m[4] ?? 0) / 60)
}

// titolo per confronti (doppioni tra PS4 e PS5, ™ ®, maiuscole)
export const normTitle = (s: string) => s.toLowerCase().replace(/[™®©:’'".,!?\-–—]/g, ' ').replace(/\b(ps4|ps5|playstation ?[45]|edition|remastered|director s cut)\b/g, ' ').replace(/\s+/g, ' ').trim()
