// Compatibilità con Steam Deck, dalla stessa fonte della pagina dello Store (senza chiave):
// verdetto (Verified, Playable, Unsupported, Unknown) e le singole note dei test di Valve,
// perché l'icona da sola inganna (spesso "Playable" vuol dire solo testo un po' piccolo).
import { today } from '../src/engine/merge'

const STALE_DAYS = 30
const URL_ = (id) => `https://store.steampowered.com/saleaction/ajaxgetdeckappcompatibilityreport?nAppID=${id}&l=english`

// testi di Valve per le note più comuni; le altre si leggono dal nome della nota
const TEXT = {
  DefaultControllerConfigFullyFunctional: 'All functionality is accessible with the default controller configuration',
  DefaultControllerConfigNotFullyFunctional: 'Some functionality needs the touchscreen, the on-screen keyboard or a community controller layout',
  ControllerGlyphsMatchDeckDevice: 'Shows Steam Deck controller icons',
  ControllerGlyphsDoNotMatchDeckDevice: 'Sometimes shows mouse, keyboard or other controller icons',
  InterfaceTextIsLegible: 'In-game text is legible on Steam Deck',
  InterfaceTextIsNotLegible: 'Some in-game text is small and may be hard to read',
  DefaultConfigurationIsPerformant: 'Default graphics settings perform well on Steam Deck',
  DefaultConfigurationIsNotPerformant: 'Default graphics settings may need tweaking to run well',
  TextInputDoesNotAutomaticallyInvokesKeyboard: 'Typing text needs the on-screen keyboard opened by hand',
  TextInputDoesNotAutomaticallyInvokeKeyboard: 'Typing text needs the on-screen keyboard opened by hand',
  LauncherInteractionIssues: 'The launcher may need the touchscreen or the on-screen keyboard',
  UnsupportedAntiCheat: 'Unsupported anti-cheat: it does not run on Steam Deck',
  UnsupportedAntiCheat_Other: 'Unsupported anti-cheat: it does not run on Steam Deck',
  GameNotFunctionalOnDeck: 'Currently does not work on Steam Deck',
  VRGame: 'Needs a VR headset',
  SingleplayerGameplayRequiresOnlineConnectivity: 'Single-player needs an internet connection',
  ResumeFromSleepNotFunctional: 'May not resume correctly from sleep',
  ExternalControllersNotSupportedPrimaryPlayer: 'Does not support external controllers for the main player',
  NativeResolutionNotSupported: 'Does not support Steam Deck\u2019s native resolution, so the image may be slightly stretched or blurry',
  NativeResolutionNotDefault: 'Supports Steam Deck\u2019s resolution but does not use it by default',
}

/** "#SteamDeckVerified_TestResult_InterfaceTextIsNotLegible" → testo leggibile */
export function deckText(token) {
  const k = String(token ?? '').replace(/^#?SteamDeckVerified_TestResult_/, '').replace(/^#/, '')
  if (TEXT[k]) return TEXT[k]
  const w = k.replace(/_/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').trim().toLowerCase()
  return w ? w[0].toUpperCase() + w.slice(1) : ''
}

/** risposta di Steam → { cat, notes: [{ k, t }] }: cat 0 sconosciuto, 1 non supportato, 2 giocabile, 3 verificato;
 *  k = tipo di nota di Steam (4 = ok, 3 = avviso, 2 = info, 1 = problema) */
export function parseDeck(j) {
  const r = j?.results
  if (!r || typeof r !== 'object') return null
  const cat = Number(r.resolved_category) || 0
  const notes = (Array.isArray(r.resolved_items) ? r.resolved_items : [])
    .map((x) => ({ k: Number(x?.display_type) || 0, t: deckText(x?.loc_token) }))
    .filter((n) => n.t)
  return { cat: Math.max(0, Math.min(3, cat)), notes }
}

export async function fillDeck(items, max = 40) {
  const now = today()
  const old = (at) => !at || (Date.parse(now) - Date.parse(at)) / 864e5 > STALE_DAYS
  // prima i giochi da giocare (backlog, wishlist, forse), poi gli altri
  const rank = (i) => (['backlog', 'wishlist', 'maybe', 'playing', 'never'].includes(i.status) ? 0 : 1)
  const todo = Object.values(items).filter((i) => i.kind === 'game' && !i.deleted && i.ext?.steamAppId && old(i.deck?.at))
    .sort((a, b) => rank(a) - rank(b) || (a.deck ? 1 : 0) - (b.deck ? 1 : 0))
  const patch = {}
  for (const i of todo.slice(0, max)) {
    const r = await fetch(URL_(i.ext.steamAppId), { headers: { accept: 'application/json' } }).catch(() => null)
    if (!r) break
    if (r.status === 429) break // troppe richieste: si riprende dopo
    if (!r.ok) continue
    const d = parseDeck(await r.json().catch(() => null))
    if (d) patch[i.id] = { ...i, deck: { ...d, at: now } }
  }
  return { patch, left: Math.max(0, todo.length - max) }
}
