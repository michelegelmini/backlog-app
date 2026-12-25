// Worker di Cloudflare: serve l'app (dist) e le rotte /api. Ogni notte importa Steam e PSN e salva l'istantanea delle ore.
import { search } from './search.js'
import { psnGames, refresh, tokensFromNpsso } from './psn.js'
import { steamGames } from './steam.js'
import { watchSearch } from './streaming.js'
import { checkP8 } from './apns.js'
import { player, trailer } from './trailer.js'

export { BacklogState } from './state.js'

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
// ogni persona ha il suo Durable Object: il proprietario (chiave in SYNC_KEY_HASH) usa quello storico,
// le persone invitate da lui uno proprio, dal hash della loro chiave (elenco nel suo oggetto, sec:users)
const OWNER = 'michele'
const stub = (env, name = OWNER) => env.STATE.get(env.STATE.idFromName(name))
const sha = async (t) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))
const err = (status, msg) => Response.json({ error: msg }, { status })

/** Chi sta chiamando: nome del suo oggetto, oppure null */
async function whoIs(request, env) {
  const key = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!key || key.length < 16 || !env.SYNC_KEY_HASH) return null
  const h = await sha(key)
  if (h === env.SYNC_KEY_HASH) return OWNER
  const users = (await stub(env).secret('users')) ?? []
  const u = users.find((x) => x.hash === h)
  return u ? objOf(u) : null
}
// oggetto (libreria e lista Together) di una persona: resta lo stesso anche se la si reinvita con una chiave nuova
const objOf = (u) => u.obj ?? 'u-' + u.hash.slice(0, 24)
const userNames = async (env) => [OWNER, ...((await stub(env).secret('users')) ?? []).map(objOf)]
const newKey = () => { const a = crypto.getRandomValues(new Uint8Array(24)); return [...a].map((b) => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[b % 57]).join('') }

async function importSteam(s) {
  const key = await s.secret('steamKey')
  const st = (await s.getAll()).st
  if (!key) throw new Error('Steam: the API key is missing, paste it and press Save')
  if (!st.steamId) throw new Error('Steam: the profile is missing, write your custom URL name and press Save')
  return s.applyImport(await steamGames(key, st.steamId), 'steam')
}

async function importPsn(s) {
  const rt = await s.secret('psnRefresh')
  if (!rt) throw new Error('PSN: paste the NPSSO code in Settings')
  const tok = await refresh(rt)
  if (!tok.accessToken) { await s.setSecret('psnRefresh', null); throw new Error('PSN: session expired, paste a new NPSSO code') }
  if (tok.refreshToken) await s.setSecret('psnRefresh', tok.refreshToken)
  return s.applyImport(await psnGames(tok.accessToken), 'psn')
}

// l'app per iPhone e Mac carica i file da backlog-app://app: solo quell'origine può chiamare le API da fuori
const NATIVE = 'backlog-app://app'
const cors = (request) => (request.headers.get('origin') === NATIVE
  ? { 'access-control-allow-origin': NATIVE, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST', 'access-control-max-age': '86400', vary: 'origin' }
  : {})

async function api(request, env, ctx) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(request) })
  const res = await route(request, env, ctx)
  const h = new Headers(res.headers)
  for (const [k, v] of Object.entries(cors(request))) h.set(k, v)
  return new Response(res.body, { status: res.status, headers: h })
}

