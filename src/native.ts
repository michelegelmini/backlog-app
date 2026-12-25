// Ponte con l'app per iPhone e Mac (cartella native/). Nel sito `isNative` è false già in compilazione, quindi non cambia nulla.
export const isNative = import.meta.env.MODE === 'native'

type Request = { type: 'saveFile'; name: string; content: string } | { type: 'pushEnable' } | { type: 'pendingItem' }
  | { type: 'atvList' } | { type: 'atvDiscover' } | { type: 'atvPairBegin'; name: string } | { type: 'atvPairFinish'; pin: string; label: string }
  | { type: 'atvRemove'; name: string } | { type: 'atvRename'; name: string; label: string } | { type: 'atvPlay'; name: string; url: string }
interface Bridge { webkit?: { messageHandlers?: { backlog?: { postMessage: (m: Request) => Promise<unknown> } } } }

function call(m: Request): Promise<unknown> {
  const h = (window as unknown as Bridge).webkit?.messageHandlers?.backlog
  return h ? h.postMessage(m) : Promise.reject(new Error('Native app not available'))
}

/** Condividi/salva su iPhone, finestra Save su Mac */
export const nativeSaveFile = (name: string, content: string) => call({ type: 'saveFile', name, content })

export interface PushReg { token: string; env: 'development' | 'production'; platform: 'ios' | 'macos'; topic: string }
/** Notifiche Apple: chiede il permesso e restituisce il token del dispositivo */
export const nativePushEnable = () => call({ type: 'pushEnable' }) as Promise<PushReg>

/** Titolo dell'avviso toccato ad app chiusa (null se nessuno) */
export const nativePendingItem = () => (isNative ? (call({ type: 'pendingItem' }) as Promise<string | null>).catch(() => null) : Promise.resolve(null))

// Apple TV di casa (native/App/AppleTV): le credenziali restano nel Portachiavi, qui solo nomi
export interface ATV { name: string; label: string }
export interface ATVFound { name: string; model: string; paired: boolean }
export const atvList = () => (isNative ? (call({ type: 'atvList' }) as Promise<ATV[]>).catch(() => []) : Promise.resolve([] as ATV[]))
export const atvDiscover = () => call({ type: 'atvDiscover' }) as Promise<ATVFound[]>
export const atvPairBegin = (name: string) => call({ type: 'atvPairBegin', name })
export const atvPairFinish = (pin: string, label: string) => call({ type: 'atvPairFinish', pin, label })
export const atvRemove = (name: string) => call({ type: 'atvRemove', name })
export const atvRename = (name: string, label: string) => call({ type: 'atvRename', name, label })
export const atvPlay = (name: string, url: string) => call({ type: 'atvPlay', name, url })
