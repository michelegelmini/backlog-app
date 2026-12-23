// Smistamento: un gioco importato alla volta, una decisione con un tocco.
import { useMemo, useState } from 'react'
import { horrorRisk, today, untriaged } from '../engine/merge'
import type { Item, Status } from '../engine/types'
import { Cover, hours, Sheet, Trailer, where } from '../ui'

type Order = 'never' | 'played'

export function Triage({ items, save, onClose }: { items: Record<string, Item>; save: (i: Item) => void; onClose: () => void }) {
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

  return (
    <Sheet title="Sort your games" onClose={onClose}>
      <div className="seg small" role="group" aria-label="Order">
        <button aria-pressed={order === 'never'} onClick={() => { setOrder('never'); setDone([]) }}>Never opened first</button>
        <button aria-pressed={order === 'played'} onClick={() => { setOrder('played'); setDone([]) }}>Most played first</button>
      </div>
      {cur ? (
        <div className="triage">
          <p className="muted small">{left.length} left</p>
          <Cover i={cur} size="l" />
          <h3>{cur.title}</h3>
          <p className="muted">{where(cur)} · {cur.minutes ? hours(cur.minutes) + ' played' : 'never opened'}{cur.lastPlayed ? ` · last ${cur.lastPlayed.slice(0, 7)}` : ''}</p>
          {(() => { const h = horrorRisk(cur); return h && <p className={`warn ${h.level}`} role="note">{h.level === 'strong' ? '⚠︎ Likely horror' : '⚠︎ Could be dark or scary'} <span>(mentions “{h.word}”)</span></p> })()}
          {cur.genres?.length ? <div className="gchips">{cur.genres.map((g) => <span key={g} className="gchip">{g}</span>)}</div> : null}
          {cur.about ? <p className="about">{cur.about}</p> : <p className="muted small">No description yet: it arrives tonight, or press Fill in genres and descriptions in Settings.</p>}
          <Trailer i={cur} />
          <div className="choices">
            <button className="pill" onClick={() => decide('backlog')}>Want to play</button>
            <button className="pill soft" onClick={() => decide('backlog', { queue: queueMax + 1 })}>Up next</button>
            <button className="pill soft" onClick={() => decide('maybe')}>Not sure</button>
            <button className="pill soft" onClick={() => decide('playing')}>Playing now</button>
            <button className="pill soft" onClick={() => decide('done')}>Finished</button>
            <button className="pill soft" onClick={() => decide('dropped')}>Dropped</button>
            <button className="pill soft" onClick={() => decide('hidden')}>Not interested</button>
          </div>
          <button className="textbtn" onClick={() => setDone((d) => [...d, cur.id])}>Decide later</button>
        </div>
      ) : <p className="pad">All sorted. Nice.</p>}
    </Sheet>
  )
}
