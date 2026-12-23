// Voto dei giochi per criteri. La qualità (0–10) è separata dal valore (ore per euro), che non entra nel voto.
import type { Criterion, GameType, Item, Score } from './types'

export const CRITERIA: { k: Criterion; name: string; hint: string }[] = [
  { k: 'gameplay', name: 'Gameplay', hint: 'Controls, systems, variety, pacing' },
  { k: 'story', name: 'Story & writing', hint: 'Plot, characters, dialogue' },
  { k: 'world', name: 'World & atmosphere', hint: 'Art direction, immersion, feel' },
  { k: 'audio', name: 'Audio', hint: 'Music, voice acting, sound effects' },
  { k: 'tech', name: 'Technical', hint: 'Performance, bugs, polish' },
]

// cosa vuol dire ogni livello: uguale per tutti i criteri, i giochi di riferimento li dà la libreria
export const LEVELS: Record<number, string> = { 1: 'Poor', 2: 'Weak', 3: 'Good', 4: 'Great', 5: 'Best in class' }

export const TYPES: { k: GameType; name: string }[] = [
  { k: 'narrative', name: 'Story-driven' },
  { k: 'openworld', name: 'Open world / sandbox' },
  { k: 'action', name: 'Action / other' },
  { k: 'puzzle', name: 'Puzzle' },
  { k: 'multiplayer', name: 'Multiplayer' },
]

// pesi in percentuale per tipo di gioco (somma 100)
export const WEIGHTS: Record<GameType, Record<Criterion, number>> = {
  narrative: { gameplay: 25, story: 30, world: 20, audio: 10, tech: 15 },
  openworld: { gameplay: 40, story: 15, world: 20, audio: 10, tech: 15 },
  action: { gameplay: 35, story: 20, world: 20, audio: 10, tech: 15 },
  puzzle: { gameplay: 45, story: 5, world: 25, audio: 10, tech: 15 },
  multiplayer: { gameplay: 50, story: 0, world: 20, audio: 10, tech: 20 },
}

// tipo proposto dai generi Steam (Michele può cambiarlo)
export function guessType(genres: string[] = []): GameType {
  const g = genres.join(' ').toLowerCase()
  if (/massively|multiplayer/.test(g)) return 'multiplayer'
  if (/puzzle/.test(g)) return 'puzzle'
  if (/rpg|adventure/.test(g) && !/action/.test(g)) return 'narrative'
  if (/open world|sandbox/.test(g)) return 'openworld'
  return 'action'
}

/** Voto 0–10 con un decimale. I criteri senza valore non contano (il loro peso si ridistribuisce). */
export function computeRating(sc: Score): number | undefined {
  const w = WEIGHTS[sc.type]
  let sum = 0, tot = 0
  for (const { k } of CRITERIA) {
    const v = sc.v[k]
    if (v == null || !w[k]) continue
    sum += ((v - 1) / 4) * w[k] // 1 → 0, 5 → 1
    tot += w[k]
  }
  if (!tot) return undefined
  const gut = Math.max(-0.5, Math.min(0.5, sc.gut ?? 0))
  return Math.round(Math.max(0, Math.min(10, (sum / tot) * 10 + gut)) * 10) / 10
}

/** Giochi di riferimento: altri giochi a cui Michele ha dato lo stesso valore in quel criterio (per restare coerente) */
export function anchors(items: Item[], k: Criterion, v: number, exceptId: string, max = 3): string[] {
  return items
    .filter((i) => i.id !== exceptId && i.score?.v[k] === v)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, max)
    .map((i) => i.title)
}

/** Valore: ore per euro (solo informazione) */
export const hoursPerEuro = (i: Item) => (i.price && i.minutes ? Math.round((i.minutes / 60 / i.price) * 10) / 10 : undefined)
