# SETUP – messa online (una volta)

1. **Cloudflare** (come per Podcast): dashboard → Workers & Pages → Create → Import a repository → `michelegelmini/backlog-app`. Il nome del progetto deve essere quello in `wrangler.jsonc` (`backlog-miq29h64`). Build command `npm run build`, deploy command `npx wrangler deploy`.
2. **Collega i dispositivi**: apri `https://<indirizzo del Worker>/#sync=<chiave>` (la chiave è in `SYNC-KEY.txt` sul Mac) su Mac e iPhone, poi su iPhone Share → Add to Home Screen.
3. **Steam**: con il login Steam vai su https://steamcommunity.com/dev/apikey, scrivi un nome di dominio qualsiasi (va bene l'indirizzo del Worker), accetta i termini, Register. Copia la chiave (32 caratteri) in Settings → Steam → Steam Web API key, profilo `zenmich`, Save, poi Import now. Controlla che Steam → Edit Profile → Privacy Settings → Game details sia Public.
4. **PlayStation**: fai login su https://www.playstation.com, poi apri nello stesso browser https://ca.account.sony.com/api/v1/ssocookie: compare `{"npsso":"..."}`. Copia solo il valore in Settings → PlayStation → NPSSO code, Connect, poi Import now. Non incollarlo mai in chat.
5. Da lì l'import gira da solo ogni notte. Se PSN smette (sessione scaduta), Settings lo dice: si rifà il passo 4.

## Se il sito non si aggiorna dopo un push
In Cloudflare (Workers & Pages → il Worker → Deployments) deve comparire una build per ogni push. Se non compare, su GitHub l'app "Cloudflare Workers and Pages" non ha accesso al repository: github.com/settings/installations → Configure → Repository access → aggiungere `backlog-app` (successo il 22/12).

## Steam: sincronizzazione automatica sul Mac
Ogni ora il MacBook copia gli stati di Backlog nelle raccolte di Steam (`tools/steam-sync.mjs --auto`), solo se Steam è chiuso e solo se è cambiato qualcosa. Si avvia da `~/Library/LaunchAgents/it.michelegelmini.backlog-steam.plist`; il registro è `~/Library/Logs/backlog-steam.log`.
- **Regola: Backlog decide.** Le modifiche fatte a mano su Steam alle raccolte da 00 a 07 vengono sovrascritte. Le altre raccolte non si toccano; i giochi nascosti si aggiungono e non si tolgono mai.
- Spegnerla: `launchctl bootout gui/$(id -u)/it.michelegelmini.backlog-steam`, poi togliere il file `.plist` da `~/Library/LaunchAgents` (altrimenti riparte al prossimo accesso).
- Riaccenderla: `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/it.michelegelmini.backlog-steam.plist`.
- Copie di sicurezza: le ultime 10, accanto al file di Steam (`.backlog-….bak`).
