// Piccoli componenti condivisi.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { family, platformName } from './engine/stats'
import type { Item, Status } from './engine/types'
import { call, isDemo, server } from './store'
import { onMyServices } from './engine/watch'

export const safe = (u?: string) => (u && /^https:\/\//.test(u) ? u : '')
export const hours = (m?: number) => (!m ? '' : m < 60 ? `${m} min` : m < 600 ? `${Math.round(m / 6) / 10} h`.replace('.0 h', ' h') : `${Math.round(m / 60)} h`)
export const STATUS: Record<Status, string> = { backlog: 'Backlog', maybe: 'Not sure', endless: 'Endless', playing: 'Playing', done: 'Finished', dropped: 'Dropped', wishlist: 'Wishlist', hidden: 'Not interested' }
// simboli degli stati e dei filtri (al posto delle pillole da scorrere: si vedono tutti, scritta piccola sotto)
const ic = (d: string) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
export const SYM: Record<string, React.ReactNode> = {
  all: ic('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'),
  backlog: ic('M6 3h12v18l-6-4-6 4z'),
  maybe: ic('M9 9a3 3 0 1 1 4.5 2.6c-.9.5-1.5 1.2-1.5 2.4M12 18h.01'),
  playing: ic('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM10 8.5v7l6-3.5z'),
  endless: ic('M7.5 8.5a3.5 3.5 0 1 0 0 7c3 0 6-7 9-7a3.5 3.5 0 1 1 0 7c-3 0-6-7-9-7z'),
  done: ic('M5 12.5l4.5 4.5L19 7.5'),
  dropped: ic('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM6 6l12 12'),
  wishlist: ic('M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'),
  hidden: ic('M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-2.9 3.4M6.6 7.6A17 17 0 0 0 3 12s4 6 9 6a9 9 0 0 0 4-.9M9.9 9.9a3 3 0 0 0 4.2 4.2'),
  never: ic('M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6'),
  upnext: ic('M4 6h11M4 12h11M4 18h7M18 14v6M15 17l3 3 3-3'),
  later: ic('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2'),
  seen: ic('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'),
  tosort: ic('M4 13l3-8h10l3 8v6H4zM4 13h5l1 2h4l1-2h5'),
}
/** Riga di simboli: tutti visibili, scritta piccola sotto, numero in alto a destra */
export function SymBar<T extends string>({ value, options, onChange, label }: { value: T | T[]; options: { v: T; l: string; n?: number }[]; onChange: (v: T) => void; label: string }) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v)
  return (
    <div className="symbar" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.v} type="button" className="sym" aria-pressed={on(o.v)} onClick={() => onChange(o.v)} aria-label={o.n != null ? `${o.l}, ${o.n}` : o.l}>
          <span className="si">{SYM[o.v] ?? SYM.all}{o.n != null && o.n > 0 && <span className="sn">{o.n > 999 ? '999+' : o.n}</span>}</span>
          <span className="sl">{o.l}</span>
        </button>
      ))}
    </div>
  )
}
export const playingWord = (i: Item) => (i.kind === 'game' ? 'Playing' : 'Watching')
// colore della famiglia di piattaforme (PC verde, PlayStation blu, Nintendo rosso): classe per tile e righe
export const fam = (i: Item) => (i.kind === 'game' ? 'fam-' + family(i.platform) : 'fam-' + i.kind)
export const where = (i: Item) => (i.kind === 'game' ? platformName(i.platform) : i.service ?? (i.kind === 'film' ? 'Film' : 'Series'))

// abbonamenti di Michele, impostati dall'app: servono alle copertine per spegnersi se il titolo non è guardabile
let MINE: string[] = []
export const setMine = (m: string[]) => { MINE = m }
/** Da vedere, già controllato, ma ora non è su nessun mio servizio: copertina in bianco e nero (in attesa dell'avviso) */
export const waiting = (i: Item) => i.kind !== 'game' && (i.status === 'backlog' || i.status === 'wishlist' || (i.kind === 'series' && i.status === 'playing')) && !!i.watch && !onMyServices(i.watch.opts, MINE).length

