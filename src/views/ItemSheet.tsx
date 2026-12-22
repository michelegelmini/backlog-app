// Scheda di un titolo: stato, coda, voto, date, episodi, note.
import { useState } from 'react'
import { today } from '../engine/merge'
import type { Item, Status } from '../engine/types'
import { Cover, hours, Sheet, STATUS, where } from '../ui'

const ORDER: Status[] = ['backlog', 'playing', 'done', 'dropped', 'wishlist', 'hidden']

export function ItemSheet({ item, all, save, remove, onClose }: { item: Item; all: Item[]; save: (i: Item) => void; remove: (i: Item) => void; onClose: () => void }) {
  const [i, setI] = useState(item)
  const set = (p: Partial<Item>) => { const n = { ...i, ...p }; setI(n); save(n) }
  const setStatus = (status: Status) => {
    const d = today()
    const p: Partial<Item> = { status, statusByUser: true }
    if (status === 'playing' && !i.startedAt) p.startedAt = d
    if ((status === 'done' || status === 'dropped') && !i.finishedAt) p.finishedAt = d
    if (status !== 'backlog' && status !== 'wishlist') p.queue = undefined
    set(p)
  }
  const inQueue = i.queue != null
  const toggleQueue = () => {
    if (inQueue) return set({ queue: undefined })
    const max = Math.max(0, ...all.map((x) => x.queue ?? 0))
    set({ queue: max + 1, ...(i.status === 'backlog' || i.status === 'wishlist' ? {} : { status: 'backlog' }), statusByUser: true })
  }
  const word = (s: Status) => (s === 'playing' ? (i.kind === 'game' ? 'Playing' : 'Watching') : STATUS[s])

  return (
    <Sheet title={i.kind === 'game' ? 'Game' : i.kind === 'film' ? 'Film' : 'Series'} onClose={onClose}>
      <div className="detail">
        <Cover i={i} size="l" />
        <div>
          <h3>{i.title}</h3>
          <p className="muted">{where(i)}{i.year ? ` · ${i.year}` : ''}{i.minutes ? ` · ${hours(i.minutes)} played` : i.kind === 'game' ? ' · never opened' : ''}</p>
          {i.lastPlayed && <p className="muted small">Last played {i.lastPlayed}</p>}
          {i.ext?.psPlus && <p className="muted small">Claimed with PlayStation Plus</p>}
        </div>
      </div>

      <div className="field">
        <span className="lab">Status</span>
        <div className="chips">
          {ORDER.map((s) => <button key={s} className="chip" aria-pressed={i.status === s} onClick={() => setStatus(s)}>{word(s)}</button>)}
        </div>
      </div>

      <button className={`pill wide ${inQueue ? 'soft' : ''}`} onClick={toggleQueue}>{inQueue ? 'Remove from Up next' : 'Add to Up next'}</button>

      {(i.status === 'done' || i.status === 'dropped' || i.rating) && (
        <div className="field">
          <span className="lab">Rating</span>
          <div className="stars" role="group" aria-label="Rating out of 10">
            {Array.from({ length: 10 }, (_, n) => n + 1).map((n) => (
              <button key={n} aria-pressed={(i.rating ?? 0) >= n} aria-label={`${n} out of 10`} onClick={() => set({ rating: i.rating === n ? undefined : n })}>{n}</button>
            ))}
          </div>
        </div>
      )}

      {i.kind === 'series' && (
        <div className="field">
          <span className="lab">Episodes</span>
          <div className="stepper">
            <button aria-label="One episode less" onClick={() => set({ ep: { ...i.ep, seen: Math.max(0, (i.ep?.seen ?? 0) - 1) } })}>−</button>
            <span>{i.ep?.seen ?? 0}{i.ep?.total ? ` / ${i.ep.total}` : ''}</span>
            <button aria-label="One episode more" onClick={() => {
              const seen = (i.ep?.seen ?? 0) + 1
              set({ ep: { ...i.ep, seen }, ...(i.status === 'backlog' ? { status: 'playing', statusByUser: true, startedAt: i.startedAt ?? today() } : {}) })
            }}>+</button>
          </div>
        </div>
      )}

      {i.kind === 'game' && !i.ext?.steamAppId && !i.ext?.psnTitleId && (
        <label className="field"><span className="lab">Hours played</span>
          <input type="number" inputMode="decimal" min="0" value={i.minutes ? Math.round(i.minutes / 6) / 10 : ''} onChange={(e) => set({ minutes: Math.round(Number(e.target.value || 0) * 60) })} />
        </label>
      )}

      <div className="two">
        <label className="field"><span className="lab">Started</span><input type="date" value={i.startedAt ?? ''} onChange={(e) => set({ startedAt: e.target.value || undefined })} /></label>
        <label className="field"><span className="lab">Finished</span><input type="date" value={i.finishedAt ?? ''} onChange={(e) => set({ finishedAt: e.target.value || undefined })} /></label>
      </div>

      <label className="field"><span className="lab">Notes</span>
        <textarea rows={3} value={i.notes ?? ''} onChange={(e) => setI({ ...i, notes: e.target.value })} onBlur={() => save(i)} />
      </label>

      {i.id.startsWith('man-') || i.id.startsWith('film-') || i.id.startsWith('series-') ? (
        <button className="textbtn danger" onClick={() => { remove(i); onClose() }}>Remove from library</button>
      ) : <p className="muted small">Imported titles stay in the library: set them to “Not interested” to hide them.</p>}
    </Sheet>
  )
}
