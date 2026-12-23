# App per iPhone e Mac

Un solo progetto Swift (`native/`, target unico iOS + macOS, Mac Intel e Apple) che contiene l'app web compilata. Stesso guscio di Bilancio (`bilancio-app`, branch `app-native`), senza login Google: Backlog usa solo la chiave di sincronizzazione.

## Come funziona
- `npm run build:native` compila l'app web in `native/web` (mode `native`: senza service worker). I file stanno **dentro** l'app, quindi **le modifiche all'app web arrivano nelle app solo con una nuova build**. Il Worker (API, import notturni) resta su Cloudflare e serve sia il sito sia le app.
- `WebFiles.swift` serve quei file con lo schema `backlog-app://` e la CSP (immagini https per le copertine, chiamate https al server).
- Nessun dato personale nel codice: al primo avvio si incolla in Settings il link di collegamento `https://<server>/#sync=<chiave>`, che dà all'app indirizzo del server e chiave (salvati solo sul dispositivo). Il Worker accetta chiamate dall'origine `backlog-app://app` (CORS in `worker/index.js`).
- `FileSaver.swift`: backup JSON (Save su Mac, foglio di condivisione su iPhone). Ponte JS: `src/native.ts`.
- Su Mac ⌘N apre "Add". Icone: `npm run icons:native` (rigenera anche quelle del sito).
- `SelfTest.swift` esiste solo nelle build Debug (prova con i dati demo), mai in quella inviata.

## Build e TestFlight
Workflow `.github/workflows/app-nativa.yml` (Actions → "App iPhone e Mac" → Run workflow). Con `prova` apre l'app su Mac e nel simulatore con i dati demo e salva immagini ed esito; senza `prova` firma e invia a TestFlight iOS e macOS. Non parte ai push.
- Le build TestFlight scadono dopo 90 giorni: il workflow riparte da solo ogni due mesi.
- I Mac di GitHub consumano la quota gratuita comune a tutti i repository (dic 2026: circa 190 minuti al mese): una build a fine giro di modifiche.
- Segreti: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`, `APPLE_TEAM_ID` (gli stessi delle altre app).

## Configurazione iniziale (una volta)
1. developer.apple.com/account → Identifiers → + → App IDs → App → Explicit `it.michelegelmini.backlog` → Register.
2. App Store Connect → Apps → + → New App, piattaforme **iOS e macOS**, stesso bundle ID, SKU `backlog`.
3. I quattro segreti nel repository.
4. Dopo la prima build: TestFlight → Internal Testing → gruppo con "Enable automatic distribution".

## Per un'eventuale versione pubblica (da valutare)
Già pronto: niente dati o account nel codice, server indicato dall'utente. Mancherebbero: account per più utenti invece della chiave unica, informativa privacy, licenze dei dati (PSN non ufficiale, TMDB/iTunes), funzioni da app vera oltre al sito (widget, notifiche).

## Notifiche (dal 23/12)
- `native/App/Push.swift`: permesso, token del dispositivo, apertura del link toccando l'avviso. Entitlement `aps-environment` in `iOS.entitlements` e `Mac.entitlements` (Xcode mette "production" da solo nelle build per TestFlight).
- Il server (`worker/apns.js`) firma il token JWT con la chiave .p8 e invia a Apple.
