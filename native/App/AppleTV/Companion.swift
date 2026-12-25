// Client del protocollo "Companion" dell'Apple TV (lo stesso del telecomando nel Centro di Controllo).
// Non è documentato da Apple: segue pyatv (github.com/postlund/pyatv, protocols/companion). Serve per:
// abbinare (codice a 4 cifre sullo schermo), accendere (Wake) e aprire un link nell'app giusta (_launchApp).
// Indipendente dall'app: si può copiare così com'è in easyPod.
import CryptoKit
import Foundation
import Network

/// Credenziali di un abbinamento (come HapCredentials di pyatv)
struct ATVCredentials: Codable, Equatable {
    var ltpk: Data // chiave pubblica dell'Apple TV
    var ltsk: Data // nostra chiave privata Ed25519
    var atvID: Data // identificativo dell'Apple TV
    var clientID: Data // nostro identificativo (UUID in testo)
}

final class CompanionClient {
    enum Frame: UInt8 { case psStart = 3, psNext = 4, pvStart = 5, pvNext = 6, uOpack = 7, eOpack = 8, pOpack = 9 }

    private let conn: NWConnection
    private let queue = DispatchQueue(label: "companion")
    private var buffer = Data()
    private var outKey: SymmetricKey?, inKey: SymmetricKey?
    private var outCount: UInt64 = 0, inCount: UInt64 = 0
    private var xid = Int64.random(in: 0..<65536)
    private var authPrivate: Curve25519.Signing.PrivateKey?
    private var pairingID = Data(UUID().uuidString.utf8)
    private var srpSalt = Data(), srpServerKey = Data()

    init(endpoint: NWEndpoint) { conn = NWConnection(to: endpoint, using: .tcp) }
    deinit { conn.cancel() }

    // MARK: collegamento

