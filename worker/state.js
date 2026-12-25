// Stato di Backlog in un Durable Object con SQLite: un solo oggetto ("michele").
// Chiavi: i:<id> = un titolo, st = impostazioni, snap:<AAAA-MM-GG> = istantanea delle ore, sec:* = credenziali (mai restituite all'app).
import { fillDeck } from './deck.js'
import { fillPrices } from './prices.js'
import { DurableObject } from 'cloudflare:workers'
import { fillGenres } from './genres.js'
import { episodeLinks, extra, watchAutoLink, watchChanges, watchCheck, watchInfo, watchShow } from './streaming.js'
import { fillCovers } from './covers.js'
import { push } from './apns.js'
import { fillRuntimes } from './runtimes.js'
import { episodeList, fillShows } from './series.js'
import { planSagas } from '../src/engine/sagas'
import { collectionParts, findId, providers, suggest } from './tmdb.js'
import { mergeTmdb, newArrivals } from '../src/engine/watch'
import { SAGAS, sameTitle } from '../src/engine/sagas'
import { backdateSnaps, cleanupPsn, mergeImport, snapshotOf, today } from '../src/engine/merge'

const ID = /^[A-Za-z0-9_.-]{1,100}$/

const SHARED = ['motnKey', 'tmdb', 'apns']
// Streaming Availability, piano gratuito: 1.000 richieste al MESE, poi blocco fino al mese dopo.
// Il lavoro automatico si ferma a AUTO_CAP (e al massimo AUTO_DAY al giorno): il resto resta per le ricerche a mano.
export const MOTN_MONTH = 1000, AUTO_CAP = 700, AUTO_DAY = 20, HARD_CAP = 980

export class BacklogState extends DurableObject {
  async items() {
    return Object.fromEntries([...(await this.ctx.storage.list({ prefix: 'i:' }))].map(([k, v]) => [k.slice(2), v]))
  }

  async getAll() {
    const s = this.ctx.storage
    const snaps = [...(await s.list({ prefix: 'snap:' }))].map(([, v]) => v)
    const sec = await s.get(['sec:steamKey', 'sec:psnRefresh', 'sec:motnKey', 'sec:apns', 'sec:devices', 'sec:tmdb'])
    const shared = async (k) => sec.has('sec:' + k) || !!(await this.secret(k))
    return {
      items: await this.items(),
      st: (await s.get('st')) ?? {},
      snaps,
      has: { steamKey: sec.has('sec:steamKey'), psn: sec.has('sec:psnRefresh'), streaming: await shared('motnKey'), tmdb: await shared('tmdb'), apns: await shared('apns'), devices: (sec.get('sec:devices') ?? []).length },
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
    if (!['steamKey', 'psnRefresh', 'motnKey', 'apns', 'devices', 'tmdb', 'users'].includes(name)) throw new Error('bad secret')
    if (value) await this.ctx.storage.put('sec:' + name, value)
    else await this.ctx.storage.delete('sec:' + name)
  }
  // segna l'oggetto come di una persona invitata (usa le chiavi dei servizi del proprietario)
  async markGuest() { if (!(await this.ctx.storage.get('guest'))) await this.ctx.storage.put('guest', true) }
  // richieste a Streaming Availability usate nel mese (contate nell'oggetto del proprietario: la chiave è la sua)
  async motnUse(n = 0, day = false) {
    if (await this.ctx.storage.get('guest')) return this.env.STATE.get(this.env.STATE.idFromName('michele')).motnUse(n, day)
    const m = 'motn:' + today().slice(0, 7), d = 'motnd:' + today()
    const [used, usedDay] = [(await this.ctx.storage.get(m)) ?? 0, (await this.ctx.storage.get(d)) ?? 0]
    if (n) await this.ctx.storage.put({ [m]: used + n, [d]: usedDay + (day ? n : 0) })
    return { used: used + n, day: usedDay + (day ? n : 0), limit: MOTN_MONTH }
  }
  async motnSet(used) { await this.ctx.storage.put('motn:' + today().slice(0, 7), Math.max(0, Math.round(used))) }
  /** Quante richieste può fare ora il lavoro automatico */
  async motnAllow(max) { const u = await this.motnUse(); return Math.max(0, Math.min(max, AUTO_CAP - u.used, AUTO_DAY - u.day)) }

  async secret(name) {
    const own = await this.ctx.storage.get('sec:' + name)
    // persone invitate: le chiavi dei servizi (streaming, suggerimenti, notifiche) sono quelle del proprietario
    if (own == null && SHARED.includes(name) && (await this.ctx.storage.get('guest'))) {
      return this.env.STATE.get(this.env.STATE.idFromName('michele')).secret(name)
    }
    return own
  }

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
    if (motnId) { if ((await this.motnUse()).used >= HARD_CAP) throw new Error('Streaming: monthly limit almost reached, try next month'); await this.motnUse(1) }
    const hit = motnId ? await watchShow(key, motnId) : null
    const opts = hit?.opts
    // la locandina del catalogo sostituisce quella mancante
    const cover = item.cover?.startsWith('https://') ? item.cover : hit?.cover ?? item.cover
    const next = { ...item, ...(hit ? extra(item, hit) : {}), cover, ext: { ...item.ext, motnId: motnId || undefined }, watch: opts ? { at: today(), opts } : undefined, t: Date.now() }
    await this.ctx.storage.put('i:' + id, next)
    return next
  }

