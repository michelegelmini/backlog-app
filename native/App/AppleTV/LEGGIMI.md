# Apple TV (protocollo Companion)

Codice per comandare le Apple TV di casa dall'app per iPhone e Mac: abbinamento col codice sullo schermo, accensione,
apertura di un link nell'app giusta (Netflix, Disney+…). Non usa API ufficiali: segue pyatv
(github.com/postlund/pyatv, `protocols/companion`), quindi va bene per uso personale, non per l'App Store.

- `BigUInt.swift`, `HAPCrypto.swift`: SRP-6a 3072 bit e crittografia HomeKit (CryptoKit).
- `Opack.swift`: formato OPACK e TLV8.
- `Companion.swift`: collegamento, abbinamento, verifica, comandi (`wake`, `launch(url:)`, `launch(bundleID:)`).
- `AppleTVs.swift`: ricerca Bonjour, Portachiavi, `play(name:url:)`.

Riutilizzabile in easyPod: copiare la cartella; servono `NSLocalNetworkUsageDescription` e `NSBonjourServices`
(`_companion-link._tcp`) in Info.plist. Prova senza Apple TV: `tools/atv-fake.py` (finta Apple TV con pyatv) e `tools/atv-test`.
