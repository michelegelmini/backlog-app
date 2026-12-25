// "Play on Apple TV": dall'iPhone o dal Mac accende l'Apple TV scelta e apre il film nell'app del servizio.
// Solo nell'app per iPhone e Mac (il codice che parla con l'Apple TV è in native/App/AppleTV). Abbinamento in Settings → Apple TV.
import { useEffect, useState } from 'react'
import type { Item } from '../engine/types'
import { tvLink } from '../engine/watch'
import { atvDiscover, atvList, atvPairBegin, atvPairFinish, atvPlay, atvRemove, atvRename, isNative, type ATV, type ATVFound } from '../native'

const LAST = 'backlog.atvLast'
const tvIcon = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v11H3zM8 20h8M12 16v4" /></svg>

/** pulsante della scheda (accanto a ▶): una TV abbinata = parte subito; due = si sceglie, e si ricorda l'ultima */
export function TvAct({ i, mine }: { i: Item; mine: string[] }) {
  const [tvs, setTvs] = useState<ATV[] | null>(null)
  const [pick, setPick] = useState(false)
  const [msg, setMsg] = useState('')
  const link = tvLink(i.watch?.opts, mine)
  useEffect(() => { if (isNative) atvList().then(setTvs) }, [])
  if (!isNative || !link || !tvs) return null
  const go = async (tv: ATV) => {
    setPick(false)
    try { localStorage.setItem(LAST, tv.name) } catch { /* niente */ }
    setMsg(`Starting on ${tv.label}…`)
    try { await atvPlay(tv.name, link.url); setMsg(`Playing on ${tv.label}`) } catch (e) { setMsg((e as Error).message || 'The Apple TV did not answer') }
    setTimeout(() => setMsg(''), 6000)
  }
  const tap = () => {
    if (!tvs.length) { setMsg('Pair your Apple TV first: Settings → Apple TV'); setTimeout(() => setMsg(''), 5000); return }
    if (tvs.length === 1) { go(tvs[0]); return }
    setPick(!pick)
  }
  let last = ''
  try { last = localStorage.getItem(LAST) ?? '' } catch { /* niente */ }
  return (
    <span className="tvact">
      <button className="act" onClick={tap} aria-expanded={pick} aria-label={`Play on Apple TV with ${link.name}`}><span className="ic">{tvIcon}</span>Apple TV</button>
      {pick && (
        <span className="tvpick" role="menu">
          {[...tvs].sort((a, b) => Number(b.name === last) - Number(a.name === last)).map((tv) => (
            <button key={tv.name} role="menuitem" onClick={() => go(tv)}>{tv.label}{tv.name === last ? <span className="muted"> · last used</span> : null}</button>
          ))}
        </span>
      )}
      {msg && <span className="tvmsg" role="status">{msg}</span>}
    </span>
  )
}

/** Settings → Apple TV: cerca sulla Wi-Fi, abbina col codice che compare sulla TV, rinomina, togli */
export function AppleTVSettings() {
  const [tvs, setTvs] = useState<ATV[]>([])
  const [found, setFound] = useState<ATVFound[] | null>(null)
  const [busy, setBusy] = useState('')
  const [pairing, setPairing] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const [label, setLabel] = useState('')
  const [msg, setMsg] = useState('')
  const reload = () => atvList().then(setTvs)
  useEffect(() => { reload() }, [])
  if (!isNative) return null
  const err = (e: unknown) => setMsg((e as Error).message || 'Something went wrong')

  const find = async () => {
    setBusy('find'); setMsg('')
    try { const f = await atvDiscover(); setFound(f); if (!f.length) setMsg('No Apple TV found. Is this device on the same Wi-Fi?') } catch (e) { err(e) }
    setBusy('')
  }
  const begin = async (name: string) => {
    setBusy('pair'); setMsg('')
    try { await atvPairBegin(name); setPairing(name); setPin(''); setLabel(tvs.length ? 'Bedroom' : 'Living room') } catch (e) { err(e) }
    setBusy('')
  }
  const finish = async () => {
    setBusy('pair'); setMsg('')
    try { await atvPairFinish(pin, label.trim()); setPairing(null); setFound(null); await reload(); setMsg('Paired. You can now press Apple TV on a film.') } catch (e) { err(e) }
    setBusy('')
  }

  return (
    <section className="card">
      <h2>Apple TV</h2>
      <p className="muted small">Turn on an Apple TV at home and start the film in the right app (Netflix, Disney+…), from the film's page. Works on the same Wi-Fi as the Apple TV.</p>
      {tvs.length > 0 && (
        <ul className="atvs">
          {tvs.map((tv) => (
            <li key={tv.name}>
              <input aria-label={`Name of ${tv.name}`} defaultValue={tv.label} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== tv.label) atvRename(tv.name, v).then(reload) }} />
              <span className="muted small">{tv.name}</span>
              <button className="mini" onClick={() => atvRemove(tv.name).then(reload)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {pairing ? (
        <div className="atvpair">
          <p className="small">A 4-digit code is on the screen of <b>{pairing}</b>. Type it here.</p>
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={4} placeholder="Code" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} aria-label="Code on the TV" />
          <input placeholder="Name, e.g. Living room" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Name for this Apple TV" />
          <div className="btns">
            <button className="pill" disabled={pin.length !== 4 || busy === 'pair'} onClick={finish}>{busy === 'pair' ? 'Pairing…' : 'Pair'}</button>
            <button className="pill soft" onClick={() => setPairing(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        <>
          <div className="btns"><button className="pill soft" disabled={busy === 'find'} onClick={find}>{busy === 'find' ? 'Looking…' : 'Find Apple TVs'}</button></div>
          {found && found.length > 0 && (
            <ul className="atvs">
              {found.map((f) => (
                <li key={f.name}>
                  <b>{f.name}</b>
                  <span className="muted small">{f.paired ? 'Paired' : f.model}</span>
                  <button className="mini" disabled={busy === 'pair'} onClick={() => begin(f.name)}>{f.paired ? 'Pair again' : 'Pair'}</button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {msg && <p className="small">{msg}</p>}
    </section>
  )
}