  // copertine mancanti, pochi titoli per volta
  async covers(max, force) {
    // le locandine di film e serie usano Streaming Availability: solo se c'è budget
    const okMotn = (await this.motnAllow(max)) > 0
    const { patch, left } = await fillCovers(await this.items(), okMotn ? await this.secret('motnKey') : null, max, force)
    if (okMotn) await this.motnUse(Object.values(patch).filter((v) => v.kind !== 'game').length, true)
    const t = Date.now()
    for (const v of Object.values(patch)) v.t = t
    await this.putItems(patch)
    return { done: Object.values(patch).filter((v) => v.cover).length, tried: Object.keys(patch).length, left }
  }

  // liste condivise ("Together"): stanno nell'oggetto del proprietario, una per persona invitata (tog:<id>)
  async togGet(id) { return (await this.ctx.storage.get('tog:' + id)) ?? [] }
  async togPut(id, list) { await this.ctx.storage.put('tog:' + id, list.slice(0, 500)) }
  // elenco delle liste condivise: [{ id, name, members: [oggetto della persona] }] (il proprietario le vede tutte)
  async togMeta() { return (await this.ctx.storage.get('togmeta')) ?? null }
  async togMetaPut(meta) { await this.ctx.storage.put('togmeta', meta.slice(0, 50)) }
  async togDrop(id) { await this.ctx.storage.delete('tog:' + id) }

  // prezzi Steam (valore della libreria, costo per ora)
  async prices(max) {
    const patch = await fillPrices(await this.items(), max)
    const t = Date.now()
    for (const v of Object.values(patch)) v.t = t
    await this.putItems(patch)
    return { priced: Object.values(patch).filter((v) => v.store?.list != null || v.store?.free).length, tried: Object.keys(patch).length }
  }

  // saghe: aggiunge i titoli mancanti e segna la saga su quelli presenti (regole dell'utente: cosa ha già visto)
  async sagas(rules) {
    const put = planSagas(await this.items(), rules ?? {}, today())
    const patch = Object.fromEntries(put.map((i) => [i.id, i]))
    await this.putItems(patch)
    return { saved: put.length, added: put.filter((i) => i.id.includes('-s-')).length }
  }

  async suggest() {
    const token = await this.secret('tmdb')
    if (!token) throw new Error('Suggestions: paste the TMDB token in Settings')
    return suggest(token, await this.items())
  }

