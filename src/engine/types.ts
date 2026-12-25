// Modello dati di Backlog. Codice puro: usato sia dall'app sia dal Worker.

export type Kind = 'game' | 'film' | 'series'
export type Platform = 'steam' | 'ps5' | 'ps4' | 'switch' | 'pc' | 'other'
// backlog = da giocare/guardare; playing = in corso; done = finito; dropped = abbandonato;
// maybe = non so se ci giocherò (smistamento, scelta di mezzo); endless = gioco senza fine che riapro ogni tanto (Factorio, Cities: Skylines), con fun = solo cazzeggio; wishlist = non ancora mio; hidden = non mi interessa (strumenti, demo, regali mai voluti)
export type Status = 'backlog' | 'maybe' | 'endless' | 'playing' | 'done' | 'dropped' | 'wishlist' | 'hidden'

export interface Item {
  id: string // es. steam-570, psn-PPSA01234_00, film-1690, man-k3j2
  kind: Kind
  title: string
  platform?: Platform // per i giochi
  service?: string // per film e serie: Netflix, Cinema, Prime Video…
  status: Status
  statusByUser?: boolean // true se lo stato l'ha scelto Michele: gli import non lo toccano più
  minutes?: number // tempo di gioco totale (dagli import o a mano)
  store?: { list?: number; now?: number; at: string; free?: boolean; gone?: boolean } // prezzo pieno e attuale sullo Steam Store italiano, in centesimi
  lastPlayed?: string // AAAA-MM-GG
  cover?: string // https
  year?: number // anno di uscita
  genres?: string[]
  about?: string // descrizione breve (Steam Store o Wikipedia), testo semplice
  trailer?: string // video del trailer (https, Steam)
  deck?: { cat: number; notes: { k: number; t: string }[]; at: string } // Steam Deck: 0 ?, 1 Unsupported, 2 Playable, 3 Verified; note dei test (k: 4 ok, 3 avviso, 2 blocco, 1 informazione)
  modes?: string[] // categorie dello Store di Steam (Single-player, Online PvP…)
  reviews?: { desc: string; pct: number; n: number; src: string } // valutazione degli utenti (Steam)
  stags?: string[] // tag degli utenti di Steam (SteamSpy), per l'avviso horror
  warn?: 'horror' | 'gore' // avviso per film e serie: horror, o molto violento/splatter
  sagas?: string[] // saghe (Collections) di film e serie, id in src/engine/sagas.ts
  fun?: boolean // con status endless: "Just for fun" (cazzeggio)
  rating?: number // 1–10
  notes?: string
  addedAt: string // AAAA-MM-GG
  startedAt?: string
  finishedAt?: string
  ep?: { seen: number; total?: number } // serie
  seasons?: number[] // serie: episodi usciti per stagione (TVmaze)
  epMap?: Record<number, string> // serie: episodi visti uno per uno, per stagione ('0110')
  next?: { date: string; s: number; e: number } // serie: prossimo episodio annunciato
  runtime?: number // minuti, film
  queue?: number // posizione nella coda "Up next" (più basso = prima)
  ext?: { steamAppId?: number; psnTitleId?: string; psnConceptId?: number; itunesId?: number; psPlus?: boolean; genresTried?: string; motnId?: string; coverTried?: string; motnTried?: string; infoTried?: string; tagsTried?: string; steamMatch?: number; trailerV?: number; trailerTried?: string; extraTried?: string; rtTried?: string; wiTried?: string; later?: string; tmdbId?: number; toSort?: string; tvmazeId?: number; tvq?: string; tmdbWatchAt?: string; tmdbV?: number; seenRule?: unknown; showTried?: string }
  watch?: { at: string; opts: { service: string; name: string; type: string; link: string }[] } // dove vederlo (film e serie)
  byDevice?: { deck?: number } // Steam: minuti su Steam Deck (il resto è PC)
  score?: Score // voto per criteri (giochi): rating ne è il risultato
  tags?: Tag[]
  price?: number // euro pagati (solo per il valore, non entra nel voto)
  deleted?: boolean // rimosso (resta come segnaposto per la sincronizzazione)
  t: number // ultimo aggiornamento (ms), per la sincronizzazione: vince il più recente
}

export type GameType = 'narrative' | 'openworld' | 'action' | 'puzzle' | 'multiplayer'
export type Criterion = 'gameplay' | 'story' | 'world' | 'audio' | 'tech'
// ogni criterio da 1 a 5 (mezzi punti ammessi); gut = correzione a pelle, al massimo ±0,5, con nota
export interface Score { type: GameType; v: Partial<Record<Criterion, number>>; gut?: number; gutNote?: string }
export type Tag = 'story' | 'replay' | 'recommend'

// istantanea giornaliera dei minuti per gioco (Steam e PSN danno solo il totale)
export interface Snapshot {
  date: string // AAAA-MM-GG
  minutes: Record<string, number> // id → minuti totali in quel giorno
}

export interface Settings {
  steamId?: string // SteamID64 o vanity (zenmich)
  psnUser?: string
  lastImport?: { steam?: string; psn?: string } // ISO
  sections?: ('games' | 'watch')[] // sezioni accese (vuoto = tutte)
  sagaWatch?: string[] // saghe con l'avviso per i film nuovi (TMDB)
  services?: string[] // abbonamenti di Michele (id di Streaming Availability: netflix, disney…)
  alerts?: { id: string; title: string; service: string; link: string; at?: string; text?: string }[] // nuovi arrivi sui suoi servizi
}
