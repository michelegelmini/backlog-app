// Liste condivise "Together": film e serie da vedere insieme a una persona invitata (sul server del proprietario).
import { useEffect, useState } from 'react'
import type { Item } from './engine/types'
import { call, isDemo, syncKey } from './store'

export interface TogItem { id: string; kind: 'film' | 'series'; title: string; year?: number; cover?: string; runtime?: number; genres?: string[]; motnId?: string; watch?: Item['watch']; by: 'owner' | 'guest'; at: string; watchedAt?: string }
export interface TogList { id: string; name: string; items: TogItem[] }

let cache: TogList[] = []
const subs = new Set<(l: TogList[]) => void>()
const emit = () => subs.forEach((f) => f(cache))
let loading: Promise<void> | null = null

export function reloadTogether() {
  if (isDemo() || !syncKey()) return Promise.resolve()
  loading ??= call<{ lists: TogList[] }>('/api/together').then((r) => { cache = r.lists; emit() }).catch(() => {}).finally(() => { loading = null })
  return loading
}

export function useTogether() {
  const [lists, setLists] = useState(cache)
  useEffect(() => { subs.add(setLists); reloadTogether(); return () => { subs.delete(setLists) } }, [])
  return lists
}

// cambio subito in locale, poi il server
const change = (list: string, f: (l: TogItem[]) => TogItem[], path: string, body: object) => {
  cache = cache.map((l) => (l.id === list ? { ...l, items: f(l.items) } : l)); emit()
  return call(path, { list, ...body }).then(reloadTogether).catch(() => reloadTogether())
}
export const togAdd = (list: string, i: Item) => change(list, (l) => [...l.filter((x) => x.id !== i.id), { id: i.id, kind: i.kind === 'series' ? 'series' : 'film', title: i.title, year: i.year, cover: i.cover, runtime: i.runtime, watch: i.watch, by: 'owner', at: '' }], '/api/together/add',
  { item: { id: i.id, kind: i.kind, title: i.title, year: i.year, cover: i.cover, runtime: i.runtime, genres: i.genres, motnId: i.ext?.motnId, watch: i.watch } })
export const togRemove = (list: string, id: string) => change(list, (l) => l.filter((x) => x.id !== id), '/api/together/remove', { id })
export const togWatched = (list: string, id: string, undo = false) => change(list, (l) => l.map((x) => (x.id === id ? { ...x, watchedAt: undo ? undefined : 'now' } : x)), '/api/together/watched', { id, undo })
/** Lo stesso titolo nella lista (stesso id, o stesso titolo del catalogo) */
export const togHas = (l: TogList, i: Item) => l.items.some((x) => x.id === i.id || (!!i.ext?.motnId && x.motnId === i.ext.motnId))
