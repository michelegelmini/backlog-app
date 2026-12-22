// Modello dati di Backlog. Codice puro: usato sia dall'app sia dal Worker.

export type Kind = 'game' | 'film' | 'series'
export type Platform = 'steam' | 'ps5' | 'ps4' | 'switch' | 'pc' | 'other'
// backlog = da giocare/guardare; playing = in corso; done = finito; dropped = abbandonato;
// wishlist = non ancora mio; hidden = non mi interessa (strumenti, demo, regali mai voluti)
export type Status = 'backlog' | 'playing' | 'done' | 'dropped' | 'wishlist' | 'hidden'

export interface Item {
  id: string // es. steam-570, psn-PPSA01234_00, film-1690, man-k3j2
  kind: Kind
  title: string
  platform?: Platform // per i giochi
  service?: string // per film e serie: Netflix, Cinema, Prime Video…
  status: Status
  statusByUser?: boolean // true se lo stato l'ha scelto Michele: gli import non lo toccano più
  minutes?: number // tempo di gioco totale (dagli import o a mano)
  lastPlayed?: string // AAAA-MM-GG
  cover?: string // https
  year?: number // anno di uscita
  genres?: string[]
  rating?: number // 1–10
  notes?: string
  addedAt: string // AAAA-MM-GG
  startedAt?: string
  finishedAt?: string
  ep?: { seen: number; total?: number } // serie
  runtime?: number // minuti, film
  queue?: number // posizione nella coda "Up next" (più basso = prima)
  ext?: { steamAppId?: number; psnTitleId?: string; psnConceptId?: number; itunesId?: number; psPlus?: boolean }
  deleted?: boolean // rimosso (resta come segnaposto per la sincronizzazione)
  t: number // ultimo aggiornamento (ms), per la sincronizzazione: vince il più recente
}

// istantanea giornaliera dei minuti per gioco (Steam e PSN danno solo il totale)
export interface Snapshot {
  date: string // AAAA-MM-GG
  minutes: Record<string, number> // id → minuti totali in quel giorno
}

export interface Settings {
  steamId?: string // SteamID64 o vanity (zenmich)
  psnUser?: string
  lastImport?: { steam?: string; psn?: string } // ISO
}
