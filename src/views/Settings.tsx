// Impostazioni: chiave di sincronizzazione, Steam, PlayStation, backup.
import { useState } from 'react'
import type { State } from '../store'
import { isNative, nativePushEnable, nativeSaveFile } from '../native'
import { call, linkDevice, syncKey, unlinkDevice } from '../store'
import { applyFile, parseFile } from '../engine/fileimport'
import type { Item } from '../engine/types'
import { SERVICES } from '../engine/watch'

declare const __BUILD__: string
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'never')

export function Settings({ s, sync, pull, runImport, save, demo }: { s: State; sync: { on: boolean; err: string; busy: boolean }; pull: () => Promise<void>; runImport: (src: 'steam' | 'psn') => Promise<string>; save: (...i: Item[]) => void; demo: boolean }) {
  const [key, setKey] = useState('')
  const [steamId, setSteamId] = useState(s.st.steamId ?? '')
  const [steamKey, setSteamKey] = useState('')
  const [npsso, setNpsso] = useState('')
  const [motn, setMotn] = useState('')
  const [tmdb, setTmdb] = useState('')
  const [apns, setApns] = useState({ p8: '', keyId: '', teamId: '', env: 'both' })
  const [services, setServices] = useState<string[]>(s.st.services ?? [])
  const [msg, setMsg] = useState<Record<string, string>>({})
  const note = (k: string, v: string) => setMsg((m) => ({ ...m, [k]: v }))
  const linked = !!syncKey()
  const run = async (k: string, f: () => Promise<string | void>) => {
    note(k, 'Working…')
    try { note(k, (await f()) || 'Saved') } catch (e) { note(k, (e as Error).message) }
  }

  const backup = () => {
    const name = `backlog-${new Date().toISOString().slice(0, 10)}.json`
    const json = JSON.stringify({ format: 'backlog', v: 1, items: s.items, snaps: s.snaps, st: s.st }, null, 1)
    // nell'app nativa i download con blob non funzionano: salvataggio nativo
    if (isNative) { nativeSaveFile(name, json).catch((e) => note('backup', (e as Error).message)); return }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = name; a.click()
  }

  return (
    <>
      {demo && <p className="note">Demo mode: made-up data, nothing is saved.</p>}

      <section className="card">
        <h2>Sync</h2>
        {linked ? (
          <>
            <p className="muted small">{sync.err ? `Problem: ${sync.err}` : 'This device is linked. Your library syncs between iPhone and Mac.'}</p>
            <div className="btns">
              <button className="pill soft" onClick={() => pull()}>Sync now</button>
              <button className="pill ghost" onClick={() => { unlinkDevice(); location.reload() }}>Unlink this device</button>
            </div>
          </>
        ) : (
          <>
            <p className="muted small">{isNative ? 'Paste your link (https://…/#sync=…) to connect this app to your server.' : 'Paste your sync key to link this device. Without it, the library stays only here.'}</p>
            <input type="password" autoComplete="off" placeholder={isNative ? 'Link' : 'Sync key'} value={key} onChange={(e) => setKey(e.target.value.trim())} aria-label={isNative ? 'Link' : 'Sync key'} />
            <button className="pill" disabled={key.length < 16} onClick={() => { const e = linkDevice(key); if (e) note('link', e); else location.reload() }}>Link</button>
            {msg.link && <p className="small">{msg.link}</p>}
          </>
        )}
      </section>

      <section className="card">
        <h2>Steam</h2>
        <p className="muted small">Last import: {when(s.st.lastImport?.steam)}. Runs by itself every night.</p>
        <label className="field"><span className="lab">Profile (custom URL name or SteamID64)</span>
          <input value={steamId} placeholder="zenmich" onChange={(e) => setSteamId(e.target.value.trim())} />
        </label>
        <label className="field"><span className="lab">Steam Web API key {s.has.steamKey ? '(saved)' : ''}</span>
          <input type="password" autoComplete="off" value={steamKey} placeholder={s.has.steamKey ? '••••••••' : '32 letters and digits'} onChange={(e) => setSteamKey(e.target.value.trim())} />
        </label>
        <div className="btns">
          <button className="pill soft" disabled={!linked} onClick={() => run('steam', async () => {
            await call('/api/state/settings', { st: { steamId } })
            if (steamKey) { await call('/api/secret/steam', { key: steamKey }); setSteamKey('') }
            await pull()
          })}>Save</button>
          <button className="pill" disabled={!linked || sync.busy || (!s.has.steamKey && !steamKey) || !steamId} onClick={() => run('steam', async () => {
            // salva prima profilo e chiave scritti qui, così "Import now" funziona anche senza premere Save
            if (steamId !== s.st.steamId) await call('/api/state/settings', { st: { steamId } })
            if (steamKey) { await call('/api/secret/steam', { key: steamKey }); setSteamKey('') }
            return runImport('steam')
          })}>Import now</button>
        </div>
        {msg.steam && <p className="small">{msg.steam}</p>}
      </section>

      <section className="card">
        <h2>PlayStation</h2>
        <p className="muted small">Last import: {when(s.st.lastImport?.psn)}. {s.has.psn ? 'Connected.' : 'Not connected.'} The NPSSO code works like a password: paste it only here, never in a chat. The server keeps only a renewable session, not the code.</p>
        <label className="field"><span className="lab">NPSSO code</span>
          <input type="password" autoComplete="off" value={npsso} placeholder="64 characters" onChange={(e) => setNpsso(e.target.value.trim())} />
        </label>
        <div className="btns">
          <button className="pill soft" disabled={!linked || npsso.length < 30} onClick={() => run('psn', async () => { await call('/api/secret/psn', { npsso }); setNpsso(''); await pull(); return 'Connected' })}>Connect</button>
          <button className="pill" disabled={!linked || sync.busy || !s.has.psn} onClick={() => run('psn', () => runImport('psn'))}>Import now</button>
        </div>
        {msg.psn && <p className="small">{msg.psn}</p>}
      </section>

      <section className="card">
        <h2>Streaming</h2>
        <p className="muted small">Where to watch films and series, with direct links, from Streaming Availability (free key from developers.movieofthenight.com). Every night titles you want to watch are checked again: when one arrives on your services you get an alert. {s.has.streaming ? 'Key saved.' : ''}</p>
        <label className="field"><span className="lab">API key {s.has.streaming ? '(saved)' : ''}</span>
          <input type="password" autoComplete="off" value={motn} placeholder={s.has.streaming ? '••••••••' : 'Paste the key'} onChange={(e) => setMotn(e.target.value.trim())} />
        </label>
        <div className="field"><span className="lab">My services</span>
          <div className="chips">{SERVICES.map(([id, name]) => <button key={id} className="chip" aria-pressed={services.includes(id)} onClick={() => setServices((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))}>{name}</button>)}</div>
        </div>
        <div className="btns">
          <button className="pill soft" disabled={!linked} onClick={() => run('watch', async () => {
            await call('/api/state/settings', { st: { services } })
            if (motn) { await call('/api/secret/streaming', { key: motn }); setMotn('') }
            await pull()
          })}>Save</button>
          <button className="pill" disabled={!linked || !s.has.streaming} onClick={() => run('watch', async () => {
            const r = await call<{ checked: number; alerts: unknown[] }>('/api/watch/check', {})
            await pull()
            return `${r.checked} checked, ${r.alerts.length} new arrivals`
          })}>Check now</button>
        </div>
        {msg.watch && <p className="small">{msg.watch}</p>}
      </section>

      <section className="card">
        <h2>Suggestions</h2>
        <p className="muted small">Films and series similar to the ones you loved, in Watch → Discover. Free read access token from themoviedb.org (Settings → API). This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        <label className="field"><span className="lab">TMDB read access token {s.has.tmdb ? '(saved)' : ''}</span>
          <input type="password" autoComplete="off" value={tmdb} placeholder={s.has.tmdb ? '••••••••' : 'Paste the token'} onChange={(e) => setTmdb(e.target.value.trim())} />
        </label>
        <div className="btns">
          <button className="pill soft" disabled={!linked || !tmdb} onClick={() => run('tmdb', async () => { await call('/api/secret/tmdb', { key: tmdb }); setTmdb(''); await pull(); return 'Token saved.' })}>Save</button>
        </div>
        {msg.tmdb && <p className="small">{msg.tmdb}</p>}
      </section>

      <section className="card">
        <h2>Notifications</h2>
        <p className="muted small">Alerts on iPhone and Mac when a film or series you want to watch arrives on your services. {s.has.apns ? 'Apple key saved.' : 'Needs an Apple Push Notifications key (.p8) from your Apple Developer account, pasted here once.'} {s.has.devices ? `${s.has.devices} device${s.has.devices === 1 ? '' : 's'} registered.` : ''}</p>
        {isNative && (
          <button className="pill" disabled={!linked} onClick={() => run('push', async () => {
            const d = await nativePushEnable()
            await call('/api/push/register', d)
            try { localStorage.setItem('backlog.push', 'on') } catch { /* niente */ }
            await pull(); return 'This device will get notifications'
          })}>Turn on for this device</button>
        )}
        <details>
          <summary className="small">Apple key {s.has.apns ? '(saved)' : ''}</summary>
          <label className="field"><span className="lab">Key ID</span><input autoComplete="off" value={apns.keyId} placeholder="10 letters and digits" onChange={(e) => setApns({ ...apns, keyId: e.target.value.trim().toUpperCase() })} /></label>
          <label className="field"><span className="lab">Team ID</span><input autoComplete="off" value={apns.teamId} placeholder="10 letters and digits" onChange={(e) => setApns({ ...apns, teamId: e.target.value.trim().toUpperCase() })} /></label>
          <label className="field"><span className="lab">Environment of the key</span>
            <select value={apns.env} onChange={(e) => setApns({ ...apns, env: e.target.value })}>
              <option value="both">Sandbox & Production</option><option value="development">Sandbox (apps installed from Xcode)</option><option value="production">Production (TestFlight, App Store)</option>
            </select>
          </label>
          <label className="field"><span className="lab">Contents of the .p8 file</span><textarea rows={4} autoComplete="off" value={apns.p8} placeholder="-----BEGIN PRIVATE KEY-----" onChange={(e) => setApns({ ...apns, p8: e.target.value })} /></label>
          <button className="pill soft" disabled={!linked || !apns.p8} onClick={() => run('push', async () => { await call('/api/secret/apns', apns); setApns({ p8: '', keyId: '', teamId: '', env: apns.env }); await pull() })}>Save key</button>
        </details>
        <div className="btns">
          {([false, true] as const).map((delay) => (
            <button key={String(delay)} className="pill soft" disabled={!linked || !s.has.apns || !s.has.devices} onClick={() => run('push', async () => {
              const r = await call<{ sent: number; errors: string[]; log?: string[] }>('/api/push/test', { delay })
              if (delay) return 'Test in 15 seconds: close the app or lock the screen now'
              return (r.errors.length ? `Sent ${r.sent}, problems: ${r.errors.join(', ')}` : `Test sent to ${r.sent} device${r.sent === 1 ? '' : 's'}`) + (r.log?.length ? ` (${r.log.join('; ')})` : '')
            })}>{delay ? 'Test in 15 s' : 'Send a test'}</button>
          ))}
        </div>
        {msg.push && <p className="small">{msg.push}</p>}
      </section>

      <section className="card">
        <h2>Covers</h2>
        <p className="muted small">{Object.values(s.items).filter((i) => !i.deleted && !/^https:/.test(i.cover ?? '')).length} titles without a cover. Posters come from the streaming catalog, Apple TV and Wikipedia; game covers from Steam and Wikipedia (also every night).</p>
        <button className="pill soft" disabled={!linked} onClick={() => run('covers', async () => {
          let done = 0
          for (let k = 0; k < 40; k++) {
            const r = await call<{ done: number; tried: number; left: number }>('/api/covers', { force: k === 0 })
            done += r.done
            note('covers', `Working… ${done} found, ${r.left} left`)
            if (!r.left || !r.tried) break
          }
          await pull(); return `${done} covers found.`
        })}>Find missing covers</button>
        {msg.covers && <p className="small">{msg.covers}</p>}
      </section>

      <section className="card">
        <h2>Genres</h2>
        <p className="muted small">{Object.values(s.items).filter((i) => i.kind === 'game' && i.genres?.length).length} games have genres. Genres, a short description and the trailer come from the Steam Store (Wikipedia for games not on Steam), a few at a time, also every night. Games to sort go first.</p>
        <button className="pill soft" disabled={!linked} onClick={() => run('genres', async () => {
          let done = 0
          for (let k = 0; k < 30; k++) {
            const r = await call<{ done: number; left: number }>('/api/genres', {})
            done += r.done
            note('genres', `Working… ${done} done, ${r.left} left`)
            if (!r.left || !r.done) { await pull(); return r.left ? `${done} done. Steam is busy: try again in a few minutes (${r.left} left).` : `${done} done. All games checked.` }
          }
          await pull(); return `${done} done. Press again to continue.`
        })}>Fill in genres and descriptions</button>
        {msg.genres && <p className="small">{msg.genres}</p>}
      </section>

      <section className="card">
        <h2>Import from file</h2>
        <p className="muted small">A JSON list of titles you played or watched, for example from an old spreadsheet. Titles already in the library are updated, the others are added. Importing the same file twice does not create duplicates.</p>
        <input type="file" accept="application/json,.json" aria-label="JSON file" onChange={(e) => {
          const f = e.target.files?.[0]
          if (!f) return
          run('file', async () => {
            const { rows, skipped } = parseFile(JSON.parse(await f.text()))
            const r = applyFile(s.items, rows)
            save(...Object.values(r.changed))
            return `${r.updated} updated, ${r.created} added${skipped ? `, ${skipped} skipped` : ''}`
          })
          e.target.value = ''
        }} />
        {msg.file && <p className="small">{msg.file}</p>}
      </section>

      <section className="card">
        <h2>Backup</h2>
        <p className="muted small">{Object.keys(s.items).length} titles, {s.snaps.length} daily snapshots.</p>
        <button className="pill soft" onClick={backup}>{isNative ? 'Save backup (JSON)' : 'Download backup (JSON)'}</button>
        {msg.backup && <p className="small">{msg.backup}</p>}
      </section>

      <p className="muted small center">Backlog · version {__BUILD__.slice(0, 16).replace('T', ' ')}</p>
    </>
  )
}
