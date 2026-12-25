// Scheda di un titolo: stato, coda, voto, date, episodi, note.
import { useState } from 'react'
import { horrorRisk, multiOnly, today } from '../engine/merge'
import { anchors, computeRating, CRITERIA, guessType, LEVELS, TYPES, WEIGHTS } from '../engine/rating'
import { CINEMA_PER_HOUR, hoursTo, money, perHour } from '../engine/value'
import { togAdd, togHas, togRemove, useTogether } from '../together'
import type { Criterion, GameType, Item, Score, Status, Tag } from '../engine/types'
import { streamable } from '../engine/watch'
import { Cover, fam, hours, safe, Sheet, STATUS, Trailer, where, ytTrailer } from '../ui'
import { metaOf, Warn } from './WatchRow'
import { WhereToWatch } from './WhereToWatch'

const TAGS: [Tag, string][] = [['story', 'Story finished'], ['replay', 'Would replay'], ['recommend', 'Would recommend']]

const ORDER: Status[] = ['backlog', 'maybe', 'playing', 'endless', 'done', 'dropped', 'wishlist', 'hidden']
const WATCH_ORDER: Status[] = ['backlog', 'playing', 'done', 'dropped', 'hidden']
const WATCH_WORD: Partial<Record<Status, string>> = { backlog: 'Want to watch', wishlist: 'Want to watch', playing: 'Watching', done: 'Watched' }

