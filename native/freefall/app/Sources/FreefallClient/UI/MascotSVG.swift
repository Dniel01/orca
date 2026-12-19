import SwiftUI

/// CSS timing curves used by the mascot mockup.
enum CSSEase {
    static func out(_ t: Double) -> Double { unit(t, 0, 0, 0.58, 1) }
    static func inOut(_ t: Double) -> Double { unit(t, 0.42, 0, 0.58, 1) }
    static func ease(_ t: Double) -> Double { unit(t, 0.25, 0.1, 0.25, 1) }

    static func unit(_ t: Double, _ x1: Double, _ y1: Double, _ x2: Double, _ y2: Double) -> Double {
        let t = min(1, max(0, t))
        if t == 0 || t == 1 { return t }
        var lo = 0.0
        var hi = 1.0
        for _ in 0..<24 {
            let mid = (lo + hi) / 2
            if bezier(mid, x1, x2) < t { lo = mid } else { hi = mid }
        }
        return bezier((lo + hi) / 2, y1, y2)
    }

    private static func bezier(_ t: Double, _ a: Double, _ b: Double) -> Double {
        let u = 1 - t
        return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t
    }
}

enum CSSSample {
    /// `keys` are (portion of the cycle, value). `ease` runs inside each span.
    static func value(_ keys: [(Double, CGFloat)], at p: Double, ease: (Double) -> Double) -> CGFloat {
        let p = min(1, max(0, p))
        guard let first = keys.first else { return 0 }
        if p <= first.0 { return first.1 }
        for i in 1..<keys.count {
            let a = keys[i - 1]
            let b = keys[i]
            if p <= b.0 || i == keys.count - 1 {
                let span = b.0 - a.0
                let u = span <= 0 ? 1 : ease((p - a.0) / span)
                return a.1 + (b.1 - a.1) * CGFloat(u)
            }
        }
        return keys.last?.1 ?? 0
    }

    static func point(_ keys: [(Double, CGFloat, CGFloat)], at p: Double, ease: (Double) -> Double) -> CGPoint {
        CGPoint(
            x: value(keys.map { ($0.0, $0.1) }, at: p, ease: ease),
            y: value(keys.map { ($0.0, $0.2) }, at: p, ease: ease)
        )
    }

    static func hex(_ keys: [(Double, UInt32)], at p: Double, ease: (Double) -> Double) -> UInt32 {
        let p = min(1, max(0, p))
        guard let first = keys.first else { return 0 }
        if p <= first.0 { return first.1 }
        for i in 1..<keys.count {
            let a = keys[i - 1]
            let b = keys[i]
            if p <= b.0 || i == keys.count - 1 {
                let span = b.0 - a.0
                let u = span <= 0 ? 1 : ease((p - a.0) / span)
                return mix(a.1, b.1, CGFloat(u))
            }
        }
        return keys.last?.1 ?? 0
    }

    static func mix(_ a: UInt32, _ b: UInt32, _ u: CGFloat) -> UInt32 {
        func ch(_ hex: UInt32, _ shift: UInt32) -> CGFloat { CGFloat((hex >> shift) & 0xFF) }
        func byte(_ left: CGFloat, _ right: CGFloat) -> UInt32 {
            UInt32((left + (right - left) * u).rounded())
        }
        let r = byte(ch(a, 16), ch(b, 16))
        let g = byte(ch(a, 8), ch(b, 8))
        let bl = byte(ch(a, 0), ch(b, 0))
        return (r << 16) | (g << 8) | bl
    }
}

enum MascotPaint {
    static func color(_ hex: UInt32) -> Color {
        Color(nsColor: NSColor(hex: hex))
    }
}

