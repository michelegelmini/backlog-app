// Ponte con l'app per iPhone e Mac (cartella native/). Nel sito `isNative` è false già in compilazione, quindi non cambia nulla.
export const isNative = import.meta.env.MODE === 'native'

type Request = { type: 'saveFile'; name: string; content: string } | { type: 'pushEnable' } | { type: 'pendingItem' }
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
