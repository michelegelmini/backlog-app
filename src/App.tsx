// Backlog: giochi, film e serie in un'unica libreria.
import { useEffect, useMemo, useState } from 'react'
import type { Item } from './engine/types'
import { call, isDemo, setSyncKey, useBacklog } from './store'
import { Icon } from './ui'
import { isNative, nativePushEnable } from './native'
import { AddSheet } from './views/AddSheet'
import { ItemSheet } from './views/ItemSheet'
import { Library } from './views/Library'
import { Settings } from './views/Settings'
import { Stats } from './views/Stats'
import { Triage } from './views/Triage'
import { Wrap } from './views/Wrap'
import { Wishlist } from './views/Wishlist'

type Tab = 'library' | 'wishlist' | 'stats' | 'wrap' | 'settings'
const TABS: [Tab, string, keyof typeof Icon][] = [['library', 'Library', 'lib'], ['wishlist', 'Wishlist', 'heart'], ['stats', 'Stats', 'stats'], ['wrap', 'Wrap', 'wrap'], ['settings', 'Settings', 'gear']]

// link di collegamento: /#sync=CHIAVE salva la chiave su questo dispositivo e la toglie dall'indirizzo
const hashKey = /^#sync=([A-Za-z0-9]{16,64})$/.exec(location.hash)?.[1]
if (hashKey) { setSyncKey(hashKey); history.replaceState(null, '', location.pathname + location.search) }

export default function App() {
  const { s, sync, save, pull, runImport, demo } = useBacklog()
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(location.search).get('tab') as Tab) || 'library')
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [triage, setTriage] = useState(false)
  const items = useMemo(() => Object.fromEntries(Object.entries(s.items).filter(([, i]) => !i.deleted)), [s.items])
  const open = openId ? items[openId] : null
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
      e.preventDefault(); setTab('library'); setAdding(true)
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [])
  const title = { library: 'Backlog', wishlist: 'Wishlist', stats: 'Stats', wrap: 'Wrap', settings: 'Settings' }[tab]

  return (
    <>
      <main>
        <header className="top">
          <h1>{title}</h1>
          {tab === 'library' && <button className="round" aria-label="Add a title" onClick={() => setAdding(true)}>{Icon.plus}</button>}
        </header>
        {sync.err && tab !== 'settings' && <p className="err">Sync: {sync.err}</p>}
        {tab === 'library' && (Object.keys(items).length ? <Library items={items} open={(i) => setOpenId(i.id)} triage={() => setTriage(true)} alerts={s.st.alerts} clearAlerts={() => { call('/api/alerts/clear', {}).then(pull).catch(() => {}) }} /> : (
          <div className="empty">
            <p><strong>Your library is empty.</strong></p>
            <p className="muted">Link this device and connect Steam and PlayStation in Settings, or add a title with +.</p>
            <button className="pill" onClick={() => setTab('settings')}>Open Settings</button>
          </div>
        ))}
        {tab === 'wishlist' && <Wishlist items={items} mine={s.st.services ?? []} open={(i) => setOpenId(i.id)} />}
        {tab === 'stats' && <Stats items={items} snaps={s.snaps} />}
        {tab === 'wrap' && <Wrap items={items} snaps={s.snaps} />}
        {tab === 'settings' && <Settings s={s} sync={sync} pull={pull} runImport={runImport} save={save} demo={demo} />}
      </main>

      <nav className="tabbar">
        {TABS.map(([t, label, ic]) => (
          <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => { setTab(t); scrollTo(0, 0) }}>{Icon[ic]}<span>{label}</span></button>
        ))}
      </nav>

      {open && <ItemSheet key={open.id} item={open} all={Object.values(items)} save={(i: Item) => save(i)} remove={(i) => save({ ...i, deleted: true })} onClose={() => setOpenId(null)} />}
      {adding && <AddSheet items={s.items} save={(i) => {
        save(i)
        // film e serie: collegamento automatico al catalogo dello streaming (e locandina), poi si rilegge
        if (i.kind !== 'game' && !isDemo()) setTimeout(() => { call('/api/watch/auto', {}).then(pull).catch(() => {}) }, 2500)
      }} onClose={() => setAdding(false)} />}
      {triage && <Triage items={items} save={(i) => save(i)} onClose={() => setTriage(false)} />}
    </>
  )
}
