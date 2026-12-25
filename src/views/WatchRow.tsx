// Riga di un film o di una serie da vedere, stile easyPod: locandina, una riga piccola di dati, titolo, pulsantini (servizio e trailer).
import { useRef, useState } from 'react'
import type { Item } from '../engine/types'
import { streamable } from '../engine/watch'
import { Cover, safe, ytTrailer } from '../ui'

export const metaOf = (i: Item) => [i.year, i.kind === 'series' ? 'Series' : 'Film', i.runtime ? `${i.runtime} min` : null, i.genres?.[0]].filter(Boolean).join(' · ')

export function WatchRow({ i, mine, open, note, grip, links = true }: { i: Item; mine: string[]; open: (i: Item) => void; note?: string; grip?: React.ReactNode; links?: boolean }) {
  // un solo servizio (prima i miei abbonamenti), con ▶ = apre il film; accanto il trailer
  const o = streamable(i.watch?.opts, mine)[0]
  const more = streamable(i.watch?.opts, mine).length - 1
  void links
  return (
    <>
      <span className="wmain">
        <button className="wopen" onClick={() => open(i)} aria-label={`${i.title}, details`}>
          <Cover i={i} size="s" />
          <span className="info">
            <span className="meta">{metaOf(i)}</span>
            <span className="t">{i.title}</span>
            <Warn i={i} />
            {note && <span className="muted small">{note}</span>}
          </span>
        </button>
        <span className="wacts">
          {o && <a className={`mini watch ${mine.includes(o.service) ? 'mine' : ''}`} href={safe(o.link)} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${i.title} on ${o.name}`}>▶ Watch on {o.name}{more > 0 ? <span className="muted"> +{more}</span> : null}</a>}
          {!o && <span className="mini off" aria-disabled="true">▶ Not streaming in Italy</span>}
          <a className="mini ghost" href={ytTrailer(i)} target="_blank" rel="noopener noreferrer" aria-label={`Trailer of ${i.title}`}>Trailer</a>
        </span>
      </span>
      {grip}
    </>
  )
}

/** Elenco riordinabile trascinando la maniglia ≡ (come la coda di easyPod) */
export function SortList({ list, mine, open, reorder }: { list: Item[]; mine: string[]; open: (i: Item) => void; reorder: (ids: string[]) => void }) {
  const [drag, setDrag] = useState<{ id: string; y0: number; dy: number; h: number } | null>(null)
  const ul = useRef<HTMLUListElement>(null)
  const ids = list.map((i) => i.id)
  const target = (d: NonNullable<typeof drag>) => Math.max(0, Math.min(ids.length - 1, ids.indexOf(d.id) + Math.round(d.dy / d.h)))
  const order = (() => {
    if (!drag) return ids
    const from = ids.indexOf(drag.id), to = target(drag)
    const o = ids.filter((x) => x !== drag.id); o.splice(to, 0, drag.id); void from
    return o
  })()
  const by = Object.fromEntries(list.map((i) => [i.id, i]))
  return (
    <ul className="rows sort" ref={ul}>
      {order.map((id) => {
        const i = by[id]
        const me = drag?.id === id
        return (
          <li key={id} className={`wrow ${me ? 'dragging' : ''}`} style={me ? { transform: `translateY(${drag!.dy - (target(drag!) - ids.indexOf(id)) * drag!.h}px)` } : undefined}>
            <WatchRow i={i} mine={mine} open={open} grip={
              <span className="grip" role="button" aria-label={`Move ${i.title}`} tabIndex={0}
                onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); const h = (e.currentTarget.closest('li') as HTMLElement).offsetHeight; setDrag({ id, y0: e.clientY, dy: 0, h }) }}
                onPointerMove={(e) => drag && drag.id === id && setDrag({ ...drag, dy: e.clientY - drag.y0 })}
                onPointerUp={() => { if (drag) { const o = order; setDrag(null); if (o.join() !== ids.join()) reorder(o) } }}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(e) => {
                  const k = ids.indexOf(id), to = e.key === 'ArrowUp' ? k - 1 : e.key === 'ArrowDown' ? k + 1 : -1
                  if (to < 0 || to >= ids.length) return
                  e.preventDefault(); const o = ids.filter((x) => x !== id); o.splice(to, 0, id); reorder(o)
                }}>≡</span>
            } />
          </li>
        )
      })}
    </ul>
  )
}

/** Avviso horror o molto violento (film e serie) */
export function Warn({ i }: { i: Item }) {
  if (!i.warn) return null
  return <span className={`warn ${i.warn === 'horror' ? 'strong' : 'mild'}`} role="note">{i.warn === 'horror' ? '⚠︎ Horror' : '⚠︎ Very violent'}</span>
}
