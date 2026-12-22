// Wrap annuale in stile Spotify: schermate da sfogliare.
import { useMemo, useState } from 'react'
import { wrap } from '../engine/stats'
import type { Item, Snapshot } from '../engine/types'
import { safe } from '../ui'

const BG = ['#9db4ff', '#ff9f6b', '#c4b5fd', '#86efac', '#fcd34d', '#f9a8d4', '#67e8f9']

export function Wrap({ items, snaps }: { items: Record<string, Item>; snaps: Snapshot[] }) {
  const now = new Date()
  // a dicembre si guarda l'anno in corso, prima l'anno scorso
  const [year, setYear] = useState(now.getMonth() === 11 ? now.getFullYear() : now.getFullYear() - 1)
  const slides = useMemo(() => wrap(items, snaps, year), [items, snaps, year])
  const [n, setN] = useState(0)
  const s = slides[Math.min(n, slides.length - 1)]
  const last = n >= slides.length - 1

  return (
    <>
      <div className="opts">
        <select aria-label="Year" value={year} onChange={(e) => { setYear(Number(e.target.value)); setN(0) }}>
          {[now.getFullYear(), now.getFullYear() - 1].map((y) => <option key={y}>{y}</option>)}
        </select>
      </div>
      <div className="wrapcard" style={{ background: BG[n % BG.length] }}>
        <div className="dots" aria-hidden="true">{slides.map((_, k) => <i key={k} className={k <= n ? 'on' : ''} />)}</div>
        <div className="kick">{s.kicker}</div>
        <div className="big">{s.big}</div>
        <div className="ttl">{s.title}</div>
        <p>{s.body}</p>
        {safe(s.cover) && <img className="wcov" src={safe(s.cover)} alt="" referrerPolicy="no-referrer" />}
        <div className="grow" />
        <div className="wbtns">
          <button onClick={() => setN(Math.max(0, n - 1))} disabled={n === 0}>Back</button>
          <button className="dark" onClick={() => setN(last ? 0 : n + 1)}>{last ? 'Start again' : 'Next'}</button>
        </div>
      </div>
      <p className="muted small">The Wrap gets richer with a full year of nightly imports and the titles you mark as finished.</p>
    </>
  )
}
