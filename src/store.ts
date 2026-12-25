// Stato dell'app: copia locale (apre subito, anche offline) + sincronizzazione col Worker (/api/state) protetta dalla chiave.
import { useEffect, useRef, useState } from 'react'
import { demoState } from './demo'
import { isNative } from './native'
import type { Item, Settings, Snapshot } from './engine/types'

export interface State {
  items: Record<string, Item>
  snaps: Snapshot[]
  st: Settings
  has: { steamKey: boolean; psn: boolean; streaming?: boolean; tmdb?: boolean; apns?: boolean; devices?: number }
  me?: { owner: boolean } // proprietario del server o persona invitata
}

const LS = 'backlog.v1'
export const KEY_LS = 'backlog.syncKey'
// nell'app nativa i file sono dentro l'app: le chiamate vanno all'indirizzo del server collegato (dal link di collegamento)
const SERVER_LS = 'backlog.server'
export const server = () => { try { return isNative ? localStorage.getItem(SERVER_LS) ?? '' : '' } catch { return '' } }

/** Collega il dispositivo: accetta il link https://…/#sync=CHIAVE o, nel sito, la sola chiave. Restituisce un errore o '' */
export function linkDevice(input: string): string {
  const t = input.trim()
  const m = /^(https:\/\/[A-Za-z0-9.-]+)\/?#sync=([A-Za-z0-9]{16,64})$/.exec(t)
  if (m) {
    if (isNative) try { localStorage.setItem(SERVER_LS, m[1]) } catch { /* niente */ }
    setSyncKey(m[2]); return ''
  }
  if (isNative) return 'Paste the whole link: https://…/#sync=…'
  if (!/^[A-Za-z0-9]{16,64}$/.test(t)) return 'That does not look like a sync key'
  setSyncKey(t); return ''
}
export const unlinkDevice = () => { setSyncKey(''); try { localStorage.removeItem(SERVER_LS) } catch { /* niente */ } }
export const isDemo = () => new URLSearchParams(location.search).has('demo')
export const syncKey = () => { try { return localStorage.getItem(KEY_LS) ?? '' } catch { return '' } }
export const setSyncKey = (k: string) => { try { k ? localStorage.setItem(KEY_LS, k) : localStorage.removeItem(KEY_LS) } catch { /* niente */ } }

const empty = (): State => ({ items: {}, snaps: [], st: {}, has: { steamKey: false, psn: false } })
const readLocal = (): State => { try { return { ...empty(), ...JSON.parse(localStorage.getItem(LS) ?? '') } } catch { return empty() } }
const writeLocal = (s: State) => { try { localStorage.setItem(LS, JSON.stringify(s)) } catch { /* pieno */ } }

export async function call<T = unknown>(path: string, body?: unknown): Promise<T> {
  if (isNative && !server()) throw new Error('Link this device in Settings first')
  const r = await fetch(server() + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { authorization: 'Bearer ' + syncKey(), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { error?: string }).error ?? 'HTTP ' + r.status)
  return j as T
}

export function useBacklog() {
  const demo = isDemo()
  const [s, setS] = useState<State>(() => (demo ? demoState() : readLocal()))
  const [sync, setSync] = useState<{ on: boolean; err: string; busy: boolean }>({ on: !demo && !!syncKey(), err: '', busy: false })
  const pending = useRef<Record<string, Item>>({})
  const ref = useRef(s)
  ref.current = s

  const commit = (next: State) => { setS(next); if (!demo) writeLocal(next) }

  const flush = async () => {
    const items = pending.current
    if (demo || !syncKey() || !Object.keys(items).length) return
    pending.current = {}
    try { await call('/api/state/items', { items }); setSync((x) => ({ ...x, err: '' })) } catch (e) {
      pending.current = { ...items, ...pending.current }
      setSync((x) => ({ ...x, err: (e as Error).message }))
    }
  }

  const pull = async () => {
    if (demo || !syncKey()) return
    try {
      await flush()
      const remote = await call<State>('/api/state')
      // al primo collegamento il dispositivo manda ciò che ha di più recente
      const local = ref.current.items
      const up: Record<string, Item> = {}
      for (const [id, v] of Object.entries(local)) if (!remote.items[id] || remote.items[id].t < v.t) up[id] = v
      if (Object.keys(up).length) { pending.current = { ...pending.current, ...up }; Object.assign(remote.items, up); await flush() }
      commit({ ...empty(), ...remote })
      setSync({ on: true, err: '', busy: false })
    } catch (e) { setSync((x) => ({ ...x, on: true, err: (e as Error).message })) }
  }

  useEffect(() => {
    pull()
    const t = setInterval(pull, 60e3)
    const v = () => document.visibilityState === 'visible' && pull()
    document.addEventListener('visibilitychange', v)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', v) }
  }, [])

  const save = (...list: Item[]) => {
    const t = Date.now()
    const items = { ...ref.current.items }
    for (const i of list) { items[i.id] = { ...i, t }; pending.current[i.id] = items[i.id] }
    commit({ ...ref.current, items })
    flush()
  }

  const runImport = async (src: 'steam' | 'psn') => {
    setSync((x) => ({ ...x, busy: true }))
    try {
      const r = await call<{ total: number; changed: number }>('/api/import/' + src, {})
      await pull()
      return `${r.total} games found, ${r.changed} updated`
    } finally { setSync((x) => ({ ...x, busy: false })) }
  }

  return { s, sync, save, pull, runImport, demo }
}
