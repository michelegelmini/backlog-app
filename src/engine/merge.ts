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
    // un titolo che l'import manda di nuovo torna in libreria (es. tolto per errore come doppione o come app)
    if (next.deleted) delete next.deleted
    if (next.deleted !== old.deleted || next.minutes !== old.minutes || next.lastPlayed !== old.lastPlayed || next.status !== old.status || next.cover !== old.cover) {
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

// ── PlayStation: piattaforma, app non giochi, doppioni ─────────────────────────────

// app multimediali che PSN elenca tra i "giochi"
const MEDIA = /^(youtube|netflix|spotify|twitch|disney\+?|prime video|amazon prime video|apple tv\+?|dazn|plex|crunchyroll|now|infinity\+?|raiplay|mediaset infinity|paramount\+?|max|hbo max|discovery\+?|tim ?vision|sky go|pluto tv|media player|sharefactory|share factory|ps remote play|playstation vr|playstation plus|ps plus|ps vr2 app|web browser|tv ?& ?video|pornhub)$/i
// titolo intero, non l'inizio: "Max Payne" o "Nowhere Prophet" sono giochi
export const isMediaApp = (title: string) => MEDIA.test(title.replace(/[™®]/g, '').replace(/\s+/g, ' ').trim())

// CUSA… = PS4, PPSA… = PS5; altrimenti la categoria o la piattaforma dichiarata
export function psnPlatform(titleId?: string, hint = ''): Platform {
  if (/^PPSA/i.test(titleId ?? '')) return 'ps5'
  if (/^CUSA/i.test(titleId ?? '')) return 'ps4'
  return /ps5/i.test(hint) ? 'ps5' : /ps4/i.test(hint) ? 'ps4' : 'other'
}

// unisce le voci PSN con lo stesso titolo (es. versione giocata e copia in libreria): tiene quella con più ore
export function dedupePsn(list: Imported[]): Imported[] {
  const by = new Map<string, Imported>()
  for (const g of list) {
    if (isMediaApp(g.title)) continue
    const k = normTitle(g.title)
    const o = by.get(k)
    if (!o) { by.set(k, g); continue }
    const [keep, other] = (g.minutes > o.minutes || (g.minutes === o.minutes && !o.lastPlayed && g.lastPlayed)) ? [g, o] : [o, g]
    by.set(k, {
      ...keep,
      minutes: keep.minutes,
      platform: keep.platform === 'ps5' || other.platform === 'ps5' ? 'ps5' : keep.platform === 'other' ? other.platform : keep.platform,
      cover: keep.cover ?? other.cover,
      lastPlayed: [keep.lastPlayed, other.lastPlayed].filter(Boolean).sort().pop(),
      ext: { ...other.ext, ...keep.ext, psPlus: keep.ext?.psPlus ?? other.ext?.psPlus },
    })
  }
  return [...by.values()]
}

// pulizia della libreria già importata: toglie app e doppioni PSN (che il nuovo import non manda più), corregge la piattaforma
export function cleanupPsn(items: Record<string, Item>, keepIds: Set<string>, t = Date.now()): Record<string, Item> {
  const changed: Record<string, Item> = {}
  for (const i of Object.values(items)) {
    if (!i.id.startsWith('psn-') || i.deleted) continue
    if (!keepIds.has(i.id) && !i.statusByUser && (isMediaApp(i.title) || !i.minutes)) { changed[i.id] = { ...i, deleted: true, t }; continue }
    const p = psnPlatform(i.ext?.psnTitleId, i.platform)
    if (i.platform === 'other' && p !== 'other') changed[i.id] = { ...i, platform: p, t }
  }
  return changed
}
