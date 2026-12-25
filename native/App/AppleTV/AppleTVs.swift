// Le Apple TV di casa: ricerca sulla Wi-Fi (Bonjour _companion-link._tcp), abbinamento, credenziali nel Portachiavi,
// e il comando "accendi e apri questo link". Usato dall'app web con i messaggi atv* (src/native.ts).
import Foundation
import Network
import Security

struct ATVDevice: Codable, Equatable {
    var name: String // nome Bonjour dell'Apple TV (es. "Salotto")
    var label: String // nome scelto da Michele (es. "Living room")
    var cred: ATVCredentials
}

@MainActor
final class AppleTVs {
    static let shared = AppleTVs()
    private var pairing: (name: String, client: CompanionClient)?

    // MARK: ricerca

    struct Found { let name: String; let model: String; let endpoint: NWEndpoint }

    /// cerca per qualche secondo le Apple TV sulla rete (solo i modelli "AppleTV…", niente HomePod, Mac o iPhone)
    func discover(seconds: Double = 3) async -> [Found] {
        let browser = NWBrowser(for: .bonjourWithTXTRecord(type: "_companion-link._tcp", domain: nil), using: .tcp)
        var found: [String: Found] = [:]
        browser.browseResultsChangedHandler = { results, _ in
            for r in results {
                guard case let .service(name, _, _, _) = r.endpoint else { continue }
                var model = ""
                if case let .bonjour(txt) = r.metadata { model = txt["rpMd"] ?? "" }
                if model.isEmpty || model.hasPrefix("AppleTV") { found[name] = Found(name: name, model: model, endpoint: r.endpoint) }
            }
        }
        browser.start(queue: .main)
        try? await Task.sleep(nanoseconds: UInt64(seconds * 1e9))
        browser.cancel()
        return found.values.sorted { $0.name < $1.name }
    }

    private func endpoint(_ name: String) async throws -> NWEndpoint {
        for k in 0..<2 { // la prima ricerca a volte è vuota
            if let f = await discover(seconds: k == 0 ? 2 : 4).first(where: { $0.name == name }) { return f.endpoint }
        }
        throw ATVError.notFound(name)
    }

    // MARK: abbinamento

    func pairBegin(name: String) async throws {
        pairing?.client.close()
        let c = CompanionClient(endpoint: try await endpoint(name))
        try await c.connect()
        try await c.pairBegin()
        pairing = (name, c)
    }

    func pairFinish(pin: String, label: String) async throws {
        guard let p = pairing else { throw ATVError.protocolError("pairing not started") }
        defer { p.client.close(); pairing = nil }
        let cred = try await p.client.pairFinish(pin: pin, name: "Backlog")
        var all = devices().filter { $0.name != p.name }
        all.append(ATVDevice(name: p.name, label: label.isEmpty ? p.name : label, cred: cred))
        save(all)
    }

    func remove(name: String) { save(devices().filter { $0.name != name }) }
    func rename(name: String, label: String) { save(devices().map { $0.name == name ? ATVDevice(name: $0.name, label: label, cred: $0.cred) : $0 }) }

    // MARK: comando

    /// accende l'Apple TV e apre il link (es. il film su Netflix)
    func play(name: String, url: String) async throws {
        guard let d = devices().first(where: { $0.name == name }) else { throw ATVError.notPaired }
        let c = CompanionClient(endpoint: try await endpoint(name))
        defer { c.close() }
        try await c.connect()
        try await c.verify(d.cred)
        try await c.start(name: "Backlog")
        try? await c.wake()
        try await Task.sleep(nanoseconds: 1_500_000_000) // il tempo di accendersi
        try await c.launch(url: url)
    }

    // MARK: Portachiavi (le credenziali non vanno mai all'app web né al server)

    private let account = "appletvs"
    private var service: String { (Bundle.main.bundleIdentifier ?? "backlog") + ".appletv" }

    func devices() -> [ATVDevice] {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account, kSecReturnData as String: true]
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return [] }
        return (try? JSONDecoder().decode([ATVDevice].self, from: data)) ?? []
    }

    private func save(_ list: [ATVDevice]) {
        let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
        SecItemDelete(base as CFDictionary)
        guard !list.isEmpty, let data = try? JSONEncoder().encode(list) else { return }
        var add = base
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        SecItemAdd(add as CFDictionary, nil)
    }
}
