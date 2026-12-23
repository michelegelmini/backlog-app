# Backlog – istruzioni di progetto per Claude Code

Libreria personale di Michele per giochi (Steam, PS5/PS4, poi Switch), film e serie: stati, coda "Up next", ore giocate, statistiche e Wrap annuale tipo Spotify. Sostituisce la Watchlist in Promemoria. Progetto gemello di `podcast-app` (stesso hosting e stessa sincronizzazione).

Leggi prima: `docs/SPEC.md` (cosa fa e decisioni prese), `docs/PIANO.md` (fasi e stato), `docs/SETUP.md` (messa online e chiavi), `docs/APP_NATIVA.md` (app per iPhone e Mac).

## Come lavorare con l'utente
- Italiano, risposte brevi e per punti. L'utente è smanettone ma non sviluppatore.
- Interfaccia dell'app in **inglese**; documenti e commenti nel codice in italiano.
- Nelle guide passo passo: nomi di menu e pulsanti in inglese, come li vede sui suoi dispositivi, verificati sulla versione attuale del sito.
- Le correzioni dell'utente diventano regole in `docs/SPEC.md`.

## Stack
- Vite + React + TypeScript, PWA (vite-plugin-pwa). Hosting: **Cloudflare Workers** con asset statici (Workers Builds collegato a GitHub: push su `main` = pubblicazione). Config in `wrangler.jsonc` (`name` = nome del progetto nella dashboard).
- `worker/index.js`: rotte `/api/*` (tutte protette dalla chiave di sincronizzazione, Bearer; in `wrangler.jsonc` c'è solo lo SHA-256) e `scheduled()` notturno (cron 04:00 UTC): import Steam + PSN e istantanea delle ore.
- `worker/state.js`: Durable Object SQLite `BacklogState` (un solo oggetto "michele"): `i:<id>` titoli, `st` impostazioni, `snap:<data>` istantanee, `sec:*` credenziali (chiave Steam, refresh token PSN), mai restituite all'app.
- `worker/steam.js` (Web API ufficiale, GetOwnedGames con i giochi mai aperti), `worker/psn.js` (psn-api, non ufficiale: giochi giocati con ore + libreria acquistata), `worker/search.js` (ricerca senza chiavi: Steam Store per i giochi, iTunes Search per film e serie).
- `native/`: app per iPhone e Mac (guscio Swift con l'app web dentro, come Bilancio). Build solo dal workflow "App iPhone e Mac", a mano.
- `src/engine/`: logica pura condivisa da app e Worker, coperta da test (Vitest). Ogni bug di logica diventa un test.

## Regole
- Lo stato scelto da Michele (`statusByUser`) non viene mai cambiato dagli import.
- Steam e PSN danno solo le ore totali: le ore per periodo vengono dalle differenze tra istantanee giornaliere. Per il periodo prima delle istantanee si fa solo una stima dichiarata dalle date della dashboard (vedi docs/SPEC.md).
- Niente chiavi o token nel repository o in chat. NPSSO e chiave Steam si incollano solo in Settings dell'app; la chiave di sincronizzazione sta in `SYNC-KEY.txt` (fuori da git) sul Mac.
- I titoli importati non si cancellano (tornerebbero col prossimo import): si nascondono con lo stato `hidden`.
- Niente dati o account di Michele nel codice (indirizzo del server e chiavi si inseriscono dall'app): serve anche per un'eventuale versione pubblica.
- Prima di ogni push: `npx tsc -b`, `npm test`, `npm run build`.
- Prova locale con dati finti: `npm run dev` e apri `/?demo` (anche `&tab=stats|wrap|settings`).
