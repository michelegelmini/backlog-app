// Scheda di un titolo: stato, coda, voto, date, episodi, note.
import { useState } from 'react'
import { horrorRisk, multiOnly, today } from '../engine/merge'
import { anchors, computeRating, CRITERIA, guessType, LEVELS, TYPES, WEIGHTS } from '../engine/rating'
import { CINEMA_PER_HOUR, hoursTo, money, perHour } from '../engine/value'
import { togAdd, togHas, togRemove, useTogether, newList } from '../together'
import type { Criterion, GameType, Item, Score, Status, Tag } from '../engine/types'
import { isMine, streamable } from '../engine/watch'
import { isSeen, seasonSeen, setSeason, toggleEp } from '../engine/series'
import { call, isDemo } from '../store'
import { Cover, fam, hours, openTrailer, safe, Sheet, STATUS, SymBar, where, DeckInfo } from '../ui'
import { metaOf, Warn } from './WatchRow'
import { WhereToWatch } from './WhereToWatch'
import { TvAct } from './AppleTV'

const TAGS: [Tag, string][] = [['story', 'Story finished'], ['replay', 'Would replay'], ['recommend', 'Would recommend']]

const ORDER: Status[] = ['backlog', 'maybe', 'playing', 'endless', 'done', 'dropped', 'wishlist', 'hidden']
const WATCH_ORDER: Status[] = ['backlog', 'playing', 'done', 'dropped', 'hidden']
const WATCH_WORD: Partial<Record<Status, string>> = { backlog: 'Want to watch', wishlist: 'Want to watch', playing: 'Watching', done: 'Watched' }

