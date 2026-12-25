// Backlog: una sezione per tipo (giochi; film e serie), ognuna con Library, Up next, Discover e Stats; Wrap unico dell'anno.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Item } from './engine/types'
import { call, isDemo, setSyncKey, useBacklog } from './store'
import { Icon, setMine, TrailerHost } from './ui'
import { isNative, nativePendingItem, nativePushEnable } from './native'
import { AddSheet } from './views/AddSheet'
import { ItemSheet } from './views/ItemSheet'
import { Library } from './views/Library'
import { Settings } from './views/Settings'
import { Stats } from './views/Stats'
import { Triage } from './views/Triage'
import { Wrap } from './views/Wrap'
import { inSection, UpNext, type Section } from './views/UpNext'
import { WatchDiscover } from './views/WatchDiscover'

type Tab = Section | 'wrap'
type Sub = 'upnext' | 'discover' | 'library' | 'stats'
const TABS: [Tab, string, keyof typeof Icon][] = [['games', 'Games', 'pad'], ['watch', 'Watch', 'film'], ['wrap', 'Wrap', 'wrap']]
const SUBS: Record<Section, [Sub, string][]> = {
  games: [['upnext', 'Up next'], ['discover', 'Discover'], ['library', 'Library'], ['stats', 'Stats']],
  watch: [['upnext', 'Up next'], ['discover', 'Discover'], ['library', 'Library'], ['stats', 'Stats']],
}
const TITLE: Record<Tab, string> = { games: 'Games', watch: 'Films & series', wrap: 'Wrap' }

// link di collegamento: /#sync=CHIAVE salva la chiave su questo dispositivo e la toglie dall'indirizzo
const hashKey = /^#sync=([A-Za-z0-9]{16,64})$/.exec(location.hash)?.[1]
if (hashKey) { setSyncKey(hashKey); history.replaceState(null, '', location.pathname + location.search) }

