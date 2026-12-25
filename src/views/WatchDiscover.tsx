// Discover per film e serie: "Prioritize" ordina la wishlist (destra = presto, sinistra = più avanti),
// "For you" propone titoli simili a quelli amati (destra = in wishlist, sinistra = non mi interessa). Swipe come lo smistamento dei giochi.
import { useEffect, useMemo, useRef, useState } from 'react'
import { today } from '../engine/merge'
import type { Item } from '../engine/types'
import { streamable } from '../engine/watch'
import { call, isDemo } from '../store'
import { About, Cover, safe, Seg, ytTrailer } from '../ui'
import { metaOf, PlayBtn, Warn } from './WatchRow'

// "To sort": titoli proposti (es. salvati da Michele altrove) in attesa di decisione: status hidden + ext.toSort
type Mode = 'prioritize' | 'foryou' | 'sort'
interface Sugg { tmdbId: number; kind: 'film' | 'series'; title: string; year?: number; about?: string; cover?: string; because: string[] }

function useSwipe(onRight: () => void, onLeft: () => void) {
  const [dx, setDx] = useState(0)
  const d = useRef<{ x: number; y: number; on: boolean } | null>(null)
  return {
    dx,
    bind: {
      onPointerDown: (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest('button, a')) return; d.current = { x: e.clientX, y: e.clientY, on: false } },
      onPointerMove: (e: React.PointerEvent) => {
        const c = d.current; if (!c) return
        const x = e.clientX - c.x, y = e.clientY - c.y
        if (!c.on) { if (Math.abs(x) < 8) return; if (Math.abs(y) > Math.abs(x)) { d.current = null; return } c.on = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
        setDx(x)
      },
      onPointerUp: () => { const c = d.current; d.current = null; if (c?.on) { if (dx > 100) onRight(); else if (dx < -100) onLeft() } setDx(0) },
      onPointerCancel: () => { d.current = null; setDx(0) },
    },
  }
}

