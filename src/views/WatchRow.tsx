// Riga di un film o di una serie da vedere, stile easyPod: locandina, una riga piccola di dati, titolo, pulsantini (servizio e trailer).
import { useRef, useState } from 'react'
import type { Item } from '../engine/types'
import { streamable } from '../engine/watch'
import { Cover, safe, TrailerBtn } from '../ui'

export const metaOf = (i: Item) => [i.year, i.kind === 'series' ? 'Series' : 'Film', i.runtime ? `${i.runtime} min` : null, i.genres?.[0]].filter(Boolean).join(' · ')

/** Pulsante play: colorato col servizio se è tra i miei abbonamenti (o gratis); spento, col colore del servizio sbiadito,
 *  se è in streaming solo su un servizio che non ho; grigio se non è in streaming in Italia */
// play nei colori del servizio (Michele: niente icone finte; i loghi veri sono marchi)
const glyph = (_service: string) => <span className="glyph">▶</span>

export function PlayBtn({ i, mine, big }: { i: Item; mine: string[]; big?: boolean }) {
  const all = streamable(i.watch?.opts, mine)
  const ok = all.find((o) => o.type === 'free' || mine.includes(o.service))
  const cls = big ? 'play big' : 'play'
  if (ok) return <a className={`${cls} svc-${ok.service}`} href={safe(ok.link)} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${i.title} on ${ok.name}`} title={`Watch on ${ok.name}`}>{big ? <>▶<span> Watch on {ok.name}</span></> : glyph(ok.service)}</a>
  const other = all[0]
  if (other) return <span className={`${cls} off svc-${other.service}`} aria-disabled="true" title={`Only on ${other.name}, not in your subscriptions`}>{big ? <>▶<span className="lbl"> Only on {other.name}</span></> : <>{glyph(other.service)}<span className="lbl">{other.name}</span></>}</span>
  if (!i.watch) return <span className={`${cls} off none`} aria-disabled="true" title="Not checked yet: the streaming check runs a few titles a day, to stay within the free limit">⏳{big ? <span className="lbl"> Checking soon</span> : null}</span>
  return <span className={`${cls} off none`} aria-disabled="true" title="Not streaming in Italy">▶{big ? <span className="lbl"> Not streaming in Italy</span> : null}</span>
}

export function WatchRow({ i, mine, open, note, grip, links = true }: { i: Item; mine: string[]; open: (i: Item) => void; note?: string; grip?: React.ReactNode; links?: boolean }) {
  // locandina alta come la riga; a destra dati, titolo e pulsantini piccoli (play colorato col servizio, trailer)
  void links
  return (
    <>
      <span className="wmain">
        <button className="wcov" onClick={() => open(i)} aria-label={`${i.title}, details`} tabIndex={-1}><Cover i={i} size="s" /></button>
        <span className="wright">
          <button className="wopen" onClick={() => open(i)} aria-label={`${i.title}, details`}>
            <span className="meta">{metaOf(i)}</span>
            <span className="t">{i.title}</span>
            <Warn i={i} />
            {note && <span className="muted small">{note}</span>}
          </button>
          <span className="wacts">
            <PlayBtn i={i} mine={mine} />
            <TrailerBtn q={{ ...i, tmdbId: i.ext?.tmdbId }} className="mini ghost" />
          </span>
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
