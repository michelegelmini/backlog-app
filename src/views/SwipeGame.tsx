// Minigioco di Discover (film, serie e giochi): una scheda a tutto schermo alla volta, stile Netflix.
// Copertina grande che dopo qualche secondo diventa il trailer (muto, in loop), titolo in alto, informazioni sul gradiente nero in basso.
// Lo swipe vale solo qui dentro: destra = sì, sinistra = no; in centro il pulsante "non so". Fuori dal gioco lo swipe cambia scheda come sempre.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Item } from '../engine/types'
import { isNative } from '../native'
import { findTrailer, openTrailer, playerUrl, safe, type TQ } from '../ui'

export interface GameCard {
  key: string
  item: Item
  tq: TQ
  meta: string
  notes?: ReactNode // avvisi (horror, solo online…), "perché ti è piaciuto…"
  play?: ReactNode // pulsante ▶ del servizio
}
export interface GameMove { label: string; icon: string; stamp?: string; fn: () => void }

const WAIT = 3000 // la copertina resta ferma 3 secondi, poi parte il trailer

export function SwipeGame({ card, count, left, right, mid, others, onClose, done }: {
  card?: GameCard; count: number; left: GameMove; right: GameMove; mid?: GameMove; others?: ReactNode; onClose: () => void; done: string
}) {
  const [dx, setDx] = useState(0)
  const [out, setOut] = useState(0) // animazione di uscita: -1 a sinistra, 1 a destra
  const d = useRef<{ x: number; y: number; on: boolean } | null>(null)
  const [vid, setVid] = useState<{ yt?: string; mp4?: string } | null>(null)
  const [moving, setMoving] = useState(false)
  const [more, setMore] = useState(false)
  // audio del trailer: acceso di serie nell'app per iPhone e Mac; nel browser parte muto (Safari e Chrome bloccano l'audio automatico)
  const [sound, setSound] = useState(() => { try { const v = localStorage.getItem('backlog.gameSound'); return v ? v === 'on' : isNative } catch { return isNative } })
  const toggleSound = () => { const n = !sound; setSound(n); try { localStorage.setItem('backlog.gameSound', n ? 'on' : 'off') } catch { /* niente */ } }

  // si chiude con Esc; frecce come lo swipe
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
    }
    addEventListener('keydown', k)
    document.body.classList.add('gaming')
    return () => { removeEventListener('keydown', k); document.body.classList.remove('gaming') }
  })

  // trailer: video di Steam se c'è, altrimenti YouTube; parte dopo WAIT
  useEffect(() => {
    setVid(null); setMoving(false); setMore(false)
    if (!card) return
    let off = false
    const mp4 = safe(card.item.trailer)
    const t = setTimeout(async () => {
      if (mp4) { if (!off) setVid({ mp4 }); return }
      const v = await findTrailer(card.tq)
      if (!off && v) setVid({ yt: v })
    }, WAIT)
    return () => { off = true; clearTimeout(t) }
  }, [card?.key])

  const go = (dir: number) => {
    if (!card || out) return
    setOut(dir)
    setTimeout(() => { (dir > 0 ? right : left).fn(); setOut(0); setDx(0) }, 180)
  }
  const bind = {
    onPointerDown: (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest('button, a, .gabout')) return; d.current = { x: e.clientX, y: e.clientY, on: false } },
    onPointerMove: (e: React.PointerEvent) => {
      const c = d.current; if (!c) return
      const x = e.clientX - c.x, y = e.clientY - c.y
      if (!c.on) { if (Math.abs(x) < 8) return; if (Math.abs(y) > Math.abs(x)) { d.current = null; return } c.on = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
      setDx(x)
    },
    onPointerUp: () => { const c = d.current; d.current = null; if (c?.on) { if (dx > 90) return go(1); if (dx < -90) return go(-1) } setDx(0) },
    onPointerCancel: () => { d.current = null; setDx(0) },
  }
  const x = out ? out * innerWidth * 1.2 : dx
  const style = { transform: x ? `translateX(${x}px) rotate(${x / 30}deg)` : undefined, transition: dx && !out ? 'none' : 'transform .18s ease-in' }
  const cover = card ? safe(card.item.cover) : ''

  return createPortal(
    // lo swipe del gioco non deve arrivare a quello delle schede dell'app
    <div className={`game${moving ? ' moving' : ''}`} role="dialog" aria-label="Discover game" onTouchStart={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()}>
      <div className="gtop">
        <button className="gx" onClick={onClose} aria-label="Close">✕</button>
        <span className="gcount">{count ? `${count} left` : ''}</span>
        <button className="gx" onClick={toggleSound} aria-label={sound ? 'Mute trailer' : 'Trailer sound on'} aria-pressed={sound}>{sound ? '🔊' : '🔇'}</button>
      </div>
      {card ? (
        <>
          <div key={card.key} className="gstage" {...bind} style={style}>
            <div className="gmedia">
              <div className="gcov none" />{cover && <img className="gblur" src={cover} alt="" aria-hidden="true" onError={(e) => { e.currentTarget.style.display = "none" }} />}{cover && <img className="gcov" src={cover} alt="" onError={(e) => { e.currentTarget.style.display = "none" }} />}
              {vid?.mp4 && <video className={`gvid${moving ? ' on' : ''}`} src={vid.mp4} autoPlay muted={!sound} loop playsInline onPlaying={() => setMoving(true)} />}
              {vid?.yt && <div className={`gyt${moving ? ' on' : ''}`}><iframe key={String(sound)} src={playerUrl(vid.yt, true, sound)} title="" tabIndex={-1} allow="autoplay; encrypted-media" onLoad={() => setTimeout(() => setMoving(true), 4000)} /></div>}
              <div className="gshield" />
              <button className="gtr" onClick={() => openTrailer(card.tq)} aria-label="Watch the trailer with sound" title="Trailer"><span>▶</span></button>{/* sopra al video: lo swipe resta al gioco */}
            </div>
            {dx > 30 && <span className="stamp yes">{right.stamp ?? right.label.toUpperCase()}</span>}
            {dx < -30 && <span className="stamp no">{left.stamp ?? left.label.toUpperCase()}</span>}
            <div className="ginfo">
              <h2 className="gtitle">{card.item.title}</h2>
              <p className="gmeta">{card.meta}</p>
              {card.notes}
              {card.item.genres?.length ? <p className="ggen">{card.item.genres.slice(0, 4).join(' · ')}</p> : null}
              {card.item.about && <p className={`gabout${more ? '' : ' clamp'}`} onClick={() => setMore(!more)}>{card.item.about}</p>}
              {card.play && <div className="gacts">{card.play}</div>}
              {others}
            </div>
          </div>
          <div className="gbtns">
            <button className="b3 no" onClick={() => go(-1)} aria-label={left.label}><span>{left.icon}</span>{left.label}</button>
            {mid ? <button className="b3 maybe" onClick={mid.fn} aria-label={mid.label}><span>{mid.icon}</span>{mid.label}</button> : <i />}
            <button className="b3 yes" onClick={() => go(1)} aria-label={right.label}><span>{right.icon}</span>{right.label}</button>
          </div>
          <p className="ghint">← {left.label} · swipe the card · {right.label} →</p>
        </>
      ) : (
        <div className="gdone"><p>{done}</p><button className="pill" onClick={onClose}>Back</button></div>
      )}
    </div>,
    document.body,
  )
}

/** Riquadro di partenza in Discover: copertina del prossimo titolo e pulsante Play */
export function GameStart({ item, count, label, onStart }: { item?: Item; count: number; label: string; onStart: () => void }) {
  const cover = item ? safe(item.cover) : ''
  if (!item) return null
  return (
    <button className="gstart" onClick={onStart} aria-label={`Start: ${count} ${label}`}>
      {cover && <img src={cover} alt="" onError={(e) => { e.currentTarget.style.display = "none" }} />}
      <span className="gsin">
        <span className="gplay">▶</span>
        <b>Play</b>
        <span>{count} {label}</span>
      </span>
    </button>
  )
}
