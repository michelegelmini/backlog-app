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
  byDevice?: Item['byDevice']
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
        lastPlayed: g.lastPlayed, cover: g.cover, ext: g.ext, addedAt: now, ...(g.byDevice ? { byDevice: g.byDevice } : {}),
        ...(status === 'playing' ? { startedAt: g.lastPlayed } : {}), t,
      }
      continue
    }
    const next: Item = { ...old, minutes: Math.max(old.minutes ?? 0, g.minutes), lastPlayed: g.lastPlayed ?? old.lastPlayed, cover: old.cover ?? g.cover, ext: { ...g.ext, ...old.ext }, ...(g.byDevice ? { byDevice: g.byDevice } : {}) }
    // un gioco nel backlog che ricomincia a crescere diventa "in corso", se lo stato non l'ha scelto Michele
    if (!old.statusByUser && old.status === 'backlog' && next.minutes! > (old.minutes ?? 0)) {
      next.status = 'playing'
      next.startedAt = old.startedAt ?? now
    }
    // un titolo che l'import manda di nuovo torna in libreria (es. tolto per errore come doppione o come app)
    if (next.deleted) delete next.deleted
    if (next.deleted !== old.deleted || next.byDevice?.deck !== old.byDevice?.deck || next.minutes !== old.minutes || next.lastPlayed !== old.lastPlayed || next.status !== old.status || next.cover !== old.cover) {
      changed[g.id] = { ...next, t }
    }
  }
  return changed
}

export function snapshotOf(items: Record<string, Item>, date = today()): Snapshot {
  const minutes: Record<string, number> = {}
  for (const i of Object.values(items)) {
    if (i.kind !== 'game' || i.deleted) continue
    if (i.minutes) minutes[i.id] = i.minutes
    // minuti su Steam Deck: chiave a parte, per dividere le ore dell'anno tra Deck e PC
    if (i.byDevice?.deck) minutes[i.id + '#deck'] = i.byDevice.deck
  }
  return { date, minutes }
}

// "PT228H56M33S" → minuti
export function isoDurationToMinutes(s?: string): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(s ?? '')
  if (!m) return 0
  return Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) + Math.round(Number(m[4] ?? 0) / 60)
}

