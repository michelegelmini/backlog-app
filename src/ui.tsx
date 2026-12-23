// Piccoli componenti condivisi.
import { useEffect, useState, type ReactNode } from 'react'
import { family, platformName } from './engine/stats'
import type { Item, Status } from './engine/types'

export const safe = (u?: string) => (u && /^https:\/\//.test(u) ? u : '')
export const hours = (m?: number) => (!m ? '' : m < 60 ? `${m} min` : m < 600 ? `${Math.round(m / 6) / 10} h`.replace('.0 h', ' h') : `${Math.round(m / 60)} h`)
export const STATUS: Record<Status, string> = { backlog: 'Backlog', playing: 'Playing', done: 'Finished', dropped: 'Dropped', wishlist: 'Wishlist', hidden: 'Not interested' }
export const playingWord = (i: Item) => (i.kind === 'game' ? 'Playing' : 'Watching')
// colore della famiglia di piattaforme (PC verde, PlayStation blu, Nintendo rosso): classe per tile e righe
export const fam = (i: Item) => (i.kind === 'game' ? 'fam-' + family(i.platform) : 'fam-' + i.kind)
export const where = (i: Item) => (i.kind === 'game' ? platformName(i.platform) : i.service ?? (i.kind === 'film' ? 'Film' : 'Series'))

export function Cover({ i, size = 'm' }: { i: Item; size?: 's' | 'm' | 'l' }) {
  const [bad, setBad] = useState(0)
  // i giochi Steam vecchi non hanno la copertina verticale: si ripiega sull'immagine orizzontale
  const alt = i.ext?.steamAppId ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${i.ext.steamAppId}/header.jpg` : ''
  const src = bad === 0 ? safe(i.cover) : bad === 1 ? alt : ''
  useEffect(() => setBad(0), [i.cover])
  return (
    <span className={`cov ${size} ${i.platform ?? i.kind}`}>
      {src ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad((b) => b + 1)} /> : <span className="ph">{i.title.replace(/^the\s+/i, '').slice(0, 1).toUpperCase()}</span>}
    </span>
  )
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', k)
    document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', k); document.body.style.overflow = '' }
  }, [onClose])
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheethead">
          <strong>{title}</strong>
          <button className="textbtn" onClick={onClose}>Done</button>
        </div>
        {children}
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
  search: <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>,
}