export default function App() {
  const { s, sync, save, pull, runImport, demo } = useBacklog()
  // ?tab=stats|wrap|settings per le prove con ?demo
  const qtab = new URLSearchParams(location.search).get('tab')
  const [tab, setTab] = useState<Tab>(() => (qtab === 'wrap' || qtab === 'watch' ? qtab : 'games'))
  // sezioni accese in Settings (per chi non gioca: solo film e serie)
  const on = s.st.sections?.length ? s.st.sections : ['games', 'watch']
  const tabs = TABS.filter(([t]) => t === 'wrap' || on.includes(t))
  useEffect(() => { if (tab !== 'wrap' && !on.includes(tab)) setTab(on[0] as Tab) }, [on.join(), tab])
  const [sub, setSub] = useState<Record<Section, Sub>>({ games: qtab === 'stats' ? 'stats' : 'upnext', watch: 'upnext' })
  const [settings, setSettings] = useState(qtab === 'settings')
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const items = useMemo(() => Object.fromEntries(Object.entries(s.items).filter(([, i]) => !i.deleted)), [s.items])
  const open = openId ? items[openId] : null
  // avviso toccato (app per iPhone e Mac): si apre la scheda del titolo, nella sua sezione
  const openItem = (id: string) => { setSettings(false); setTab(id.startsWith('game') || /^(steam|psn)/.test(id) ? 'games' : 'watch'); setOpenId(id); pull() }
  useEffect(() => {
    const h = (e: Event) => { const id = (e as CustomEvent<string>).detail; if (typeof id === 'string') { e.preventDefault(); openItem(id) } }
    addEventListener('backlog-open', h)
    nativePendingItem().then((id) => { if (id) openItem(id) })
    return () => removeEventListener('backlog-open', h)
  }, [])
  // "N" (e ⌘N nell'app per Mac) apre l'aggiunta di un titolo, se non si sta scrivendo
  // app vera: a ogni avvio si aggiorna il token delle notifiche (Apple può cambiarlo)
  useEffect(() => {
    let on = false
    try { on = localStorage.getItem('backlog.push') === 'on' } catch { /* niente */ }
    if (isNative && on) nativePushEnable().then((d) => call('/api/push/register', d)).catch(() => {})
  }, [])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (e.key !== 'n' || e.altKey || el?.closest('input, textarea, select, [role=dialog]')) return
      e.preventDefault(); setAdding(true)
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [])
  const secItems = useMemo(() => (tab === 'wrap' ? items : Object.fromEntries(Object.entries(items).filter(([, i]) => inSection(tab, i)))), [items, tab])
  const cur = tab === 'wrap' ? null : sub[tab]
  // swipe orizzontale sul contenuto: scheda precedente o successiva della sezione (Up next, Discover, Library, Stats)
  const touch = useRef<{ x: number; y: number; t: number } | null>(null)
  const onTouchStart = (e: React.TouchEvent) => {
    const el = e.target as HTMLElement
    touch.current = el.closest('.shelf, .sagas, .chips, .tcard, .seg, input, select, textarea, .grip, .tools, video, .wrapcard') || e.touches.length > 1 ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const t0 = touch.current; touch.current = null
    if (!t0 || tab === 'wrap' || settings) return
    const dx = e.changedTouches[0].clientX - t0.x, dy = e.changedTouches[0].clientY - t0.y
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2 || Date.now() - t0.t > 800) return
    const list = SUBS[tab].map(([v]) => v), k = list.indexOf(sub[tab]) + (dx < 0 ? 1 : -1)
    if (k >= 0 && k < list.length) { setSub({ ...sub, [tab]: list[k] }); scrollTo(0, 0) }
  }
  const toSort = Object.values(items).filter((i) => i.kind === 'game' && !i.statusByUser && i.status === 'backlog' && !i.deleted).length
  const watchSort = Object.values(items).filter((i) => i.kind !== 'game' && i.ext?.toSort).length

  setMine(s.st.services ?? [])
  return (
    <>
      <TrailerHost />
      <main onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <header className="top">
          <h1>{settings ? 'Settings' : TITLE[tab]}</h1>
          <span className="hbtns">
            {!settings && tab !== 'wrap' && <button className="round" aria-label="Add a title" onClick={() => setAdding(true)}>{Icon.plus}</button>}
            <button className={`round ${settings ? '' : 'soft'}`} aria-label={settings ? 'Close Settings' : 'Settings'} aria-pressed={settings} onClick={() => { setSettings(!settings); scrollTo(0, 0) }}>{settings ? Icon.close : Icon.gear}</button>
          </span>
        </header>
        {sync.err && !settings && <p className="err">Sync: {sync.err}</p>}
        {settings ? <Settings s={s} sync={sync} pull={pull} runImport={runImport} save={save} demo={demo} /> : (
          <>
            {tab !== 'wrap' && (
              <div className="seg subs" role="tablist" aria-label="Section">
                {SUBS[tab].map(([v, l]) => <button key={v} role="tab" aria-selected={cur === v} aria-pressed={cur === v} onClick={() => { setSub({ ...sub, [tab]: v }); scrollTo(0, 0) }}>{l}{v === 'discover' && (tab === 'games' ? toSort : watchSort) ? <span className="c"> {tab === 'games' ? toSort : watchSort}</span> : null}</button>)}
              </div>
            )}
            {tab !== 'wrap' && !Object.keys(items).length && (
              <div className="empty">
                <p><strong>Your library is empty.</strong></p>
                <p className="muted">Link this device and connect Steam and PlayStation in Settings, or add a title with +.</p>
                <button className="pill" onClick={() => setSettings(true)}>Open Settings</button>
              </div>
            )}
            {tab !== 'wrap' && cur === 'upnext' && <UpNext items={items} sec={tab} mine={s.st.services ?? []} open={(i) => setOpenId(i.id)} save={save} />}
            {tab !== 'wrap' && cur === 'library' && <Library items={items} sec={tab} open={(i) => setOpenId(i.id)} openId={openItem} triage={() => setSub({ ...sub, games: 'discover' })} alerts={tab === 'watch' ? s.st.alerts : []} follow={s.st.sagaWatch ?? []} setFollow={(f) => { call('/api/state/settings', { st: { sagaWatch: f } }).then(pull).catch(() => {}) }} clearAlerts={() => { call('/api/alerts/clear', {}).then(pull).catch(() => {}) }} />}
            {tab === 'games' && cur === 'discover' && <Triage inline items={items} save={(i) => save(i)} />}
            {tab === 'watch' && cur === 'discover' && <WatchDiscover items={items} save={save} mine={s.st.services ?? []} />}
            {tab !== 'wrap' && cur === 'stats' && <Stats items={secItems} snaps={s.snaps} sec={tab} />}
            {tab === 'wrap' && <Wrap items={items} snaps={s.snaps} />}
          </>
        )}
      </main>

      <nav className="tabbar">
        {tabs.map(([t, label, ic]) => (
          <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => { setTab(t); setSettings(false); scrollTo(0, 0) }}>{Icon[ic]}<span>{label}</span></button>
        ))}
      </nav>

      {open && <ItemSheet key={open.id} item={open} all={Object.values(items)} save={(i: Item) => save(i)} remove={(i) => save({ ...i, deleted: true })} onClose={() => setOpenId(null)} mine={s.st.services ?? []} />}
      {adding && <AddSheet start={tab === 'watch' ? 'film' : 'game'} items={s.items} save={(i) => {
        save(i)
        // film e serie: collegamento automatico al catalogo dello streaming (e locandina), poi si rilegge
        if (i.kind !== 'game' && !isDemo()) setTimeout(() => { call('/api/watch/auto', {}).then(pull).catch(() => {}) }, 2500)
      }} onClose={() => setAdding(false)} />}
    </>
  )
}