  async deck(max) {
    const { patch: found, left } = await fillDeck(await this.items(), max)
    // le richieste a Steam durano parecchi secondi: si riparte dai giochi di adesso, per non coprire modifiche fatte nel frattempo
    const now = await this.items()
    const t = Date.now()
    const patch = Object.fromEntries(Object.entries(found).filter(([id]) => now[id] && !now[id].deleted).map(([id, v]) => [id, { ...now[id], deck: v.deck, t }]))
    await this.putItems(patch)
    return { done: Object.keys(patch).length, left }
  }

  async runtimes(max) {
    const { patch, left } = await fillRuntimes(await this.items(), max)
    const t = Date.now()
    for (const v of Object.values(patch)) v.t = t
    await this.putItems(patch)
    return { done: Object.values(patch).filter((v) => v.runtime).length, tried: Object.keys(patch).length, left }
  }

  async watchInfo(max) {
    const key = await this.secret('motnKey')
    if (!key) return { done: 0 }
    max = await this.motnAllow(max)
    if (!max) return { done: 0, tried: 0, budget: true }
    const patch = await watchInfo(key, await this.items(), max)
    await this.motnUse(Object.keys(patch).length, true)
    const t = Date.now()
    for (const v of Object.values(patch)) v.t = t
    await this.putItems(patch)
    return { done: Object.values(patch).filter((v) => v.genres?.length).length, tried: Object.keys(patch).length }
  }

  // collega da soli al catalogo i film e le serie da vedere aggiunti di recente
  async watchAuto(max) {
    const key = await this.secret('motnKey')
    if (!key) return { linked: 0 }
    max = await this.motnAllow(max)
    if (!max) return { linked: 0, tried: 0, budget: true }
    const patch = await watchAutoLink(key, await this.items(), max, ((await this.ctx.storage.get('st')) ?? {}).services ?? [])
    await this.motnUse(Object.keys(patch).length, true)
    const t = Date.now()
    for (const v of Object.values(patch)) v.t = t
    await this.putItems(patch)
    return { linked: Object.values(patch).filter((v) => v.watch).length, tried: Object.keys(patch).length }
  }

  // ricontrolla dove si vedono i titoli da vedere; i nuovi arrivi sui servizi di Michele diventano avvisi
  async watchCheck(max) {
    const key = await this.secret('motnKey')
    if (!key) return { checked: 0, alerts: [] }
    const st = (await this.ctx.storage.get('st')) ?? {}
    max = await this.motnAllow(max)
    if (!max) return { checked: 0, alerts: [], budget: true }
    // prima /changes (1-4 richieste per tutta la wishlist), poi solo i titoli toccati e pochi vecchi
    let touched = new Set()
    try {
      const ch = await watchChanges(key, st.services ?? [], st.changesAt ?? 0)
      touched = ch.ids
      await this.motnUse(ch.used, true)
      await this.ctx.storage.put('st', { ...((await this.ctx.storage.get('st')) ?? {}), changesAt: Math.floor(Date.now() / 1000) })
      max = await this.motnAllow(max)
    } catch (e) { console.log('changes:', e.message) }
    const { patch, alerts } = await watchCheck(key, await this.items(), st.services ?? [], max, touched)
    await this.motnUse(Object.keys(patch).length, true)
    const t = Date.now()
    for (const v of Object.values(patch)) v.t = t
    await this.putItems(patch)
    if (alerts.length) {
      const st2 = (await this.ctx.storage.get('st')) ?? {}
      await this.ctx.storage.put('st', { ...st2, alerts: [...alerts, ...(st2.alerts ?? [])].slice(0, 30) })
      for (const a of alerts) await this.notify({ title: `${a.title} is now streaming on ${a.service}`, body: 'From your wishlist. Tap to open it.', item: a.id }).catch(() => {})
    }
    return { checked: Object.keys(patch).length, alerts }
  }

