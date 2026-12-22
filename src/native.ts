// Ponte con l'app per iPhone e Mac (cartella native/). Nel sito `isNative` è false già in compilazione, quindi non cambia nulla.
export const isNative = import.meta.env.MODE === 'native'

type Request = { type: 'saveFile'; name: string; content: string }
interface Bridge { webkit?: { messageHandlers?: { backlog?: { postMessage: (m: Request) => Promise<unknown> } } } }

function call(m: Request): Promise<unknown> {
  const h = (window as unknown as Bridge).webkit?.messageHandlers?.backlog
  return h ? h.postMessage(m) : Promise.reject(new Error('Native app not available'))
}

/** Condividi/salva su iPhone, finestra Save su Mac */
export const nativeSaveFile = (name: string, content: string) => call({ type: 'saveFile', name, content })
