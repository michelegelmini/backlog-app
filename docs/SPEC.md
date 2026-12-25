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

## Correzioni di Michele (22/12)
- PSN: niente doppioni. Lo stesso gioco arriva sia dalla cronologia (con le ore) sia dalla libreria acquistata/PS Plus (senza ore): si tiene una voce sola per titolo, quella con le ore, prendendo la copertina dall'altra. Al prossimo import PSN i doppioni già entrati spariscono (solo quelli senza ore e senza una scelta di Michele).
- PSN: le app multimediali (YouTube, Netflix, Spotify, Disney+, ecc.) non sono giochi e non si importano.
- PSN: PS4/PS5 si riconosce dal codice del titolo (CUSA = PS4, PPSA = PS5).
- PSN (23/12, dai dati veri: 110 voci per ~62 giochi): i doppioni si uniscono prima per codice del titolo (CUSA…/PPSA…), poi per titolo (anche "It Takes Two PS4™ e PS5™" = "It Takes Two"). Titoli mostrati senza ™ ® e senza "(PlayStation®5)". Via anche i contenuti extra (es. "Contenuti extra", colonne sonore, temi). Ogni import PSN manda tutta la libreria: un titolo psn- che non arriva più si toglie, salvo quelli a cui Michele ha dato uno stato.

## Generi, piattaforme, voti (23/12, richieste di Michele)
- Colori per famiglia di piattaforma: PC/Steam verde (stile Xbox), PlayStation blu, Nintendo rosso.
- Generi dallo Steam Store (anche per i giochi PS, cercando lo stesso titolo su Steam); filtro per genere in libreria e ore per genere nelle statistiche.
- Steam: ore su Steam Deck separate da quelle su PC (`playtime_deck_forever`), anche per anno (istantanee con chiave `<id>#deck`).
- Nintendo per ora a mano (pochi giochi); niente API ufficiale.
- Voto dei giochi: qualità 0–10 da 5 criteri (Gameplay, Storia, Mondo/atmosfera, Audio, Tecnica) da 1 a 5 con mezzi punti, pesati per tipo di gioco; correzione a pelle al massimo ±0,5 con nota. Il prezzo NON entra nel voto: ore per € solo come informazione. Etichette: Storia finita, Lo rigiocherei, Lo consiglierei. I voti dei vecchi fogli non sono definitivi: vanno nelle note.
- Film: voto unico 1–10.
- Import da file JSON (Settings): aggiorna i titoli già presenti (stesso tipo e titolo, anche con nomi alternativi `aka`), crea gli altri; rifarlo non crea doppioni. Il file con i dati di Michele sta fuori dal repository.
- Film e serie: "Where to watch" con link diretti da Streaming Availability (Movie of the Night, chiave gratuita in Settings, paese IT). Michele sceglie i suoi abbonamenti; ogni notte si ricontrollano i titoli da vedere collegati e i nuovi arrivi sui suoi servizi diventano avvisi (banner in libreria; canale di notifica da decidere con lui).
- Notifiche (scelta di Michele 23/12): notifiche Apple dell'app vera (APNs), non notifiche web né Todoist. Chiave .p8 + Key ID + Team ID incollati in Settings (salvati come segreto, mai restituiti); i dispositivi si registrano dall'app ("Turn on for this device"). Le build col cavo usano i server di prova di Apple (sandbox), TestFlight/App Store quelli veri: l'app lo legge dal suo profilo.

