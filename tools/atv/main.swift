// Prova di native/App/AppleTV senza Apple TV: vettori SRP (calcolati con srptools 1.0.1, come pyatv), OPACK,
// e, con "host porta", abbinamento e comandi contro tools/atv/fake.py (codice 1111). Si compila con tools/atv/run.sh.
import Foundation
import Network

func hex(_ d: Data) -> String { d.map { String(format: "%02x", $0) }.joined() }
func unhex(_ s: String) -> Data { var d = Data(); var i = s.startIndex; while i < s.endIndex { let j = s.index(i, offsetBy: 2); d.append(UInt8(s[i..<j], radix: 16)!); i = j }; return d }
var fails = 0
func check(_ ok: Bool, _ what: String) { print(ok ? "ok  " : "FAIL", what); if !ok { fails += 1 } }

// SRP
let t0 = Date()
let r = try SRPClient(privateKey: Data(1...32)).process(pin: "1234", salt: unhex("2776cd45d32e1435f5e9285afd6f11de"), serverPublic: unhex("26f8b0e0e02d76abaab79a228a393d60f3e7bc87127a7eab3ba628bd4cd4b45563bb98b85a9fa03ef6962718ecf0e9e995cb73b68190aabda54922a582a4bafcc20afbe8c055b917a3870ab2a8897569e7091a4e714f035164a62596bf3c1cd87b598f30820ec50be5932cc94d8a9f34d7ae09ae60d5206f44aa4634cfe1ce991ac1aa2d82f2e29a1c76eb909e86c17159a9476361bf07bdb25e40e656c17ad314639137b6b448367f55ff11948b47c30a131eb985bed18655a1ebe9f4f1a9fc0d6711532e4f5a433ec0499201707a701202a178d5626456678c51ff6287965f9e5f31a06b239aba94697b1a9941b8f6a982ae5a3826322aa0add93ecc45399b8ef897b42dc90bcb84ea0b782a9191fee808e3716c09c7edc79295f5717c6c1219739f4bce6448aa016f3c259a43398ca6c997492759f9294aa229d565312675839f1e630aa38ee6a7a818835ce0333151e8ff32d23185c8b1dce0ae216aa80653ac9b17089ca31ae797edecfc6567ed5fd9fa8a25c24674bb6c825561977d70"))
check(hex(r.publicKey) == "bc0e7cf5dc3babf67dcedbb3b140aacc6cac43f4336b43bbd5de48d6ea7c8eda66924e354255225bccad9debe21182e6bb050f3ff3e6cfbb62c229379968c70ca436ad649a0b051373184215eef046f6f1f2256838f958581f6c7b2b85fa4afe326a0e8a951d4489305331aff88a136fd8d108bcc95fceb7e557c889c828bd23fb0702f053e1ca6470fb3c76bce4843fc005c7ea675740f8550212656cfc8919d9db805a434a68229e0d9dfe43fc16dc680a5ce74b77cf374353b05759bc1da3a9dabde30a4209381c87ca83d9483abdf66b86f9b1cbda9ad82c62712b87ce6fb7069b8fc8df344261821a06d0dc5106af76d4245f3f7737a94dbc484b415555dc401842d3011204553ba9f611b02bc38de26eba1a76bf8350205a62c436ba1c3c7c69d59318bd107fd1c1f5d846b3142e85a5d49e522655e020ed1bfe1e186cf923bf328f0b9b4c6a8aa3266ed9125bb98d63827110713be7803122ee4603c54ea31863ce4b10aff31f9073cf63b94733b4f066e72d4ec35687047d5d0db160", "SRP A")
check(hex(r.proof) == "48ea0245686f490fe4840d2e583b1c58520f1c25727b3e33d1caecac345055ee3bf2385bb99982396c070bc7e5b717dc7add2444ce8c9d9f75feabe8aa5bdf80", "SRP M1")
check(hex(r.sessionKey) == "c30b286bcc9cbede10d9fbf0f39d9f6ba7b624ca3b4e38f0c54fe8a95b03538fab2b6bc2d5006dac0690cdd568791d26180a5afb6c7a931b98512d9dc1b651e4", "SRP K")
check(hex(r.expectedServerProof) == "f2790082d7aa4a2b6617dffbf7be86180cb3e7d70d9487252acbc299f5f25b364ee1673de91085594172050d85a9a309f58ea1830d3dde85afb4350a761805f0", "SRP M2")
print("SRP in", String(format: "%.2f", Date().timeIntervalSince(t0)), "s")

// OPACK
let v: OValue = .dict([("_i", .string("_launchApp")), ("_t", .int(2)), ("_c", .dict([("_urlS", .string("https://www.netflix.com/title/80100172"))])), ("_x", .int(40000)), ("n", .int(-1)), ("b", .data(Data(repeating: 7, count: 40)))])
check((try? Opack.unpack(Opack.pack(v))) == v, "OPACK round trip")
check(hex(Opack.pack(.dict([("a", .int(1)), ("b", .bool(true))]))) == "e2416109416201", "OPACK bytes")

// contro la finta Apple TV
let args = CommandLine.arguments
if args.count >= 3 {
    let ep = NWEndpoint.hostPort(host: .init(args[1]), port: .init(args[2])!)
    let sem = DispatchSemaphore(value: 0)
    Task {
        do {
            let c = CompanionClient(endpoint: ep)
            try await c.connect()
            try await c.pairBegin()
            let cred = try await c.pairFinish(pin: "1111", name: "Backlog test")
            check(!cred.ltpk.isEmpty, "pairing")
            c.close()
            let c2 = CompanionClient(endpoint: ep)
            try await c2.connect()
            try await c2.verify(cred)
            check(true, "verify + encryption")
            try await c2.start(name: "Backlog test")
            try await c2.wake()
            try await c2.launch(url: "https://www.netflix.com/title/80100172")
            check(true, "commands")
            // codice sbagliato
            let c3 = CompanionClient(endpoint: ep)
            try await c3.connect(); try await c3.pairBegin()
            do { _ = try await c3.pairFinish(pin: "9999", name: "x"); check(false, "wrong code refused") } catch { check(true, "wrong code refused: \(error.localizedDescription)") }
        } catch { check(false, "live: \(error)") }
        sem.signal()
    }
    sem.wait()
}
print(fails == 0 ? "ALL OK" : "\(fails) FAILED")
exit(fails == 0 ? 0 : 1)
