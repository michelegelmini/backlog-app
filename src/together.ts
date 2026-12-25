// Liste condivise: film e serie da vedere insieme. Il proprietario le crea quando vuole (anche senza invitati)
// e sceglie con chi condividerle; stanno sul suo server.
import { useEffect, useState } from 'react'
import type { Item } from './engine/types'
import { call, isDemo, syncKey } from './store'

export interface TogItem { id: string; kind: 'film' | 'series'; title: string; year?: number; cover?: string; runtime?: number; genres?: string[]; motnId?: string; watch?: Item['watch']; by: string; at: string; watchedAt?: string }
export interface TogList { id: string; name: string; members: { id: string; name: string }[]; items: TogItem[] }
export interface TogInfo { owner: boolean; me: string; people: { id: string; name: string }[] }

let cache: TogList[] = []
export let togInfo: TogInfo = { owner: true, me: 'owner', people: [] }
const subs = new Set<(l: TogList[]) => void>()
const emit = () => subs.forEach((f) => f(cache))
let loading: Promise<void> | null = null

export function reloadTogether() {
  if (isDemo() || !syncKey()) return Promise.resolve()
  loading ??= call<{ lists: TogList[] } & Partial<TogInfo>>('/api/together').then((r) => { cache = r.lists.map((l) => ({ ...l, members: l.members ?? [] })); togInfo = { owner: r.owner ?? true, me: r.me ?? 'owner', people: r.people ?? [] }; emit() }).catch(() => {}).finally(() => { loading = null })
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
export const togAdd = (list: string, i: Item) => change(list, (l) => [...l.filter((x) => x.id !== i.id), { id: i.id, kind: i.kind === 'series' ? 'series' : 'film', title: i.title, year: i.year, cover: i.cover, runtime: i.runtime, watch: i.watch, by: togInfo.me, at: '' }], '/api/together/add',
  { item: { id: i.id, kind: i.kind, title: i.title, year: i.year, cover: i.cover, runtime: i.runtime, genres: i.genres, motnId: i.ext?.motnId, watch: i.watch } })
export const togRemove = (list: string, id: string) => change(list, (l) => l.filter((x) => x.id !== id), '/api/together/remove', { id })
export const togWatched = (list: string, id: string, undo = false) => change(list, (l) => l.map((x) => (x.id === id ? { ...x, watchedAt: undo ? undefined : 'now' } : x)), '/api/together/watched', { id, undo })
/** Lo stesso titolo nella lista (stesso id, o stesso titolo del catalogo) */
export const togHas = (l: TogList, i: Item) => l.items.some((x) => x.id === i.id || (!!i.ext?.motnId && x.motnId === i.ext.motnId))

/** Nuova lista (anche senza nessuno con cui condividerla): torna il suo id */
export async function newList(name: string) {
  if (isDemo()) { const id = 'l' + Date.now(); cache = [...cache, { id, name, members: [], items: [] }]; emit(); return id }
  const r = await call<{ id: string }>('/api/together/list/create', { name }).catch(() => null)
  await reloadTogether()
  return r?.id ?? null
}
export const editList = (list: string, p: { name?: string; members?: string[] }) => {
  cache = cache.map((l) => (l.id === list ? { ...l, ...(p.name ? { name: p.name } : {}), ...(p.members ? { members: p.members.map((id) => ({ id, name: togInfo.people.find((x) => x.id === id)?.name ?? '' })) } : {}) } : l)); emit()
  return isDemo() ? Promise.resolve() : call('/api/together/list/update', { list, ...p }).then(reloadTogether).catch(() => reloadTogether())
}
export const dropList = (list: string) => {
  cache = cache.filter((l) => l.id !== list); emit()
  return isDemo() ? Promise.resolve() : call('/api/together/list/delete', { list }).then(reloadTogether).catch(() => reloadTogether())
}
/** Chi ha aggiunto il titolo, in parole */
export const addedBy = (l: TogList, x: TogItem) => (x.by === togInfo.me || (x.by === 'owner' && togInfo.owner) ? 'added by you'
  : x.by === 'owner' ? 'added by the owner' : `added by ${l.members.find((m) => m.id === x.by)?.name || (x.by === 'guest' ? l.members[0]?.name : '') || 'them'}`)
