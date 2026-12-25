// Numeri interi grandi senza segno, quanto basta per SRP-6a a 3072 bit (abbinamento dell'Apple TV).
// Limb da 32 bit in ordine little-endian; divisione col metodo D di Knuth.
import Foundation

struct BigUInt: Equatable, Comparable {
    var limbs: [UInt32] // cifra meno significativa per prima, senza zeri in testa

    init(_ v: UInt64 = 0) { limbs = [UInt32(truncatingIfNeeded: v), UInt32(truncatingIfNeeded: v >> 32)]; trim() }
    init(limbs: [UInt32]) { self.limbs = limbs; trim() }
    /// dai byte big-endian
    init(bytes: [UInt8]) {
        var l: [UInt32] = []
        var i = bytes.count
        while i > 0 {
            let s = max(0, i - 4)
            var w: UInt32 = 0
            for b in bytes[s..<i] { w = (w << 8) | UInt32(b) }
            l.append(w)
            i = s
        }
        self.init(limbs: l)
    }
    init(data: Data) { self.init(bytes: [UInt8](data)) }
    init?(hex: String) {
        let h = hex.filter { !$0.isWhitespace }
        var bytes: [UInt8] = []
        var s = h.count % 2 == 1 ? "0" + h : h
        while !s.isEmpty { guard let b = UInt8(s.prefix(2), radix: 16) else { return nil }; bytes.append(b); s.removeFirst(2) }
        self.init(bytes: bytes)
    }

    var isZero: Bool { limbs.isEmpty }
    private mutating func trim() { while let l = limbs.last, l == 0 { limbs.removeLast() } }

    /// byte big-endian minimi (come int_to_bytes di Python: 0 → [0])
    var bytes: [UInt8] {
        if limbs.isEmpty { return [0] }
        var out: [UInt8] = []
        for w in limbs.reversed() { out += [UInt8(w >> 24), UInt8((w >> 16) & 0xff), UInt8((w >> 8) & 0xff), UInt8(w & 0xff)] }
        while out.count > 1 && out[0] == 0 { out.removeFirst() }
        return out
    }
    /// byte big-endian riempiti a sinistra fino a `count`
    func bytes(padTo count: Int) -> [UInt8] { let b = bytes; return b.count >= count ? b : [UInt8](repeating: 0, count: count - b.count) + b }

    static func < (a: BigUInt, b: BigUInt) -> Bool {
        if a.limbs.count != b.limbs.count { return a.limbs.count < b.limbs.count }
        for i in stride(from: a.limbs.count - 1, through: 0, by: -1) where a.limbs[i] != b.limbs[i] { return a.limbs[i] < b.limbs[i] }
        return false
    }

    static func + (a: BigUInt, b: BigUInt) -> BigUInt {
        var r = [UInt32](repeating: 0, count: max(a.limbs.count, b.limbs.count) + 1)
        var carry: UInt64 = 0
        for i in 0..<(r.count - 1) {
            let s = UInt64(i < a.limbs.count ? a.limbs[i] : 0) + UInt64(i < b.limbs.count ? b.limbs[i] : 0) + carry
            r[i] = UInt32(truncatingIfNeeded: s); carry = s >> 32
        }
        r[r.count - 1] = UInt32(carry)
        return BigUInt(limbs: r)
    }

    /// a - b con a >= b
    static func - (a: BigUInt, b: BigUInt) -> BigUInt {
        precondition(!(a < b), "BigUInt: sottrazione negativa")
        var r = a.limbs
        var borrow: Int64 = 0
        for i in 0..<r.count {
            var d = Int64(r[i]) - Int64(i < b.limbs.count ? b.limbs[i] : 0) - borrow
            if d < 0 { d += 1 << 32; borrow = 1 } else { borrow = 0 }
            r[i] = UInt32(d)
        }
        return BigUInt(limbs: r)
    }

    static func * (a: BigUInt, b: BigUInt) -> BigUInt {
        if a.isZero || b.isZero { return BigUInt() }
        var r = [UInt32](repeating: 0, count: a.limbs.count + b.limbs.count)
        for i in 0..<a.limbs.count {
            var carry: UInt64 = 0
            let ai = UInt64(a.limbs[i])
            if ai == 0 { continue }
            for j in 0..<b.limbs.count {
                let t = ai * UInt64(b.limbs[j]) + UInt64(r[i + j]) + carry
                r[i + j] = UInt32(truncatingIfNeeded: t); carry = t >> 32
            }
            var k = i + b.limbs.count
            while carry != 0 { let t = UInt64(r[k]) + carry; r[k] = UInt32(truncatingIfNeeded: t); carry = t >> 32; k += 1 }
        }
        return BigUInt(limbs: r)
    }