async function route(request, env, ctx) {
  const { pathname } = new URL(request.url)
  const me = await whoIs(request, env)
  if (!me) return err(401, 'Wrong sync key')
  const s = stub(env, me)
  const owner = me === OWNER
  if (!owner) await s.markGuest()
  const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {}
  try {
    if (pathname === '/api/state' && request.method === 'GET') return Response.json({ ...(await s.getAll()), me: { owner } })
    // liste condivise (Together): il proprietario le crea quando vuole, anche senza invitati, e sceglie con chi condividerle.
    // Stanno nel suo oggetto; ogni persona invitata vede solo quelle in cui è tra i membri.
    if (pathname.startsWith('/api/together')) {
      const users = (await stub(env).secret('users')) ?? []
      const o = stub(env)
      const people = users.map((u) => ({ id: objOf(u), name: u.name }))
      let meta = await o.togMeta()
      // prima versione: una lista per persona invitata, con lo stesso id
      if (!meta) { meta = people.map((p) => ({ id: p.id, name: p.name, members: [p.id] })); await o.togMetaPut(meta) }
      const name = (x) => String(x ?? '').trim().slice(0, 40)
      if (pathname === '/api/together/list/create') {
        const n = name(body.name)
        if (!n) return err(400, 'Write a name')
        const id = 'l' + newKey().slice(0, 12)
        meta = [...meta, { id, name: n, members: owner ? [] : [me] }]
        await o.togMetaPut(meta)
        return Response.json({ id })
      }
      if (pathname === '/api/together/list/update' || pathname === '/api/together/list/delete') {
        if (!owner) return err(403, 'Only the owner')
        const l = meta.find((x) => x.id === body.list)
        if (!l) return err(404, 'List not found')
        if (pathname.endsWith('/delete')) { meta = meta.filter((x) => x !== l); await o.togDrop(l.id) }
        else meta = meta.map((x) => (x === l ? { ...x, name: name(body.name) || x.name, members: Array.isArray(body.members) ? body.members.filter((m) => people.some((p) => p.id === m)) : x.members } : x))
        await o.togMetaPut(meta)
        return Response.json({ ok: true })
      }
      const lists = owner ? meta : meta.filter((l) => l.members.includes(me))
      const pname = (id) => people.find((p) => p.id === id)?.name ?? ''
      if (request.method === 'GET') return Response.json({ owner, me: owner ? 'owner' : me, people: owner ? people : [], lists: await Promise.all(lists.map(async (l) => ({ id: l.id, name: l.name, members: l.members.map((m) => ({ id: m, name: pname(m) })), items: await o.togGet(l.id) }))) })
      const l = lists.find((x) => x.id === body.list)
      if (!l) return err(404, 'List not found')
      let list = await o.togGet(l.id)
      const who = owner ? 'owner' : me
      if (pathname === '/api/together/add') {
        const x = body.item ?? {}
        if (typeof x.id !== 'string' || typeof x.title !== 'string' || !/^[A-Za-z0-9_.-]{1,100}$/.test(x.id)) return err(400, 'Bad title')
        const keep = { id: x.id, kind: x.kind === 'series' ? 'series' : 'film', title: x.title.slice(0, 200), year: Number(x.year) || undefined, cover: typeof x.cover === 'string' && x.cover.startsWith('https://') ? x.cover : undefined,
          runtime: Number(x.runtime) || undefined, genres: Array.isArray(x.genres) ? x.genres.slice(0, 5).map(String) : undefined, motnId: typeof x.motnId === 'string' ? x.motnId : undefined,
          watch: x.watch && Array.isArray(x.watch.opts) ? { at: String(x.watch.at ?? ''), opts: x.watch.opts.filter((o) => typeof o?.link === 'string' && o.link.startsWith('https://')).slice(0, 12) } : undefined,
          by: who, at: new Date().toISOString().slice(0, 10) }
        list = [...list.filter((e) => e.id !== x.id), keep]
      } else if (pathname === '/api/together/remove') list = list.filter((e) => e.id !== body.id)
      else if (pathname === '/api/together/watched') list = list.map((e) => (e.id === body.id ? { ...e, watchedAt: body.undo ? undefined : new Date().toISOString().slice(0, 10) } : e))
      else return err(404, 'Not found')
      await o.togPut(l.id, list)
      return Response.json({ ok: true })
    }
    // persone invitate (solo il proprietario): ognuna ha la sua libreria separata
    if (pathname === '/api/users' && request.method === 'GET') { if (!owner) return err(403, 'Only the owner'); return Response.json(((await s.secret('users')) ?? []).map((u) => ({ name: u.name, at: u.at }))) }
    if (pathname === '/api/users/invite' && request.method === 'POST') {
      if (!owner) return err(403, 'Only the owner')
      const name = String(body.name ?? '').trim().slice(0, 40)
      if (!name) return err(400, 'Write a name')
      const key = newKey()
      const all = (await s.secret('users')) ?? [], prev = all.find((u) => u.name === name)
      const hash = await sha(key)
      await s.setSecret('users', [...all.filter((u) => u.name !== name), { name, hash, obj: prev ? objOf(prev) : 'u-' + hash.slice(0, 24), at: new Date().toISOString().slice(0, 10) }])
      // una lista "con lei/lui" pronta, se non è già in una lista condivisa
      const obj = prev ? objOf(prev) : 'u-' + hash.slice(0, 24), meta = await s.togMeta()
      if (meta && !meta.some((l) => l.members.includes(obj))) await s.togMetaPut([...meta, { id: obj, name, members: [obj] }])
      return Response.json({ name, key })
    }
    if (pathname === '/api/users/remove' && request.method === 'POST') {
      if (!owner) return err(403, 'Only the owner')
      await s.setSecret('users', ((await s.secret('users')) ?? []).filter((u) => u.name !== String(body.name ?? '')))
      return Response.json({ ok: true })
    }
    if (pathname === '/api/state/items' && request.method === 'POST') return Response.json({ saved: await s.putItems(body.items) })
    if (pathname === '/api/state/settings' && request.method === 'POST') {
      const services = Array.isArray(body.st?.services) ? body.st.services.filter((x) => typeof x === 'string' && /^[a-z0-9]{2,20}$/.test(x)).slice(0, 20) : undefined
      const sections = Array.isArray(body.st?.sections) ? body.st.sections.filter((x) => ['games', 'watch'].includes(x)) : undefined
      const sagaWatch = Array.isArray(body.st?.sagaWatch) ? body.st.sagaWatch.filter((x) => typeof x === 'string' && /^[a-z0-9]{1,30}$/.test(x)).slice(0, 30) : undefined
      await s.putSettings(Object.fromEntries(Object.entries({ steamId: body.st?.steamId, psnUser: body.st?.psnUser, services, sections, sagaWatch }).filter(([, v]) => v !== undefined)))
      return Response.json({ ok: true })
    }
    if (pathname === '/api/secret/steam' && request.method === 'POST') {
      if (body.key && !/^[A-F0-9]{32}$/i.test(body.key)) return err(400, 'A Steam Web API key is 32 letters and digits')
      await s.setSecret('steamKey', body.key || null)
      return Response.json({ ok: true })
    }
    if (pathname === '/api/secret/psn' && request.method === 'POST') {
      if (!body.npsso) { await s.setSecret('psnRefresh', null); return Response.json({ ok: true }) }
      const tok = await tokensFromNpsso(String(body.npsso).trim())
      if (!tok.refreshToken) return err(400, 'PSN: NPSSO code not accepted')
      await s.setSecret('psnRefresh', tok.refreshToken)
      return Response.json({ ok: true })
    }
    if (pathname === '/api/import/steam' && request.method === 'POST') return Response.json(await importSteam(s))
    if (pathname === '/api/import/psn' && request.method === 'POST') return Response.json(await importPsn(s))
    if (pathname === '/api/search' && request.method === 'GET') return search(request)
    if (pathname === '/api/series/episodes' && request.method === 'GET') return Response.json(await s.episodes(new URL(request.url).searchParams.get('id') ?? ''))
    if (pathname === '/api/watch/tmdb' && request.method === 'POST') return Response.json(await s.tmdbWatch(Math.min(200, Number(body.max) || 100)))
    if (pathname === '/api/series/fill' && request.method === 'POST') return Response.json(await s.shows(Math.min(60, Number(body.max) || 30)))
    if (pathname === '/api/trailer' && request.method === 'GET') return Response.json(await trailer(s, new URL(request.url)))
    if (pathname === '/api/secret/streaming' && request.method === 'POST') {
      if (body.key && !/^[A-Za-z0-9_-]{16,128}$/.test(body.key)) return err(400, 'That does not look like a Streaming Availability API key')
      await s.setSecret('motnKey', body.key || null)
      return Response.json({ ok: true })
    }
    if (pathname === '/api/secret/tmdb' && request.method === 'POST') {
      if (body.key && !/^[A-Za-z0-9._-]{30,600}$/.test(body.key)) return err(400, 'That does not look like a TMDB read access token')
      await s.setSecret('tmdb', body.key || null)
      return Response.json({ ok: true })
    }
    if (pathname === '/api/watch/usage' && request.method === 'GET') return Response.json(await s.motnUse())
    if (pathname === '/api/watch/usage' && request.method === 'POST') { if (!owner) return err(403, 'Only the owner'); await s.motnSet(Number(body.used) || 0); return Response.json(await s.motnUse()) }
    if (pathname === '/api/discover/watch' && request.method === 'GET') return Response.json(await s.suggest())
    if (pathname === '/api/watch/search' && request.method === 'GET') {
      const key = await s.secret('motnKey')
      if (!key) return err(400, 'Streaming: paste the API key in Settings')
      if ((await s.motnUse()).used >= 980) return err(429, 'Streaming: monthly limit almost reached, try next month')
      await s.motnUse(1)
      const u = new URL(request.url)
      return Response.json(await watchSearch(key, u.searchParams.get('kind'), (u.searchParams.get('q') ?? '').slice(0, 100)))
    }
    if (pathname === '/api/watch/link' && request.method === 'POST') return Response.json(await s.linkWatch(String(body.id ?? ''), body.motnId ? String(body.motnId) : ''))
    if (pathname === '/api/watch/check' && request.method === 'POST') return Response.json(await s.watchCheck(20))
    if (pathname === '/api/secret/apns' && request.method === 'POST') {
      if (!body.p8) { await s.setSecret('apns', null); return Response.json({ ok: true }) }
      if (!checkP8(body.p8) || !/^[A-Z0-9]{10}$/.test(body.keyId ?? '') || !/^[A-Z0-9]{10}$/.test(body.teamId ?? '')) return err(400, 'Paste the whole .p8 file, the Key ID and the Team ID (10 letters and digits each)')
      const env = ['development', 'production', 'both'].includes(body.env) ? body.env : 'both'
      const old = ((await s.secret('apns')) ?? []).filter?.((k) => k.env !== env && env !== 'both') ?? []
      await s.setSecret('apns', [...old, { p8: body.p8.trim(), keyId: body.keyId, teamId: body.teamId, env }])
      return Response.json({ ok: true })
    }
    if (pathname === '/api/push/register' && request.method === 'POST') {
      const d = { token: String(body.token ?? ''), env: body.env === 'development' ? 'development' : 'production', platform: body.platform === 'macos' ? 'macos' : 'ios', topic: String(body.topic ?? '') }
      if (!/^[0-9a-f]{32,200}$/.test(d.token) || !/^[A-Za-z0-9.-]{3,100}$/.test(d.topic)) return err(400, 'Invalid device')
      await s.addDevice(d)
      return Response.json({ ok: true })
    }
    if (pathname === '/api/push/test' && request.method === 'POST') {
      const msg = { title: 'Backlog', body: 'Notifications work. You will hear from me when a film arrives on your services.' }
      // con il ritardo si può chiudere l'app o bloccare lo schermo prima che arrivi
      if (body.delay) { ctx.waitUntil(new Promise((r) => setTimeout(r, 15000)).then(() => s.notify(msg)).catch(() => {})); return Response.json({ sent: 0, errors: [], log: ['scheduled in 15 s'] }) }
      return Response.json(await s.notify(msg))
    }
    if (pathname === '/api/alerts/clear' && request.method === 'POST') { await s.clearAlerts(); return Response.json({ ok: true }) }
    if (pathname === '/api/genres' && request.method === 'POST') return Response.json(await s.genres(20))
    if (pathname === '/api/snaps/backdate' && request.method === 'POST') return Response.json(await s.backdate(String(body.date ?? '')))
    if (pathname === '/api/sagas' && request.method === 'POST') return Response.json(await s.sagas(body.rules))
    if (pathname === '/api/watch/info' && request.method === 'POST') return Response.json(await s.watchInfo(Math.min(40, Number(body.max) || 15)))
    if (pathname === '/api/prices' && request.method === 'POST') return Response.json(await s.prices(Math.min(600, Number(body.max) || 300)))
    if (pathname === '/api/deck' && request.method === 'POST') return Response.json(await s.deck(Math.min(45, Number(body.max) || 40)))
    if (pathname === '/api/runtimes' && request.method === 'POST') return Response.json(await s.runtimes(Math.min(60, Number(body.max) || 25)))
    if (pathname === '/api/covers' && request.method === 'POST') return Response.json(await s.covers(10, !!body.force))
    if (pathname === '/api/watch/auto' && request.method === 'POST') return Response.json(await s.watchAuto(10))
  } catch (e) {
    return err(502, e.message ?? String(e))
  }
  return err(404, 'Not found')
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)
    // lettore dei trailer: pagina pubblica senza dati, caricata in un riquadro dall'app
    if (pathname === '/api/player') return player(new URL(request.url))
    if (pathname.startsWith('/api/')) return api(request, env, ctx)
    return env.ASSETS.fetch(request)
  },
  // ogni notte: import (se configurati) e istantanea delle ore, anche se un import fallisce
  async scheduled(_event, env) {
    for (const name of await userNames(env)) await nightly(stub(env, name), name !== OWNER).catch((e) => console.log('nightly', name, e.message))
  },
}

