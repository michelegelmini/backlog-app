// Smistamento: un gioco importato alla volta, una decisione con un tocco.
import { useMemo, useState } from 'react'
import { horrorRisk, multiOnly, today, untriaged } from '../engine/merge'
import type { Item, Status } from '../engine/types'
import { DeckInfo, hours, Sheet, SymBar, where } from '../ui'
import { GameStart, SwipeGame, type GameCard } from './SwipeGame'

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

  const [playing, setPlaying] = useState(false)
  const notes = cur && (() => {
    const h = horrorRisk(cur)
    return <>
      {h && <p className={`warn ${h.level}`} role="note">{h.level === 'strong' ? '⚠︎ Likely horror' : '⚠︎ Could be dark or scary'} <span>(mentions “{h.word}”)</span></p>}
      {multiOnly(cur) && <p className="warn mild" role="note">⚠︎ Online multiplayer only <span>(no single-player campaign)</span></p>}
      <DeckInfo i={cur} />
      {cur.reviews && <p className="gmeta"><b>{cur.reviews.desc || `${cur.reviews.pct}% positive`}</b> · {cur.reviews.pct}% of {cur.reviews.n >= 1000 ? Math.round(cur.reviews.n / 1000) + 'k' : cur.reviews.n} reviews</p>}
    </>
  })()
  const card: GameCard | undefined = cur && { key: cur.id, item: cur, tq: cur, notes,
    meta: `${where(cur)} · ${cur.minutes ? hours(cur.minutes) + ' played' : 'never opened'}${cur.lastPlayed ? ` · last ${cur.lastPlayed.slice(0, 7)}` : ''}` }

  return (
    <Wrapper inline={inline} onClose={onClose}>
      <div className="seg small" role="group" aria-label="Order">
        <button aria-pressed={order === 'never'} onClick={() => { setOrder('never'); setDone([]) }}>Never opened first</button>
        <button aria-pressed={order === 'played'} onClick={() => { setOrder('played'); setDone([]) }}>Most played first</button>
      </div>
      {cur ? <GameStart item={cur} count={left.length} label="games to sort" onStart={() => setPlaying(true)} /> : <p className="pad">All sorted. Nice.</p>}
      <p className="muted small center">Swipe right to keep it, left if it’s not for you.</p>
      {playing && <SwipeGame card={card} count={left.length} onClose={() => setPlaying(false)} done="All sorted. Nice."
        left={{ label: 'Not interested', icon: '✕', fn: () => decide('hidden') }}
        right={{ label: 'Want to play', icon: '♥', fn: () => decide('backlog') }}
        mid={{ label: 'Not sure', icon: '?', fn: () => decide('maybe') }}
        others={cur && <SymBar label="Other choices" value={[] as string[]} onChange={(v) => v === 'upnext' ? decide('backlog', { queue: queueMax + 1 }) : v === 'later' ? setDone((d) => [...d, cur.id]) : decide(v as Item['status'])}
          options={[{ v: 'upnext', l: 'Up next' }, { v: 'playing', l: 'Playing' }, { v: 'done', l: 'Finished' }, { v: 'endless', l: 'Endless' }, { v: 'dropped', l: 'Dropped' }, { v: 'later', l: 'Later' }]} />} />}
    </Wrapper>
  )
}

// dentro la sezione Discover è una pagina; altrove resta un foglio
function Wrapper({ inline, onClose, children }: { inline?: boolean; onClose?: () => void; children: React.ReactNode }) {
  return inline ? <div className="discover">{children}</div> : <Sheet title="Sort your games" onClose={onClose ?? (() => {})}>{children}</Sheet>
}