## Regole di Michele del 23/12
- Ogni titolo deve avere un'immagine: mai l'iniziale su sfondo neutro. Film e serie: locandina (catalogo streaming, Apple TV, Wikipedia); giochi: Steam o Wikipedia. Va bene qualsiasi locandina, purché del film giusto. Ricerca automatica ogni notte e col pulsante Settings → Covers.
- Streaming: si segnala solo quando un titolo è in streaming in Italia con un abbonamento (incluso, gratis o canale aggiuntivo), su qualsiasi servizio. Noleggio e acquisto non si segnalano. I suoi abbonamenti servono solo a metterli per primi.
- Film e serie da vedere si collegano da soli al catalogo (stesso titolo, anno ±1; tra schede uguali quella con più opzioni). Pagina Wishlist: Streaming now, Rent or buy only, Not available in Italy, Not checked yet; poi i giochi in wishlist.
- Smistamento (Games to sort): ogni gioco mostra generi, descrizione breve e trailer (molti arrivano da Humble Choice e non li conosce). Dati da Steam Store, Wikipedia per i giochi non su Steam; prima i giochi da smistare.
- Trailer a portata di clic per giochi e film da vedere: video di Steam se c'è, altrimenti ricerca su YouTube.
- Le schede si chiudono con lo swipe verso il basso e non devono mai scorrere di lato.
- Ore per periodo: un titolo che compare per la prima volta in un'istantanea è la base di partenza, non gioco di quel giorno (a meno che sia un gioco nuovo da una fonte già importata). Salti oltre 20 ore al giorno si scartano. Bug del 23/12: tutte le ore della vita erano finite in dicembre 2026.
- Stats: per gli anni senza istantanee si mostrano i giochi aperti nell'anno (ultima partita) con le ore totali, dichiarate come totali.
- CORREZIONE di Michele (23/12) alla regola "non inventare ore": per gli anni prima delle istantanee le ore per mese si STIMANO a spanne dalle date della dashboard (ogni gioco dalla fine del precedente alla sua fine, ore totali spalmate sui giorni). Solo giochi con inizio o fine in quell'anno. Le stime sono sempre dichiarate (~, "partly estimated"); dalla prima istantanea valgono le misure vere.
- Smistamento: scelta di mezzo "Not sure" (stato `maybe`, filtro nella libreria).
- AVVISO HORROR: Michele non gestisce horror e splatter (il massimo è stato The Last of Us Parte I). Fonti in ordine: tag degli utenti di Steam (SteamSpy), elenco di titoli noti (horror, cupi, sicuri), parole nella descrizione. Ogni gioco con parole da horror nel titolo, nei generi o nella descrizione mostra un avviso rosso ("Likely horror") o arancione ("Could be dark or scary") nello smistamento e nella scheda.
- Smistamento stile Tinder: swipe a destra = Want to play, a sinistra = Not interested; tre pulsanti grandi fissi in basso (Not interested, Not sure al centro, Want to play); le altre scelte (Up next, Playing now, Finished, Dropped, Decide later) piccole sotto la scheda.
- AVVISO SOLO MULTIPLAYER (23/12): giochi solo online (senza Single-player tra le categorie di Steam, o noti come tali) hanno un avviso arancione. Con campagna, storia o co-op narrativo (It Takes Two, Call of Duty) niente avviso.
- Valutazione degli utenti nello smistamento e nella scheda: Steam (conteggi SteamSpy, etichette con le soglie dello Store) o PlayStation Store (stelle) per i giochi solo PlayStation.
- Trailer: il primo del gioco su Steam (non l'ultimo, spesso di un'espansione); quando parte si vede intero, sopra i pulsanti.
- Anni 2018–2022: date di inizio e fine ricavate dal diagramma del vecchio foglio (PDF "Day", barre per gioco), allineate con la colonna "Tot days"; ore del foglio per i giochi senza ore importate. Stima: un gioco a cavallo di due anni conta solo i giorni dentro l'anno.
- Icona (23/12): scaffale di vetro con tre custodie (verde, blu, rossa che cade), versioni chiara, scura e tinted. Sorgenti in tools/icona/.
- Steam (24/12): Backlog decide le raccolte di Steam (tools/steam-sync.mjs). Import unico dalle vecchie raccolte: Finished → Played sempre; playing → Playing; MEH/Maybe → Not sure; Try → Want to play; Endless → Endless; Fuckingaround → Endless + Just for fun; nascosti → Not interested (solo se non smistati). Nuovo stato endless (+ fun).
- Organizzazione (24/12, Michele): sezioni separate per tipo nella barra (Games, Watch = film e serie, poi Books e Music), mai mischiate; ogni sezione con Up next / Discover / Library / Stats; Wrap unico dell'anno con pagine per sezione; Cinema tra i luoghi di visione. Fase 1 fatta (Games, Watch, Wrap). Prossime: Discover per Watch (priorità + suggerimenti simili), Books, Music.
- Discover di Watch (25/12): Prioritize (destra = Soon in coda, sinistra = Later) e For you con TMDB (simili ai titoli amati, niente horror, destra = wishlist, sinistra = Not interested). TMDB solo uso personale: per vendere serve licenza.
- Persone (25/12): il proprietario (chiave in SYNC_KEY_HASH) invita altre persone da Settings → People. Ognuna ha una chiave sua e un Durable Object suo (`u-<hash>`), con libreria separata; l'elenco (solo hash) sta in `sec:users` del proprietario. Le chiavi di Streaming Availability, TMDB e notifiche Apple sono quelle del proprietario. Il lavoro notturno gira per tutti. Settings → Sections spegne Games o Films & series (i dati restano).
- Watch → Discover → To sort (25/12): titoli proposti da fuori (es. raccolta Instagram "look"), status hidden + ext.toSort finché Michele non decide (Wishlist / Not for me / Already seen). Script tools/da-smistare.mjs. Niente horror (regola di Michele).
- Valore e costo per ora (25/12, richiesta di Michele "la cosa più elaborata possibile"): prezzo = `price` (euro pagati, a mano) se c'è, altrimenti `store.list` (prezzo pieno Steam Store italiano, centesimi, aggiornato ogni 45 giorni dal lavoro notturno, worker/prices.js). Stats → Value for money: valore della libreria, €/ora, mai giocati, gratis, fasce, migliori/peggiori, quasi a 1 €/ora, per piattaforma, confronto col cinema (4,75 €/ora). Nella scheda del gioco: costo per ora e ore mancanti per 1 €/ora.
- Saghe "da scoprire" (25/12): con la regola `sort` i titoli nuovi vanno in Discover → To sort (Tarantino con avvisi horror/violento, Ocean's, Bourne, MIB, Pianeta delle scimmie, Sherlock Holmes, Kingsman, Mad Max, Ghostbusters). Le Collections contano solo i titoli tenuti. Avviso `warn` (horror / very violent) su film e serie.
- Together (25/12): una lista condivisa per ogni persona invitata, salvata nell'oggetto del proprietario (tog:<id>). Watch → Up next → Me | Together; nella scheda "+ Together". "Watched" la segna vista insieme e, se il titolo è nella libreria di chi tocca, anche lì.
- Streaming Availability (25/12): piano gratuito = 1.000 richieste al MESE, poi blocco. Contatore nel server (motn:<mese>), lavoro notturno al massimo 20 al giorno e fermo a 700 al mese (prima il controllo della wishlist), ricerche a mano fino a 980. Uso visibile in Settings → Streaming. Caricamenti in blocco (saghe, liste) costano una richiesta per titolo: farli con giudizio.
- Righe film (25/12, Michele): play piccolo colorato col servizio (Disney+ gradiente verde acqua→blu, Netflix rosso, Paramount+ blu pieno, Prime azzurro), spento e sbiadito se solo su un servizio non suo (es. NOW), grigio se non in streaming; niente nome del servizio nel pulsante delle righe. Locandina alta come la riga. Collections con sfondo di locandine che si accende con i visti. Voti: ordine Rating in Library e Top rated in Stats.

- (25/12) Card di Discover (giochi e video): copertina a sinistra e titolo a destra, Trailer visibile senza scorrere, descrizione di 3 righe che si apre toccandola. Il numerino delle linguette non deve uscire dai bordi. Prime Video: sfondo blu molto scuro (#0f171e) e ▶ azzurro (#00a8e1).
- (25/12) Trailer di film e serie dentro l'app: il Worker trova il video (/api/trailer: trailer ufficiale da TMDB se c'è il token, altrimenti il primo risultato della ricerca YouTube, senza chiavi) e lo mostra in un riquadro con la pagina /api/player (https, pubblica, senza dati: serve perché YouTube rifiuta il player senza referrer, come nell'app nativa). Nell'app nativa i riquadri https sono permessi solo come sottoriquadri (CSP frame-src e decidePolicyFor).
- (25/12) Copertine prima dei testi: nelle griglie solo la copertina (voto ★ in alto, ore o stato in basso, titolo solo se manca l'immagine); righe dei film con locandina da 78px. Scheda del titolo: copertina grande al centro su sfondo sfocato, sotto pulsanti tutti uguali (cerchio + nome: ▶ servizio, Trailer, Wishlist o Up next, Lists).
- (25/12) I titoli da smistare (To sort) non compaiono in Hidden: hanno un filtro loro, To sort. Hidden = solo quelli scartati davvero.
- (25/12) Liste condivise (Watch → Up next → Shared lists): si creano anche senza invitati (+ New list, o Lists nella scheda), il proprietario le rinomina, sceglie con chi condividerle (Edit → Share with) e le cancella. Ogni invitato vede solo le liste in cui è. All'invito si crea da sola una lista col suo nome, se non è già in una lista.
- (25/12) Niente elementi da scorrere di lato: stato nella scheda e filtri della Library sono simboli tutti visibili con scritta piccola; le altre pillole vanno a capo.
- (25/12) Film e serie da vedere che ora non sono su nessun servizio di Michele: copertina in bianco e nero (in attesa dell'avviso).
- (25/12) Serie nella stessa sezione dei film (scelta di Michele), con Films | Series in Library. Episodi per stagione da TVmaze (gratis, senza chiavi): regola dei visti al primo collegamento (all, none, fino alla stagione n, tutte tranne l'ultima), poi gli episodi nuovi diventano avviso; lo stato non cambia mai da solo.
- (25/12) Saghe seguite (Knives Out): con il token TMDB, una volta a settimana i film nuovi della raccolta entrano in wishlist con avviso.
- (25/12) Risparmio Streaming Availability: avvisi con /changes (una richiesta ogni 25 cambi sui servizi di Michele) al posto di un controllo per titolo; ricontrollo singolo solo per i titoli toccati o fermi da 30 giorni; i To sort si collegano solo quando vanno in wishlist; serie e titoli già visti non usano più Streaming Availability per copertine e generi.
- (25/12 sera) Stile più vicino a Netflix: angoli meno arrotondati ovunque. Pulsanti sempre riconoscibili (bordo o pieno); i generi sono testo semplice, non pillole. Scelte secondarie (Tinder giochi, Already seen) come simboli.
- (25/12 sera) Serie: episodi segnabili uno per uno, anche in ordine sparso (epMap: per stagione stringa 0/1); elenco episodi con titoli da TVmaze e link diretto all'episodio da Streaming Availability (1 richiesta per serie, tenuti 30 giorni). Le serie si collegano allo streaming anche se viste o in corso (non le nascoste).
- (25/12) Funzioni ferme per il limite di Streaming Availability: clessidra ⏳ (titolo non ancora controllato = Checking soon; link diretti agli episodi in pausa). Si sbloccano da sole: massimo 20 richieste al giorno, a tranche.
- (25/12) Disponibilità in streaming da TMDB watch providers (dati JustWatch, gratis, col token di Michele): ogni 2 giorni per wishlist, in corso, serie e To sort; da lì copertine grigie e avvisi. Streaming Availability solo per i link diretti dei titoli che TMDB dà su un servizio di Michele (o mai visti da TMDB); senza link diretto il ▶ apre la pagina TMDB del titolo.
- (25/12) TMDB non toglie mai un link diretto già confermato da Streaming Availability (es. Ahsoka su Disney+): lo toglie solo Streaming Availability, quando /changes lo segnala uscito.
- (25/12) Toccando un avviso (notifica o riquadro New for you) si apre la scheda del titolo dentro l'app, non il sito del servizio.
- (25/12) Conta come guardabile solo ciò che è incluso nell'abbonamento (o gratis): i canali extra a pagamento (es. dentro Prime Video), il noleggio e l'acquisto no: copertina grigia e ▶ sbiadito.
- (25/12) Gli avvisi "is now streaming" arrivano solo per titoli visibili con i suoi abbonamenti o gratis (niente servizi che non ha, niente canali extra).
- (25/12) Library: titoli visti/finiti con copertina piena e spunta verde; da vedere/da giocare (backlog, wishlist, maybe, never, hidden, dropped) spenti. In corso: pieni senza spunta.
- (25/12) Ogni ▶ che porta a una piattaforma (scheda, Up next, Discover) usa i colori del servizio.
- (25/12) Discover (film, serie, giochi) è un minigioco a tutto schermo che si apre con Play: titolo grande in alto, copertina che dopo 3 s diventa il trailer muto in loop (video Steam o YouTube), info sul gradiente nero, ✕ / ? / ♥ in basso. Lo swipe vale solo dentro il gioco; fuori cambia scheda. 🔊 Trailer apre il trailer con l'audio.
- (25/12) Minigioco: quando parte il trailer il video si vede intero in 16:9 in alto e la descrizione completa sotto. Audio del trailer acceso di serie nell'app (🔊/🔇 in alto, ricordato); nel browser parte muto perché l'audio automatico è bloccato.
- (25/12) Steam Deck: verdetto di Valve (Verified/Playable/Unsupported) e tutte le note dei test, perché l'icona da sola inganna. Fonte: ajaxgetdeckappcompatibilityreport dello Store, ogni gioco Steam ricontrollato ogni 30 giorni (40 per chiamata, 3 giri a notte). Si vede nella scheda, nel minigioco, sulle copertine dei giochi (simbolo) e c'è l'ordine "Steam Deck" in Library.
- (25/12) Minigioco: il pulsante del trailer è rosso con ▶ bianco, al centro.
- (25/12) Steam Deck: in vista solo verdetto, blocchi (rosso) e avvisi (giallo); note verdi e informazioni dietro "All details".
- (25/12) Minigioco senza scatti: riquadro del video di altezza fissa fin dall'inizio (copertina intera su sfondo sfocato, poi trailer 16:9 in dissolvenza nello stesso riquadro); pulsante trailer rosso al centro in basso sul riquadro; le informazioni sotto non si muovono.
- (25/12) Play on Apple TV (solo app iPhone e Mac): pulsante "Apple TV" nella scheda di film e serie guardabili coi suoi abbonamenti; accende l'Apple TV e apre il link diretto del servizio (protocollo Companion, come pyatv; non ufficiale, solo uso personale). Due Apple TV (salotto e camera): si sceglie, si ricorda l'ultima. Abbinamento in Settings → Apple TV col codice sulla TV; credenziali solo nel Portachiavi. Codice riutilizzabile in native/App/AppleTV (anche per easyPod); prova senza TV: tools/atv.
- (25/12) Episodi delle serie con l'immagine di anteprima (TVmaze, gratis, nella stessa richiesta dell'elenco).
