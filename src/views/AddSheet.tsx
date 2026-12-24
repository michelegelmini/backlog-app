// Aggiunta di un titolo: ricerca (Steam per i giochi, Apple TV per film e serie) o inserimento a mano.
import { useEffect, useState } from 'react'
import { today } from '../engine/merge'
import type { Item, Kind, Platform, Status } from '../engine/types'
import { call, isDemo } from '../store'
import { Cover, safe, Seg, Sheet } from '../ui'

type Hit = Pick<Item, 'kind' | 'title' | 'platform' | 'cover' | 'year' | 'genres' | 'runtime' | 'ep' | 'ext'>
const rid = () => Math.random().toString(36).slice(2, 10)

export function AddSheet({ items, save, onClose, start = 'game' }: { items: Record<string, Item>; save: (i: Item) => void; onClose: () => void; start?: Kind }) {
  const [kind, setKind] = useState<Kind>(start)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [err, setErr] = useState('')
  const [platform, setPlatform] = useState<Platform>('steam')
  const [service, setService] = useState('')
  const [status, setStatus] = useState<Status>('backlog')

  useEffect(() => {
    setHits([]); setErr('')
    if (q.trim().length < 2 || isDemo()) return
    const t = setTimeout(() => {
      call<Hit[]>(`/api/search?kind=${kind}&q=${encodeURIComponent(q.trim())}`).then(setHits).catch((e) => setErr(e.message))
    }, 350)
    return () => clearTimeout(t)
  }, [q, kind])

  const add = (h: Partial<Hit> & { title: string }) => {
    const id = h.ext?.steamAppId ? `steam-${h.ext.steamAppId}` : h.ext?.itunesId ? `${kind}-${h.ext.itunesId}` : `man-${rid()}`
    if (items[id]) { onClose(); return }
    const d = today()
    save({
      id, kind, title: h.title, status, statusByUser: true, addedAt: d,
      ...(kind === 'game' ? { platform: h.platform ?? platform } : { service: service || undefined }),
      cover: safe(h.cover) || undefined, year: h.year, genres: h.genres, runtime: h.runtime, ep: h.ep, ext: h.ext,
      ...(status === 'playing' ? { startedAt: d } : {}), ...(status === 'done' ? { finishedAt: d } : {}), t: Date.now(),
    })
    onClose()
  }

  return (
    <Sheet title="Add" onClose={onClose}>
      <Seg label="Type" value={kind} onChange={setKind} options={[['game', 'Game'], ['film', 'Film'], ['series', 'Series']]} />
      <div className="field">
        <span className="lab">Add as</span>
        <Seg label="Status" value={status} onChange={setStatus} options={[['backlog', kind === 'game' ? 'To play' : 'To watch'], ['playing', kind === 'game' ? 'Playing' : 'Watching'], ['done', 'Finished'], ['wishlist', 'Wishlist']]} />
      </div>
      {kind === 'game' ? (
        <label className="field"><span className="lab">Platform</span>
          <select value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>
            <option value="steam">Steam</option><option value="ps5">PS5</option><option value="ps4">PS4</option><option value="switch">Switch</option><option value="pc">PC (other stores)</option><option value="other">Other</option>
          </select>
        </label>
      ) : (
        <label className="field"><span className="lab">Where</span>
          <input list="services" placeholder="Netflix, Cinema…" value={service} onChange={(e) => setService(e.target.value)} />
          <datalist id="services">{['Cinema', 'Netflix', 'Prime Video', 'Disney+', 'Apple TV+', 'NOW', 'Blu-ray'].map((s) => <option key={s} value={s} />)}</datalist>
        </label>
      )}
      <label className="field"><span className="lab">Title</span>
        <input autoFocus type="search" placeholder={kind === 'game' ? 'Search Steam or type a name' : 'Search Apple TV or type a name'} value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {err && <p className="err">{err}</p>}
      <ul className="rows">
        {hits.map((h, n) => (
          <li key={n}><button className="row" onClick={() => add(kind === 'game' && platform !== 'steam' ? { ...h, platform, ext: undefined } : h)}>
            <Cover i={{ ...h, id: 'x', status: 'backlog', addedAt: '', t: 0 } as Item} size="s" />
            <span className="grow"><span className="t">{h.title}</span><span className="muted small">{h.year ?? ''}{h.genres?.[0] ? ` · ${h.genres[0]}` : ''}{h.ep?.total ? ` · ${h.ep.total} ep` : ''}</span></span>
          </button></li>
        ))}
      </ul>
      {kind === 'game' && <p className="muted small">Steam games come in by themselves from the nightly import. For a PS5 or Switch copy, pick the platform first: the Steam result only gives the cover.</p>}
      {q.trim() && <button className="pill wide soft" onClick={() => add({ title: q.trim() })}>Add “{q.trim()}” without cover</button>}
    </Sheet>
  )
}
