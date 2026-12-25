// Statistiche dell'anno: ore per mese e piattaforma (dalle istantanee), finiti, backlog.
import { useMemo, useState } from 'react'
import { platformName, playWithEstimate, summary } from '../engine/stats'
import type { Item, Platform, Snapshot } from '../engine/types'
import { Cover, hours } from '../ui'
import { CINEMA_PER_HOUR, costOf, hoursTo, libraryValue, money, perHour } from '../engine/value'

const M = 'JFMAMJJASOND'.split('')
const PCOL: Record<string, string> = { steam: 'var(--steam)', ps5: 'var(--ps)', ps4: 'var(--ps4)', switch: 'var(--switch)' }

export function Stats({ items, snaps, sec = 'games' }: { items: Record<string, Item>; snaps: Snapshot[]; sec?: 'games' | 'watch' }) {
  const years = useMemo(() => {
    const ys = new Set<number>([new Date().getFullYear()])
    for (const s of snaps) ys.add(Number(s.date.slice(0, 4)))
    for (const i of Object.values(items)) if (i.finishedAt) ys.add(Number(i.finishedAt.slice(0, 4)))
    return [...ys].sort((a, b) => b - a)
  }, [items, snaps])
  const [year, setYear] = useState(years[0])
  const play = useMemo(() => playWithEstimate(snaps, items, year), [snaps, items, year])
  const s = summary(items, play, year)
  const max = Math.max(1, ...play.byMonth)
  const plats = (Object.entries(play.byPlatform) as [Platform, number][]).sort((a, b) => b[1] - a[1])
  const ptot = plats.reduce((a, b) => a + b[1], 0)
  const top = Object.entries(play.byGame).sort((a, b) => b[1] - a[1]).slice(0, 5).filter(([id]) => items[id])
  const late = play.firstDay && play.firstDay > `${year}-01-07` ? play.firstDay : ''
  // giochi aperti nell'anno (ultima partita da Steam e PlayStation): si conoscono solo le ore totali, non quelle dell'anno
  const touched = Object.values(items).filter((i) => i.kind === 'game' && i.lastPlayed?.startsWith(String(year)) && (i.minutes ?? 0) > 0).sort((a, b) => (b.minutes ?? 0) - (a.minutes ?? 0))
  const val = useMemo(() => libraryValue(items), [items])
  const finished = Object.values(items).filter((i) => i.status === 'done' && i.finishedAt?.startsWith(String(year))).sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!))

  return (
    <>
      <div className="opts">
        <select aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y}>{y}</option>)}</select>
      </div>
      {sec === 'watch' ? (() => {
        const done = Object.values(items).filter((i) => i.status === 'done' && i.finishedAt?.startsWith(String(year)))
        const cinema = done.filter((i) => /cinema/i.test(i.service ?? '')).length
        const svc: Record<string, number> = {}
        for (const i of done) if (i.service) svc[i.service] = (svc[i.service] ?? 0) + 1
        const per = Array(12).fill(0) as number[]
        for (const i of done) per[Number(i.finishedAt!.slice(5, 7)) - 1]++
        const pmax = Math.max(1, ...per)
        const mins = done.reduce((a, i) => a + (i.kind === 'film' ? i.runtime ?? 0 : 0), 0)
        return (
          <>
            <div className="kpis">
              <div className="card"><b>{s.finished.films}</b><span>films watched</span></div>
              <div className="card"><b>{s.finished.series}</b><span>series finished</span></div>
              <div className="card"><b>{cinema}</b><span>at the cinema</span></div>
              <div className="card"><b>{mins ? Math.round(mins / 60) : '–'}</b><span>hours of films</span></div>
              <div className="card"><b>{Object.values(items).filter((i) => i.status === 'backlog' || i.status === 'wishlist').length}</b><span>in your wishlist</span></div>
            </div>
            {(() => { const top = Object.values(items).filter((i) => i.kind !== 'game' && i.rating && !i.deleted).sort((a, b) => b.rating! - a.rating! || (b.finishedAt ?? '').localeCompare(a.finishedAt ?? '')).slice(0, 10); return top.length > 0 && (
              <section className="card">
                <h2>Top rated</h2>
                <p className="muted small">All years. Sort the library by Rating to see every vote.</p>
                <ul className="rows">{top.map((i, n) => <li key={i.id} className="row"><span className="num">{n + 1}</span><Cover i={i} size="s" /><span className="grow"><span className="t">{i.title}</span><span className="muted small">{[i.year, i.kind === 'series' ? 'Series' : 'Film'].filter(Boolean).join(' · ')}</span></span><span className="stars">★ {i.rating}</span></li>)}</ul>
              </section>) })()}
            <section className="card">
              <h2>Watched per month</h2>
              <div className="bars" role="img" aria-label={'Watched per month: ' + per.map((m, n) => `${M[n]} ${m}`).join(', ')}>
                {per.map((m, n) => <div key={n} className="bar"><span className="v">{m || ''}</span><i style={{ height: `${(m / pmax) * 100}%` }} /><span className="l">{M[n]}</span></div>)}
              </div>
            </section>
            {Object.keys(svc).length > 0 && (
              <section className="card">
                <h2>Where you watched</h2>
                <ul className="rows">{Object.entries(svc).sort((a, b) => b[1] - a[1]).map(([k, v]) => <li key={k} className="row"><span className="grow">{k}</span><span className="muted">{v}</span></li>)}</ul>
              </section>
            )}
          </>
        )
      })() : (<>
      <div className="kpis">
        <div className="card"><b>{play.estimated ? '~' : ''}{s.hours}</b><span>{play.estimated ? 'hours played (partly estimated)' : late ? `hours since ${late.slice(8)}/${late.slice(5, 7)}` : 'hours played'}</span></div>
        <div className="card"><b>{s.finished.games}</b><span>games finished</span></div>
        <div className="card"><b>{s.finished.films + s.finished.series}</b><span>films & series</span></div>
        <div className="card"><b>{s.backlogNow}</b><span>in backlog</span></div>
        <div className="card"><b>{s.neverOpened}</b><span>never opened</span></div>
        <div className="card"><b>{s.cleared}</b><span>cleared this year</span></div>
      </div>

      <section className="card">
        <h2>Hours per month</h2>
        {play.estimated > 0 && <p className="muted small">About {Math.round(play.estimated / 60)} h are estimated: each game from your dashboard gets its total hours spread from the previous game's finish date to its own. Real counts start with the nightly imports.</p>}
        {play.firstDay ? <p className="muted small">Counted from {play.firstDay}, the first nightly import. Steam and PlayStation only give total hours, so earlier months can't be rebuilt.</p> : <p className="muted small">Hours start counting from the first nightly import of Steam and PlayStation. Earlier months can't be rebuilt: Steam and PlayStation only give total hours.</p>}
        <div className="bars" role="img" aria-label={'Hours per month: ' + play.byMonth.map((m, n) => `${M[n]} ${Math.round(m / 60)}`).join(', ')}>
          {play.byMonth.map((m, n) => (
            <div key={n} className="bar"><span className="v">{m ? Math.round(m / 60) : ''}</span><i style={{ height: `${(m / max) * 100}%` }} /><span className="l">{M[n]}</span></div>
          ))}
        </div>
      </section>

      {ptot > 0 && (
        <section className="card">
          <h2>By platform</h2>
          <div className="stack" aria-hidden="true">{plats.map(([p, m]) => <i key={p} style={{ width: `${(m / ptot) * 100}%`, background: PCOL[p] ?? 'var(--ink3)' }} />)}</div>
          <ul className="legend">{plats.map(([p, m]) => <li key={p}><i style={{ background: PCOL[p] ?? 'var(--ink3)' }} />{platformName(p)}<span className="muted">{hours(m)} · {Math.round((m / ptot) * 100)}%</span></li>)}</ul>
        </section>
      )}

      {play.deck > 0 && (play.byPlatform.steam ?? 0) > 0 && (
        <section className="card">
          <h2>Steam: Deck or PC</h2>
          <div className="stack" aria-hidden="true"><i style={{ width: `${(play.deck / play.byPlatform.steam!) * 100}%`, background: 'var(--pc)' }} /><i style={{ width: `${100 - (play.deck / play.byPlatform.steam!) * 100}%`, background: 'color-mix(in srgb,var(--pc) 45%,transparent)' }} /></div>
          <ul className="legend">
            <li><i style={{ background: 'var(--pc)' }} />Steam Deck<span className="muted">{hours(play.deck)} · {Math.round((play.deck / play.byPlatform.steam!) * 100)}%</span></li>
            <li><i style={{ background: 'color-mix(in srgb,var(--pc) 45%,transparent)' }} />PC<span className="muted">{hours(play.byPlatform.steam! - play.deck)}</span></li>
          </ul>
        </section>
      )}

      {Object.keys(play.byGenre).length > 0 && (
        <section className="card">
          <h2>By genre</h2>
          <ul className="rows">{Object.entries(play.byGenre).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([g, m]) => <li key={g} className="row"><span className="grow">{g}</span><span className="muted">{hours(m)}</span></li>)}</ul>
        </section>
      )}

      {top.length > 0 && (
        <section className="card">
          <h2>Most played</h2>
          <ul className="rows">{top.map(([id, m], n) => <li key={id} className="row"><span className="num">{n + 1}</span><Cover i={items[id]} size="s" /><span className="grow"><span className="t">{items[id].title}</span><span className="muted small">{platformName(items[id].platform)}</span></span><span className="muted">{hours(m)}</span></li>)}</ul>
        </section>
      )}

      {val.priced > 0 && (
        <section className="card value">
          <h2>Value for money</h2>
          <p className="muted small">Whole library, all years. Price = what you paid if you wrote it in the game's sheet, otherwise today's full price on the Italian Steam Store{val.unknown ? `. ${val.unknown} games have no price yet (PlayStation, Switch or not on sale): add it in their sheet` : ''}.</p>
          <div className="kpis">
            <div className="card"><b>{money(val.spent, true)}</b><span>library worth ({val.priced} games)</span></div>
            <div className="card"><b>{val.perHour != null ? money(val.perHour) : '–'}</b><span>per hour played ({val.hours} h)</span></div>
            <div className="card"><b>{money(val.unplayed.value, true)}</b><span>never played ({val.unplayed.n} games)</span></div>
            <div className="card"><b>{val.free.hours} h</b><span>in {val.free.n} free games</span></div>
          </div>
          {val.perHour != null && <p className="small">{val.perHour < CINEMA_PER_HOUR ? `${Math.round((CINEMA_PER_HOUR / Math.max(1, val.perHour)) * 10) / 10}× cheaper than the cinema` : 'More expensive than the cinema'} (a €9.50 ticket for a 2-hour film is {money(CINEMA_PER_HOUR)} an hour).{val.nowValue < val.listValue ? ` With today's Steam sales the library would cost ${money(val.nowValue, true)}.` : ''}</p>}
          {(() => { const tot = val.tiers.reduce((a, t) => a + t.n, 0) + val.unplayed.n; const col = ['var(--pc)', 'var(--ps)', '#ff9500', 'var(--ink3)']; const parts = [...val.tiers, { label: 'Never played', n: val.unplayed.n, value: val.unplayed.value }]; return tot > 0 && (<>
            <div className="stack" aria-hidden="true">{parts.map((t, k) => <i key={t.label} style={{ width: `${(t.n / tot) * 100}%`, background: col[k] }} />)}</div>
            <ul className="legend">{parts.map((t, k) => <li key={t.label}><i style={{ background: col[k] }} />{t.label}<span className="muted">{t.n} {t.n === 1 ? 'game' : 'games'} · {money(t.value, true)}</span></li>)}</ul>
          </>) })()}
          {val.best.length > 0 && <><h3>Best value</h3>
            <ul className="rows">{val.best.map((i) => <li key={i.id} className="row"><Cover i={i} size="s" /><span className="grow"><span className="t">{i.title}</span><span className="muted small">{money(costOf(i)!)} · {hours(i.minutes)}</span></span><span className="muted">{money(perHour(i)!)}/h</span></li>)}</ul></>}
          {val.worst.length > 0 && <><h3>Most expensive per hour</h3>
            <ul className="rows">{val.worst.map((i) => <li key={i.id} className="row"><Cover i={i} size="s" /><span className="grow"><span className="t">{i.title}</span><span className="muted small">{money(costOf(i)!)} · {hours(i.minutes)}</span></span><span className="muted">{money(perHour(i)!)}/h</span></li>)}</ul></>}
          {val.almost.length > 0 && <><h3>Almost at €1 an hour</h3>
            <ul className="rows">{val.almost.map((i) => <li key={i.id} className="row"><Cover i={i} size="s" /><span className="grow"><span className="t">{i.title}</span><span className="muted small">now {money(perHour(i)!)}/h</span></span><span className="muted">{hoursTo(i)} h to go</span></li>)}</ul></>}
          {Object.keys(val.byPlatform).length > 1 && <><h3>By platform</h3>
            <ul className="rows">{Object.entries(val.byPlatform).sort((a, b) => b[1].spent - a[1].spent).map(([p, v]) => <li key={p} className="row"><span className="grow">{platformName(p as Platform)}</span><span className="muted">{money(v.spent, true)} · {v.hours >= 1 ? `${money(Math.round(v.spent / v.hours))}/h` : 'not played'}</span></li>)}</ul></>}
        </section>
      )}

      {(() => { const top = Object.values(items).filter((i) => i.kind === 'game' && i.rating && !i.deleted).sort((a, b) => b.rating! - a.rating!).slice(0, 10); return top.length > 0 && (
        <section className="card">
          <h2>Top rated</h2>
          <ul className="rows">{top.map((i, n) => <li key={i.id} className="row"><span className="num">{n + 1}</span><Cover i={i} size="s" /><span className="grow"><span className="t">{i.title}</span><span className="muted small">{platformName(i.platform)}{i.minutes ? ' · ' + hours(i.minutes) : ''}</span></span><span className="stars">★ {i.rating}</span></li>)}</ul>
        </section>) })()}

      {touched.length > 0 && (
        <section className="card">
          <h2>Played in {year}</h2>
          <p className="muted small">{touched.length} games opened this year, by total time played (all years).</p>
          <ul className="rows">{touched.slice(0, 15).map((i, n) => <li key={i.id} className="row"><span className="num">{n + 1}</span><Cover i={i} size="s" /><span className="grow"><span className="t">{i.title}</span><span className="muted small">{platformName(i.platform)} · last played {i.lastPlayed}</span></span><span className="muted">{hours(i.minutes)}</span></li>)}</ul>
        </section>
      )}

      </>)}

      <section className="card">
        <h2>Finished in {year}</h2>
        {finished.length ? <ul className="rows">{finished.map((i) => <li key={i.id} className="row"><Cover i={i} size="s" /><span className="grow"><span className="t">{i.title}</span><span className="muted small">{i.finishedAt}{i.rating ? ` · ${i.rating}/10` : ''}</span></span></li>)}</ul> : <p className="muted small">Nothing marked as finished yet.</p>}
      </section>
    </>
  )
}
