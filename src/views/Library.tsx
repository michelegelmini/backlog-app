// Libreria di una sezione (giochi, oppure film e serie): lo storico con i filtri.
import { useMemo, useState } from 'react'
import { neverOpened, normTitle, untriaged } from '../engine/merge'
import { family, FAMILY_NAME, type Family } from '../engine/stats'
import type { Item } from '../engine/types'
import { Cover, fam, hours, Icon, playingWord, safe, Seg, SymBar, where, deckLabel } from '../ui'
import { inSection, type Section } from './UpNext'
import { SAGAS } from '../engine/sagas'

type Filter = 'all' | 'backlog' | 'maybe' | 'endless' | 'never' | 'playing' | 'done' | 'dropped' | 'wishlist' | 'tosort' | 'hidden'
type Sort = 'title' | 'hours' | 'recent' | 'rating' | 'deck'
const FILTERS: [Filter, string][] = [['all', 'All'], ['backlog', 'Backlog'], ['maybe', 'Not sure'], ['endless', 'Endless'], ['never', 'Never opened'], ['playing', 'In progress'], ['done', 'Finished'], ['dropped', 'Dropped'], ['wishlist', 'Wishlist'], ['tosort', 'To sort'], ['hidden', 'Hidden']]

// i titoli da smistare (Watch → Discover → To sort) sono salvati come nascosti finché Michele non decide:
// non vanno in Hidden, che resta solo per quelli scartati davvero
const WATCHF: Partial<Record<Filter, string>> = { backlog: 'To watch', playing: 'Watching', done: 'Watched', hidden: 'Hidden' }
const inFilter = (i: Item, f: Filter) => (f === 'all' ? i.status !== 'hidden' : f === 'never' ? neverOpened(i) : f === 'tosort' ? !!i.ext?.toSort : f === 'hidden' ? i.status === 'hidden' && !i.ext?.toSort : i.status === f)

// da vedere o da giocare: copertina un po' spenta; visti e finiti: piena con la spunta (Michele, 25/12)
const TODO = new Set(['backlog', 'wishlist', 'maybe', 'never', 'hidden', 'dropped'])

