// Smistamento: un gioco importato alla volta, una decisione con un tocco.
import { useMemo, useRef, useState } from 'react'
import { horrorRisk, multiOnly, today, untriaged } from '../engine/merge'
import type { Item, Status } from '../engine/types'
import { About, Cover, hours, Sheet, Trailer, where } from '../ui'

type Order = 'never' | 'played'

export function Triage({ items, save, onClose, inline }: { items: Record<string, Item>; save: (i: Item) => void; onClose?: () => void; inline?: boolean }) {
  const [order, setOrder] = useState<Order>('never')
  const [done, setDone] = useState<string[]>([])
  const list = useMemo(() => Object.values(items).filter(untriaged).sort((a, b) =>
    order === 'never' ? (a.minutes ?? 0) - (b.minutes ?? 0) || a.title.localeCompare(b.title) : (b.minutes ?? 0) - (a.minutes ?? 0),
  ), [order]) // la lista resta ferma durante lo smistamento
  const left = list.filter((i) => !done.includes(i.id))
  const cur = left[0]
  const queueMax = Math.max(0, ...Object.values(items).map((x) => x.queue ?? 0))

  const decide = (status: Status, extra: Partial<Item> = {}) => {
    if (!cur) return
    const p: Partial<Item> = { status, statusByUser: true, ...extra }
    if (status === 'done' || status === 'dropped') p.finishedAt = cur.finishedAt ?? cur.lastPlayed ?? undefined
    if (status === 'playing') p.startedAt = cur.startedAt ?? today()
    save({ ...cur, ...p })
    setDone((d) => [...d, cur.id])
  }

  // swipe della scheda: a destra = Want to play, a sinistra = Not interested (come Tinder)
  const [dx, setDx] = useState(0)
  const drag = useRef<{ x: number; y: number; on: boolean } | null>(null)
  const down = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest('button, a, video')) return; drag.current = { x: e.clientX, y: e.clientY, on: false } }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const x = e.clientX - d.x, y = e.clientY - d.y
    if (!d.on) { if (Math.abs(x) < 8) return; if (Math.abs(y) > Math.abs(x)) { drag.current = null; return } d.on = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
    setDx(x)
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    if (!d?.on) return
    if (dx > 100) decide('backlog')
    else if (dx < -100) decide('hidden')
    setDx(0)
  }

  return (
    <Wrapper inline={inline} onClose={onClose}>
      <div className="seg small" role="group" aria-label="Order">
        <button aria-pressed={order === 'never'} onClick={() => { setOrder('never'); setDone([]) }}>Never opened first</button>
        <button aria-pressed={order === 'played'} onClick={() => { setOrder('played'); setDone([]) }}>Most played first</button>
      </div>
      {cur ? (
        <div className="triage">
          <p className="muted small">{left.length} left · swipe right to play, left to skip</p>
          <div key={cur.id} className="tcard" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            style={{ transform: dx ? `translateX(${dx}px) rotate(${dx / 25}deg)` : undefined, transition: dx ? 'none' : 'transform .2s' }}>
            {dx > 30 && <span className="stamp yes">WANT TO PLAY</span>}
            {dx < -30 && <span className="stamp no">NOT INTERESTED</span>}
            <div className="thead">
              <Cover i={cur} size="l" />
              <div>
                <h3>{cur.title}</h3>
                <p className="muted small">{where(cur)} · {cur.minutes ? hours(cur.minutes) + ' played' : 'never opened'}{cur.lastPlayed ? ` · last ${cur.lastPlayed.slice(0, 7)}` : ''}</p>
                {cur.reviews && <p className="score-line"><b>{cur.reviews.desc || `${cur.reviews.pct}% positive`}</b> <span className="muted small">{cur.reviews.src} · {cur.reviews.pct}% of {cur.reviews.n >= 1000 ? Math.round(cur.reviews.n / 1000) + 'k' : cur.reviews.n} reviews</span></p>}
              </div>
            </div>
            {(() => { const h = horrorRisk(cur); return h && <p className={`warn ${h.level}`} role="note">{h.level === 'strong' ? '⚠︎ Likely horror' : '⚠︎ Could be dark or scary'} <span>(mentions “{h.word}”)</span></p> })()}
            {multiOnly(cur) && <p className="warn mild" role="note">⚠︎ Online multiplayer only <span>(no single-player campaign)</span></p>}
            {cur.genres?.length ? <div className="gchips">{cur.genres.map((g) => <span key={g} className="gchip">{g}</span>)}</div> : null}
            <Trailer i={cur} />
            {cur.about ? <About text={cur.about} /> : <p className="muted small">No description yet: it arrives tonight, or press Fill in genres and descriptions in Settings.</p>}
          </div>
          <div className="others" role="group" aria-label="Other choices">
            <button className="chip" onClick={() => decide('backlog', { queue: queueMax + 1 })}>Up next</button>
            <button className="chip" onClick={() => decide('playing')}>Playing now</button>
            <button className="chip" onClick={() => decide('done')}>Finished</button>
            <button className="chip" onClick={() => decide('endless')}>Endless</button>
            <button className="chip" onClick={() => decide('dropped')}>Dropped</button>
            <button className="chip" onClick={() => setDone((d) => [...d, cur.id])}>Decide later</button>
          </div>
          <div className="big3">
            <button className="b3 no" onClick={() => decide('hidden')} aria-label="Not interested"><span>✕</span>Not interested</button>
            <button className="b3 maybe" onClick={() => decide('maybe')} aria-label="Not sure"><span>?</span>Not sure</button>
            <button className="b3 yes" onClick={() => decide('backlog')} aria-label="Want to play"><span>♥</span>Want to play</button>
          </div>
        </div>
      ) : <p className="pad">All sorted. Nice.</p>}
    </Wrapper>
  )
}

// dentro la sezione Discover è una pagina; altrove resta un foglio
function Wrapper({ inline, onClose, children }: { inline?: boolean; onClose?: () => void; children: React.ReactNode }) {
  return inline ? <div className="discover">{children}</div> : <Sheet title="Sort your games" onClose={onClose ?? (() => {})}>{children}</Sheet>
}
