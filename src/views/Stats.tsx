// Statistiche dell'anno: ore per mese e piattaforma (dalle istantanee), finiti, backlog.
import { useMemo, useState } from 'react'
import { platformName, playInYear, summary } from '../engine/stats'
import type { Item, Platform, Snapshot } from '../engine/types'
import { Cover, hours } from '../ui'

const M = 'JFMAMJJASOND'.split('')
const PCOL: Record<string, string> = { steam: 'var(--steam)', ps5: 'var(--ps)', ps4: 'var(--ps4)', switch: 'var(--switch)' }

export function Stats({ items, snaps }: { items: Record<string, Item>; snaps: Snapshot[] }) {
  const years = useMemo(() => {
    const ys = new Set<number>([new Date().getFullYear()])
    for (const s of snaps) ys.add(Number(s.date.slice(0, 4)))
    for (const i of Object.values(items)) if (i.finishedAt) ys.add(Number(i.finishedAt.slice(0, 4)))
    return [...ys].sort((a, b) => b - a)
  }, [items, snaps])
  const [year, setYear] = useState(years[0])
  const play = useMemo(() => playInYear(snaps, items, year), [snaps, items, year])
  const s = summary(items, play, year)
  const max = Math.max(1, ...play.byMonth)
  const plats = (Object.entries(play.byPlatform) as [Platform, number][]).sort((a, b) => b[1] - a[1])
  const ptot = plats.reduce((a, b) => a + b[1], 0)
  const top = Object.entries(play.byGame).sort((a, b) => b[1] - a[1]).slice(0, 5).filter(([id]) => items[id])
  const finished = Object.values(items).filter((i) => i.status === 'done' && i.finishedAt?.startsWith(String(year))).sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!))

  return (
    <>
      <div className="opts">
        <select aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y}>{y}</option>)}</select>
      </div>
      <div className="kpis">
        <div className="card"><b>{s.hours}</b><span>hours played</span></div>
        <div className="card"><b>{s.finished.games}</b><span>games finished</span></div>
        <div className="card"><b>{s.finished.films + s.finished.series}</b><span>films & series</span></div>
        <div className="card"><b>{s.backlogNow}</b><span>in backlog</span></div>
        <div className="card"><b>{s.neverOpened}</b><span>never opened</span></div>
        <div className="card"><b>{s.cleared}</b><span>cleared this year</span></div>
      </div>

      <section className="card">
        <h2>Hours per month</h2>
        {play.firstDay ? <p className="muted small">Counted from {play.firstDay}, the first nightly import.</p> : <p className="muted small">Hours start counting from the first nightly import of Steam and PlayStation.</p>}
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

      {top.length > 0 && (
        <section className="card">
          <h2>Most played</h2>
          <ul className="rows">{top.map(([id, m], n) => <li key={id} className="row"><span className="num">{n + 1}</span><Cover i={items[id]} size="s" /><span className="grow"><span className="t">{items[id].title}</span><span className="muted small">{platformName(items[id].platform)}</span></span><span className="muted">{hours(m)}</span></li>)}</ul>
        </section>
      )}

      <section className="card">
        <h2>Finished in {year}</h2>
        {finished.length ? <ul className="rows">{finished.map((i) => <li key={i.id} className="row"><Cover i={i} size="s" /><span className="grow"><span className="t">{i.title}</span><span className="muted small">{i.finishedAt}{i.rating ? ` · ${i.rating}/10` : ''}</span></span></li>)}</ul> : <p className="muted small">Nothing marked as finished yet.</p>}
      </section>
    </>
  )
}
