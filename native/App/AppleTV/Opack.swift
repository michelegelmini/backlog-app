// OPACK: il formato binario dei messaggi del protocollo "Companion" di Apple (come in pyatv/support/opack.py).
// Scrittura senza riferimenti; lettura con i riferimenti (0xA0…0xC4) che l'Apple TV può usare.
import Foundation

indirect enum OValue: Equatable {
    case null, bool(Bool), int(Int64), double(Double), string(String), data(Data), array([OValue]), dict([(String, OValue)])
    case uuid(Data)

    static func == (a: OValue, b: OValue) -> Bool {
        switch (a, b) {
        case (.null, .null): return true
        case let (.bool(x), .bool(y)): return x == y
        case let (.int(x), .int(y)): return x == y
        case let (.double(x), .double(y)): return x == y
        case let (.string(x), .string(y)): return x == y
        case let (.data(x), .data(y)), let (.uuid(x), .uuid(y)): return x == y
        case let (.array(x), .array(y)): return x == y
        case let (.dict(x), .dict(y)): return x.count == y.count && zip(x, y).allSatisfy { $0.0 == $1.0 && $0.1 == $1.1 }
        default: return false
        }
    }

    subscript(key: String) -> OValue? {
        if case let .dict(d) = self { return d.first { $0.0 == key }?.1 }
        return nil
    }
    var data: Data? { if case let .data(d) = self { return d }; return nil }
    var int: Int64? { if case let .int(i) = self { return i }; return nil }
    var string: String? { if case let .string(s) = self { return s }; return nil }
}

enum Opack {
    struct Bad: Error {}

    static func pack(_ v: OValue) -> Data { var d = Data(); write(v, &d); return d }

    private static func le(_ v: UInt64, _ n: Int) -> [UInt8] { (0..<n).map { UInt8((v >> (8 * UInt64($0))) & 0xff) } }

    private static func write(_ v: OValue, _ d: inout Data) {
        switch v {
        case .null: d.append(0x04)
        case let .bool(b): d.append(b ? 0x01 : 0x02)
        case let .uuid(u): d.append(0x05); d.append(u.prefix(16))
        case let .int(i):
            let u = UInt64(bitPattern: i)
            if i >= 0 && i < 0x28 { d.append(UInt8(i + 8)) }
            else if i >= 0 && i <= 0xff { d.append(0x30); d.append(contentsOf: le(u, 1)) }
            else if i >= 0 && i <= 0xffff { d.append(0x31); d.append(contentsOf: le(u, 2)) }
            else if i >= 0 && i <= 0xffff_ffff { d.append(0x32); d.append(contentsOf: le(u, 4)) }
            else { d.append(0x33); d.append(contentsOf: le(u, 8)) }
        case let .double(x): d.append(0x36); d.append(contentsOf: le(x.bitPattern, 8))
        case let .string(s):
            let b = Data(s.utf8)
            if b.count <= 0x20 { d.append(UInt8(0x40 + b.count)) }
            else if b.count <= 0xff { d.append(0x61); d.append(contentsOf: le(UInt64(b.count), 1)) }
            else if b.count <= 0xffff { d.append(0x62); d.append(contentsOf: le(UInt64(b.count), 2)) }
            else { d.append(0x64); d.append(contentsOf: le(UInt64(b.count), 4)) }
            d.append(b)
        case let .data(b):
            if b.count <= 0x20 { d.append(UInt8(0x70 + b.count)) }
            else if b.count <= 0xff { d.append(0x91); d.append(contentsOf: le(UInt64(b.count), 1)) }
            else if b.count <= 0xffff { d.append(0x92); d.append(contentsOf: le(UInt64(b.count), 2)) }
            else { d.append(0x93); d.append(contentsOf: le(UInt64(b.count), 4)) }
            d.append(b)
        case let .array(a):
            d.append(UInt8(0xD0 + min(a.count, 0xF)))
            for x in a { write(x, &d) }
            if a.count >= 0xF { d.append(0x03) }
        case let .dict(kv):
            d.append(UInt8(0xE0 + min(kv.count, 0xF)))
            for (k, x) in kv { write(.string(k), &d); write(x, &d) }
            if kv.count >= 0xF { d.append(0x03) }
        }
    }

    static func unpack(_ data: Data) throws -> OValue {
        var refs: [OValue] = []
        var p = [UInt8](data)[...]
        return try read(&p, &refs)
    }

