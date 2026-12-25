// Up next di una sezione: in corso, coda in ordine di priorità, poi la wishlist (film e serie) o i giochi che voglio giocare.
import type { Item } from '../engine/types'
import { Cover, fam, hours, where, safe } from '../ui'
import { streamable } from '../engine/watch'
import { Wishlist } from './Wishlist'
import { SortList, WatchRow } from './WatchRow'
import { useState } from 'react'
import { Seg } from '../ui'
import { addedBy, dropList, editList, newList, togInfo, togRemove, togWatched, useTogether, type TogItem, type TogList } from '../together'

export type Section = 'games' | 'watch'
export const inSection = (sec: Section, i: Item) => (sec === 'games' ? i.kind === 'game' : i.kind !== 'game')

export function UpNext({ items, sec, mine, open, save }: { items: Record<string, Item>; sec: Section; mine: string[]; open: (i: Item) => void; save: (...i: Item[]) => void }) {
  const lists = useTogether()
  const [who, setWho] = useState<'me' | 'lists'>('me')
  const [cur, setCur] = useState('')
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
          <Cover i={i} />{i.minutes ? <span className="tbadge h">{hours(i.minutes)}</span> : null}{!safe(i.cover) && <span className="t">{i.title}</span>}
        </button>
      ))}
    </div>
  )

  const showLists = sec === 'watch' && (lists.length > 0 || togInfo.owner)
  if (showLists && who === 'lists') {
    const tog = lists.find((l) => l.id === cur) ?? lists[0]
    return (<><WhoSeg who={who} setWho={setWho} n={lists.length} /><ListBar lists={lists} cur={tog?.id ?? ''} setCur={setCur} />{tog ? <Together key={tog.id} l={tog} items={items} mine={mine} open={open} save={save} /> : <p className="muted pad">Create a list for the films and series you want to watch with someone. To share it, invite someone in Settings → People, then tap Edit on the list.</p>}</>)
  }

  return (
    <>
      {showLists && <WhoSeg who={who} setWho={setWho} n={lists.length} />}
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
          {watchNext.length > 1 && <p className="muted small">Drag ≡ to change the order. Bright ▶ = on your subscriptions, faded = only on a service you don't have.</p>}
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

function WhoSeg({ who, setWho, n }: { who: 'me' | 'lists'; setWho: (v: 'me' | 'lists') => void; n: number }) {
  return <Seg label="Whose list" value={who} onChange={setWho} options={[['me', 'Just me'], ['lists', n ? `Shared lists ${n}` : 'Shared lists']]} />
}

/** Scelta della lista condivisa e creazione di una nuova */
function ListBar({ lists, cur, setCur }: { lists: TogList[]; cur: string; setCur: (id: string) => void }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const make = async () => { const n = name.trim(); if (!n) return; const id = await newList(n); setName(''); setAdding(false); if (id) setCur(id) }
  return (
    <div className="chips lbar" role="group" aria-label="Shared lists">
      {lists.map((l) => <button key={l.id} className="chip" aria-pressed={l.id === cur} onClick={() => setCur(l.id)}>{l.name} <span className="c">{l.items.filter((x) => !x.watchedAt).length}</span></button>)}
      {adding
        ? <form className="lnew" onSubmit={(e) => { e.preventDefault(); make() }}><input autoFocus placeholder="Name, e.g. Movie nights" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name of the new list" /><button className="mini" disabled={!name.trim()}>Create</button><button type="button" className="mini ghost" onClick={() => setAdding(false)}>Cancel</button></form>
        : <button className="chip" onClick={() => setAdding(true)}>+ New list</button>}
    </div>
  )
}

/** Nome e persone della lista; solo il proprietario la modifica */
function ListHead({ l }: { l: TogList }) {
  const [edit, setEdit] = useState(false)
  const [name, setName] = useState(l.name)
  const [sure, setSure] = useState(false)
  const who = l.members.map((m) => m.name).filter(Boolean)
  return (
    <div className="lhead">
      <p className="muted small">{who.length ? `Shared with ${who.join(', ')}` : togInfo.owner ? 'Only you for now' : 'Shared with you'}{togInfo.owner && <> · <button className="textbtn small" onClick={() => setEdit(!edit)}>{edit ? 'Done' : 'Edit'}</button></>}</p>
      {edit && (
        <div className="ledit">
          <label className="field"><span className="lab">Name</span><input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name.trim() !== l.name && editList(l.id, { name: name.trim() })} /></label>
          <div className="field"><span className="lab">Share with</span>
            {togInfo.people.length ? <div className="chips">{togInfo.people.map((p) => { const on = l.members.some((m) => m.id === p.id); return <button key={p.id} className="chip" aria-pressed={on} onClick={() => editList(l.id, { members: on ? l.members.filter((m) => m.id !== p.id).map((m) => m.id) : [...l.members.map((m) => m.id), p.id] })}>{on ? '✓ ' : ''}{p.name}</button> })}</div>
              : <span className="muted small">Nobody invited yet: add people in Settings → People, then pick them here.</span>}
          </div>
          <button className="textbtn danger" onClick={() => (sure ? dropList(l.id) : setSure(true))}>{sure ? 'Tap again to delete the list' : 'Delete list'}</button>
        </div>
      )}
    </div>
  )
}

/** Lista condivisa: da vedere insieme (chi l'ha aggiunto, play, visto), poi quelli già visti insieme */
function Together({ l, items, mine, open, save }: { l: TogList; items: Record<string, Item>; mine: string[]; open: (i: Item) => void; save: (...i: Item[]) => void }) {
  // visto insieme: segnato nella lista condivisa e, se è anche nella mia libreria, come visto lì
  const watched = (x: TogItem) => { togWatched(l.id, x.id); const mineI = items[x.id] ?? Object.values(items).find((i) => x.motnId && i.ext?.motnId === x.motnId); if (mineI && mineI.status !== 'done') save({ ...mineI, status: 'done', statusByUser: true, finishedAt: new Date().toISOString().slice(0, 10), queue: undefined, t: Date.now() }) }
  const asItem = (x: TogItem): Item => items[x.id] ?? { id: x.id, kind: x.kind, title: x.title, year: x.year, cover: x.cover, runtime: x.runtime, genres: x.genres, watch: x.watch, status: 'backlog', addedAt: x.at, t: 0 }
  const todo = l.items.filter((x) => !x.watchedAt).sort((a, b) => Number(!!streamable(b.watch?.opts).length) - Number(!!streamable(a.watch?.opts).length) || a.title.localeCompare(b.title))
  const seen = l.items.filter((x) => x.watchedAt).sort((a, b) => (b.watchedAt ?? '').localeCompare(a.watchedAt ?? ''))
  const by = (x: TogItem) => (l.members.length || !togInfo.owner ? addedBy(l, x) : undefined)
  return (
    <>
      <ListHead l={l} />
      <section>
        <h2>To watch together <span className="muted small">{todo.length}</span></h2>
        {todo.length ? <ul className="rows wlist">{todo.map((x) => (
          <li key={x.id} className="wrow tog"><WatchRow i={asItem(x)} mine={mine} open={(i) => items[i.id] && open(i)} note={by(x)} />
            <span className="tacts"><button className="mini" onClick={() => watched(x)}>✓ Watched</button><button className="mini ghost" aria-label={`Remove ${x.title}`} onClick={() => togRemove(l.id, x.id)}>Remove</button></span></li>
        ))}</ul> : <p className="muted small">Empty. Open a film or series and tap Lists to add it here.</p>}
      </section>
      {seen.length > 0 && <section>
        <h2>Watched together <span className="muted small">{seen.length}</span></h2>
        <ul className="rows">{seen.map((x) => <li key={x.id} className="row"><span className="grow"><span className="t">{x.title}</span><span className="muted small">{x.watchedAt}</span></span><button className="mini ghost" onClick={() => togWatched(l.id, x.id, true)}>Undo</button></li>)}</ul>
      </section>}
    </>
  )
}
