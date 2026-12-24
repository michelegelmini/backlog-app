#!/usr/bin/env node
// Sync to Steam: copia gli stati di Backlog nelle raccolte (Collections) della libreria di Steam.
// Si lancia su un computer con Steam installato, CON STEAM CHIUSO. Steam poi carica le raccolte
// sul cloud e le mostra uguali su tutti i computer e sullo Steam Deck.
// Metodo non ufficiale (file cloud-storage-namespace-1.json del client): prima di scrivere fa una copia.
//
// Uso:
//   node tools/steam-sync.mjs --url https://<server> --key-file ~/Developer/SYNC-KEY.txt          (prova, non scrive)
//   node tools/steam-sync.mjs --url https://<server> --key-file ~/Developer/SYNC-KEY.txt --write  (scrive)
//   ... --import         (una volta: porta in Backlog le raccolte che avevi già su Steam, vedi OLD)
//   ... --remove-old     (con --write: toglie da Steam le vecchie raccolte di OLD, dopo averle importate)
//   ... --auto           (per il giro automatico: come --write, ma muto se Steam è aperto o se non c'è nulla da cambiare;
//                         ignora --import, --remove-old e --unhide)
// Opzioni: --unhide (rende di nuovo visibili i giochi nascosti che in Backlog hanno un altro stato scelto), --steam <cartella di Steam> (se non è quella standard), --user <id3> (se ci sono più account).

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execSync } from 'node:child_process'

const args = process.argv.slice(2)
const opt = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined }
const AUTO = args.includes('--auto')
const flag = (n) => AUTO ? n === 'write' : args.includes('--' + n)
const home = (p) => p?.replace(/^~(?=\/|\\|$)/, os.homedir())

// raccolte gestite da Backlog: id fisso, così a ogni giro si riscrivono (non si duplicano)
const COLLS = [
  { id: 'uc-backlog-playing', name: '01 - Playing', match: (it) => it.status === 'playing' },
  { id: 'uc-backlog-want', name: '02 - Want to play', match: (it) => it.status === 'backlog' && it.statusByUser }, // importati e mai smistati: restano fuori
  { id: 'uc-backlog-maybe', name: '03 - Not sure', match: (it) => it.status === 'maybe' },
  { id: 'uc-backlog-endless', name: '04 - Endless', match: (it) => it.status === 'endless' && !it.fun },
  { id: 'uc-backlog-fun', name: '05 - Just for fun', match: (it) => it.status === 'endless' && it.fun },
  { id: 'uc-backlog-played', name: '06 - Played', match: (it) => it.status === 'done' },
  { id: 'uc-backlog-dropped', name: '07 - Dropped', match: (it) => it.status === 'dropped' },
  { id: 'uc-backlog-upnext', name: '00 - Up next', match: (it) => it.queue != null && ['backlog', 'playing', 'maybe'].includes(it.status) },
]

// vecchie raccolte di Michele su Steam (24/12/2026) → stato in Backlog. Ordine = precedenza se un gioco è in più raccolte.
// Finished vince sempre, anche sullo stato già scelto in Backlog (regola di Michele); le altre solo sui giochi non ancora smistati.
const OLD = [
  { re: /finished/i, status: 'done', force: true },
  { re: /playing/i, status: 'playing' },
  { re: /fucking/i, status: 'endless', fun: true },
  { re: /endless/i, status: 'endless' },
  { re: /\btry\b/i, status: 'backlog' },
  { re: /\bmeh\b|maybe/i, status: 'maybe' },
]

function die(msg) { console.error((AUTO ? new Date().toISOString() + ' ' : '') + 'Errore: ' + msg); process.exit(1) }

function steamRoot() {
  const given = home(opt('steam'))
  const c = given ? [given] : [
    path.join(os.homedir(), 'Library/Application Support/Steam'), // macOS
    'C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam', // Windows
    path.join(os.homedir(), '.local/share/Steam'), path.join(os.homedir(), '.steam/steam'), // Linux, Deck
  ]
  const r = c.find((p) => fs.existsSync(path.join(p, 'userdata')))
  if (!r) die('cartella di Steam non trovata (usa --steam)')
  return r
}

function steamRunning() {
  try {
    if (process.platform === 'win32') return /steam\.exe/i.test(execSync('tasklist', { encoding: 'utf8' }))
    const out = execSync('ps -axo comm', { encoding: 'utf8' })
    return out.split('\n').some((l) => /(^|\/)(steam_osx|steam|steamwebhelper)$/i.test(l.trim()) || /Steam Helper/.test(l))
  } catch { return true } // nel dubbio non si scrive
}