export function Cover({ i, size = 'm' }: { i: Item; size?: 's' | 'm' | 'l' }) {
  const [bad, setBad] = useState(0)
  // i giochi Steam vecchi non hanno la copertina verticale: si ripiega sull'immagine orizzontale
  const alt = i.ext?.steamAppId ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${i.ext.steamAppId}/header.jpg` : ''
  const src = bad === 0 ? safe(i.cover) : bad === 1 ? alt : ''
  useEffect(() => setBad(0), [i.cover])
  return (
    <span className={`cov ${size} ${i.platform ?? i.kind}${waiting(i) ? ' wait' : ''}`} title={waiting(i) ? 'Not on your services right now: you get a notice when it arrives' : undefined}>
      {src ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad((b) => b + 1)} /> : <span className="ph">{i.title.replace(/^the\s+/i, '').slice(0, 1).toUpperCase()}</span>}
    </span>
  )
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', k)
    document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', k); document.body.style.overflow = '' }
  }, [onClose])
  // swipe verso il basso per chiudere (come le schede di iOS): si trascina tutta la scheda quando è in cima
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let y0 = 0, x0 = 0, dy = 0, drag = false, track = false
    const start = (e: TouchEvent) => { y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; drag = false; track = el.scrollTop <= 0 }
    const move = (e: TouchEvent) => {
      if (!track) return
      const d = e.touches[0].clientY - y0
      if (!drag && (d < 6 || Math.abs(e.touches[0].clientX - x0) > d)) { if (d < 0 || Math.abs(e.touches[0].clientX - x0) > 10) track = false; return }
      drag = true
      e.preventDefault()
      dy = Math.max(0, d)
      el.style.transition = 'none'
      el.style.transform = `translateY(${dy}px)`
    }
    const end = () => {
      if (!drag) return
      el.style.transition = 'transform .25s ease'
      if (dy > 110) { el.style.transform = 'translateY(100%)'; setTimeout(onClose, 200) } else el.style.transform = ''
      drag = false
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end) }
  }, [onClose])
  return (
    <div className="backdrop" onClick={onClose} onTouchMove={(e) => e.target === e.currentTarget && e.preventDefault()}>
      <div ref={ref} className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grab" aria-hidden="true" />
        <div className="sheethead">
          <strong>{title}</strong>
          <button className="textbtn" onClick={onClose}>Done</button>
        </div>
        {children}
      </div>
    </div>
  )
}

// trailer: il video di Steam se c'è, altrimenti la ricerca su YouTube (giochi e film)
export const ytTrailer = (i: Item) => `https://www.youtube.com/results?search_query=${encodeURIComponent([i.title, i.year, i.kind === 'game' ? 'game' : '', 'trailer'].filter(Boolean).join(' '))}`
// trailer YouTube dentro l'app: il Worker trova il video (TMDB o ricerca YouTube) e lo mostra con la sua pagina /api/player
type TQ = Pick<Item, 'title' | 'year' | 'kind'> & { tmdbId?: number }
const ytCache = new Map<string, string | null>()
let showTrailer: (q: TQ | null) => void = () => {}
export const openTrailer = (q: TQ) => showTrailer(q)
const tkey = (q: TQ) => [q.kind, q.title, q.year ?? ''].join('|')
const searchLink = (q: TQ) => ytTrailer({ id: 'x', status: 'backlog', addedAt: '', t: 0, ...q })

/** id del video YouTube del trailer (null se non c'è), con cache */
export async function findTrailer(q: TQ): Promise<string | null> {
  const k = tkey(q)
  if (isDemo()) return null
  if (ytCache.has(k)) return ytCache.get(k) ?? null
  const p = new URLSearchParams({ t: q.title, k: q.kind, ...(q.year ? { y: String(q.year) } : {}), ...(q.tmdbId ? { tmdb: String(q.tmdbId) } : {}) })
  const v = await call<{ v: string | null }>('/api/trailer?' + p).then((r) => r.v).catch(() => null)
  ytCache.set(k, v)
  return v
}
export const playerUrl = (v: string, bg = false, sound = false) => `${server()}/api/player?v=${v}${bg ? '&bg=1' : ''}${bg && sound ? '&m=0' : ''}`
export type { TQ }

export function TrailerBtn({ q, className = 'mini', label = 'Trailer' }: { q: TQ; className?: string; label?: string }) {
  return <button type="button" className={className} onClick={(e) => { e.stopPropagation(); openTrailer(q) }}>{label}</button>
}

export function TrailerHost() {
  const [q, setQ] = useState<TQ | null>(null)
  const [v, setV] = useState<string | null | undefined>(undefined)
  useEffect(() => { showTrailer = setQ; return () => { showTrailer = () => {} } }, [])
  useEffect(() => {
    if (!q) return
    const k = tkey(q)
    if (isDemo()) { setV(null); return }
    if (ytCache.has(k)) { setV(ytCache.get(k)); return }
    setV(undefined)
    let off = false
    findTrailer(q).then((v) => { if (!off) setV(v) })
    return () => { off = true }
  }, [q])
  useEffect(() => {
    if (!q) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setQ(null) }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [q])
  if (!q) return null
  return (
    <div className="tplayer" role="dialog" aria-label={`Trailer of ${q.title}`} onClick={() => setQ(null)}>
      <div className="tbox" onClick={(e) => e.stopPropagation()}>
        <div className="tbar"><b>{q.title}</b><button className="mini" onClick={() => setQ(null)} aria-label="Close trailer">Close</button></div>
        <div className="tvid">
          {v ? <iframe src={`${server()}/api/player?v=${v}`} title={`Trailer of ${q.title}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
            : v === undefined ? <p className="muted">Looking for the trailer…</p>
            : <p className="muted">Trailer not found here.</p>}
        </div>
        <a className="mini ghost" href={v ? `https://www.youtube.com/watch?v=${v}` : searchLink(q)} target="_blank" rel="noopener noreferrer">{v ? 'Open in YouTube' : 'Search on YouTube'}</a>
      </div>
    </div>
  )
}

// descrizione corta (4 righe), si apre toccandola
export function About({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [text])
  return <p className={open ? 'about' : 'about clamp'} onClick={() => setOpen(!open)}>{text}</p>
}

export function Trailer({ i }: { i: Item }) {
  const [play, setPlay] = useState(false)
  useEffect(() => setPlay(false), [i.id])
  const v = safe(i.trailer)
  return (
    <div className="trailer">
      {v && play ? <video ref={(el) => { if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50) }} src={v} controls autoPlay playsInline /> : null}
      <div className="btns">
        {v && !play && <button className="pill soft" onClick={() => setPlay(true)}>▶ Trailer</button>}
        {v ? <a className="pill ghost" href={ytTrailer(i)} target="_blank" rel="noopener noreferrer">More on YouTube</a>
          : <TrailerBtn q={{ ...i, tmdbId: i.ext?.tmdbId }} className="pill soft" label="▶ Trailer" />}
      </div>
    </div>
  )
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, l]) => <button key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  )
}