export function Library({ items, sec, open, triage, alerts = [], clearAlerts, follow = [], setFollow, openId }: { openId?: (id: string) => void; follow?: string[]; setFollow?: (f: string[]) => void; items: Record<string, Item>; sec: Section; open: (i: Item) => void; triage: () => void; alerts?: { id: string; title: string; service: string; link: string; text?: string }[]; clearAlerts?: () => void }) {
  const [f, setF] = useState<Filter>('all')
  const [plat, setPlat] = useState<Family | 'any'>('any')
  const [genre, setGenre] = useState('any')
  const [sort, setSort] = useState<Sort>('title')
  const [q, setQ] = useState('')
  const [saga, setSaga] = useState<string | null>(null)
  const [kind, setKind] = useState<'all' | 'film' | 'series'>('all')
  const all = useMemo(() => Object.values(items).filter((i) => inSection(sec, i) && (sec !== 'watch' || kind === 'all' || i.kind === kind)), [items, sec, kind])

  const toSort = all.filter(untriaged).length
  const nq = normTitle(q)
  const grid = all
    .filter((i) => !saga || i.sagas?.includes(saga))
    .filter((i) => inFilter(i, f))
    .filter((i) => plat === 'any' || (i.kind === 'game' && family(i.platform) === plat))
    .filter((i) => genre === 'any' || i.genres?.includes(genre))
    .filter((i) => !nq || normTitle(i.title).includes(nq))
    .sort((a, b) => saga ? (a.year ?? 0) - (b.year ?? 0) : (sort === 'deck' ? (b.deck?.cat ?? -1) - (a.deck?.cat ?? -1) || a.title.localeCompare(b.title) : sort === 'rating' ? (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title) : sort === 'hours' ? (b.minutes ?? 0) - (a.minutes ?? 0) : sort === 'recent' ? (b.finishedAt ?? b.lastPlayed ?? b.addedAt).localeCompare(a.finishedAt ?? a.lastPlayed ?? a.addedAt) : a.title.localeCompare(b.title)))
  const count = (x: Filter) => all.filter((i) => inFilter(i, x)).length
  const plats = [...new Set(all.filter((i) => i.kind === 'game').map((i) => family(i.platform)))]
  const genres = [...new Set(all.flatMap((i) => i.genres ?? []))].sort()

  // saghe presenti nella libreria, con quanti titoli sono già visti
  const sagas = sec === 'watch' ? SAGAS.map((s) => { const l = all.filter((i) => i.sagas?.includes(s.id) && i.status !== 'hidden' && !i.ext?.toSort); return { ...s, n: l.length, seen: l.filter((i) => i.status === 'done').length, covers: l.filter((i) => safe(i.cover)).sort((a, b) => (a.year ?? 0) - (b.year ?? 0)).slice(0, 4).map((i) => safe(i.cover)) } }).filter((s) => s.n) : []
  const cur = sagas.find((s) => s.id === saga)

  return (
    <>
      {sagas.length > 0 && (
        <section>
          <h2>Collections</h2>
          <div className="sagas">
            {sagas.map((s) => (
              <button key={s.id} className="saga" aria-pressed={saga === s.id} onClick={() => setSaga(saga === s.id ? null : s.id)}>
                {/* sfondo con le locandine della saga: più ne hai visti, più si accende (come la barra di easyPod) */}
                <span className="sbg" aria-hidden="true" style={{ opacity: 0.25 + 0.75 * (s.seen / s.n) }}>{s.covers.map((c) => <img key={c} src={c} alt="" loading="lazy" referrerPolicy="no-referrer" />)}</span>
                <span className="t">{s.name}</span>
                <span className="small sn">{s.seen}/{s.n} seen</span>
                <i style={{ width: `${(s.seen / s.n) * 100}%` }} />
              </button>
            ))}
          </div>
          {cur && <p className="muted small">{cur.name}, in release order. <button className="textbtn small" onClick={() => setSaga(null)}>Show everything</button>
            {cur.tmdb && setFollow && <> · <button className="textbtn small" aria-pressed={follow.includes(cur.id)} onClick={() => setFollow(follow.includes(cur.id) ? follow.filter((x) => x !== cur.id) : [...follow, cur.id])}>{follow.includes(cur.id) ? '🔔 Notifying new films' : 'Notify me about new films'}</button></>}</p>}
        </section>
      )}
      {alerts.length > 0 && (
        <div className="banner">
          <span><strong>New for you</strong>{alerts.slice(0, 3).map((a) => <button key={a.id + a.service + (a.text ?? '')} className="alink small" onClick={() => (openId ? openId(a.id) : items[a.id] && open(items[a.id]))}>{a.text ? a.text : <><b>{a.title}</b> is now on {a.service}</>} ›</button>)}</span>
          {clearAlerts && <button className="pill soft" onClick={clearAlerts}>OK</button>}
        </div>
      )}

      {toSort > 0 && (
        <button className="banner" onClick={triage}>
          <span><strong>{toSort} games to sort</strong><span className="muted small">Imported from Steam and PlayStation. Decide what you really want to play.</span></span>
          <span className="pill">Discover</span>
        </button>
      )}

      <section>
        {sec === 'watch' && <Seg label="Films or series" value={kind} onChange={setKind} options={[['all', 'All'], ['film', 'Films'], ['series', 'Series']]} />}
        <SymBar label="Status" value={f} onChange={setF} options={FILTERS.filter(([v]) => v === f || count(v) > 0).map(([v, l]) => ({ v, l: sec === 'watch' ? WATCHF[v] ?? l : l, n: count(v) }))} />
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
            <option value="title">A–Z</option>{sec === 'games' && <option value="hours">Most played</option>}{sec === 'games' && <option value="deck">Steam Deck</option>}<option value="recent">Recent</option><option value="rating">Rating</option>
          </select>
        </div>
        {grid.length ? (
          <div className="grid">
            {grid.slice(0, 600).map((i) => (
              <button key={i.id} className={`tile ${fam(i)}${i.status === 'done' ? ' seen' : TODO.has(i.status) ? ' todo' : ''}`} onClick={() => open(i)} aria-label={`${i.title}, ${where(i)}${i.status === 'done' ? (i.kind === 'game' ? ', finished' : ', seen') : ''}`}>
                <Cover i={i} />
                {i.status === 'done' && <span className="tseen" aria-hidden="true">✓</span>}
                {i.kind === 'game' && i.deck && i.deck.cat > 0 && <span className={`tdeck d${i.deck.cat}${i.status === 'done' ? ' shift' : ''}`} title={`Steam Deck ${deckLabel(i)}`}>{['', '⊘', 'i', '✓'][i.deck.cat]}</span>}
                {/* copertina grande, pochi dati sopra: voto in alto, ore o stato in basso */}
                {i.rating ? <span className="tbadge r">★ {i.rating}</span> : null}
                {i.kind === 'series' && i.ep?.total ? <span className={`tbadge h ${i.ep.seen < i.ep.total && i.status === 'done' ? 'new' : ''}`}>{i.ep.seen >= i.ep.total ? '✓ all' : i.status === 'done' ? `+${i.ep.total - i.ep.seen} new` : `${i.ep.seen}/${i.ep.total}`}</span> : i.minutes || i.status === 'playing' ? <span className="tbadge h">{i.minutes ? hours(i.minutes) : playingWord(i)}</span> : null}
                {!safe(i.cover) && <span className="t">{i.title}</span>}
              </button>
            ))}
          </div>
        ) : <p className="muted pad">Nothing here yet.</p>}
      </section>
    </>
  )
}