/// The mockup paths. Enough of SVG to copy those `d` strings: moves, lines,
/// cubics, smooth cubics, arcs and closes.
enum SVGPath {
    static func make(_ d: String) -> Path {
        var path = Path()
        var i = d.startIndex
        let end = d.endIndex
        var cmd: Character = " "
        var cx: CGFloat = 0
        var cy: CGFloat = 0
        var sx: CGFloat = 0
        var sy: CGFloat = 0
        var ctrl = CGPoint.zero
        var cubic = false

        func skip() {
            while i < end {
                let c = d[i]
                if c == "," || c == " " || c == "\n" || c == "\r" || c == "\t" {
                    i = d.index(after: i)
                } else {
                    break
                }
            }
        }

        func hasNumber() -> Bool {
            skip()
            guard i < end else { return false }
            let c = d[i]
            return c.isNumber || c == "+" || c == "-" || c == "."
        }

        func read() -> CGFloat {
            skip()
            let start = i
            if i < end, d[i] == "+" || d[i] == "-" { i = d.index(after: i) }
            var digits = false
            var dot = false
            while i < end {
                let c = d[i]
                if c.isNumber {
                    digits = true
                    i = d.index(after: i)
                } else if c == "." && !dot {
                    dot = true
                    i = d.index(after: i)
                } else {
                    break
                }
            }
            guard digits, let n = Double(d[start..<i]) else { return 0 }
            return CGFloat(n)
        }

        func reflect() -> CGPoint {
            cubic ? CGPoint(x: 2 * cx - ctrl.x, y: 2 * cy - ctrl.y) : CGPoint(x: cx, y: cy)
        }

        func curve(to endPoint: CGPoint, c1: CGPoint, c2: CGPoint) {
            path.addCurve(to: endPoint, control1: c1, control2: c2)
            cx = endPoint.x
            cy = endPoint.y
            ctrl = c2
            cubic = true
        }

        func arc(rx: CGFloat, ry: CGFloat, rotation: CGFloat, large: Bool, sweep: Bool, x2: CGFloat, y2: CGFloat) {
            addArc(&path, x1: cx, y1: cy, rx: rx, ry: ry, rotation: rotation, large: large, sweep: sweep, x2: x2, y2: y2)
            cx = x2
            cy = y2
            cubic = false
        }

        while true {
            skip()
            if i >= end { break }
            let ch = d[i]
            if ch.isLetter {
                cmd = ch
                i = d.index(after: i)
            } else if cmd == " " {
                break
            }
            switch cmd {
            case "M", "m":
                let x = read()
                let y = read()
                if cmd == "m" { cx += x; cy += y } else { cx = x; cy = y }
                sx = cx
                sy = cy
                path.move(to: CGPoint(x: cx, y: cy))
                cubic = false
                cmd = cmd == "M" ? "L" : "l"
            case "L", "l":
                let x = read()
                let y = read()
                if cmd == "l" { cx += x; cy += y } else { cx = x; cy = y }
                path.addLine(to: CGPoint(x: cx, y: cy))
                cubic = false
            case "H", "h":
                let x = read()
                cx = cmd == "h" ? cx + x : x
                path.addLine(to: CGPoint(x: cx, y: cy))
                cubic = false
            case "V", "v":
                let y = read()
                cy = cmd == "v" ? cy + y : y
                path.addLine(to: CGPoint(x: cx, y: cy))
                cubic = false
            case "C", "c":
                let a = read(), b = read(), c = read(), e = read(), f = read(), g = read()
                let c1 = cmd == "c" ? CGPoint(x: cx + a, y: cy + b) : CGPoint(x: a, y: b)
                let c2 = cmd == "c" ? CGPoint(x: cx + c, y: cy + e) : CGPoint(x: c, y: e)
                let to = cmd == "c" ? CGPoint(x: cx + f, y: cy + g) : CGPoint(x: f, y: g)
                curve(to: to, c1: c1, c2: c2)
            case "S", "s":
                let a = read(), b = read(), c = read(), e = read()
                let c1 = reflect()
                let c2 = cmd == "s" ? CGPoint(x: cx + a, y: cy + b) : CGPoint(x: a, y: b)
                let to = cmd == "s" ? CGPoint(x: cx + c, y: cy + e) : CGPoint(x: c, y: e)
                curve(to: to, c1: c1, c2: c2)
            case "A", "a":
                let rx = read(), ry = read(), rot = read()
                let large = read() != 0
                let sweep = read() != 0
                let x = read(), y = read()
                let toX = cmd == "a" ? cx + x : x
                let toY = cmd == "a" ? cy + y : y
                arc(rx: rx, ry: ry, rotation: rot, large: large, sweep: sweep, x2: toX, y2: toY)
            case "Z", "z":
                path.closeSubpath()
                cx = sx
                cy = sy
                cubic = false
            default:
                return path
            }
        }
        return path
    }
}

