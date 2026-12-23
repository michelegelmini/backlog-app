// Stato di Backlog in un Durable Object con SQLite: un solo oggetto ("michele").
// Chiavi: i:<id> = un titolo, st = impostazioni, snap:<AAAA-MM-GG> = istantanea delle ore, sec:* = credenziali (mai restituite all'app).
import { DurableObject } from 'cloudflare:workers'
import { fillGenres } from './genres.js'
import { watchCheck, watchOf } from './streaming.js'
import { cleanupPsn, mergeImport, snapshotOf, today } from '../src/engine/merge'

const ID = /^[A-Za-z0-9_.-]{1,100}$/

export class BacklogState extends DurableObject {
  async items() {
    return Object.fromEntries([...(await this.ctx.storage.list({ prefix: 'i:' }))].map(([k, v]) => [k.slice(2), v]))
  }

  async getAll() {
    const s = this.ctx.storage
    const snaps = [...(await s.list({ prefix: 'snap:' }))].map(([, v]) => v)
    const sec = await s.get(['sec:steamKey', 'sec:psnRefresh', 'sec:motnKey'])
    return {
      items: await this.items(),
      st: (await s.get('st')) ?? {},
      snaps,
      has: { steamKey: sec.has('sec:steamKey'), psn: sec.has('sec:psnRefresh'), streaming: sec.has('sec:motnKey') },
    }
  }

  // vince la versione più recente (t), così due dispositivi non si sovrascrivono
  async putItems(items) {
    const ids = Object.keys(items ?? {}).filter((id) => ID.test(id))
    const cur = await this.ctx.storage.get(ids.map((id) => 'i:' + id))
    const put = {}
    for (const id of ids) {
      const v = items[id]
      if (typeof v?.t !== 'number' || v.id !== id) continue
      const old = cur.get('i:' + id)
      if (!old || (old.t ?? 0) <= v.t) put['i:' + id] = v
    }
    for (let k = Object.keys(put); k.length; k = k.slice(128)) await this.ctx.storage.put(Object.fromEntries(k.slice(0, 128).map((x) => [x, put[x]])))
    return Object.keys(put).length
  }

  async putSettings(st) {
    const old = (await this.ctx.storage.get('st')) ?? {}
    await this.ctx.storage.put('st', { ...old, ...st })
  }

  async setSecret(name, value) {
    if (!['steamKey', 'psnRefresh', 'motnKey'].includes(name)) throw new Error('bad secret')
    if (value) await this.ctx.storage.put('sec:' + name, value)
    else await this.ctx.storage.delete('sec:' + name)
  }
  async secret(name) { return this.ctx.storage.get('sec:' + name) }

  // applica un import (Steam o PSN), poi aggiorna l'istantanea di oggi
  async applyImport(imported, source) {
    const items = await this.items()
    const changed = mergeImport(items, imported)
    // PSN: toglie doppioni e app rimasti da import precedenti
    if (source === 'psn') Object.assign(changed, cleanupPsn({ ...items, ...changed }, imported))
    await this.putItems(changed)
    const st = (await this.ctx.storage.get('st')) ?? {}
    await this.ctx.storage.put('st', { ...st, lastImport: { ...st.lastImport, [source]: new Date().toISOString() } })
    await this.snapshot()
    return { total: imported.length, changed: Object.keys(changed).length }
  }

  // generi dallo Steam Store, pochi giochi per volta
  async genres(max) {
    const { patch, left } = await fillGenres(await this.items(), max)
    const t = Date.now()
    for (const v of Object.values(patch)) v.t = t
    await this.putItems(patch)
    return { done: Object.keys(patch).length, left }
  }

  // collega un film o una serie al catalogo di Streaming Availability e salva dove si vede
  async linkWatch(id, motnId) {
    const key = await this.secret('motnKey')
    if (!key) throw new Error('Streaming: paste the API key in Settings')
    const item = await this.ctx.storage.get('i:' + id)
    if (!item) throw new Error('Title not found')
    const opts = motnId ? await watchOf(key, motnId) : null
    const next = { ...item, ext: { ...item.ext, motnId: motnId || undefined }, watch: opts ? { at: today(), opts } : undefined, t: Date.now() }
    await this.ctx.storage.put('i:' + id, next)
    return next
  }

  // ricontrolla dove si vedono i titoli da vedere; i nuovi arrivi sui servizi di Michele diventano avvisi
  async watchCheck(max) {
    const key = await this.secret('motnKey')
    if (!key) return { checked: 0, alerts: [] }
    const st = (await this.ctx.storage.get('st')) ?? {}
    const { patch, alerts } = await watchCheck(key, await this.items(), st.services ?? [], max)
    const t = Date.now()
    for (const v of Object.values(patch)) v.t = t
    await this.putItems(patch)
    if (alerts.length) await this.ctx.storage.put('st', { ...st, alerts: [...alerts, ...(st.alerts ?? [])].slice(0, 30) })
    return { checked: Object.keys(patch).length, alerts }
  }

  async clearAlerts() {
    const st = (await this.ctx.storage.get('st')) ?? {}
    await this.ctx.storage.put('st', { ...st, alerts: [] })
  }

  async snapshot() {
    const snap = snapshotOf(await this.items(), today())
    await this.ctx.storage.put('snap:' + snap.date, snap)
  }
}