// titolo per confronti (doppioni tra PS4 e PS5, ™ ®, maiuscole)
export const normTitle = (s: string) => s.toLowerCase()
  .replace(/[™®©:’'".,!?()[\]\-–—]/g, ' ')
  .replace(/\b(ps4|ps5|playstation ?[45])( (e|and|&) (ps4|ps5|playstation ?[45]))?\b/g, ' ')
  .replace(/\b(edition|remastered|director s cut)\b/g, ' ')
  .replace(/\s+/g, ' ').trim()

// titolo da mostrare: senza ™ ® e senza "(PlayStation®5)" o "PS4™ e PS5™" in fondo
export const cleanPsnTitle = (s: string) => s.replace(/[™®]/g, '')
  .replace(/\s*\(?(ps4|ps5|playstation ?[45])( (e|and|&) (ps4|ps5|playstation ?[45]))?\)?\s*$/i, '')
  .replace(/\s+/g, ' ').trim()

// ── PlayStation: piattaforma, app non giochi, doppioni ─────────────────────────────

// app multimediali che PSN elenca tra i "giochi"
const MEDIA = /^(youtube|netflix|spotify|twitch|disney\+?|prime video|amazon prime video|apple tv\+?|dazn|plex|crunchyroll|now|infinity\+?|raiplay|mediaset infinity|paramount\+?|max|hbo max|discovery\+?|tim ?vision|sky go|pluto tv|media player|sharefactory|share factory|ps remote play|playstation vr|playstation plus|ps plus|ps vr2 app|web browser|tv ?& ?video|pornhub)$/i
// contenuti aggiuntivi che PSN elenca come titoli a sé
const EXTRA = /(contenuti extra|contenuto extra|extra content|bonus content|soundtrack|colonna sonora|season pass|expansion pass|\bdlc\b|avatar|tema dinamico|dynamic theme)/i
// titolo intero, non l'inizio: "Max Payne" o "Nowhere Prophet" sono giochi
export const isMediaApp = (title: string) => MEDIA.test(title.replace(/[™®]/g, '').replace(/\s+/g, ' ').trim())
export const isNotGame = (title: string) => isMediaApp(title) || EXTRA.test(title)

// CUSA… = PS4, PPSA… = PS5; altrimenti la categoria o la piattaforma dichiarata
export function psnPlatform(titleId?: string, hint = ''): Platform {
  if (/^PPSA/i.test(titleId ?? '')) return 'ps5'
  if (/^CUSA/i.test(titleId ?? '')) return 'ps4'
  return /ps5/i.test(hint) ? 'ps5' : /ps4/i.test(hint) ? 'ps4' : 'other'
}

const shorter = (a: string, b: string) => (cleanPsnTitle(b).length < cleanPsnTitle(a).length ? b : a)

function joinPsn(o: Imported, g: Imported): Imported {
  const [keep, other] = (g.minutes > o.minutes || (g.minutes === o.minutes && !o.lastPlayed && g.lastPlayed)) ? [g, o] : [o, g]
  return {
    ...keep,
    title: cleanPsnTitle(shorter(keep.title, other.title)),
    platform: keep.platform === 'ps5' || other.platform === 'ps5' ? 'ps5' : keep.platform === 'other' ? other.platform : keep.platform,
    cover: keep.cover ?? other.cover,
    lastPlayed: [keep.lastPlayed, other.lastPlayed].filter(Boolean).sort().pop(),
    ext: { ...other.ext, ...keep.ext, psPlus: keep.ext?.psPlus ?? other.ext?.psPlus },
  }
}

function groupBy(list: Imported[], key: (g: Imported) => string | undefined): Imported[] {
  const by = new Map<string, Imported>(), out: Imported[] = []
  for (const g of list) {
    const k = key(g)
    if (!k) { out.push(g); continue }
    const o = by.get(k)
    by.set(k, o ? joinPsn(o, g) : g)
  }
  return [...out, ...by.values()]
}

// un gioco una volta sola: prima per codice del titolo (versione giocata + copia in libreria), poi per titolo (PS4 + PS5).
// Tiene la voce con più ore, il titolo più pulito e la copertina dell'altra; via app e contenuti extra.
export function dedupePsn(list: Imported[]): Imported[] {
  const games = list.filter((g) => !isNotGame(g.title)).map((g) => ({ ...g, title: cleanPsnTitle(g.title) }))
  const byCode = groupBy(games, (g) => g.ext?.psnTitleId?.replace(/_\d+$/, ''))
  return groupBy(byCode, (g) => normTitle(g.title))
}

// pulizia della libreria già importata. Ogni import PSN manda tutto: un titolo psn- che non c'è più è un doppione,
// un'app o un contenuto extra e si toglie (se Michele non ne ha scelto lo stato). Corregge anche titolo e piattaforma.
export function cleanupPsn(items: Record<string, Item>, imported: Imported[], t = Date.now()): Record<string, Item> {
  const changed: Record<string, Item> = {}
  if (!imported.length) return changed
  const keep = new Map(imported.map((g) => [g.id, g]))
  for (const i of Object.values(items)) {
    if (!i.id.startsWith('psn-') || i.deleted) continue
    const g = keep.get(i.id)
    if (!g) { if (!i.statusByUser) changed[i.id] = { ...i, deleted: true, t }; continue }
    const platform = i.platform === 'other' ? (g.platform !== 'other' ? g.platform : psnPlatform(i.ext?.psnTitleId)) : i.platform
    const title = cleanPsnTitle(i.title) !== i.title ? g.title : i.title
    if (platform !== i.platform || title !== i.title) changed[i.id] = { ...i, platform, title, t }
  }
  return changed
}

// AVVISO HORROR (Michele, 23/12): non gestisce horror e splatter (il massimo è stato The Last of Us Parte I).
// Prima i tag degli utenti di Steam (i più affidabili), poi un elenco di titoli noti, poi le parole nella descrizione.
// strong = quasi certamente horror o splatter; mild = temi cupi da controllare (zombie, tensione…)
// tag: [nome, posizione massima per l'avviso forte, posizione massima per quello lieve] (i tag di Steam sono in ordine di voti)
const TAGS: [string, number, number][] = [['Horror', 6, 12], ['Survival Horror', 6, 12], ['Cosmic Horror', 6, 12], ['Lovecraftian', 4, 10], ['Psychological Horror', 3, 10], ['Gore', 3, 8], ['Zombies', 0, 8], ['Blood', 0, 5], ['Thriller', 0, 5], ['Supernatural', 0, 5]]
const KNOWN_STRONG = /\b(callisto protocol|dark pictures|little hope|man of medan|house of ashes|amanda the adventurer|scp|buddy simulator|outlast|resident evil|silent hill|dead space|until dawn|alan wake|layers of fear|doom( eternal)?|prodeus|boltgun|evil within|five nights|golden light|sker ritual)\b/i
const KNOWN_MILD = /\b(last of us|back 4 blood|hunt: showdown|ghostwire|metro (exodus|2033|last light)|a plague tale|inside|bioshock|dying light|days gone|limbo|stray(?! gods)|subnautica|call of the sea|beacon pines|outer wilds|maneater|evil west|half-life|remnant: from the ashes|corpse keeper|soulstice)\b/i
// giochi segnalati per sbaglio dai tag o dalle parole (spade, comicità, azione senza horror)
const KNOWN_SAFE = /\b(chivalry|mordhau|deathmatch|ghostrunner|total war|unpacking|team fortress|the long dark|monkey island|like a dragon|rogue lords|stanley parable|getting over it|jackbox|sifu|sleeping dogs|hitman|no more heroes|trover|disciples|ultimate epic battle|just die already|pumpkin jack|aragami|raji|tails noir)\b/i
const STRONG = /\b(horror|splatter|gore|gory|terrifying|jump ?scares?|dismember\w*|blood-?soaked|grotesque)\b/i
const MILD = /\b(zombies?|undead|haunted|haunting|creepy|scary|nightmares?|dread|eldritch|lovecraft\w*|demonic|disturbing|macabre)\b/i
export function horrorRisk(i: Pick<Item, 'title' | 'about' | 'genres' | 'stags'>): { level: 'strong' | 'mild'; word: string } | null {
  // prima i titoli noti (valgono più dei tag), poi i tag secondo la loro posizione, poi le parole nella descrizione
  if (KNOWN_SAFE.test(i.title)) return null
  if (KNOWN_STRONG.test(i.title)) return { level: 'strong', word: 'known horror' }
  if (KNOWN_MILD.test(i.title)) return { level: 'mild', word: 'known dark game' }
  let mild: string | undefined
  for (const [t, s, m] of TAGS) {
    const k = i.stags?.indexOf(t) ?? -1
    if (k < 0) continue
    if (k < s) return { level: 'strong', word: t.toLowerCase() }
    if (k < m) mild ??= t.toLowerCase()
  }
  // descrizione senza le negazioni ("no zombies")
  const text = [i.title, ...(i.genres ?? []), (i.about ?? '').replace(/\bno (zombies?|monsters?)\b/gi, '')].join(' · ')
  const st = STRONG.exec(text)
  if (st && !i.stags?.length) return { level: 'strong', word: st[0].toLowerCase() }
  if (st || mild) return { level: 'mild', word: (mild ?? st![0]).toLowerCase() }
  const w = MILD.exec(text)
  return w ? { level: 'mild', word: w[0].toLowerCase() } : null
}

// AVVISO SOLO MULTIPLAYER (Michele, 23/12): non gli interessano i giochi solo online; con una campagna vera (es. Call of Duty) niente avviso.
const MP_CAT = ['Multi-player', 'Online PvP', 'Online Co-op', 'MMO', 'PvP', 'Co-op', 'Cross-Platform Multiplayer']
const MP_KNOWN = /\b(team fortress|counter-strike|apex legends|overwatch|rainbow six siege|hunt: showdown|chivalry|mordhau|back 4 blood|deathmatch|pubg|fall guys|rocket league|dead by daylight|warframe|destiny 2|the finals|splitgate|naraka|for honor|sea of thieves)\b/i
export function multiOnly(i: Pick<Item, 'title' | 'modes' | 'stags' | 'about'>): boolean {
  // campagna in co-op o storia (es. It Takes Two): non è "solo multiplayer"
  if (i.stags?.some((t) => ['Story Rich', 'Co-op Campaign'].includes(t))) return false
  // le categorie dello Store valgono più del tag "Singleplayer" degli utenti (Hell Let Loose ce l'ha); solo in locale, sullo stesso schermo: niente avviso
  if (i.modes?.includes('Single-player')) return false
  if (i.modes?.some((m) => MP_CAT.includes(m))) return i.modes.some((m) => /online|mmo/i.test(m)) || !i.modes.some((m) => /split screen/i.test(m))
  if (!i.modes?.length && i.stags?.includes('Singleplayer')) return false
  if (MP_KNOWN.test(i.title)) return true
  const top = i.stags?.slice(0, 6) ?? []
  return top.includes('Massively Multiplayer') && !i.stags?.includes('Singleplayer')
}

// Ore arrivate in ritardo (es. Steam Deck offline): l'aumento tra l'ultima istantanea e quella di oggi
// viene spostato al giorno `date` in cui si è giocato davvero. Si crea l'istantanea del giorno prima
// (senza l'aumento) e quella di `date` (con l'aumento), e l'aumento si aggiunge a tutte quelle in mezzo.
export function backdateSnaps(snaps: Snapshot[], date: string, now: string): { put: Snapshot[]; delta: Record<string, number> } {
  const list = [...snaps].sort((a, b) => a.date.localeCompare(b.date))
  const cur = list.find((s) => s.date === now)
  const prev = [...list].reverse().find((s) => s.date < now)
  if (!cur || !prev || date >= now) return { put: [], delta: {} }
  const delta: Record<string, number> = {}
  for (const [id, m] of Object.entries(cur.minutes)) {
    const d = m - (prev.minutes[id] ?? 0)
    if (d > 0 && id.startsWith('steam-')) delta[id] = d
  }
  if (!Object.keys(delta).length) return { put: [], delta }
  const add = (s: Snapshot): Snapshot => {
    const minutes = { ...s.minutes }
    for (const [id, d] of Object.entries(delta)) minutes[id] = (minutes[id] ?? 0) + d
    return { date: s.date, minutes }
  }
  const dayBefore = new Date(Date.parse(date + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10)
  // istantanea da cui partire per i giorni nuovi: deve contenere i giochi Steam (quella del 22/12 non li ha)
  const hasSteam = (s: Snapshot) => Object.keys(s.minutes).some((k) => k.startsWith('steam-'))
  const base = list.filter((s) => s.date <= date && hasSteam(s)).pop() ?? list.find(hasSteam)
  if (!base) return { put: [], delta }
  const put: Snapshot[] = []
  if (!list.some((s) => s.date === dayBefore)) put.push({ date: dayBefore, minutes: { ...base.minutes } })
  const exact = list.find((s) => s.date === date)
  put.push(add(exact ?? { date, minutes: base.minutes }))
  for (const s of list) if (s.date > date && s.date < now) put.push(add(s))
  return { put, delta }
}