  // saghe seguite (st.sagaWatch): se TMDB aggiunge un film alla raccolta, entra in wishlist e arriva un avviso. Una volta a settimana
  async sagaWatch() {
    const token = await this.secret('tmdb'), st = (await this.ctx.storage.get('st')) ?? {}
    const follow = st.sagaWatch ?? []
    if (!token || !follow.length || (st.sagaAt && st.sagaAt > new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10))) return { added: 0 }
    const items = await this.items(), put = {}, alerts = []
    for (const s of SAGAS.filter((x) => x.tmdb && follow.includes(x.id))) {
      const parts = await collectionParts(token, s.tmdb).catch(() => [])
      for (const p of parts) {
        const e = { title: p.title, year: p.year ?? 0 }
        if (s.entries.some((x) => sameTitle({ id: '', kind: 'film', title: x.title, year: x.year, status: 'backlog', addedAt: '', t: 0 }, e)) || Object.values(items).some((i) => sameTitle(i, e))) continue
        const id = `film-s-${s.id}-t${p.tmdbId}`
        put[id] = { id, kind: 'film', title: p.title, year: p.year, cover: p.cover, about: p.about, status: 'backlog', statusByUser: false, addedAt: today(), sagas: [s.id], ext: { tmdbId: p.tmdbId }, t: Date.now() }
        alerts.push({ id, title: p.title, service: '', link: '', text: `New ${s.name} film: ${p.title}${p.date ? ` (${p.date})` : ''}` })
      }
    }
    await this.putItems(put)
    await this.ctx.storage.put('st', { ...st, sagaAt: today(), alerts: [...alerts, ...(st.alerts ?? [])].slice(0, 30) })
    for (const a of alerts) await this.notify({ title: a.text, body: 'Added to your wishlist.', item: a.id }).catch(() => {})
    return { added: alerts.length }
  }

  // episodi di una serie: titoli da TVmaze (gratis), link diretti da Streaming Availability (1 richiesta, tenuti 30 giorni)
  async episodes(id) {
    const i = (await this.items())[id]
    if (!i || i.kind !== 'series' || !i.ext?.tvmazeId) return { list: [], links: {} }
    const c = (await this.ctx.storage.get('eps:' + id)) ?? {}
    const week = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), month = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)
    if (!c.list || !c.at || c.at < week || c.v !== 2) { c.list = await episodeList(i.ext.tvmazeId); c.at = today(); c.v = 2 } // v2: con le immagini degli episodi
    const key = await this.secret('motnKey')
    if (key && i.ext?.motnId && (!c.linksAt || c.linksAt < month) && (await this.motnAllow(1))) {
      try { c.links = await episodeLinks(key, i.ext.motnId); c.linksAt = today(); await this.motnUse(1, false) } catch (e) { console.log('episode links', e.message) }
    }
    await this.ctx.storage.put('eps:' + id, c)
    // wait: i link diretti ci sarebbero ma oggi le richieste a Streaming Availability sono finite (clessidra nell'app)
    return { list: c.list, links: c.links ?? {}, linksAt: c.linksAt, wait: !!(key && i.ext?.motnId && !c.linksAt) }
  }

  // dove si vedono film e serie, da TMDB (dati JustWatch, gratis): copertine grigie e avvisi senza crediti di Streaming Availability
  async tmdbWatch(max = 120) {
    const token = await this.secret('tmdb')
    if (!token) return { checked: 0 }
    const st = (await this.ctx.storage.get('st')) ?? {}, mine = st.services ?? [], now = today()
    const two = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10)
    const todo = Object.values(await this.items())
      .filter((i) => i.kind !== 'game' && !i.deleted && (i.ext?.toSort || i.status === 'backlog' || i.status === 'wishlist' || i.status === 'playing' || (i.kind === 'series' && i.status !== 'hidden')) && (!i.ext?.tmdbWatchAt || i.ext.tmdbWatchAt < two || i.ext?.tmdbV !== 2) && i.ext?.tmdbId !== -1)
      // prima le serie, poi i mai controllati; massimo ~24 titoli per chiamata (Cloudflare gratuito: 50 richieste esterne)
      .sort((a, b) => Number(b.kind === 'series') - Number(a.kind === 'series') || (a.ext?.tmdbWatchAt ?? '').localeCompare(b.ext?.tmdbWatchAt ?? ''))
      .slice(0, Math.min(max, 24))
    const put = {}, alerts = []
    for (const i of todo) {
      try {
        const id = i.ext?.tmdbId ?? (await findId(token, i))
        if (!id) { put[i.id] = { ...i, ext: { ...i.ext, tmdbId: -1, tmdbWatchAt: now, tmdbV: 2 }, t: Date.now() }; continue }
        const p = await providers(token, i.kind, id)
        const opts = mergeTmdb(i.watch?.opts, p, p.link || `https://www.themoviedb.org/${i.kind === 'series' ? 'tv' : 'movie'}/${id}/watch?locale=IT`)
        if (i.status === 'backlog' || i.status === 'wishlist') alerts.push(...newArrivals(i, opts, mine, now))
        put[i.id] = { ...i, watch: { at: now, opts }, ext: { ...i.ext, tmdbId: id, tmdbWatchAt: now, tmdbV: 2 }, t: Date.now() }
      } catch (e) { console.log('tmdb watch', i.title, e.message); if (/token/.test(e.message)) break }
    }
    await this.putItems(put)
    if (alerts.length) {
      const st2 = (await this.ctx.storage.get('st')) ?? {}
      await this.ctx.storage.put('st', { ...st2, alerts: [...alerts, ...(st2.alerts ?? [])].slice(0, 30) })
      for (const a of alerts) await this.notify({ title: `${a.title} is now streaming on ${a.service}`, body: 'From your wishlist. Tap to open it.', item: a.id }).catch(() => {})
    }
    return { checked: Object.keys(put).length, alerts: alerts.length, left: Math.max(0, todo.length - Object.keys(put).length) }
  }

  // serie TV (TVmaze, gratis): episodi e avvisi per quelli nuovi
  async shows(max) {
    const st = (await this.ctx.storage.get('st')) ?? {}
    const { patch, alerts } = await fillShows(await this.items(), max, today())
    const t = Date.now()
    for (const v of Object.values(patch)) v.t = t
    await this.putItems(patch)
    if (alerts.length) {
      await this.ctx.storage.put('st', { ...st, alerts: [...alerts, ...(st.alerts ?? [])].slice(0, 30) })
      for (const a of alerts) await this.notify({ title: a.text, body: 'Tap to open it.', item: a.id }).catch(() => {})
    }
    return { updated: Object.keys(patch).length, alerts: alerts.length }
  }

  // dispositivi con l'app vera che ricevono le notifiche
  async addDevice(d) {
    const list = ((await this.secret('devices')) ?? []).filter((x) => x.token !== d.token)
    await this.setSecret('devices', [...list, { ...d, at: today() }].slice(-10))
  }

  async notify(msg) {
    const cfg = await this.secret('apns'), devices = (await this.secret('devices')) ?? []
    if (!cfg) throw new Error('Notifications: paste the Apple key in Settings')
    if (!devices.length) throw new Error('Notifications: turn them on in the Backlog app on your iPhone or Mac')
    const { gone, errors, log } = await push(cfg, devices, msg)
    if (gone.length) await this.setSecret('devices', devices.filter((d) => !gone.includes(d.token)))
    return { sent: devices.length - gone.length - errors.length, errors, log }
  }

  async clearAlerts() {
    const st = (await this.ctx.storage.get('st')) ?? {}
    await this.ctx.storage.put('st', { ...st, alerts: [] })
  }

  // ore arrivate in ritardo (Steam Deck offline): l'aumento di oggi va al giorno in cui si è giocato
  async backdate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'date' }
    await this.snapshot()
    const snaps = [...(await this.ctx.storage.list({ prefix: 'snap:' }))].map(([, v]) => v)
    const { put, delta } = backdateSnaps(snaps, date, today())
    for (const sn of put) await this.ctx.storage.put('snap:' + sn.date, sn)
    return { delta, written: put.map((s) => s.date) }
  }

  async snapshot() {
    const snap = snapshotOf(await this.items(), today())
    await this.ctx.storage.put('snap:' + snap.date, snap)
  }
}