    private static func take(_ p: inout ArraySlice<UInt8>, _ n: Int) throws -> [UInt8] {
        guard p.count >= n else { throw Bad() }
        let r = Array(p.prefix(n)); p = p.dropFirst(n); return r
    }
    private static func leInt(_ b: [UInt8]) -> UInt64 { b.enumerated().reduce(0) { $0 | (UInt64($1.element) << (8 * UInt64($1.offset))) } }

    private static func read(_ p: inout ArraySlice<UInt8>, _ refs: inout [OValue]) throws -> OValue {
        guard let t = p.first else { throw Bad() }
        p = p.dropFirst()
        var v: OValue
        var keep = true
        switch t {
        case 0x01: v = .bool(true); keep = false
        case 0x02: v = .bool(false); keep = false
        case 0x04: v = .null; keep = false
        case 0x05: v = .uuid(Data(try take(&p, 16)))
        case 0x06: v = .int(Int64(bitPattern: leInt(try take(&p, 8))))
        case 0x08...0x2F: v = .int(Int64(t) - 8); keep = false
        case 0x30...0x33: v = .int(Int64(bitPattern: leInt(try take(&p, 1 << Int(t & 0xF)))))
        case 0x35: v = .double(Double(Float(bitPattern: UInt32(leInt(try take(&p, 4))))))
        case 0x36: v = .double(Double(bitPattern: leInt(try take(&p, 8))))
        case 0x40...0x60: v = .string(String(decoding: try take(&p, Int(t) - 0x40), as: UTF8.self))
        case 0x61...0x64:
            let n = Int(leInt(try take(&p, Int(t & 0xF))))
            v = .string(String(decoding: try take(&p, n), as: UTF8.self))
        case 0x70...0x90: v = .data(Data(try take(&p, Int(t) - 0x70)))
        case 0x91...0x94:
            let n = Int(leInt(try take(&p, 1 << (Int(t & 0xF) - 1))))
            v = .data(Data(try take(&p, n)))
        case 0xA0...0xC0:
            let i = Int(t) - 0xA0; guard i < refs.count else { throw Bad() }; v = refs[i]
        case 0xC1...0xC4:
            let i = Int(leInt(try take(&p, Int(t) - 0xC0))); guard i < refs.count else { throw Bad() }; v = refs[i]
        case 0xD0...0xDF:
            var out: [OValue] = []
            if t & 0xF == 0xF { while p.first != 0x03 { out.append(try read(&p, &refs)) }; p = p.dropFirst() }
            else { for _ in 0..<Int(t & 0xF) { out.append(try read(&p, &refs)) } }
            v = .array(out); keep = false
        case 0xE0...0xEF:
            var out: [(String, OValue)] = []
            func pair() throws { let k = try read(&p, &refs); let x = try read(&p, &refs); out.append((k.string ?? "\(k)", x)) }
            if t & 0xF == 0xF { while p.first != 0x03 { try pair() }; p = p.dropFirst() }
            else { for _ in 0..<Int(t & 0xF) { try pair() } }
            v = .dict(out); keep = false
        default: throw Bad()
        }
        if keep && !refs.contains(v) { refs.append(v) }
        return v
    }
}

/// TLV8 (HomeKit): tipo, lunghezza fino a 255, i valori lunghi spezzati in più pezzi dello stesso tipo
enum TLV8 {
    static let method: UInt8 = 0, identifier: UInt8 = 1, salt: UInt8 = 2, publicKey: UInt8 = 3, proof: UInt8 = 4
    static let encrypted: UInt8 = 5, seq: UInt8 = 6, error: UInt8 = 7, signature: UInt8 = 10, name: UInt8 = 0x11

    static func write(_ items: [(UInt8, Data)]) -> Data {
        var d = Data()
        for (t, v) in items {
            if v.isEmpty { d.append(contentsOf: [t, 0]); continue }
            var rest = v[...]
            while !rest.isEmpty { let c = rest.prefix(255); d.append(contentsOf: [t, UInt8(c.count)]); d.append(c); rest = rest.dropFirst(c.count) }
        }
        return d
    }
    static func read(_ data: Data) -> [UInt8: Data] {
        var out: [UInt8: Data] = [:]
        var b = [UInt8](data)[...]
        while b.count >= 2 {
            let t = b[b.startIndex], n = Int(b[b.startIndex + 1])
            b = b.dropFirst(2)
            let v = Data(b.prefix(n)); b = b.dropFirst(n)
            out[t, default: Data()].append(v)
        }
        return out
    }
}