export function ItemSheet({ item, all, save, remove, onClose }: { item: Item; all: Item[]; save: (i: Item) => void; remove: (i: Item) => void; onClose: () => void }) {
  const [i, setI] = useState(item)
  const set = (p: Partial<Item>) => { const n = { ...i, ...p }; setI(n); save(n) }
  const setStatus = (status: Status) => {
    const d = today()
    const p: Partial<Item> = { status, statusByUser: true }
    if (status === 'playing' && !i.startedAt) p.startedAt = d
    if ((status === 'done' || status === 'dropped') && !i.finishedAt) p.finishedAt = d
    if (status !== 'backlog' && status !== 'wishlist') p.queue = undefined
    set(p)
  }
  const inQueue = i.queue != null
  const toggleQueue = () => {
    if (inQueue) return set({ queue: undefined })
    const max = Math.max(0, ...all.map((x) => x.queue ?? 0))
    set({ queue: max + 1, ...(i.status === 'backlog' || i.status === 'wishlist' ? {} : { status: 'backlog' }), statusByUser: true })
  }
  const sc: Score = i.score ?? { type: guessType(i.genres), v: {} }
  const setScore = (p: Partial<Score>) => { const score = { ...sc, ...p }; set({ score, rating: computeRating(score) }) }
  const setCrit = (k: Criterion, v: number | undefined) => setScore({ v: { ...sc.v, [k]: v } })
  const toggleTag = (t: Tag) => set({ tags: i.tags?.includes(t) ? i.tags.filter((x) => x !== t) : [...(i.tags ?? []), t] })
  const ph = perHour(i), toEuro = hoursTo(i)
  const lists = useTogether()
  const word = (s: Status) => (i.kind !== 'game' ? WATCH_WORD[s] ?? STATUS[s] : s === 'playing' ? 'Playing' : STATUS[s])
  const isGame = i.kind === 'game'
  const watchNow = isGame ? undefined : streamable(i.watch?.opts)[0]
  const [more, setMore] = useState(false)

  return (
    <Sheet title={i.kind === 'game' ? 'Game' : i.kind === 'film' ? 'Film' : 'Series'} onClose={onClose}>
      {!isGame && (
        <>
          <div className="fhead">
            <Cover i={i} size="l" />
            <div className="info">
              <span className="meta">{metaOf(i)}</span>
              <h3>{i.title}</h3>
              <Warn i={i} />
              {i.genres && i.genres.length > 1 && <span className="muted small">{i.genres.slice(0, 3).join(' · ')}</span>}
              {(i.status === 'done' || i.status === 'playing') && i.service && <span className="muted small">Watched on {i.service}{i.finishedAt ? ` · ${i.finishedAt}` : ''}</span>}
              {i.kind === 'series' && i.ep && <span className="muted small">{i.ep.seen}{i.ep.total ? `/${i.ep.total}` : ''} episodes seen</span>}
            </div>
          </div>
          <div className="facts">
            {watchNow ? <a className="pill" href={safe(watchNow.link)} target="_blank" rel="noopener noreferrer">▶ Watch on {watchNow.name}</a> : <span className="pill off" aria-disabled="true">▶ Not streaming in Italy</span>}
            <a className="mini" href={ytTrailer(i)} target="_blank" rel="noopener noreferrer">Trailer</a>
            {['backlog', 'wishlist'].includes(i.status)
              ? <button className="mini mine" onClick={() => setStatus(i.finishedAt ? 'done' : 'hidden')}>✓ In wishlist</button>
              : <button className="mini" onClick={() => setStatus('backlog')}>+ Wishlist</button>}
            {lists.map((l) => togHas(l, i)
              ? <button key={l.id} className="mini mine" onClick={() => togRemove(l.id, l.items.find((x) => x.id === i.id || (!!i.ext?.motnId && x.motnId === i.ext.motnId))!.id)}>✓ {lists.length === 1 ? 'Together' : l.name}</button>
              : <button key={l.id} className="mini" onClick={() => togAdd(l.id, i)}>+ {lists.length === 1 ? 'Together' : l.name}</button>)}
          </div>
          {i.about && <p className={`about ${more ? '' : 'clamp'}`} onClick={() => setMore(!more)}>{i.about}</p>}
        </>
      )}
      {isGame && <div className="detail">
        <Cover i={i} size="l" />
        <div>
          <h3>{i.title}</h3>
          <p className="muted"><span className={`pbadge ${fam(i)}`}>{where(i)}</span>{i.year ? ` · ${i.year}` : ''}{i.minutes ? ` · ${hours(i.minutes)} played` : i.kind === 'game' ? ' · never opened' : ''}</p>
          {i.byDevice?.deck ? <p className="muted small">Steam Deck {hours(i.byDevice.deck)} · PC {hours(Math.max(0, (i.minutes ?? 0) - i.byDevice.deck)) || '0 min'}</p> : null}
          {i.genres?.length ? <p className="muted small">{i.genres.join(' · ')}</p> : null}
          {i.lastPlayed && <p className="muted small">Last played {i.lastPlayed}</p>}
          {i.ext?.psPlus && <p className="muted small">Claimed with PlayStation Plus</p>}
        </div>
      </div>}
      {i.kind === 'game' && (() => { const h = horrorRisk(i); return h && <p className={`warn ${h.level}`} role="note">{h.level === 'strong' ? '⚠︎ Likely horror' : '⚠︎ Could be dark or scary'} <span>(mentions “{h.word}”)</span></p> })()}
      {i.kind === 'game' && multiOnly(i) && <p className="warn mild" role="note">⚠︎ Online multiplayer only <span>(no single-player campaign)</span></p>}
      {i.kind === 'game' && i.reviews && <p className="score-line"><b>{i.reviews.desc || `${i.reviews.pct}% positive`}</b> <span className="muted small">{i.reviews.src} · {i.reviews.pct}% of {i.reviews.n >= 1000 ? Math.round(i.reviews.n / 1000) + 'k' : i.reviews.n} reviews</span></p>}
      {isGame && i.about && <p className="about">{i.about}</p>}
      {isGame && <Trailer i={i} />}

      <div className="field">
        <span className="lab">Status</span>
        <div className="chips">
          {(isGame ? ORDER : WATCH_ORDER).map((s) => <button key={s} className="chip" aria-pressed={i.status === s} onClick={() => setStatus(s)}>{word(s)}</button>)}
        </div>
      </div>
      {i.status === 'endless' && (
        <label className="field toggle"><input type="checkbox" checked={!!i.fun} onChange={(e) => set({ fun: e.target.checked })} /> Just for fun <span className="muted small">(messing around, no goal)</span></label>
      )}

      {!isGame && ['done', 'playing'].includes(i.status) && (
        <div className="field">
          <span className="lab">Watched on</span>
          <div className="chips">
            {['Cinema', 'Netflix', 'Prime Video', 'Disney+', 'Apple TV+', 'NOW', 'Blu-ray', 'Other'].map((v) => <button key={v} className="chip" aria-pressed={i.service === v} onClick={() => set({ service: i.service === v ? undefined : v })}>{v}</button>)}
          </div>
        </div>
      )}

      {isGame && <button className={`pill wide ${inQueue ? 'soft' : ''}`} onClick={toggleQueue}>{inQueue ? 'Remove from Up next' : 'Add to Up next'}</button>}

      {i.kind === 'game' && (i.status === 'done' || i.status === 'playing' || i.score || i.rating != null) && (
        <div className="field">
          <span className="lab">Rating</span>
          <div className="top" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="score">{i.rating != null ? i.rating.toFixed(1) : '–'}</span>
            <select aria-label="Type of game" value={sc.type} onChange={(e) => setScore({ type: e.target.value as GameType })}>
              {TYPES.map((t) => <option key={t.k} value={t.k}>{t.name}</option>)}
            </select>
          </div>
          {CRITERIA.map(({ k, name, hint }) => {
            const v = sc.v[k], w = WEIGHTS[sc.type][k]
            if (!w) return null
            const like = v != null ? anchors(all, k, v, i.id) : []
            return (
              <div key={k} className="crit">
                <div className="top"><span><b>{name}</b> <span className="muted small">{w}%</span></span><span className="lv">{v != null ? `${v} · ${LEVELS[Math.round(v)]}` : <span className="muted small">not rated</span>}</span></div>
                <input type="range" className={v == null ? 'unset' : ''} min={1} max={5} step={0.5} value={v ?? 3} aria-label={name} onChange={(e) => setCrit(k, Number(e.target.value))} onClick={(e) => v == null && setCrit(k, Number((e.target as HTMLInputElement).value))} />
                <span className="muted small">{like.length ? `Same as ${like.join(', ')}` : hint}{v != null && <> · <button className="textbtn small" onClick={() => setCrit(k, undefined)}>Clear</button></>}</span>
              </div>
            )
          })}
          <div className="crit">
            <div className="top"><b>Gut feeling</b><span className="lv">{(sc.gut ?? 0) > 0 ? '+' : ''}{(sc.gut ?? 0).toFixed(1)}</span></div>
            <input type="range" min={-0.5} max={0.5} step={0.1} value={sc.gut ?? 0} aria-label="Gut feeling" onChange={(e) => setScore({ gut: Math.round(Number(e.target.value) * 10) / 10 || undefined })} />
            {!!sc.gut && <input placeholder="Why? (required)" value={sc.gutNote ?? ''} onChange={(e) => setI({ ...i, score: { ...sc, gutNote: e.target.value } })} onBlur={() => save(i)} />}
          </div>
          <div className="chips">{TAGS.map(([t, l]) => <button key={t} className="chip" aria-pressed={!!i.tags?.includes(t)} onClick={() => toggleTag(t)}>{l}</button>)}</div>
        </div>
      )}

      {i.kind !== 'game' && (i.status === 'done' || i.status === 'dropped' || i.rating != null) && (
        <div className="field">
          <span className="lab">Rating</span>
          <div className="stars" role="group" aria-label="Rating out of 10">
            {Array.from({ length: 10 }, (_, n) => n + 1).map((n) => (
              <button key={n} aria-pressed={(i.rating ?? 0) >= n} aria-label={`${n} out of 10`} onClick={() => set({ rating: i.rating === n ? undefined : n })}>{n}</button>
            ))}
          </div>
        </div>
      )}

      {!isGame && (i.ext?.motnId ? (
        <details className="more"><summary>All streaming options</summary><WhereToWatch item={i} onLinked={(n) => { setI(n); save(n) }} /></details>
      ) : <WhereToWatch item={i} onLinked={(n) => { setI(n); save(n) }} />)}

      {i.kind === 'series' && (
        <div className="field">
          <span className="lab">Episodes</span>
          <div className="stepper">
            <button aria-label="One episode less" onClick={() => set({ ep: { ...i.ep, seen: Math.max(0, (i.ep?.seen ?? 0) - 1) } })}>−</button>
            <span>{i.ep?.seen ?? 0}{i.ep?.total ? ` / ${i.ep.total}` : ''}</span>
            <button aria-label="One episode more" onClick={() => {
              const seen = (i.ep?.seen ?? 0) + 1
              set({ ep: { ...i.ep, seen }, ...(i.status === 'backlog' ? { status: 'playing', statusByUser: true, startedAt: i.startedAt ?? today() } : {}) })
            }}>+</button>
          </div>
        </div>
      )}

      {i.kind === 'game' && !i.ext?.steamAppId && !i.ext?.psnTitleId && (
        <label className="field"><span className="lab">Hours played</span>
          <input type="number" inputMode="decimal" min="0" value={i.minutes ? Math.round(i.minutes / 6) / 10 : ''} onChange={(e) => set({ minutes: Math.round(Number(e.target.value || 0) * 60) })} />
        </label>
      )}

      {i.kind === 'game' && (
        <div className="two">
          <label className="field"><span className="lab">Price paid (€)</span>
            <input type="number" inputMode="decimal" min="0" step="0.01" value={i.price ?? ''} placeholder={i.store?.free ? 'Free' : i.store?.list != null ? (i.store.list / 100).toFixed(2) : ''} onChange={(e) => set({ price: e.target.value === '' ? undefined : Number(e.target.value) })} />
            {i.price == null && i.store?.list != null && <span className="muted small">Using the Steam price{i.store.now != null && i.store.now < i.store.list ? `, now ${money(i.store.now)} on sale` : ''}</span>}
          </label>
          <div className="field"><span className="lab">Cost per hour</span><span className="muted">{ph != null ? `${money(ph)} an hour${ph <= CINEMA_PER_HOUR ? ' · cheaper than the cinema' : ''}${toEuro ? ` · ${toEuro} h more to reach €1` : ''}` : i.store?.free ? 'Free to play' : (i.price != null || i.store?.list != null) ? 'Play at least half an hour' : 'Add the price'}</span></div>
        </div>
      )}
      {i.kind === 'game' && (
        <label className="field"><span className="lab">Genres</span>
          <input placeholder="Action, RPG…" defaultValue={(i.genres ?? []).join(', ')} onBlur={(e) => set({ genres: e.target.value.split(',').map((g) => g.trim()).filter(Boolean) })} />
        </label>
      )}

      <Wrap on={!isGame} label="Dates and notes">
      <div className="two">
        <label className="field"><span className="lab">Started</span><input type="date" value={i.startedAt ?? ''} onChange={(e) => set({ startedAt: e.target.value || undefined })} /></label>
        <label className="field"><span className="lab">Finished</span><input type="date" value={i.finishedAt ?? ''} onChange={(e) => set({ finishedAt: e.target.value || undefined })} /></label>
      </div>

      <label className="field"><span className="lab">Notes</span>
        <textarea rows={3} value={i.notes ?? ''} onChange={(e) => setI({ ...i, notes: e.target.value })} onBlur={() => save(i)} />
      </label>
      </Wrap>

      {i.id.startsWith('man-') || i.id.startsWith('film-') || i.id.startsWith('series-') ? (
        <button className="textbtn danger" onClick={() => { remove(i); onClose() }}>Remove from library</button>
      ) : <p className="muted small">Imported titles stay in the library: set them to “Not interested” to hide them.</p>}
    </Sheet>
  )
}

// film e serie: le parti meno usate stanno chiuse
function Wrap({ on, label, children }: { on: boolean; label: string; children: React.ReactNode }) {
  return on ? <details className="more"><summary>{label}</summary>{children}</details> : <>{children}</>
}