/// SVG arc, as a short run of cubics. The highlight and the palette bite use one.
private func addArc(_ path: inout Path, x1: CGFloat, y1: CGFloat, rx: CGFloat, ry: CGFloat,
                    rotation: CGFloat, large: Bool, sweep: Bool, x2: CGFloat, y2: CGFloat) {
    if rx == 0 || ry == 0 || (x1 == x2 && y1 == y2) {
        path.addLine(to: CGPoint(x: x2, y: y2))
        return
    }
    var rx = abs(rx)
    var ry = abs(ry)
    let phi = rotation * .pi / 180
    let cosPhi = cos(phi)
    let sinPhi = sin(phi)
    let dx = (x1 - x2) / 2
    let dy = (y1 - y2) / 2
    let x1p = cosPhi * dx + sinPhi * dy
    let y1p = -sinPhi * dx + cosPhi * dy
    var rxsq = rx * rx
    var rysq = ry * ry
    let x1psq = x1p * x1p
    let y1psq = y1p * y1p
    let lam = x1psq / rxsq + y1psq / rysq
    if lam > 1 {
        let s = sqrt(lam)
        rx *= s
        ry *= s
        rxsq = rx * rx
        rysq = ry * ry
    }
    let sign: CGFloat = large == sweep ? -1 : 1
    let den = rxsq * y1psq + rysq * x1psq
    let num = max(0, rxsq * rysq - rxsq * y1psq - rysq * x1psq)
    let coef = den == 0 ? 0 : sign * sqrt(num / den)
    let cxp = coef * rx * y1p / ry
    let cyp = coef * -ry * x1p / rx
    let cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2
    let cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2

    func ang(_ ux: CGFloat, _ uy: CGFloat, _ vx: CGFloat, _ vy: CGFloat) -> CGFloat {
        let dot = ux * vx + uy * vy
        let len = sqrt(ux * ux + uy * uy) * sqrt(vx * vx + vy * vy)
        guard len > 0 else { return 0 }
        var a = acos(min(1, max(-1, dot / len)))
        if ux * vy - uy * vx < 0 { a = -a }
        return a
    }

    let theta = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
    var delta = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
    if !sweep && delta > 0 { delta -= 2 * .pi }
    if sweep && delta < 0 { delta += 2 * .pi }
    let pieces = max(1, Int(ceil(abs(Double(delta)) / (Double.pi / 2))))
    let step = delta / CGFloat(pieces)
    for n in 0..<pieces {
        let t1 = theta + step * CGFloat(n)
        let t2 = t1 + step
        let k = 4 / 3 * tan(step / 4)
        func point(_ th: CGFloat) -> CGPoint {
            CGPoint(
                x: cx + rx * cos(th) * cosPhi - ry * sin(th) * sinPhi,
                y: cy + rx * cos(th) * sinPhi + ry * sin(th) * cosPhi
            )
        }
        func deriv(_ th: CGFloat) -> CGPoint {
            CGPoint(
                x: -rx * sin(th) * cosPhi - ry * cos(th) * sinPhi,
                y: -rx * sin(th) * sinPhi + ry * cos(th) * cosPhi
            )
        }
        let p1 = point(t1)
        let p2 = point(t2)
        let d1 = deriv(t1)
        let d2 = deriv(t2)
        path.addCurve(
            to: p2,
            control1: CGPoint(x: p1.x + k * d1.x, y: p1.y + k * d1.y),
            control2: CGPoint(x: p2.x - k * d2.x, y: p2.y - k * d2.y)
        )
    }
}