    func connect(timeout: TimeInterval = 8) async throws {
        try await timed(timeout) { [self] in
            try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
                var done = false
                conn.stateUpdateHandler = { state in
                    guard !done else { return }
                    switch state {
                    case .ready: done = true; c.resume()
                    case let .failed(e): done = true; c.resume(throwing: e)
                    case .cancelled: done = true; c.resume(throwing: ATVError.protocolError("cancelled"))
                    default: break
                    }
                }
                conn.start(queue: queue)
            }
        }
    }
    func close() { conn.cancel() }

    /// limite di tempo: allo scadere si chiude il collegamento, così l'attesa in corso finisce con un errore
    private func timed<T>(_ seconds: TimeInterval, _ op: () async throws -> T) async throws -> T {
        let flag = Flag()
        let timer = Task { [conn] in
            try await Task.sleep(nanoseconds: UInt64(seconds * 1e9))
            flag.on = true
            conn.cancel()
        }
        defer { timer.cancel() }
        do { return try await op() } catch { throw flag.on ? ATVError.timeout : error }
    }
    private final class Flag: @unchecked Sendable { var on = false }

    private func rawSend(_ d: Data) async throws {
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
            conn.send(content: d, completion: .contentProcessed { e in if let e { c.resume(throwing: e) } else { c.resume() } })
        }
    }
    private func rawReceive() async throws -> Data {
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<Data, Error>) in
            conn.receive(minimumIncompleteLength: 1, maximumLength: 65536) { data, _, done, e in
                if let e { c.resume(throwing: e) } else if let data, !data.isEmpty { c.resume(returning: data) }
                else if done { c.resume(throwing: ATVError.protocolError("connection closed")) } else { c.resume(returning: Data()) }
            }
        }
    }

    private static func counterNonce(_ n: UInt64) -> ChaChaPoly.Nonce {
        var b = Data(count: 12)
        for i in 0..<8 { b[i] = UInt8((n >> (8 * UInt64(i))) & 0xff) }
        return try! ChaChaPoly.Nonce(data: b)
    }

    func send(_ type: Frame, _ payload: Data) async throws {
        var len = payload.count
        if outKey != nil && len > 0 { len += 16 }
        let header = Data([type.rawValue, UInt8((len >> 16) & 0xff), UInt8((len >> 8) & 0xff), UInt8(len & 0xff)])
        var body = payload
        if let k = outKey, !payload.isEmpty {
            body = try HAP.seal(payload, key: k, nonce: Self.counterNonce(outCount), aad: header)
            outCount += 1
        }
        try await rawSend(header + body)
    }

    func receiveFrame() async throws -> (UInt8, Data) {
        while true {
            if buffer.count >= 4 {
                let b = [UInt8](buffer.prefix(4))
                let len = (Int(b[1]) << 16) | (Int(b[2]) << 8) | Int(b[3])
                if buffer.count >= 4 + len {
                    let header = Data(buffer.prefix(4))
                    var payload = Data(buffer.dropFirst(4).prefix(len))
                    buffer = Data(buffer.dropFirst(4 + len))
                    if let k = inKey, !payload.isEmpty {
                        payload = try HAP.open(payload, key: k, nonce: Self.counterNonce(inCount), aad: header)
                        inCount += 1
                    }
                    return (b[0], payload)
                }
            }
            buffer.append(try await rawReceive())
        }
    }

    /// manda un messaggio OPACK e aspetta la risposta giusta (gli eventi nel frattempo si saltano)
    private func exchange(_ type: Frame, _ fields: [(String, OValue)], expect: (UInt8, OValue) -> Bool, timeout: TimeInterval = 8) async throws -> OValue {
        let x = xid; xid += 1
        var f = fields
        if !f.contains(where: { $0.0 == "_x" }) { f.append(("_x", .int(x))) }
        try await send(type, Opack.pack(.dict(f)))
        return try await timed(timeout) { [self] in
            while true {
                let (t, data) = try await receiveFrame()
                guard let v = try? Opack.unpack(data) else { continue }
                if expect(t, v) {
                    if let em = v["_em"]?.string { throw ATVError.protocolError(em) }
                    return v
                }
            }
        }
    }

    private func auth(_ type: Frame, _ fields: [(String, OValue)]) async throws -> [UInt8: Data] {
        let reply: Frame = (type == .psStart || type == .psNext) ? .psNext : .pvNext
        let v = try await exchange(type, fields, expect: { t, _ in t == reply.rawValue })
        guard let pd = v["_pd"]?.data else { throw ATVError.protocolError("no pairing data") }
        let tlv = TLV8.read(pd)
        if let e = tlv[TLV8.error] { throw ATVError.auth(e.first == 2 ? "wrong code" : "error \(e.first ?? 0)") }
        return tlv
    }

    // MARK: abbinamento (una volta per Apple TV): fa comparire il codice sullo schermo

    func pairBegin() async throws {
        let key = Curve25519.Signing.PrivateKey()
        authPrivate = key
        let tlv = try await auth(.psStart, [("_pd", .data(TLV8.write([(TLV8.method, Data([0])), (TLV8.seq, Data([1]))]))), ("_pwTy", .int(1))])
        guard let salt = tlv[TLV8.salt], let pub = tlv[TLV8.publicKey] else { throw ATVError.protocolError("no salt") }
        srpSalt = salt; srpServerKey = pub
    }

    func pairFinish(pin: String, name: String) async throws -> ATVCredentials {
        guard let key = authPrivate else { throw ATVError.protocolError("pairing not started") }
        // SRP pesa qualche decimo di secondo: fuori dal thread principale
        let srp = try await Task.detached(priority: .userInitiated) { [srpSalt, srpServerKey] in
            try SRPClient(privateKey: key.rawRepresentation).process(pin: pin, salt: srpSalt, serverPublic: srpServerKey)
        }.value
        let t4 = try await auth(.psNext, [("_pd", .data(TLV8.write([(TLV8.seq, Data([3])), (TLV8.publicKey, srp.publicKey), (TLV8.proof, srp.proof)]))), ("_pwTy", .int(1))])
        guard t4[TLV8.proof] == srp.expectedServerProof else { throw ATVError.auth("wrong code") }

        let signX = HAP.hkdf("Pair-Setup-Controller-Sign-Salt", "Pair-Setup-Controller-Sign-Info", srp.sessionKey)
        let encKey = HAP.hkdf("Pair-Setup-Encrypt-Salt", "Pair-Setup-Encrypt-Info", srp.sessionKey)
        let pub = key.publicKey.rawRepresentation
        let info = signX.withUnsafeBytes { Data($0) } + pairingID + pub
        let sig = try key.signature(for: info)
        let inner = TLV8.write([(TLV8.identifier, pairingID), (TLV8.publicKey, pub), (TLV8.signature, sig), (TLV8.name, Opack.pack(.dict([("name", .string(name))])))])
        let enc = try HAP.seal(inner, key: encKey, nonce: HAP.labelNonce("PS-Msg05"))
        let t6 = try await auth(.psNext, [("_pd", .data(TLV8.write([(TLV8.seq, Data([5])), (TLV8.encrypted, enc)]))), ("_pwTy", .int(1))])
        guard let e6 = t6[TLV8.encrypted] else { throw ATVError.protocolError("no M6") }
        let d6 = TLV8.read(try HAP.open(e6, key: encKey, nonce: HAP.labelNonce("PS-Msg06")))
        guard let id = d6[TLV8.identifier], let ltpk = d6[TLV8.publicKey] else { throw ATVError.protocolError("bad M6") }
        return ATVCredentials(ltpk: ltpk, ltsk: key.rawRepresentation, atvID: id, clientID: pairingID)
    }

    // MARK: verifica (a ogni collegamento) e cifratura del canale

    func verify(_ cr: ATVCredentials) async throws {
        pairingID = cr.clientID
        let eph = Curve25519.KeyAgreement.PrivateKey()
        let myPub = eph.publicKey.rawRepresentation
        let t2 = try await auth(.pvStart, [("_pd", .data(TLV8.write([(TLV8.seq, Data([1])), (TLV8.publicKey, myPub)]))), ("_auTy", .int(4))])
        guard let srvPub = t2[TLV8.publicKey], let enc = t2[TLV8.encrypted] else { throw ATVError.protocolError("bad PV2") }
        let shared = try eph.sharedSecretFromKeyAgreement(with: .init(rawRepresentation: srvPub)).withUnsafeBytes { Data($0) }
        let sKey = HAP.hkdf("Pair-Verify-Encrypt-Salt", "Pair-Verify-Encrypt-Info", shared)
        let d2 = TLV8.read(try HAP.open(enc, key: sKey, nonce: HAP.labelNonce("PV-Msg02")))
        guard let id = d2[TLV8.identifier], let sig = d2[TLV8.signature], id == cr.atvID else { throw ATVError.auth("unknown Apple TV") }
        guard try Curve25519.Signing.PublicKey(rawRepresentation: cr.ltpk).isValidSignature(sig, for: srvPub + id + myPub) else { throw ATVError.auth("bad signature") }
        let mySig = try Curve25519.Signing.PrivateKey(rawRepresentation: cr.ltsk).signature(for: myPub + cr.clientID + srvPub)
        let e3 = try HAP.seal(TLV8.write([(TLV8.identifier, cr.clientID), (TLV8.signature, mySig)]), key: sKey, nonce: HAP.labelNonce("PV-Msg03"))
        _ = try await auth(.pvNext, [("_pd", .data(TLV8.write([(TLV8.seq, Data([3])), (TLV8.encrypted, e3)])))])
        outKey = HAP.hkdf("", "ClientEncrypt-main", shared)
        inKey = HAP.hkdf("", "ServerEncrypt-main", shared)
        outCount = 0; inCount = 0
    }

    // MARK: comandi

    @discardableResult
    func command(_ id: String, _ content: [(String, OValue)]) async throws -> OValue {
        let x = xid
        return try await exchange(.eOpack, [("_i", .string(id)), ("_t", .int(2)), ("_c", .dict(content)), ("_x", .int(x))],
                                  expect: { t, v in t == Frame.eOpack.rawValue && v["_t"]?.int == 3 && v["_x"]?.int == x })
    }

    /// presentazione al dispositivo e sessione del telecomando, come fa pyatv dopo la verifica
    func start(name: String) async throws {
        try await command("_systemInfo", [
            ("_bf", .int(0)), ("_cf", .int(512)), ("_clFl", .int(128)), ("_i", .string(Self.stableID)), ("_idsID", .data(pairingID)),
            ("_pubID", .string(Self.stableMac)), ("_sf", .int(256)), ("_sv", .string("170.18")), ("model", .string("iPhone16,2")), ("name", .string(name)),
        ])
        try await command("_sessionStart", [("_srvT", .string("com.apple.tvremoteservices")), ("_sid", .int(Int64.random(in: 0..<Int64(UInt32.max))))])
        _ = try? await command("TVRCSessionStart", [("ProtocolVersionKey", .string("1.2"))])
    }

    /// accende l'Apple TV (e il televisore, con HDMI-CEC)
    func wake() async throws { try await command("_hidC", [("_hBtS", .int(2)), ("_hidC", .int(13))]) }
    /// apre un link (es. https://www.netflix.com/title/…) nell'app che lo gestisce
    func launch(url: String) async throws { try await command("_launchApp", [("_urlS", .string(url))]) }
    func launch(bundleID: String) async throws { try await command("_launchApp", [("_bundleID", .string(bundleID))]) }

    // identificativi fissi di questo dispositivo (inventati una volta, poi ricordati)
    private static var stableID: String { stored("atv.rpid") { String(UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(12)).lowercased() } }
    private static var stableMac: String { stored("atv.mac") { (0..<6).map { _ in String(format: "%02X", UInt8.random(in: 0...255)) }.joined(separator: ":") } }
    private static func stored(_ k: String, _ make: () -> String) -> String {
        if let v = UserDefaults.standard.string(forKey: k) { return v }
        let v = make(); UserDefaults.standard.set(v, forKey: k); return v
    }
}

