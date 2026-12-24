// Up next di una sezione: in corso, coda in ordine di priorità, poi la wishlist (film e serie) o i giochi che voglio giocare.
import type { Item } from '../engine/types'
import { Cover, fam, hours, where } from '../ui'
import { streamable } from '../engine/watch'
import { Wishlist } from './Wishlist'
import { SortList } from './WatchRow'

export type Section = 'games' | 'watch'
export const inSection = (sec: Section, i: Item) => (sec === 'games' ? i.kind === 'game' : i.kind !== 'game')

export function UpNext({ items, sec, mine, open, save }: { items: Record<string, Item>; sec: Section; mine: string[]; open: (i: Item) => void; save: (...i: Item[]) => void }) {
  const all = Object.values(items).filter((i) => inSection(sec, i))
  const playing = all.filter((i) => i.status === 'playing').sort((a, b) => (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? ''))
  const queue = all.filter((i) => i.queue != null && ['backlog', 'wishlist'].includes(i.status)).sort((a, b) => a.queue! - b.queue!)
  // film e serie: Up next = quelli da vedere in streaming con un abbonamento in Italia, nell'ordine scelto (si trascinano)
  const byQueue = (a: Item, b: Item) => (a.queue ?? 1e9) - (b.queue ?? 1e9) || a.title.localeCompare(b.title)
  const watchNext = all.filter((i) => ['backlog', 'wishlist'].includes(i.status) && streamable(i.watch?.opts).length).sort(byQueue)
  const reorder = (ids: string[]) => { const t = Date.now(); save(...ids.map((id, n) => ({ ...items[id], queue: n + 1, t }))) }
  const want = all.filter((i) => i.kind === 'game' && i.status === 'backlog' && i.statusByUser && i.queue == null).sort((a, b) => a.title.localeCompare(b.title))
  const wish = all.filter((i) => i.kind === 'game' && i.status === 'wishlist').sort((a, b) => a.title.localeCompare(b.title))
  const grid = (list: Item[]) => (
    <div className="grid">
      {list.map((i) => (
        <button key={i.id} className={`tile ${fam(i)}`} onClick={() => open(i)}>
          <Cover i={i} /><span className="t">{i.title}</span><span className="muted small"><span className="pbadge">{where(i)}</span>{i.minutes ? ' · ' + hours(i.minutes) : ''}</span>
        </button>
      ))}
    </div>
  )

  return (
    <>
      {playing.length > 0 && (
        <section>
          <h2>{sec === 'games' ? 'Playing' : 'Watching'}</h2>
          <div className="shelf">
            {playing.map((i) => (
              <button key={i.id} className={`tile ${fam(i)}`} onClick={() => open(i)}>
                <Cover i={i} size="l" />
                <span className="t">{i.title}</span>
                <span className="muted small"><span className="pbadge">{where(i)}</span>{i.minutes ? ' · ' + hours(i.minutes) : i.ep ? ` · ${i.ep.seen}/${i.ep.total ?? '?'} ep` : ''}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {sec === 'watch' ? (
        <section>
          <h2>Up next</h2>
          {watchNext.length ? <SortList list={watchNext} mine={mine} open={open} reorder={reorder} /> : <p className="muted small">Nothing from your wishlist is streaming in Italy right now.</p>}
          {watchNext.length > 1 && <p className="muted small">Drag ≡ to change the order. Highlighted: included in your subscriptions.</p>}
        </section>
      ) : <section>
        <h2>Up next</h2>
        {queue.length ? (
          <ul className="rows">
            {queue.map((i, n) => (
              <li key={i.id}><button className={`row ${fam(i)}`} onClick={() => open(i)}>
                <span className="num">{n + 1}</span><Cover i={i} size="s" />
                <span className="grow"><span className="t">{i.title}</span><span className="muted small">{where(i)}{i.runtime ? ` · ${i.runtime} min` : ''}</span></span>
              </button></li>
            ))}
          </ul>
        ) : <p className="muted small">Nothing queued. Open a title and tap Add to Up next.</p>}
      </section>}

      {sec === 'watch' ? <Wishlist items={items} mine={mine} open={open} only="watch" skipNow /> : (
        <>
          <section>
            <h2>Want to play <span className="muted small">{want.length}</span></h2>
            {want.length ? grid(want) : <p className="muted small">Swipe right in Discover to add games here.</p>}
          </section>
          {wish.length > 0 && <section><h2>Wishlist <span className="muted small">{wish.length}</span></h2>{grid(wish)}</section>}
        </>
      )}
    </>
  )
}
