# SPEC – Backlog

## Cosa fa
- Libreria unica: giochi (Steam, PS5, PS4; Switch più avanti), film, serie.
- Stati: Backlog, Playing/Watching, Finished, Dropped, Wishlist, Not interested (hidden). "Never opened" = gioco in backlog con 0 minuti.
- Coda "Up next" ordinata (campo `queue`).
- Smistamento ("Sort your games"): i giochi importati non ancora decisi da Michele, uno alla volta.
- Statistiche per anno: ore per mese e per piattaforma, più giocati, finiti, backlog, mai aperti.
- Wrap annuale: ore, gioco dell'anno, piattaforma preferita, mese più intenso, genere, bilancio del backlog, film e serie.

## Fonti
- Steam: Web API ufficiale (`IPlayerService/GetOwnedGames`, `include_played_free_games`), profilo `zenmich`. Serve "Game details" pubblico.
- PSN: psn-api (non ufficiale). `getUserPlayedGames` (ore, ultima partita) + `getPurchasedGames` (libreria, anche mai aperti e PS Plus). Account TheMich_AB, cronologia di gioco visibile a tutti. Si usa il codice NPSSO una volta, poi solo il refresh token rinnovato a ogni import.
- Ricerca: Steam Store search (giochi), iTunes Search (film e serie, Italia). Nessuna chiave.

## Decisioni (registro)
- 21/12/2026: un'unica app per giochi e film/serie, sostituisce la Watchlist di Promemoria. Nome: **Backlog** (confermato 22/12).
- 22/12/2026: backlog = soprattutto i giochi posseduti mai aperti (libreria Steam grande, vari giochi PS pronti). Switch dopo (gioca poco). Film e serie partono da zero.
- 22/12/2026: hosting e sincronizzazione come podcast-app (Worker + Durable Object + chiave), niente Firebase. Dati non cifrati: non sensibili.
- Lo stato scelto a mano non viene toccato dagli import; un gioco in backlog automatico che accumula ore diventa "Playing".
- Al primo import: 0 minuti → Backlog (mai aperto); giocato negli ultimi 30 giorni → Playing; altrimenti Backlog da smistare.
- 22/12/2026: Backlog diventa anche app vera per iPhone e Mac (Intel compreso), con lo stesso guscio di Bilancio. Dopo l'uso reale si valuta se pubblicarla (senza i dati di Michele) o tenerla privata.
