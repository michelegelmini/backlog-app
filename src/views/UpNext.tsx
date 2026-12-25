// Up next di una sezione: in corso, coda in ordine di priorità, poi la wishlist (film e serie) o i giochi che voglio giocare.
import type { Item } from '../engine/types'
import { Cover, fam, hours, where } from '../ui'
import { streamable } from '../engine/watch'
import { Wishlist } from './Wishlist'
import { SortList, WatchRow } from './WatchRow'
import { useState } from 'react'
import { Seg } from '../ui'
import { togRemove, togWatched, useTogether, type TogItem, type TogList } from '../together'

export type Section = 'games' | 'watch'
export const inSection = (sec: Section, i: Item) => (sec === 'games' ? i.kind === 'game' : i.kind !== 'game')

export function UpNext({ items, sec, mine, open, save }: { items: Record<string, Item>; sec: Section; mine: string[]; open: (i: Item) => void; save: (...i: Item[]) => void }) {
  const lists = useTogether()
  const [who, setWho] = useState('me')
  const tog = sec === 'watch' ? lists.find((l) => l.id === who) : undefined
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

  if (sec === 'watch' && lists.length && tog) return (<><WhoSeg lists={lists} who={who} setWho={setWho} /><Together l={tog} items={items} mine={mine} open={open} save={save} /></>)

  return (
    <>
      {sec === 'watch' && lists.length > 0 && <WhoSeg lists={lists} who={who} setWho={setWho} />}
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
          {watchNext.length > 1 && <p className="muted small">Drag ≡ to change the order. Bright icon = on your subscriptions, faded = only on a service you don't have.</p>}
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

function WhoSeg({ lists, who, setWho }: { lists: TogList[]; who: string; setWho: (v: string) => void }) {
  return <Seg label="Whose list" value={who} onChange={setWho} options={[['me', 'Me'], ...lists.map((l): [string, string] => [l.id, lists.length === 1 ? 'Together' : `With ${l.name}`])]} />
}

/** Lista condivisa: da vedere insieme (chi l'ha aggiunto, play, visto), poi quelli già visti insieme */
function Together({ l, items, mine, open, save }: { l: TogList; items: Record<string, Item>; mine: string[]; open: (i: Item) => void; save: (...i: Item[]) => void }) {
  // visto insieme: segnato nella lista condivisa e, se è anche nella mia libreria, come visto lì
  const watched = (x: TogItem) => { togWatched(l.id, x.id); const mineI = items[x.id] ?? Object.values(items).find((i) => x.motnId && i.ext?.motnId === x.motnId); if (mineI && mineI.status !== 'done') save({ ...mineI, status: 'done', statusByUser: true, finishedAt: new Date().toISOString().slice(0, 10), queue: undefined, t: Date.now() }) }
  const asItem = (x: TogItem): Item => items[x.id] ?? { id: x.id, kind: x.kind, title: x.title, year: x.year, cover: x.cover, runtime: x.runtime, genres: x.genres, watch: x.watch, status: 'backlog', addedAt: x.at, t: 0 }
  const todo = l.items.filter((x) => !x.watchedAt).sort((a, b) => Number(!!streamable(b.watch?.opts).length) - Number(!!streamable(a.watch?.opts).length) || a.title.localeCompare(b.title))
  const seen = l.items.filter((x) => x.watchedAt).sort((a, b) => (b.watchedAt ?? '').localeCompare(a.watchedAt ?? ''))
  const by = (x: TogItem) => (l.name === 'Together' ? (x.by === 'guest' ? 'added by you' : 'added by them') : (x.by === 'owner' ? 'added by you' : `added by ${l.name}`))
  return (
    <>
      <section>
        <h2>To watch together <span className="muted small">{todo.length}</span></h2>
        {todo.length ? <ul className="rows wlist">{todo.map((x) => (
          <li key={x.id} className="wrow tog"><WatchRow i={asItem(x)} mine={mine} open={(i) => items[i.id] && open(i)} note={by(x)} />
            <span className="tacts"><button className="mini" onClick={() => watched(x)}>✓ Watched</button><button className="mini ghost" aria-label={`Remove ${x.title}`} onClick={() => togRemove(l.id, x.id)}>Remove</button></span></li>
        ))}</ul> : <p className="muted small">Empty. Open a film or series and tap “+ Together” to add it here: you'll both see it.</p>}
      </section>
      {seen.length > 0 && <section>
        <h2>Watched together <span className="muted small">{seen.length}</span></h2>
        <ul className="rows">{seen.map((x) => <li key={x.id} className="row"><span className="grow"><span className="t">{x.title}</span><span className="muted small">{x.watchedAt}</span></span><button className="mini ghost" onClick={() => togWatched(l.id, x.id, true)}>Undo</button></li>)}</ul>
      </section>}
    </>
  )
}