export function WatchDiscover({ items, save, mine }: { items: Record<string, Item>; save: (...i: Item[]) => void; mine: string[] }) {
  const pending = useMemo(() => Object.values(items).filter((i) => i.kind !== 'game' && i.ext?.toSort).sort((a, b) => a.title.localeCompare(b.title)), [items])
  const [mode, setMode] = useState<Mode>(() => (pending.length ? 'sort' : 'prioritize'))
  const [done, setDone] = useState<string[]>([])
  const [sugg, setSugg] = useState<Sugg[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (mode !== 'foryou' || sugg || isDemo()) return
    call<Sugg[]>('/api/discover/watch').then(setSugg).catch((e) => setErr((e as Error).message))
  }, [mode, sugg])

  // wishlist ancora da ordinare: niente posizione e non rimandata
  const wish = useMemo(() => Object.values(items).filter((i) => i.kind !== 'game' && ['backlog', 'wishlist'].includes(i.status) && i.queue == null && !i.ext?.later)
    .sort((a, b) => Number(!!streamable(b.watch?.opts).length) - Number(!!streamable(a.watch?.opts).length) || a.title.localeCompare(b.title)), [mode]) // ferma durante la sessione
  const leftW = wish.filter((i) => !done.includes(i.id))
  const leftS = (sugg ?? []).filter((s) => !done.includes('t' + s.tmdbId))
  const cur = mode === 'prioritize' ? leftW[0] : mode === 'sort' ? pending[0] : undefined
  const sg = mode === 'foryou' ? leftS[0] : undefined
  const queueMax = Math.max(0, ...Object.values(items).map((x) => x.queue ?? 0))
  const t = Date.now()

  const soon = () => { if (cur) { save({ ...cur, queue: queueMax + 1, t }); setDone((d) => [...d, cur.id]) } }
  const decide = (status: Item['status']) => {
    if (!cur) return
    const ext = { ...cur.ext }; delete ext.toSort
    save({ ...cur, status, statusByUser: true, ext, t })
    if (status === 'backlog' && !cur.watch && !isDemo()) setTimeout(() => { call('/api/watch/auto', {}).catch(() => {}) }, 2000)
  }
  const later = () => { if (cur) { save({ ...cur, ext: { ...cur.ext, later: today() }, t }); setDone((d) => [...d, cur.id]) } }
  const addS = (status: Item['status']) => {
    if (!sg) return
    const id = `${sg.kind}-t${sg.tmdbId}`
    save({ id, kind: sg.kind, title: sg.title, year: sg.year, about: sg.about, cover: safe(sg.cover) || undefined, status, statusByUser: true, addedAt: today(), ext: { tmdbId: sg.tmdbId }, t })
    setDone((d) => [...d, 't' + sg.tmdbId])
    // in wishlist: collegamento allo streaming poco dopo
    if (status === 'backlog' && !isDemo()) setTimeout(() => { call('/api/watch/auto', {}).catch(() => {}) }, 2000)
  }
  const sw = useSwipe(mode === 'prioritize' ? soon : mode === 'sort' ? () => decide('backlog') : () => addS('backlog'), mode === 'prioritize' ? later : mode === 'sort' ? () => decide('hidden') : () => addS('hidden'))
  const style = { transform: sw.dx ? `translateX(${sw.dx}px) rotate(${sw.dx / 25}deg)` : undefined, transition: sw.dx ? 'none' : 'transform .2s' }

  return (
    <div className="discover">
      <Seg label="Mode" value={mode} onChange={(m) => { setMode(m); setDone([]) }} options={[...(pending.length ? [['sort', `To sort ${pending.length}`] as [Mode, string]] : []), ['prioritize', `Prioritize ${wish.length || ''}`], ['foryou', 'For you']]} />
      {mode === 'sort' && (cur ? (
        <div className="triage">
          <p className="muted small">{pending.length} left · swipe right for your wishlist, left if it's not for you</p>
          <div key={cur.id} className="tcard" {...sw.bind} style={style}>
            {sw.dx > 30 && <span className="stamp yes">WISHLIST</span>}
            {sw.dx < -30 && <span className="stamp no">NOT FOR ME</span>}
            <div className="thead">
              <Cover i={cur} size="l" />
              <div>
                <span className="meta muted small">{metaOf(cur)}</span>
                <h3>{cur.title}</h3>
                <Warn i={cur} />
                <Play i={cur} mine={mine} />
              </div>
            </div>
            {cur.about && <About text={cur.about} />}
          </div>
          <div className="others" role="group" aria-label="Other choices"><button className="chip" onClick={() => decide('done')}>Already seen</button></div>
          <div className="big3 two">
            <button className="b3 no" onClick={() => decide('hidden')}><span>✕</span>Not for me</button>
            <button className="b3 yes" onClick={() => decide('backlog')}><span>♥</span>Wishlist</button>
          </div>
        </div>
      ) : <p className="pad">All sorted.</p>)}
      {mode === 'prioritize' && (cur ? (
        <div className="triage">
          <p className="muted small">{leftW.length} left · swipe right to watch soon, left for later</p>
          <div key={cur.id} className="tcard" {...sw.bind} style={style}>
            {sw.dx > 30 && <span className="stamp yes">SOON</span>}
            {sw.dx < -30 && <span className="stamp no">LATER</span>}
            <div className="thead">
              <Cover i={cur} size="l" />
              <div>
                <span className="meta muted small">{metaOf(cur)}</span>
                <h3>{cur.title}</h3>
                <Warn i={cur} />
                <Play i={cur} mine={mine} />
              </div>
            </div>
            {cur.about && <About text={cur.about} />}
          </div>
          <div className="big3 two">
            <button className="b3 no" onClick={later}><span>↓</span>Later</button>
            <button className="b3 yes" onClick={soon}><span>↑</span>Soon</button>
          </div>
        </div>
      ) : <p className="pad">Your wishlist is in order. Soon ones are at the top of Up next.</p>)}
      {mode === 'foryou' && (err ? <p className="err">{err}</p> : !sugg ? <p className="pad muted">{isDemo() ? 'Suggestions need the TMDB token in Settings.' : 'Looking for titles you may like…'}</p> : sg ? (
        <div className="triage">
          <p className="muted small">{leftS.length} suggestions · swipe right to add, left to skip</p>
          <div key={sg.tmdbId} className="tcard" {...sw.bind} style={style}>
            {sw.dx > 30 && <span className="stamp yes">WISHLIST</span>}
            {sw.dx < -30 && <span className="stamp no">NOT FOR ME</span>}
            <div className="thead">
              <Cover i={{ id: 'x', kind: sg.kind, title: sg.title, cover: sg.cover, status: 'backlog', addedAt: '', t: 0 }} size="l" />
              <div>
                <span className="meta muted small">{[sg.year, sg.kind === 'series' ? 'Series' : 'Film'].filter(Boolean).join(' · ')}</span>
                <h3>{sg.title}</h3>
                {sg.because.length > 0 && <p className="because">Because you liked {sg.because.join(' and ')}</p>}
                <div className="facts center"><a className="mini" href={ytTrailer({ id: 'x', kind: sg.kind, title: sg.title, year: sg.year, status: 'backlog', addedAt: '', t: 0 })} target="_blank" rel="noopener noreferrer">Trailer</a></div>
              </div>
            </div>
            {sg.about && <About text={sg.about} />}
          </div>
          <div className="others" role="group" aria-label="Other choices"><button className="chip" onClick={() => addS('done')}>Already seen</button></div>
          <div className="big3 two">
            <button className="b3 no" onClick={() => addS('hidden')}><span>✕</span>Not for me</button>
            <button className="b3 yes" onClick={() => addS('backlog')}><span>♥</span>Wishlist</button>
          </div>
        </div>
      ) : <p className="pad">No more suggestions for now. Rate the films you watch to get better ones.</p>)}
      <p className="muted small center">Suggestions: TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
    </div>
  )
}

function Play({ i, mine }: { i: Item; mine: string[] }) {
  const o = streamable(i.watch?.opts, mine)[0]
  return (
    <div className="facts center">
      <PlayBtn i={i} mine={mine} />
      <a className="mini" href={ytTrailer(i)} target="_blank" rel="noopener noreferrer">Trailer</a>
    </div>
  )
}
