// Compatibilità con Steam Deck, dalla stessa fonte della pagina dello Store (senza chiave):
// verdetto (Verified, Playable, Unsupported, Unknown) e le singole note dei test di Valve,
// perché l'icona da sola inganna (spesso "Playable" vuol dire solo testo un po' piccolo).
import { today } from '../src/engine/merge'

const STALE_DAYS = 30
const URL_ = (id) => `https://store.steampowered.com/saleaction/ajaxgetdeckappcompatibilityreport?nAppID=${id}&l=english`

// testi inglesi ufficiali dello Store (25/12/2026); una nota nuova si legge dal suo nome
const TEXT = {
  DefaultControllerConfigFullyFunctional: 'All functionality is accessible when using the default controller configuration',
  ControllerGlyphsMatchDeckDevice: 'This game shows Steam Deck controller icons',
  DefaultConfigurationIsPerformant: 'This game\'s default graphics configuration performs well on Steam Deck',
  InterfaceTextIsLegible: 'In-game interface text is legible on Steam Deck',
  DefaultControllerConfigNotFullyFunctional: 'Some functionality is not accessible when using the default controller configuration, requiring use of the touchscreen or virtual keyboard, or a community configuration',
  ControllerGlyphsDoNotMatchDeckDevice: 'This game sometimes shows mouse, keyboard, or non-Steam-Deck controller icons',
  DefaultConfigurationIsNotPerformant: 'This game requires manual configuration of graphics settings to perform well on Steam Deck',
  TextInputDoesNotAutomaticallyInvokesKeyboard: 'Entering some text requires manually invoking the on-screen keyboard',
  InterfaceTextIsNotLegible: 'Some in-game text is small and may be difficult to read',
  NativeResolutionNotSupported: 'This game doesn\'t support Steam Deck\'s native display resolution and may experience degraded performance',
  NativeResolutionNotDefault: 'This game supports Steam Deck\'s native display resolution but does not set it by default and may require you to configure the display resolution manually',
  DisplayOutputHasNonblockingIssues: 'This game has minor graphics/display issues on Steam Deck',
  AudioOutputHasNonblockingIssues: 'This game has minor audio issues on Steam Deck',
  DeviceCompatibilityWarningsShown: 'This game displays compatibility warnings when running on Steam Deck, but runs fine',
  LauncherInteractionIssues: 'This game\'s launcher/setup tool may require the touchscreen or virtual keyboard, or have difficult to read text',
  VideoPlaybackHasNonblockingIssues: 'Some in-game movie content may be missing or have playback issues',
  GameOrLauncherDoesntExitCleanly: 'This game does not exit cleanly and may require you to manually quit via the Steam overlay',
  AuxFunctionalityNotAccessible_MapEditor: 'Some auxiliary functionality is not accessible on Steam Deck: map editor',
  MultiWindowAppAutomaticallySetsFocus: 'This game uses multiple windows and may require you to focus the appropriate windows manually via the Steam overlay',
  DisplayOutputNotCorrectlyScaled: 'This game is incorrectly scaled on Steam Deck and may require you to configure the display resolution manually',
  ResumeFromSleepNotFunctional: 'This game may experience temporary issues after sleeping on Steam Deck',
  GamepadNotEnabledByDefault: 'This game requires manually enabling controller support using in-game settings',
  CloudSavesNotEnabledByDefault: 'This game requires manually enabling Steam Cloud support for saved games using in-game settings',
  NotFullyFunctionalWithoutExternalKeyboard: 'Parts of this game would benefit from using an external keyboard',
  NotFullyFunctionalWithoutExternalWebcam: 'This game requires certain external devices: Webcam',
  NotFullyFunctionalWithoutExternalUSBGuitar: 'This game requires certain external devices: USB Guitar',
  SteamOSDoesNotSupport: 'Valve is still working on adding support for this game on Steam Deck',
  SteamOSDoesNotSupport_VR: 'Steam Deck does not support VR games',
  SteamOSDoesNotSupport_Software: 'This is a Software title and is not supported on Steam Deck',
  SteamOSDoesNotSupport_Retired: 'This game has been retired or is no longer in a playable state and is not supported on Steam Deck',
  SteamOSDoesNotSupport_OperatingSystem: 'This game requires an operating system that is not currently supported on Steam Deck',
  UnsupportedAntiCheat_Other: 'This game is unsupported on Steam Deck due to use of an unsupported anti-cheat or multiplayer service',
  UnsupportedAntiCheatConfiguration: 'This game\'s anti-cheat is not configured to support Steam Deck',
  UnsupportedGraphicsPerformance: 'This game\'s graphics settings cannot be configured to run well on Steam Deck',
  FirstTimeSetupRequiresActiveInternetConnection: 'This game\'s first-time setup requires an active Internet connection',
  SingleplayerGameplayRequiresActiveInternetConnection: 'Singleplayer gameplay requires an active Internet connection',
  CrossPlatformCloudSavesNotSupported: 'This game does not support cross-platform saved games',
  ExternalControllersNotSupportedPrimaryPlayer: 'This game does not default to external Bluetooth/USB controllers on Deck, and may require manually switching the active controller via the Quick Access Menu',
  ExternalControllersNotSupportedLocalMultiplayer: 'This game does not support external Bluetooth/USB controllers on Deck for local multiplayer',
  SimultaneousInputGyroTrackpadFriendly: 'This game supports using the gyro/trackpad in mouse mode for camera controls with gamepad controls for movement',
  HDRMustBeManuallyEnabled: 'This game supports HDR but it must be manually enabled using in-game settings',
}

/** "#SteamDeckVerified_TestResult_InterfaceTextIsNotLegible" → testo leggibile */
export function deckText(token) {
  const k = String(token ?? '').replace(/^#?SteamDeckVerified_TestResult_/, '').replace(/^#/, '')
  if (TEXT[k]) return TEXT[k]
  const w = k.replace(/_/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').trim().toLowerCase()
  return w ? w[0].toUpperCase() + w.slice(1) : ''
}

/** risposta di Steam → { cat, notes: [{ k, t }] }: cat 0 sconosciuto, 1 non supportato, 2 giocabile, 3 verificato;
 *  k = tipo di nota di Steam (4 = ok, 3 = avviso, 2 = blocco: non funziona, 1 = informazione che non pesa sul verdetto) */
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
  return { patch, left: todo.length - Object.keys(patch).length }
}
