// Libreria: in corso, coda "Up next", da smistare, poi la griglia filtrata.
import { useMemo, useState } from 'react'
import { neverOpened, normTitle, untriaged } from '../engine/merge'
import { family, FAMILY_NAME, type Family } from '../engine/stats'
import type { Item, Kind } from '../engine/types'
import { Cover, fam, hours, Icon, playingWord, Seg, where } from '../ui'

type KindF = 'all' | 'games' | 'watch'
type Filter = 'backlog' | 'maybe' | 'endless' | 'never' | 'playing' | 'done' | 'dropped' | 'wishlist' | 'hidden'
type Sort = 'title' | 'hours' | 'recent'
const FILTERS: [Filter, string][] = [['backlog', 'Backlog'], ['maybe', 'Not sure'], ['endless', 'Endless'], ['never', 'Never opened'], ['playing', 'In progress'], ['done', 'Finished'], ['dropped', 'Dropped'], ['wishlist', 'Wishlist'], ['hidden', 'Hidden']]

const kindOk = (k: KindF, kind: Kind) => k === 'all' || (k === 'games' ? kind === 'game' : kind !== 'game')

export function Library({ items, open, triage, alerts = [], clearAlerts }: { items: Record<string, Item>; open: (i: Item) => void; triage: () => void; alerts?: { id: string; title: string; service: string; link: string }[]; clearAlerts?: () => void }) {
  const [k, setK] = useState<KindF>('all')
  const [f, setF] = useState<Filter>('backlog')
  const [plat, setPlat] = useState<Family | 'any'>('any')
  const [genre, setGenre] = useState('any')
  const [sort, setSort] = useState<Sort>('title')
  const [q, setQ] = useState('')
  const all = useMemo(() => Object.values(items).filter((i) => kindOk(k, i.kind)), [items, k])

  const playing = all.filter((i) => i.status === 'playing').sort((a, b) => (b.lastPlayed ?? '').localeCompare(a.lastPlayed ?? ''))
  const queue = all.filter((i) => i.queue != null && ['backlog', 'wishlist'].includes(i.status)).sort((a, b) => a.queue! - b.queue!)
  const toSort = all.filter(untriaged).length
  const nq = normTitle(q)
  const grid = all
    .filter((i) => (f === 'never' ? neverOpened(i) : i.status === f))
    .filter((i) => plat === 'any' || (i.kind === 'game' && family(i.platform) === plat))
    .filter((i) => genre === 'any' || i.genres?.includes(genre))
    .filter((i) => !nq || normTitle(i.title).includes(nq))
    .sort((a, b) => (sort === 'hours' ? (b.minutes ?? 0) - (a.minutes ?? 0) : sort === 'recent' ? (b.finishedAt ?? b.lastPlayed ?? b.addedAt).localeCompare(a.finishedAt ?? a.lastPlayed ?? a.addedAt) : a.title.localeCompare(b.title)))
  const count = (x: Filter) => all.filter((i) => (x === 'never' ? neverOpened(i) : i.status === x)).length
  const plats = [...new Set(all.filter((i) => i.kind === 'game').map((i) => family(i.platform)))]
  const genres = [...new Set(all.flatMap((i) => i.genres ?? []))].sort()

  return (
    <>
      <Seg label="Show" value={k} onChange={setK} options={[['all', 'All'], ['games', 'Games'], ['watch', 'Films & series']]} />

      {alerts.length > 0 && (
        <div className="banner">
          <span><strong>New on your services</strong>{alerts.slice(0, 3).map((a) => <span key={a.id + a.service} className="small"><a href={a.link} target="_blank" rel="noopener noreferrer">{a.title}</a> is now on {a.service}</span>)}</span>
          {clearAlerts && <button className="pill soft" onClick={clearAlerts}>OK</button>}
        </div>
      )}

      {toSort > 0 && (
        <button className="banner" onClick={triage}>
          <span><strong>{toSort} games to sort</strong><span className="muted small">Imported from Steam and PlayStation. Decide what you really want to play.</span></span>
          <span className="pill">Start</span>
        </button>
      )}

      {playing.length > 0 && (
        <section>
          <h2>{k === 'watch' ? 'Watching' : k === 'games' ? 'Playing' : 'In progress'}</h2>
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

      {queue.length > 0 && (
        <section>
          <h2>Up next</h2>
          <ul className="rows">
            {queue.map((i, n) => (
              <li key={i.id}><button className={`row ${fam(i)}`} onClick={() => open(i)}>
                <span className="num">{n + 1}</span><Cover i={i} size="s" />
                <span className="grow"><span className="t">{i.title}</span><span className="muted small">{where(i)}{i.runtime ? ` · ${i.runtime} min` : ''}</span></span>
              </button></li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2>Library</h2>
        <div className="chips" role="group" aria-label="Status">
          {FILTERS.map(([v, l]) => { const c = count(v); return (v === f || c > 0) && <button key={v} className="chip" aria-pressed={v === f} onClick={() => setF(v)}>{l} <span className="c">{c}</span></button> })}
        </div>
        <div className="tools">
          <label className="search">{Icon.search}<input type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the library" /></label>
          {plats.length > 1 && (
            <select aria-label="Platform" value={plat} onChange={(e) => setPlat(e.target.value as Family | 'any')}>
              <option value="any">All platforms</option>
              {plats.map((p) => <option key={p} value={p}>{FAMILY_NAME[p]}</option>)}
            </select>
          )}
          {genres.length > 1 && (
            <select aria-label="Genre" value={genre} onChange={(e) => setGenre(e.target.value)}>
              <option value="any">All genres</option>
              {genres.map((g) => <option key={g}>{g}</option>)}
            </select>
          )}
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="title">A–Z</option><option value="hours">Most played</option><option value="recent">Recent</option>
          </select>
        </div>
        {grid.length ? (
          <div className="grid">
            {grid.slice(0, 600).map((i) => (
              <button key={i.id} className={`tile ${fam(i)}`} onClick={() => open(i)} aria-label={`${i.title}, ${where(i)}`}>
                <Cover i={i} />
                <span className="t">{i.title}</span>
                <span className="muted small"><span className="pbadge">{where(i)}</span>{i.minutes ? ' · ' + hours(i.minutes) : ''}{i.status === 'playing' && !i.minutes ? ' · ' + playingWord(i) : ''}</span>
              </button>
            ))}
          </div>
        ) : <p className="muted pad">Nothing here yet.</p>}
      </section>
    </>
  )
}