// lavoro notturno di una persona: import (se configurati), dati mancanti, controllo streaming, istantanea
async function nightly(s, guest) {
  if (guest) await s.markGuest()
  {
    for (const run of [importSteam, importPsn]) {
      try { await run(s) } catch (e) { console.log('import:', e.message) }
    }
    try { await s.genres(15) } catch (e) { console.log('genres:', e.message) }
    // prima il controllo della wishlist (avvisi), poi il resto: Streaming Availability ha 1.000 richieste al mese
    // a gruppi da 24 (ogni chiamata al Durable Object ha il suo limite di richieste esterne)
    for (let k = 0; k < 6; k++) { try { if (!(await s.tmdbWatch(24)).checked) break } catch (e) { console.log('tmdb watch:', e.message); break } }
    try { await s.watchCheck(8) } catch (e) { console.log('watch:', e.message) }
    try { await s.watchAuto(5) } catch (e) { console.log('watch auto:', e.message) }
    try { await s.sagaWatch() } catch (e) { console.log('saga watch:', e.message) }
    try { await s.shows(40) } catch (e) { console.log('shows:', e.message) }
    try { await s.covers(10) } catch (e) { console.log('covers:', e.message) }
    try { await s.watchInfo(3) } catch (e) { console.log('watch info:', e.message) }
    try { await s.runtimes(25) } catch (e) { console.log('runtimes:', e.message) }
    // Steam Deck: 40 giochi per chiamata, fino a 3 giri a notte (poi ogni gioco si ricontrolla dopo 30 giorni)
    for (let k = 0; k < 3; k++) { try { if (!(await s.deck(40)).left) break } catch (e) { console.log('deck:', e.message); break } }
    try { await s.prices(120) } catch (e) { console.log('prices:', e.message) }
    await s.snapshot()
  }
}