export function ItemSheet({ item, all, save, remove, onClose, mine = [] }: { item: Item; all: Item[]; save: (i: Item) => void; remove: (i: Item) => void; onClose: () => void; mine?: string[] }) {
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
  const [more, setMore] = useState(false)
  const [vid, setVid] = useState(false)
  const [pick, setPick] = useState(false)

  return (
    <Sheet title={i.kind === 'game' ? 'Game' : i.kind === 'film' ? 'Film' : 'Series'} onClose={onClose}>
      {/* copertina in grande, sopra uno sfondo sfocato della stessa copertina; testi ridotti */}
      <div className="hero">
        {safe(i.cover) && <span className="hbg" aria-hidden="true" style={{ backgroundImage: `url("${safe(i.cover)}")` }} />}
        <Cover i={i} size="l" />
        <span className="meta">{isGame ? <><span className={`pbadge ${fam(i)}`}>{where(i)}</span>{i.year ? ` · ${i.year}` : ''}{i.minutes ? ` · ${hours(i.minutes)} played` : ' · never opened'}</> : metaOf(i)}</span>
        <h3>{i.title}</h3>
        {!isGame && <Warn i={i} />}
        {isGame && (() => { const h = horrorRisk(i); return h && <p className={`warn ${h.level}`} role="note">{h.level === 'strong' ? '⚠︎ Likely horror' : '⚠︎ Could be dark or scary'} <span>(mentions “{h.word}”)</span></p> })()}
        {isGame && multiOnly(i) && <p className="warn mild" role="note">⚠︎ Online multiplayer only <span>(no single-player campaign)</span></p>}
        {isGame && <DeckInfo i={i} />}
        {isGame && i.reviews && <span className="muted small"><b>{i.reviews.desc || `${i.reviews.pct}% positive`}</b> · {i.reviews.pct}% of {i.reviews.n >= 1000 ? Math.round(i.reviews.n / 1000) + 'k' : i.reviews.n} reviews</span>}
        {(i.status === 'done' || i.status === 'playing') && i.service && <span className="muted small">Watched on {i.service}{i.finishedAt ? ` · ${i.finishedAt}` : ''}</span>}
        {i.kind === 'series' && i.ep && <span className="muted small">{i.ep.seen}{i.ep.total ? `/${i.ep.total}` : ''} episodes seen</span>}
      </div>

      {/* pulsanti tutti uguali: cerchio + nome sotto */}
      <div className="acts">
        {!isGame && <PlayAct i={i} mine={mine} />}
        {!isGame && <TvAct i={i} mine={mine} />}
        {isGame && safe(i.trailer)
          ? <button className="act" onClick={() => setVid(!vid)}><span className="ic">{SV.film}</span>Trailer</button>
          : <button className="act" onClick={() => openTrailer({ ...i, tmdbId: i.ext?.tmdbId })}><span className="ic">{SV.film}</span>Trailer</button>}
        {isGame
          ? <button className={`act ${inQueue ? 'on' : ''}`} onClick={toggleQueue}><span className="ic">{inQueue ? SV.check : SV.plus}</span>Up next</button>
          : ['backlog', 'wishlist'].includes(i.status)
            ? <button className="act on" onClick={() => setStatus(i.finishedAt ? 'done' : 'hidden')}><span className="ic">{SV.check}</span>Wishlist</button>
            : <button className="act" onClick={() => setStatus('backlog')}><span className="ic">{SV.plus}</span>Wishlist</button>}
        {!isGame && <button className={`act ${lists.some((l) => togHas(l, i)) ? 'on' : ''}`} onClick={() => setPick(!pick)} aria-expanded={pick}><span className="ic">{SV.list}</span>Lists</button>}
      </div>
      {isGame && vid && <video className="hvid" src={safe(i.trailer)} controls autoPlay playsInline />}
      {pick && !isGame && <ListPick i={i} />}
      {i.about && <p className={`about ${more ? '' : 'clamp'}`} onClick={() => setMore(!more)}>{i.about}</p>}
      {isGame && (i.genres?.length || i.lastPlayed || i.byDevice?.deck || i.ext?.psPlus) ? <p className="muted small center">{[i.genres?.join(' · '), i.lastPlayed && `Last played ${i.lastPlayed}`, i.byDevice?.deck ? `Steam Deck ${hours(i.byDevice.deck)}` : '', i.ext?.psPlus && 'Claimed with PlayStation Plus'].filter(Boolean).join(' · ')}</p> : null}

      <div className="field">
        <span className="lab">Status</span>
        <SymBar label="Status" value={i.status} onChange={setStatus} options={(isGame ? ORDER : WATCH_ORDER).map((s) => ({ v: s, l: word(s) }))} />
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

      {i.kind === 'series' && <Episodes i={i} set={set} mine={mine} />}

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

// pulsante play della scheda: cerchio col colore del servizio, nome del servizio sotto
function PlayAct({ i, mine }: { i: Item; mine: string[] }) {
  const all = streamable(i.watch?.opts, mine)
  const ok = all.find((o) => isMine(o, mine))
  if (ok) return <a className="act" href={safe(ok.link)} target="_blank" rel="noopener noreferrer" aria-label={`Watch on ${ok.name}`}><span className={`ic play svc-${ok.service}`}><span className="glyph">▶</span></span>{ok.name}</a>
  const other = all[0]
  if (!i.watch) return <span className="act off" aria-disabled="true" title="Not checked yet: the streaming check runs a few titles a day"><span className="ic play off none"><span className="glyph">⏳</span></span>Checking soon</span>
  return <span className="act off" aria-disabled="true"><span className={`ic play off ${other ? 'svc-' + other.service : 'none'}`}><span className="glyph">▶</span></span>{other ? other.name : 'Not streaming'}</span>
}

// liste condivise: aggiungi o togli il titolo, oppure creane una nuova
function ListPick({ i }: { i: Item }) {
  const lists = useTogether()
  const [name, setName] = useState('')
  return (
    <div className="lpick">
      {lists.map((l) => togHas(l, i)
        ? <button key={l.id} className="chip" aria-pressed="true" onClick={() => togRemove(l.id, l.items.find((x) => x.id === i.id || (!!i.ext?.motnId && x.motnId === i.ext.motnId))!.id)}>✓ {l.name}</button>
        : <button key={l.id} className="chip" onClick={() => togAdd(l.id, i)}>+ {l.name}</button>)}
      <form onSubmit={async (e) => { e.preventDefault(); const n = name.trim(); if (!n) return; const id = await newList(n); setName(''); if (id) togAdd(id, i) }}>
        <input placeholder="New list…" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name of a new list" />
        <button className="mini" disabled={!name.trim()}>Create</button>
      </form>
    </div>
  )
}

const svg = (d: string) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
const SV = {
  film: svg('M4 5h16v14H4zM8 5v14M16 5v14M4 9h4M4 15h4M16 9h4M16 15h4'),
  plus: svg('M12 5v14M5 12h14'),
  check: svg('M5 12.5l4.5 4.5L19 7.5'),
  list: svg('M5 7h14M5 12h14M5 17h9'),
}

type Ep = { s: number; e: number; name: string; date: string; img?: string }
type EpLink = { service: string; name: string; type: string; link: string }
const epCache = new Map<string, { list: Ep[]; links: Record<string, EpLink[]>; wait?: boolean }>()

// episodi della serie: stagioni con la barra, toccando una stagione si apre l'elenco (visto sì/no, link diretto se c'è)
function Episodes({ i, set, mine }: { i: Item; set: (p: Partial<Item>) => void; mine: string[] }) {
  const [open, setOpen] = useState<number | null>(null)
  const [data, setData] = useState(epCache.get(i.id) ?? null)
  const [err, setErr] = useState('')
  const load = () => {
    if (data || isDemo()) return
    call<{ list: Ep[]; links: Record<string, EpLink[]>; wait?: boolean }>('/api/series/episodes?id=' + encodeURIComponent(i.id))
      .then((r) => { epCache.set(i.id, r); setData(r) }).catch((e) => setErr((e as Error).message))
  }
  const seasons = i.seasons ?? []
  return (
    <div className="field">
      <span className="lab">Episodes <span className="muted small">{i.ep?.seen ?? 0}{i.ep?.total ? ` of ${i.ep.total}` : ''} seen</span></span>
      {seasons.length ? (
        <div className="seasons" role="list">
          {seasons.map((n, k) => {
            if (!n) return null // stagioni vuote per la numerazione di TVmaze (es. speciali)
            const sn = k + 1, seen = seasonSeen(i, sn), on = open === sn
            const eps = data?.list.filter((x) => x.s === sn) ?? []
            return (
              <div key={k} role="listitem">
                <button className="season" aria-expanded={on} onClick={() => { setOpen(on ? null : sn); load() }}>
                  <span className="sk">S{sn}</span><span className="bar"><span style={{ width: `${(seen / n) * 100}%` }} /></span><span className="sc">{seen}/{n} {on ? '▴' : '▾'}</span>
                </button>
                {on && (
                  <div className="eps">
                    <div className="eptools">
                      <button className="mini" onClick={() => set(setSeason(i, sn, seen < n))}>{seen < n ? 'Mark season watched' : 'Mark season unwatched'}</button>
                    </div>
                    {(eps.length ? eps : Array.from({ length: n }, (_, e): Ep => ({ s: sn, e: e + 1, name: '', date: '' }))).filter((x) => x.e <= n).map((x) => {
                      const done = isSeen(i, sn, x.e)
                      const links = data?.links[`${sn}-${x.e}`] ?? []
                      const best = links.find((o) => o.type === 'free' || (o.type === 'subscription' && mine.includes(o.service))) ?? links[0]
                      return (
                        <div key={x.e} className={`ep ${done ? 'on' : ''}`}>
                          <button className="epck" aria-pressed={done} aria-label={`Episode ${x.e} ${done ? 'watched' : 'not watched'}`} onClick={() => set(toggleEp(i, sn, x.e))}>{done ? '✓' : ''}</button>
                          {safe(x.img) ? <img className="epimg" src={safe(x.img)} alt="" loading="lazy" onError={(ev) => { ev.currentTarget.style.visibility = 'hidden' }} /> : <span className="epimg none" />}
                          <span className="ept"><b>E{x.e}</b> {x.name}<span className="muted small">{x.date ? ` · ${x.date}` : ''}</span></span>
                          {!best && data?.wait && <span className="hglass" title="Direct link paused: the daily limit of the streaming service is used up. It unlocks by itself in the next days.">⏳</span>}
                          {best && <a className={`play svc-${best.service}${(best.type === 'subscription' && mine.includes(best.service)) || best.type === 'free' ? '' : ' off'}`} href={best.link} target="_blank" rel="noopener noreferrer" aria-label={`Watch episode ${x.e} on ${best.name}`}><span className="glyph">▶</span></a>}
                        </div>
                      )
                    })}
                    {data?.wait && <p className="muted small">⏳ Direct links to the episodes are paused by the streaming service's daily limit. They unlock by themselves in the next days.</p>}
                    {!data && !err && !isDemo() && <p className="muted small">Loading the episodes…</p>}
                    {err && <p className="err">{err}</p>}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ) : <p className="muted small">Episodes arrive tonight.</p>}
      {i.next && <span className="muted small">Next episode: S{i.next.s}{i.next.e ? `E${i.next.e}` : ''} on {i.next.date}</span>}
    </div>
  )
}
