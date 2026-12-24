// Wishlist: film e serie da vedere con dove si vedono (link diretti), poi i giochi desiderati.
// REGOLA di Michele: in evidenza solo lo streaming in abbonamento in Italia; noleggio e acquisto stanno a parte.
import { useState } from 'react'
import type { Item } from '../engine/types'
import { streamable } from '../engine/watch'
import { Cover, fam, safe, Seg, where, ytTrailer } from '../ui'

type K = 'watch' | 'games'
type Opt = NonNullable<Item['watch']>['opts'][number]

export function Wishlist({ items, mine, open, only }: { items: Record<string, Item>; mine: string[]; open: (i: Item) => void; only?: K }) {
  const [k0, setK] = useState<K>('watch')
  const k = only ?? k0
  const all = Object.values(items)
  const films = all.filter((i) => i.kind !== 'game' && (i.status === 'backlog' || i.status === 'wishlist'))
  const byQueue = (a: Item, b: Item) => (a.queue ?? 1e9) - (b.queue ?? 1e9) || a.title.localeCompare(b.title)
  const now = films.filter((i) => streamable(i.watch?.opts).length).sort(byQueue)
  const rent = films.filter((i) => i.watch && !streamable(i.watch.opts).length && i.watch.opts.length).sort(byQueue)
  const none = films.filter((i) => i.watch && !i.watch.opts.length).sort(byQueue)
  const unknown = films.filter((i) => !i.watch).sort(byQueue)
  const games = all.filter((i) => i.kind === 'game' && i.status === 'wishlist').sort((a, b) => a.title.localeCompare(b.title))

  const row = (i: Item, opts: Opt[], note?: string) => (
    <li key={i.id} className={`wrow ${fam(i)}`}>
      <button className="wmain" onClick={() => open(i)} aria-label={`${i.title}, details`}>
        <Cover i={i} size="s" />
        <span className="grow"><span className="t">{i.title}</span><span className="muted small">{[i.year, i.kind === 'series' ? 'Series' : null, note].filter(Boolean).join(' · ')}</span></span>
      </button>
      <a className="chip play" href={ytTrailer(i)} target="_blank" rel="noopener noreferrer" aria-label={`Trailer of ${i.title}`}>▶</a>
      {opts.length > 0 && (
        <span className="wopts">
          {opts.slice(0, 2).map((o) => (
            <a key={o.service + o.type} className={`chip ${mine.includes(o.service) ? 'mine' : ''}`} href={safe(o.link)} target="_blank" rel="noopener noreferrer">{o.name}{o.type === 'addon' ? ' +' : ''}</a>
          ))}
        </span>
      )}
    </li>
  )

  return (
    <>
      {!only && <Seg label="Show" value={k} onChange={setK} options={[['watch', `Films & series ${films.length}`], ['games', `Games ${games.length}`]]} />}
      {k === 'watch' ? (
        <>
          <section>
            <h2>Streaming now</h2>
            {now.length ? <ul className="rows">{now.map((i) => row(i, streamable(i.watch!.opts, mine)))}</ul> : <p className="muted small">Nothing from your wishlist is streaming in Italy right now.</p>}
            {mine.length > 0 && now.length > 0 && <p className="muted small">Highlighted: included in your subscriptions. “+” means an extra channel.</p>}
          </section>
          {rent.length > 0 && (
            <section>
              <h2>Rent or buy only</h2>
              <p className="muted small">You get a notification when one of these starts streaming with a subscription in Italy.</p>
              <ul className="rows">{rent.map((i) => row(i, [], i.watch!.opts.slice(0, 2).map((o) => o.name).join(', ')))}</ul>
            </section>
          )}
          {none.length > 0 && (
            <section>
              <h2>Not available in Italy</h2>
              <ul className="rows">{none.map((i) => row(i, []))}</ul>
            </section>
          )}
          {unknown.length > 0 && (
            <section>
              <h2>Not checked yet</h2>
              <p className="muted small">Linked automatically every night. You can also open a title and tap Find where to watch.</p>
              <ul className="rows">{unknown.map((i) => row(i, []))}</ul>
            </section>
          )}
        </>
      ) : games.length ? (
        <div className="grid">
          {games.map((i) => (
            <button key={i.id} className={`tile ${fam(i)}`} onClick={() => open(i)}>
              <Cover i={i} /><span className="t">{i.title}</span><span className="muted small"><span className="pbadge">{where(i)}</span></span>
            </button>
          ))}
        </div>
      ) : <p className="muted pad">No games in your wishlist. Add one with + and set it to Wishlist.</p>}
    </>
  )
}