async function main() {
  if (AUTO && steamRunning()) return
  const url = opt('url')?.replace(/\/$/, '')
  const keyFile = home(opt('key-file'))
  if (!url || !keyFile) die('servono --url e --key-file')
  // il file può contenere anche testo e il link di collegamento: si prende solo la riga con la chiave.
  // Mai passare il testo intero a fetch: l'errore lo stamperebbe, chiave compresa.
  const key = fs.readFileSync(keyFile, 'utf8').split(/\r?\n/).map((l) => l.trim()).find((l) => /^[A-Za-z0-9_-]{20,}$/.test(l))
  if (!key) die('chiave non trovata nel file indicato da --key-file')

  const root = steamRoot()
  const users = fs.readdirSync(path.join(root, 'userdata')).filter((u) => /^\d+$/.test(u) && u !== '0' &&
    fs.existsSync(path.join(root, 'userdata', u, 'config/cloudstorage/cloud-storage-namespace-1.json')))
  const user = opt('user') ?? (users.length === 1 ? users[0] : undefined)
  if (!user) die(users.length ? `più account Steam (${users.join(', ')}): scegli con --user` : 'raccolte di Steam non trovate: apri Steam una volta e chiudilo')
  const dir = path.join(root, 'userdata', user, 'config/cloudstorage')
  const file = path.join(dir, 'cloud-storage-namespace-1.json')

  // stato di Backlog dal server (la chiave non viene mai stampata)
  const res = await fetch(url + '/api/state', { headers: { authorization: 'Bearer ' + key } })
  if (!res.ok) die('server: HTTP ' + res.status)
  const state = await res.json()
  const items = Object.values(state.items ?? {}).filter((it) => it && !it.deleted && it.kind === 'game')
  const appOf = (it) => it.ext?.steamAppId ?? (/^steam-(\d+)$/.exec(it.id)?.[1] ? Number(/^steam-(\d+)$/.exec(it.id)[1]) : undefined)
  const steam = items.filter((it) => appOf(it))
  if (!steam.length) die('nessun gioco di Steam ricevuto dal server')

  const data = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!Array.isArray(data)) die('formato del file di Steam inatteso')
  const get = (k) => data.find((e) => e[0] === k)
  const parse = (e) => { try { return JSON.parse(e[1].value) } catch { return undefined } }

  const ts = Math.floor(Date.now() / 1000)
  const ours = new Set(COLLS.map((c) => 'user-collections.' + c.id))
  const oldColls = data.filter((e) => e[0].startsWith('user-collections.uc-') && !ours.has(e[0]) && !e[1].is_deleted)
    .map((e) => ({ e, v: parse(e) })).filter((o) => o.v && OLD.some((r) => r.re.test(o.v.name ?? '')))

  if (flag('import')) {
    const byApp = new Map(steam.map((it) => [appOf(it), it]))
    const pick = new Map() // appid → regola OLD (la prima in ordine vince)
    const hiddenNow = (() => { const h = get('user-collections.hidden'); return new Set((h && parse(h))?.added ?? []) })()
    // i nascosti a mano su Steam vincono su tutto tranne Finished
    for (const r of OLD) {
      for (const o of oldColls) if (r.re.test(o.v.name)) for (const a of o.v.added ?? []) if (!pick.has(a)) pick.set(a, r)
      if (r.force) for (const a of hiddenNow) if (!pick.has(a)) pick.set(a, { status: 'hidden' })
    }
    const now = Date.now()
    const out = []; const cnt = {}; const missing = []; let kept = 0
    for (const [a, r] of pick) {
      const it = byApp.get(a); if (!it) { missing.push(a); continue }
      if (it.statusByUser && !r.force) { kept++; continue }
      if (it.status === r.status && !!it.fun === !!r.fun && it.statusByUser) continue
      const n = { ...it, status: r.status, statusByUser: true, t: now }
      if (r.fun) n.fun = true; else delete n.fun
      if (r.status !== 'backlog') delete n.queue
      if (r.status === 'done') n.finishedAt = it.finishedAt ?? it.lastPlayed // come nello smistamento dell'app
      // niente data di inizio inventata: con quella di oggi le vecchie ore finirebbero nelle statistiche dell'anno
      out.push(n); cnt[r.status + (r.fun ? ' (fun)' : '')] = (cnt[r.status + (r.fun ? ' (fun)' : '')] ?? 0) + 1
    }
    console.log('Raccolte vecchie trovate: ' + oldColls.map((o) => `${o.v.name} (${(o.v.added ?? []).length})`).join(', '))
    console.log('Import in Backlog: ' + (Object.entries(cnt).map(([k, v]) => `${k} ${v}`).join(' · ') || 'niente da cambiare') + ` · lasciati come li avevi scelti: ${kept} · non in Backlog: ${missing.length}${missing.length ? ' (id ' + missing.join(', ') + ')' : ''}`)
    if (!flag('write')) { console.log('Prova: niente scritto. Aggiungi --write per applicare.'); return }
    if (out.length) {
      const r2 = await fetch(url + '/api/state/items', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ items: Object.fromEntries(out.map((n) => [n.id, n])) }) }) // il server vuole un oggetto id → titolo
      if (!r2.ok) die('server: HTTP ' + r2.status)
      const saved = (await r2.json()).saved
      if (saved !== out.length) die(`salvati solo ${saved} giochi su ${out.length}: non usare --remove-old`)
      console.log('Backlog aggiornato: ' + saved + ' giochi.')
    }
    return
  }

  const touched = []
  const sameSet = (a = [], b = []) => { const x = new Set(a), y = new Set(b); return x.size === y.size && [...x].every((v) => y.has(v)) }
  const put = (key, value) => {
    const e = get(key)
    // già uguale (stesso nome e stessi giochi): non si tocca
    const cur = e && !e[1].is_deleted ? parse(e) : undefined
    if (cur && cur.name === value.name && sameSet(cur.added, value.added)) return
    touched.push(key)
    const rec = { key, timestamp: ts, value: JSON.stringify(value), version: e?.[1]?.version ?? '1', conflictResolutionMethod: 'custom', strMethodId: 'union-collections' }
    if (e) { delete e[1].is_deleted; e[1] = { ...e[1], ...rec } } else data.push([key, rec])
  }

  const report = []
  for (const c of COLLS) {
    const ids = [...new Set(steam.filter(c.match).sort((a, b) => (a.queue ?? 1e9) - (b.queue ?? 1e9)).map(appOf))]
    if (!ids.length && !get('user-collections.' + c.id)) { report.push(`${c.name}: 0 (non creata)`); continue }
    put('user-collections.' + c.id, { id: c.id, name: c.name, added: ids, removed: [] })
    report.push(`${c.name}: ${ids.length}`)
  }

  // giochi nascosti: si aggiungono quelli "Not interested"; non se ne toglie nessuno (potrebbero essere
  // stati nascosti a mano su Steam), salvo --unhide: allora si tolgono quelli con un altro stato scelto in Backlog
  const hk = 'user-collections.hidden'
  const he = get(hk); const hv = (he && parse(he)) || { id: 'hidden', name: '', added: [], removed: [] }
  const want = new Set(steam.filter((it) => it.status === 'hidden').map(appOf))
  const unhide = new Set(flag('unhide') ? steam.filter((it) => it.statusByUser && it.status !== 'hidden').map(appOf) : [])
  const before = new Set(hv.added ?? [])
  const added = [...new Set([...(hv.added ?? []).filter((a) => !unhide.has(a)), ...want])]
  const newHidden = added.filter((a) => !before.has(a)).length
  const unhidden = [...before].filter((a) => !added.includes(a)).length
  put(hk, { ...hv, id: 'hidden', added, removed: (hv.removed ?? []).filter((a) => !want.has(a)) })
  report.push(`Hidden: ${added.length} (${newHidden} nuovi, ${unhidden} tolti)`)

  if (flag('remove-old')) {
    for (const o of oldColls) { o.e[1] = { ...o.e[1], timestamp: ts, is_deleted: true }; delete o.e[1].value }
    report.push('vecchie raccolte tolte: ' + (oldColls.map((o) => o.v.name).join(', ') || 'nessuna'))
  }
  if (!AUTO || touched.length) console.log((AUTO ? new Date().toISOString() + ' ' : '') + 'Account Steam ' + user + ' — ' + report.join(' · '))
  if (!flag('write')) { console.log('Prova: niente scritto. Aggiungi --write per applicare.'); return }
  if (!touched.length && !(flag('remove-old') && oldColls.length)) { if (!AUTO) console.log('Steam è già aggiornato: niente da scrivere.'); return }
  if (steamRunning()) { if (AUTO) return; die('Steam è aperto: chiudilo (Steam → Quit Steam) e riprova') }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  fs.copyFileSync(file, file + '.backlog-' + stamp + '.bak')
  // si tengono solo le ultime 10 copie (il nome contiene la data, quindi l'ordine alfabetico è quello del tempo)
  const baks = fs.readdirSync(dir).filter((f) => f.startsWith('cloud-storage-namespace-1.json.backlog-') && f.endsWith('.bak')).sort()
  for (const f of baks.slice(0, -10)) fs.unlinkSync(path.join(dir, f))
  fs.writeFileSync(file, JSON.stringify(data))
  // Steam carica sul cloud le chiavi elencate qui (se il file esiste)
  const mod = path.join(dir, 'cloud-storage-namespace-1.modified.json')
  if (fs.existsSync(mod)) {
    let m = []; try { m = JSON.parse(fs.readFileSync(mod, 'utf8')) } catch {}
    if (Array.isArray(m)) {
      const keys = [...touched, ...(flag('remove-old') ? oldColls.map((o) => o.e[0]) : [])]
      fs.writeFileSync(mod, JSON.stringify([...new Set([...m, ...keys])]))
    }
  }
  console.log('Fatto. Copia di sicurezza: ' + path.basename(file) + '.backlog-' + stamp + '.bak. Ora puoi riaprire Steam.')
}

main().catch((e) => die(e.message))
