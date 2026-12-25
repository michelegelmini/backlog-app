// Discover per film e serie: "Prioritize" ordina la wishlist (destra = presto, sinistra = più avanti),
// "For you" propone titoli simili a quelli amati (destra = in wishlist, sinistra = non mi interessa). Swipe come lo smistamento dei giochi.
import { useEffect, useMemo, useState } from 'react'
import { today } from '../engine/merge'
import type { Item } from '../engine/types'
import { streamable } from '../engine/watch'
import { call, isDemo } from '../store'
import { safe, Seg } from '../ui'
import { GameStart, SwipeGame, type GameCard } from './SwipeGame'
import { metaOf, PlayBtn, Warn } from './WatchRow'

// "To sort": titoli proposti (es. salvati da Michele altrove) in attesa di decisione: status hidden + ext.toSort
type Mode = 'prioritize' | 'foryou' | 'sort'
interface Sugg { tmdbId: number; kind: 'film' | 'series'; title: string; year?: number; about?: string; cover?: string; because: string[] }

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
  const [playing, setPlaying] = useState(false)
  const card: GameCard | undefined = cur ? { key: cur.id, item: cur, tq: { ...cur, tmdbId: cur.ext?.tmdbId }, meta: metaOf(cur), notes: <Warn i={cur} />, play: <PlayBtn i={cur} mine={mine} big /> }
    : sg ? { key: 't' + sg.tmdbId, item: { id: 'x', kind: sg.kind, title: sg.title, year: sg.year, about: sg.about, cover: sg.cover, status: 'backlog', addedAt: '', t: 0 }, tq: { kind: sg.kind, title: sg.title, year: sg.year, tmdbId: sg.tmdbId },
      meta: [sg.year, sg.kind === 'series' ? 'Series' : 'Film'].filter(Boolean).join(' · '), notes: sg.because.length > 0 ? <p className="because">Because you liked {sg.because.join(' and ')}</p> : null } : undefined
  const seen = { label: 'Seen it', icon: '✓', fn: () => (mode === 'foryou' ? addS('done') : decide('done')) }
  const no = { label: 'Not for me', icon: '✕', stamp: 'NOT FOR ME', fn: () => (mode === 'foryou' ? addS('hidden') : decide('hidden')) }
  const yes = { label: 'Wishlist', icon: '♥', fn: () => (mode === 'foryou' ? addS('backlog') : decide('backlog')) }
  const count = mode === 'sort' ? pending.length : mode === 'prioritize' ? leftW.length : leftS.length
  const what = mode === 'sort' ? 'to sort' : mode === 'prioritize' ? 'in your wishlist to put in order' : 'suggestions for you'
  const next = cur ?? (sg ? card?.item : undefined)

  return (
    <div className="discover">
      <Seg label="Mode" value={mode} onChange={(m) => { setMode(m); setDone([]) }} options={[...(pending.length ? [['sort', `To sort ${pending.length}`] as [Mode, string]] : []), ['prioritize', `Prioritize ${wish.length || ''}`], ['foryou', 'For you']]} />
      {mode === 'foryou' && (err ? <p className="err">{err}</p> : !sugg ? <p className="pad muted">{isDemo() ? 'Suggestions need the TMDB token in Settings.' : 'Looking for titles you may like…'}</p> : null)}
      {next ? <GameStart item={next} count={count} label={what} onStart={() => setPlaying(true)} />
        : (mode !== 'foryou' || sugg) && <p className="pad">{mode === 'sort' ? 'All sorted.' : mode === 'prioritize' ? 'Your wishlist is in order. Soon ones are at the top of Up next.' : 'No more suggestions for now. Rate the films you watch to get better ones.'}</p>}
      <p className="muted small center">{mode === 'prioritize' ? 'Swipe right to watch it soon, left for later.' : 'Swipe right for your wishlist, left if it’s not for you.'}</p>
      {playing && (mode === 'prioritize'
        ? <SwipeGame card={card} count={count} left={{ label: 'Later', icon: '↓', fn: later }} right={{ label: 'Soon', icon: '↑', fn: soon }} onClose={() => setPlaying(false)} done="Your wishlist is in order." />
        : <SwipeGame card={card} count={count} left={no} right={yes} mid={seen} onClose={() => setPlaying(false)} done={mode === 'sort' ? 'All sorted. Nice.' : 'No more suggestions for now.'} />)}
      <p className="muted small center">Suggestions: TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
    </div>
  )
}
