// Crittografia dell'abbinamento HomeKit usato dall'Apple TV: SRP-6a 3072 bit con SHA-512, HKDF-SHA512, ChaCha20-Poly1305.
// Riproduce pyatv/auth/hap_srp.py (che usa srptools): gli interi vanno nei hash coi byte minimi, A e B col riempimento solo in u e k.
import CryptoKit
import Foundation

enum HAP {
    static func hkdf(_ salt: String, _ info: String, _ secret: Data) -> SymmetricKey {
        HKDF<SHA512>.deriveKey(inputKeyMaterial: SymmetricKey(data: secret), salt: Data(salt.utf8), info: Data(info.utf8), outputByteCount: 32)
    }
    static func sha512(_ parts: [UInt8]...) -> [UInt8] {
        var h = SHA512()
        for p in parts { h.update(data: p) }
        return Array(h.finalize())
    }
    /// nonce di 12 byte: 4 zeri e poi l'etichetta di 8 byte (es. "PV-Msg02")
    static func labelNonce(_ label: String) -> ChaChaPoly.Nonce {
        try! ChaChaPoly.Nonce(data: Data(repeating: 0, count: 4) + Data(label.utf8))
    }
    static func seal(_ plain: Data, key: SymmetricKey, nonce: ChaChaPoly.Nonce, aad: Data = Data()) throws -> Data {
        let box = try ChaChaPoly.seal(plain, using: key, nonce: nonce, authenticating: aad)
        return box.ciphertext + box.tag
    }
    static func open(_ sealed: Data, key: SymmetricKey, nonce: ChaChaPoly.Nonce, aad: Data = Data()) throws -> Data {
        guard sealed.count >= 16 else { throw ATVError.protocolError("short data") }
        let box = try ChaChaPoly.SealedBox(nonce: nonce, ciphertext: sealed.dropLast(16), tag: sealed.suffix(16))
        return try ChaChaPoly.open(box, using: key, authenticating: aad)
    }
}

/// Lato client di SRP-6a (RFC 5054, gruppo 3072 bit, g = 5), come SRPClientSession di srptools
struct SRPClient {
    static let N = BigUInt(hex: """
    FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74020BBEA63B139B22514A08798E3404DDEF9519B3CD3A431B302B0A6DF25F1437
    4FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7EDEE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF05
    98DA48361C55D39A69163FA8FD24CF5F83655D23DCA3AD961C62F356208552BB9ED529077096966D670C354E4ABC9804F1746C08CA18217C32905E462E36CE3B
    E39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9DE2BCBF6955817183995497CEA956AE515D2261898FA051015728E5A8AAAC42DAD33170D04507A33
    A85521ABDF1CBA64ECFB850458DBEF0A8AEA71575D060C7DB3970F85A6E1E4C7ABF5AE8CDB0933D71E8C94E04A25619DCEE3D2261AD2EE6BF12FFA06D98A0864
    D87602733EC86A64521F2B18177B200CBBE117577A615D6C770988C0BAD946E208E24FA074E5AB3143DB5BFCE0FD108E4B82D120A93AD2CAFFFFFFFFFFFFFFFF
    """)!
    static let g = BigUInt(5)
    static let user = "Pair-Setup"

    let a: BigUInt // segreto del client
    let A: BigUInt
    init(privateKey: Data) { a = BigUInt(data: privateKey); A = BigUInt.modPow(Self.g, a, Self.N) }

    struct Result { let publicKey: Data; let proof: Data; let sessionKey: Data; let expectedServerProof: Data }

    func process(pin: String, salt: Data, serverPublic: Data) throws -> Result {
        let N = Self.N, padLen = N.bytes.count
        let B = BigUInt(data: serverPublic)
        guard !(B % N).isZero else { throw ATVError.protocolError("bad server key") }
        let H = { (parts: [[UInt8]]) -> BigUInt in BigUInt(bytes: HAP.sha512(parts.flatMap { $0 })) }
        let k = H([N.bytes, Self.g.bytes(padTo: padLen)])
        let u = H([A.bytes(padTo: padLen), B.bytes(padTo: padLen)])
        let inner = HAP.sha512(Array("\(Self.user):\(pin)".utf8))
        let x = H([[UInt8](salt), inner])
        let v = BigUInt.modPow(Self.g, x, N)
        let kv = (k * v) % N
        let base = ((B % N) + N - kv) % N
        let S = BigUInt.modPow(base, a + u * x, N)
        let K = HAP.sha512(S.bytes)
        let hx = H([N.bytes]) ^ H([Self.g.bytes])
        let hI = H([Array(Self.user.utf8)])
        let M1 = HAP.sha512(hx.bytes, hI.bytes, [UInt8](salt), A.bytes, B.bytes, K)
        let M2 = HAP.sha512(A.bytes, M1, K)
        return Result(publicKey: Data(A.bytes), proof: Data(M1), sessionKey: Data(K), expectedServerProof: Data(M2))
    }
}

enum ATVError: LocalizedError {
    case protocolError(String), notPaired, notFound(String), timeout, auth(String)
    var errorDescription: String? {
        switch self {
        case let .protocolError(s): return "Apple TV: \(s)"
        case .notPaired: return "This Apple TV is not paired yet"
        case let .notFound(n): return "\(n) not found on this Wi-Fi"
        case .timeout: return "The Apple TV did not answer"
        case let .auth(s): return "Pairing failed: \(s)"
        }
    }
}