export const Icon = {
  plus: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>,
  lib: <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="5" height="16" rx="1" /><rect x="10" y="4" width="5" height="16" rx="1" /><path d="m17 5 3.5 14.5" /></svg>,
  stats: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V11M12 20V4M19 20v-6" /></svg>,
  wrap: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.4 5.6L20 9.3l-4.3 3.9 1.2 5.8L12 16l-4.9 3 1.2-5.8L4 9.3l5.6-.7z" /></svg>,
  gear: <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>,
  heart: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>,
  pad: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10a5 5 0 0 1 5 5v2a3 3 0 0 1-5.3 1.9L15 14H9l-1.7 1.9A3 3 0 0 1 2 14v-2a5 5 0 0 1 5-5z" /><path d="M7 10v3M5.5 11.5h3M16 11h.01M18 13h.01" /></svg>,
  film: <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3.5" /><path d="M10.2 9.3v5.4l4.6-2.7z" /></svg>,
  close: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>,
  search: <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>,
}

// Steam Deck: verdetto di Valve con i colori di Steam e, nella versione completa, tutte le note dei test
const DECK: [string, string][] = [['Unknown', '?'], ['Unsupported', '⊘'], ['Playable', 'i'], ['Verified', '✓']]
const NOTE: Record<number, string> = { 4: '✓', 3: '!', 2: '✕', 1: 'i' } // tipi di Steam: 2 = non funziona, 1 = solo informazione
const NOTE_ORDER = [2, 3, 1, 4]
export const deckLabel = (i: Item) => (i.deck ? DECK[i.deck.cat]?.[0] ?? 'Unknown' : '')
export function DeckInfo({ i, full = true }: { i: Item; full?: boolean }) {
  const [all, setAll] = useState(false)
  if (i.kind !== 'game' || !i.deck) return null
  const [label, sym] = DECK[i.deck.cat] ?? DECK[0]
  const notes = [...i.deck.notes].sort((a, b) => NOTE_ORDER.indexOf(a.k) - NOTE_ORDER.indexOf(b.k)) // blocchi, avvisi, informazioni, poi ciò che va bene
  // in vista solo blocchi e avvisi (Michele: quelli verdi non servono subito); il resto dietro "All details"
  const bad = notes.filter((n) => n.k === 2 || n.k === 3)
  const shown = all ? notes : bad
  const rest = notes.length - bad.length
  return (
    <div className={`deck d${i.deck.cat}`}>
      <span className="drow">
        <span className="dhead"><span className="dsym">{sym}</span><b>Steam Deck {label}</b></span>
        {full && rest > 0 && <button type="button" className="dmore" onClick={(e) => { e.stopPropagation(); setAll(!all) }}>{all ? 'Less' : bad.length ? `All details (${notes.length})` : 'Details'}</button>}
      </span>
      {full && shown.length > 0 && <ul className="dnotes">{shown.map((n, k) => <li key={k} className={`n${n.k}`}><span>{NOTE[n.k] ?? '·'}</span>{n.t}</li>)}</ul>}
    </div>
  )
}
