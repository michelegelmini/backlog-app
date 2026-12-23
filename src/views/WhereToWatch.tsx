// Dove vedere un film o una serie: link diretti ai servizi (Streaming Availability), collegamento al titolo giusto.
import { useState } from 'react'
import type { Item } from '../engine/types'
import { onMyServices, type WatchHit } from '../engine/watch'
import { call, isDemo } from '../store'

const TYPE: Record<string, string> = { subscription: 'Included', free: 'Free', addon: 'Add-on', rent: 'Rent', buy: 'Buy' }

export function WhereToWatch({ item, onLinked }: { item: Item; onLinked: (i: Item) => void }) {
  const [hits, setHits] = useState<WatchHit[] | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const opts = item.watch?.opts ?? []
  const mine = new Set(onMyServices(opts, []).map((o) => o.service))

  const find = async () => {
    setBusy(true); setMsg('')
    try { setHits(await call<WatchHit[]>(`/api/watch/search?kind=${item.kind}&q=${encodeURIComponent(item.title)}`)) } catch (e) { setMsg((e as Error).message) }
    setBusy(false)
  }
  const link = async (motnId: string) => {
    setBusy(true); setMsg('')
    try {
      const n = await call<Item>('/api/watch/link', { id: item.id, motnId })
      onLinked({ ...item, ext: n.ext, watch: n.watch, cover: item.cover ?? hits?.find((h) => h.motnId === motnId)?.cover })
      setHits(null)
    } catch (e) { setMsg((e as Error).message) }
    setBusy(false)
  }

  return (
    <div className="field">
      <span className="lab">Where to watch</span>
      {item.ext?.motnId ? (
        <>
          {opts.length ? (
            <ul className="rows">
              {opts.map((o) => (
                <li key={o.service + o.type}><a className="row" href={o.link} target="_blank" rel="noopener noreferrer">
                  <span className="grow"><span className="t">{o.name}</span><span className="muted small">{TYPE[o.type] ?? o.type}</span></span>
                  {mine.has(o.service) && <span className="pill soft">Open</span>}
                </a></li>
              ))}
            </ul>
          ) : <p className="muted small">Not on any service in Italy right now. You will get an alert when it arrives.</p>}
          <p className="muted small">Checked {item.watch?.at ?? 'never'}. <button className="textbtn small" disabled={busy} onClick={find}>Wrong title?</button></p>
        </>
      ) : (
        <button className="pill soft wide" disabled={busy || isDemo()} onClick={find}>{busy ? 'Searching…' : 'Find where to watch'}</button>
      )}
      {hits && (hits.length ? (
        <ul className="rows">
          {hits.map((h) => (
            <li key={h.motnId}><button className="row" disabled={busy} onClick={() => link(h.motnId)}>
              <span className="grow"><span className="t">{h.title}</span><span className="muted small">{h.year ?? ''}{h.opts.length ? ` · ${h.opts.slice(0, 3).map((o) => o.name).join(', ')}` : ' · not streaming'}</span></span>
            </button></li>
          ))}
        </ul>
      ) : <p className="muted small">No match found.</p>)}
      {msg && <p className="err">{msg}</p>}
    </div>
  )
}