    /// resto della divisione (Knuth, algoritmo D)
    static func % (a: BigUInt, m: BigUInt) -> BigUInt {
        precondition(!m.isZero, "BigUInt: modulo zero")
        if a < m { return a }
        if m.limbs.count == 1 {
            let d = UInt64(m.limbs[0]); var rem: UInt64 = 0
            for w in a.limbs.reversed() { rem = ((rem << 32) | UInt64(w)) % d }
            return BigUInt(rem)
        }
        // normalizza: il limb più alto del divisore con il bit alto acceso
        let s = UInt32(m.limbs.last!.leadingZeroBitCount)
        let v = shl(m.limbs, s), n = v.count
        var u = shl(a.limbs, s); u.append(0)
        let mCount = u.count - n - 1
        let vTop = UInt64(v[n - 1]), vNext = UInt64(v[n - 2])
        for j in stride(from: mCount, through: 0, by: -1) {
            let num = (UInt64(u[j + n]) << 32) | UInt64(u[j + n - 1])
            var qhat = num / vTop, rhat = num % vTop
            while qhat >= (1 << 32) || qhat * vNext > ((rhat << 32) | UInt64(u[j + n - 2])) {
                qhat -= 1; rhat += vTop
                if rhat >= (1 << 32) { break }
            }
            // u[j..j+n] -= qhat * v
            var borrow: Int64 = 0, carry: UInt64 = 0
            for i in 0..<n {
                let p = qhat * UInt64(v[i]) + carry
                carry = p >> 32
                let t = Int64(u[i + j]) - borrow - Int64(p & 0xffff_ffff)
                u[i + j] = UInt32(truncatingIfNeeded: t)
                borrow = t < 0 ? 1 : 0
            }
            let t = Int64(u[j + n]) - borrow - Int64(carry)
            u[j + n] = UInt32(truncatingIfNeeded: t)
            if t < 0 { // troppo: si riaggiunge il divisore
                var c: UInt64 = 0
                for i in 0..<n { let s2 = UInt64(u[i + j]) + UInt64(v[i]) + c; u[i + j] = UInt32(truncatingIfNeeded: s2); c = s2 >> 32 }
                u[j + n] = UInt32(truncatingIfNeeded: UInt64(u[j + n]) + c)
            }
        }
        return BigUInt(limbs: shr(Array(u[0..<n]), s))
    }

    private static func shl(_ x: [UInt32], _ s: UInt32) -> [UInt32] {
        if s == 0 { return x }
        var r = [UInt32](repeating: 0, count: x.count + 1)
        for i in 0..<x.count { r[i] |= x[i] << s; r[i + 1] = x[i] >> (32 - s) }
        if r.last == 0 { r.removeLast() }
        return r
    }
    private static func shr(_ x: [UInt32], _ s: UInt32) -> [UInt32] {
        if s == 0 { return x }
        var r = [UInt32](repeating: 0, count: x.count)
        for i in 0..<x.count { r[i] = x[i] >> s; if i + 1 < x.count { r[i] |= x[i + 1] << (32 - s) } }
        return r
    }

    /// (base ^ exp) mod m, a finestra di 1 bit (basta per l'abbinamento, che si fa una volta)
    static func modPow(_ base: BigUInt, _ exp: BigUInt, _ m: BigUInt) -> BigUInt {
        var result = BigUInt(1) % m
        var b = base % m
        for w in exp.limbs {
            var word = w
            for _ in 0..<32 {
                if word & 1 == 1 { result = (result * b) % m }
                b = (b * b) % m
                word >>= 1
            }
        }
        return result
    }

    static func ^ (a: BigUInt, b: BigUInt) -> BigUInt { // xor
        var r = [UInt32](repeating: 0, count: max(a.limbs.count, b.limbs.count))
        for i in 0..<r.count { r[i] = (i < a.limbs.count ? a.limbs[i] : 0) ^ (i < b.limbs.count ? b.limbs[i] : 0) }
        return BigUInt(limbs: r)
    }
}
