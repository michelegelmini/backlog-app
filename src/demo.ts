// Dati finti per provare l'app senza chiave (?demo). Nessun dato reale.
import type { Item, Snapshot } from './engine/types'
import type { State } from './store'

const st = (id: number) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900.jpg`

export function demoState(): State {
  const y = new Date().getFullYear()
  const raw: Omit<Item, 't' | 'addedAt'>[] = [
    { id: 'steam-1086940', kind: 'game', title: "Baldur's Gate 3", platform: 'steam', status: 'playing', statusByUser: true, minutes: 3660, cover: st(1086940), lastPlayed: `${y}-12-18`, genres: ['RPG', 'Adventure'], byDevice: { deck: 1400 } },
    { id: 'steam-427520', kind: 'game', title: 'Factorio', platform: 'steam', status: 'playing', minutes: 8520, cover: st(427520), lastPlayed: `${y}-12-08`, genres: ['Simulation', 'Strategy'] },
    { id: 'steam-1145350', kind: 'game', title: 'Hades II', platform: 'steam', status: 'backlog', statusByUser: true, minutes: 0, cover: st(1145350), queue: 1 },
    { id: 'steam-1091500', kind: 'game', title: 'Cyberpunk 2077', platform: 'steam', status: 'backlog', minutes: 0, cover: st(1091500), genres: ['RPG', 'Open world'], about: 'An open-world action-adventure RPG set in the megalopolis of Night City.', deck: { cat: 2, at: '2026-12-25', notes: [{ k: 3, t: 'Some in-game text is small and may be hard to read' }, { k: 3, t: 'Typing text needs the on-screen keyboard opened by hand' }, { k: 4, t: 'All functionality is accessible with the default controller configuration' }] } },
    { id: 'steam-292030', kind: 'game', title: 'The Witcher 3: Wild Hunt', platform: 'steam', status: 'backlog', minutes: 2400, cover: st(292030), lastPlayed: '2022-05-02' },
    { id: 'steam-620', kind: 'game', title: 'Portal 2', platform: 'steam', status: 'done', statusByUser: true, minutes: 600, cover: st(620), finishedAt: `${y}-03-12`, rating: 9.4, genres: ['Action', 'Adventure'], score: { type: 'puzzle', v: { gameplay: 5, story: 4.5, world: 5, audio: 4, tech: 5 } }, tags: ['story', 'replay', 'recommend'], price: 2.44 },
    { id: 'steam-255710', kind: 'game', title: 'Cities: Skylines', platform: 'steam', status: 'dropped', statusByUser: true, minutes: 1900, cover: st(255710), finishedAt: `${y}-06-01` },
    { id: 'steam-367520', kind: 'game', title: 'Hollow Knight', platform: 'steam', status: 'backlog', minutes: 0, cover: st(367520) },
    { id: 'psn-demo1', kind: 'game', title: 'Astro Bot', platform: 'ps5', status: 'done', statusByUser: true, minutes: 840, finishedAt: `${y}-09-20`, rating: 9 },
    { id: 'psn-demo2', kind: 'game', title: 'Ghost of Yōtei', platform: 'ps5', status: 'backlog', minutes: 0, queue: 2 },
    { id: 'psn-demo3', kind: 'game', title: 'Clair Obscur: Expedition 33', platform: 'ps5', status: 'playing', statusByUser: true, minutes: 1500, lastPlayed: `${y}-12-01` },
    { id: 'man-demo1', kind: 'game', title: 'Super Mario Bros. Wonder', platform: 'switch', status: 'playing', statusByUser: true, minutes: 420, lastPlayed: `${y}-11-20`, genres: ['Platformer'] },
    { id: 'film-1', kind: 'film', title: 'Dune: Part Two', service: 'Cinema', status: 'done', statusByUser: true, finishedAt: `${y}-04-02`, rating: 8, runtime: 166 },
    { id: 'film-2', kind: 'film', title: 'Oppenheimer', service: 'Prime Video', status: 'backlog', statusByUser: true, runtime: 180, queue: 3, watch: { at: `${y}-12-20`, opts: [{ service: 'apple', name: 'Apple TV', type: 'rent', link: 'https://tv.apple.com/' }] } },
    { id: 'film-3', kind: 'film', title: 'Train Dreams', year: 2025, status: 'backlog', watch: { at: `${y}-12-20`, opts: [{ service: 'netflix', name: 'Netflix', type: 'subscription', link: 'https://www.netflix.com/' }] } },
    { id: 'series-1', kind: 'series', title: 'Severance', service: 'Apple TV+', status: 'playing', statusByUser: true, ep: { seen: 12, total: 19 }, seasons: [9, 10] },
  ]
  const items = Object.fromEntries(raw.map((i) => [i.id, { ...i, addedAt: `${y}-01-01`, t: 1 } as Item]))
  const snaps: Snapshot[] = []
  const base: Record<string, number> = { 'steam-1086940#deck': 0, 'steam-1086940': 300, 'steam-427520': 7000, 'steam-620': 0, 'steam-255710': 1200, 'psn-demo1': 0, 'psn-demo3': 0 }
  const add = [[0, 60, 80, 0, 0, 0, 0], [0, 0, 120, 600, 0, 0, 0], [0, 0, 0, 0, 300, 0, 0], [100, 200, 100, 0, 400, 0, 0], [100, 300, 0, 0, 0, 0, 0], [200, 400, 200, 0, 0, 0, 0], [200, 500, 300, 0, 0, 0, 0], [300, 600, 200, 0, 0, 300, 0], [200, 700, 100, 0, 0, 540, 0], [100, 300, 200, 0, 0, 0, 600], [0, 100, 400, 0, 0, 0, 500], [200, 300, 120, 0, 0, 0, 400]]
  const keys = Object.keys(base)
  snaps.push({ date: `${y - 1}-12-31`, minutes: { ...base } })
  add.forEach((row, m) => {
    keys.forEach((k, j) => { base[k] += row[j] })
    snaps.push({ date: `${y}-${String(m + 1).padStart(2, '0')}-28`, minutes: { ...base } })
  })
  return { items, snaps, st: { steamId: 'demo' }, has: { steamKey: true, psn: true } }
}
