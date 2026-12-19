import AppKit
import SwiftUI

/// Motion for the thought-bubble icons, in the mockup's 40-box. Reduce Motion is the finished, still frame.
enum ActivityMotion {
    struct DesignPose: Equatable {
        var brush: CGPoint
        var tip: UInt32
        var mixColor: UInt32
        var mix: CGFloat
    }

    struct WritePose: Equatable {
        var lines: [CGFloat]
        var pencil: CGPoint
    }

    /// Brush visits each well and comes back to the mix. `mix` stays 1: the puddle is always there, and only its colour changes.
    static func design(at time: Double, reduce: Bool) -> DesignPose {
        let home = CGPoint(x: 15.5, y: 26)
        if reduce { return DesignPose(brush: home, tip: 0xFF4D14, mixColor: 0xFF4D14, mix: 1) }
        let p = phase(time, 4.8)
        let brush = CSSSample.point([
            (0, 15.5, 26), (0.10, 11.75, 20.75), (0.22, 15.5, 26), (0.34, 14.75, 13.25),
            (0.46, 15.5, 26), (0.58, 22.25, 11.75), (0.70, 15.5, 26), (0.82, 28.25, 17.75),
            (0.94, 15.5, 26), (1, 15.5, 26),
        ], at: p, ease: CSSEase.inOut)
        let tip = CSSSample.hex([
            (0, 0xFF4D14), (0.10, 0xFF4D14), (0.34, 0x3B82F6), (0.58, 0x22C55E), (0.82, 0xEAB308), (1, 0xFF4D14),
        ], at: p, ease: CSSEase.inOut)
        let mix = CSSSample.hex([
            (0, 0xFF4D14), (0.22, 0xFF4D14), (0.46, 0x9A5A9E), (0.70, 0x6F8F4A), (0.94, 0xB08A3A), (1, 0xFF4D14),
        ], at: p, ease: CSSEase.inOut)
        return DesignPose(brush: brush, tip: tip, mixColor: mix, mix: 1)
    }

    /// «<» dips, then «>» dips, on a 1.6 s loop. The bar is not in this pair.
    static func codeGlow(at time: Double, reduce: Bool) -> (Double, Double) {
        if reduce { return (1, 1) }
        let t = wrapped(time, 1.6)
        return (bracket(t), bracket(t - 0.8))
    }

    /// Degrees for the legs on one side. The other side is the opposite. The body does not use this.
    static func bugSwing(at time: Double, reduce: Bool) -> Double {
        if reduce { return 0 }
        let half = 0.35
        let t = wrapped(time, half * 2)
        if t <= half { return -18 + 36 * CSSEase.inOut(t / half) }
        return 18 - 36 * CSSEase.inOut((t - half) / half)
    }

    /// The plan line draws over the first 70% of 3 s, then holds.
    static func planTrim(at time: Double, reduce: Bool) -> CGFloat {
        if reduce { return 1 }
        let t = wrapped(time, 3)
        return t >= 2.1 ? 1 : CGFloat(t / 2.1)
    }

    /// Where the plan pencil is shifted, in the 40-box. Reduce Motion parks it on the finished corner.
    static func planShift(at time: Double, reduce: Bool) -> CGPoint {
        if reduce { return CGPoint(x: -6, y: 6) }
        return CSSSample.point([
            (0, -6, 6), (0.166, -6, -12), (0.276, 6, -12), (0.35, 6, -4),
            (0.424, 14, -4), (0.516, 14, 6), (0.70, -6, 6), (0.85, -6, 6), (1, -6, 6),
        ], at: wrapped(time, 3) / 3) { $0 }
    }

    /// Three lines, each drawn in turn across 3.6 s. The pencil translation follows them.
    static func write(at time: Double, reduce: Bool) -> WritePose {
        if reduce { return WritePose(lines: [1, 1, 1], pencil: CGPoint(x: 2, y: -10)) }
        let p = phase(time, 3.6)
        func shown(_ keys: [(Double, CGFloat)], _ length: CGFloat) -> CGFloat {
            let offset = CSSSample.value(keys, at: p) { $0 }
            return min(1, max(0, 1 - offset / length))
        }
        let lines = [
            shown([(0, 14), (0.25, 0), (0.92, 0), (1, 14)], 14),
            shown([(0, 14), (0.30, 14), (0.55, 0), (0.92, 0), (1, 14)], 14),
            shown([(0, 9), (0.60, 9), (0.75, 0), (0.92, 0), (1, 9)], 9),
        ]
        let pencil = CSSSample.point([
            (0, -7, -22), (0.25, 7, -22), (0.30, -7, -16), (0.55, 7, -16),
            (0.60, -7, -10), (0.75, 2, -10), (0.92, 2, -10), (1, -7, -22),
        ], at: p) { $0 }
        return WritePose(lines: lines, pencil: pencil)
    }

    static func searchNudge(at time: Double, reduce: Bool) -> CGSize {
        if reduce { return .zero }
        let p = CSSSample.point([
            (0, 0, 0), (0.25, 3, -1), (0.50, 1, 2), (0.75, -2, 0), (1, 0, 0),
        ], at: phase(time, 2.4), ease: CSSEase.inOut)
        return CGSize(width: p.x, height: p.y)
    }

    static func thinkDots(at time: Double, reduce: Bool) -> [Double] {
        if reduce { return [1, 1, 1] }
        return [0, 0.2, 0.4].map { delay in
            let t = wrapped(time - delay, 1)
            let u = t <= 0.5 ? CSSEase.inOut(t / 0.5) : 1 - CSSEase.inOut((t - 0.5) / 0.5)
            return 0.25 + 0.75 * u
        }
    }

    static func blobScale(at time: Double, delay: Double, reduce: Bool) -> CGFloat {
        if reduce { return 1 }
        let t = wrapped(time - delay, 2)
        let u = t <= 1 ? CSSEase.inOut(t / 1) : 1 - CSSEase.inOut((t - 1) / 1)
        return 1 + 0.25 * CGFloat(u)
    }

    private static func bracket(_ local: Double) -> Double {
        let p = wrapped(local, 1.6) / 1.6
        return Double(CSSSample.value([(0, 1), (0.25, 0.3), (0.60, 1), (1, 1)], at: p, ease: CSSEase.inOut))
    }

    private static func phase(_ time: Double, _ cycle: Double) -> Double { wrapped(time, cycle) / cycle }

    private static func wrapped(_ time: Double, _ cycle: Double) -> Double {
        var t = time.truncatingRemainder(dividingBy: cycle)
        if t < 0 { t += cycle }
        return t
    }
}

struct ThoughtBubble: View {
    var kind: ActivityKind
    var time: Double
    var since: Double
    /// Proofs pass false. Nil follows the system.
    var reduceMotion: Bool? = nil

    var body: some View {
        let reduce = reduceMotion ?? Theme.Motion.reduce
        let scale = ThoughtEntrance.scale(since: since, reduce: reduce)
        let k = CornerMascot.card
        ZStack {
            pip(11 * k, CGSize(width: -16.5 * k, height: 50.5 * k))
            pip(7 * k, CGSize(width: -28.5 * k, height: 64.5 * k))
            ActivityIcon(kind: kind, time: time, reduceMotion: reduceMotion)
                .frame(width: CornerMascot.iconBox, height: CornerMascot.iconBox)
                .frame(width: CornerMascot.thoughtSize.width, height: CornerMascot.thoughtSize.height)
                .background(
                    Capsule().fill(CornerMascot.thought)
                        .overlay(Capsule().stroke(IconArt.line, lineWidth: 1))
                )
                .scaleEffect(scale)
        }
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }

    private func pip(_ d: CGFloat, _ shift: CGSize) -> some View {
        Circle().fill(CornerMascot.thought)
            .frame(width: d, height: d)
            .overlay(Circle().stroke(IconArt.line, lineWidth: 1))
            .offset(shift)
    }
}

struct ActivityIcon: View {
    var kind: ActivityKind
    var time: Double
    var reduceMotion: Bool? = nil

    var body: some View {
        if let reduceMotion {
            board(reduce: reduceMotion)
        } else {
            board(reduce: Theme.Motion.reduce)
        }
    }

    private func board(reduce: Bool) -> some View {
        GeometryReader { geo in
            let box = min(geo.size.width, geo.size.height)
            Canvas { context, _ in
                let unit = box / 40
                var ctx = context
                ctx.scaleBy(x: unit, y: unit)
                ctx.translateBy(x: 28, y: 28)
                IconArt.paint(&ctx, kind: kind, time: time, reduce: reduce)
            }
            .frame(width: box * 2.4, height: box * 2.4)
            .position(x: geo.size.width / 2, y: geo.size.height / 2)
        }
        .accessibilityHidden(true)
    }
}

/// The seven bubble pictures, in a 40-box. The canvas is padded so a pencil can stick out.
private enum IconArt {
    static let line = MascotPaint.color(0x3A3E48)
    static let orange = CornerMascot.iris
    static let ink = MascotPaint.color(0x8B909C)

    static func paint(_ c: inout GraphicsContext, kind: ActivityKind, time: Double, reduce: Bool) {
        switch kind {
        case .design: design(&c, time: time, reduce: reduce)
        case .code: code(&c, time: time, reduce: reduce)
        case .debug: bug(&c, time: time, reduce: reduce)
        case .think: dots(&c, time: time, reduce: reduce)
        case .plan: plan(&c, time: time, reduce: reduce)
        case .write: page(&c, time: time, reduce: reduce)
        case .search: glass(&c, time: time, reduce: reduce)
        }
    }

    private static func design(_ c: inout GraphicsContext, time: Double, reduce: Bool) {
        let pose = ActivityMotion.design(at: time, reduce: reduce)
        c.drawLayer { g in
            g.translateBy(x: 2, y: 2)
            g.scaleBy(x: 1.5, y: 1.5)
            g.fill(SVGPath.make("M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"), with: .color(MascotPaint.color(0xF4F2EC)))
            let wells: [(CGFloat, CGFloat, UInt32, Double)] = [
                (6.5, 12.5, 0xFF4D14, 0), (8.5, 7.5, 0x3B82F6, 0.3),
                (13.5, 6.5, 0x22C55E, 0.6), (17.5, 10.5, 0xEAB308, 0.9),
            ]
            for well in wells {
                let s = ActivityMotion.blobScale(at: time, delay: well.3, reduce: reduce)
                g.drawLayer { b in
                    b.translateBy(x: well.0, y: well.1)
                    b.scaleBy(x: s, y: s)
                    b.fill(Path(ellipseIn: CGRect(x: -1.8, y: -1.8, width: 3.6, height: 3.6)), with: .color(MascotPaint.color(well.2)))
                }
            }
        }
        c.fill(Path(ellipseIn: CGRect(x: 15.5 - 3.4, y: 26 - 2.6, width: 6.8, height: 5.2)), with: .color(MascotPaint.color(pose.mixColor)))
        c.drawLayer { b in
            b.translateBy(x: pose.brush.x, y: pose.brush.y)
            b.stroke(SVGPath.make("M3 -3 15 -15"), with: .color(MascotPaint.color(0xA0673A)), style: StrokeStyle(lineWidth: 3, lineCap: .round))
            b.fill(SVGPath.make("M1.5 -4.5 4.5 -1.5 2.5 .5-.5-2.5z"), with: .color(MascotPaint.color(0xC9CDD6)))
            b.fill(SVGPath.make("M.8-1.6C-.9-1.6-2.4 0-2.4 2c0 1 .5 1.6 1.2 1.6 1.9 0 3.4-1.7 3.4-3.6 0-.9-.6-1.6-1.4-1.6z"), with: .color(MascotPaint.color(pose.tip)))
        }
    }

    private static func code(_ c: inout GraphicsContext, time: Double, reduce: Bool) {
        let glow = ActivityMotion.codeGlow(at: time, reduce: reduce)
        let style = StrokeStyle(lineWidth: 3.6, lineCap: .round, lineJoin: .round)
        c.drawLayer { g in
            g.opacity = glow.0
            g.stroke(SVGPath.make("M13 12 5 20l8 8"), with: .color(orange), style: style)
        }
        c.drawLayer { g in
            g.opacity = glow.1
            g.stroke(SVGPath.make("M27 12l8 8-8 8"), with: .color(orange), style: style)
        }
        c.stroke(SVGPath.make("M23 9l-6 22"), with: .color(.white), style: style)
    }

    private static func bug(_ c: inout GraphicsContext, time: Double, reduce: Bool) {
        let swing = ActivityMotion.bugSwing(at: time, reduce: reduce)
        c.fill(Path(ellipseIn: CGRect(x: 12, y: 13, width: 16, height: 20)), with: .color(orange))
        c.fill(Path(ellipseIn: CGRect(x: 15, y: 6, width: 10, height: 10)), with: .color(orange))
        c.stroke(SVGPath.make("M20 15v17M17 7l-3-4M23 7l3-4"), with: .color(.white), style: StrokeStyle(lineWidth: 2.2, lineCap: .round))
        leg(&c, "M12 19H5", at: CGPoint(x: 12, y: 19), degrees: swing)
        leg(&c, "M12 25H4", at: CGPoint(x: 12, y: 25), degrees: -swing)
        leg(&c, "M13 31l-6 4", at: CGPoint(x: 13, y: 33), degrees: swing)
        leg(&c, "M28 19h7", at: CGPoint(x: 28, y: 19), degrees: -swing)
        leg(&c, "M28 25h8", at: CGPoint(x: 28, y: 25), degrees: swing)
        leg(&c, "M27 31l6 4", at: CGPoint(x: 27, y: 33), degrees: -swing)
    }

    private static func leg(_ c: inout GraphicsContext, _ d: String, at origin: CGPoint, degrees: Double) {
        c.drawLayer { g in
            g.translateBy(x: origin.x, y: origin.y)
            g.rotate(by: .degrees(degrees))
            g.translateBy(x: -origin.x, y: -origin.y)
            g.stroke(SVGPath.make(d), with: .color(.white), style: StrokeStyle(lineWidth: 2.2, lineCap: .round))
        }
    }

    private static func dots(_ c: inout GraphicsContext, time: Double, reduce: Bool) {
        let levels = ActivityMotion.thinkDots(at: time, reduce: reduce)
        for (i, x) in [10, 20, 30].enumerated() {
            c.drawLayer { g in
                g.opacity = i < levels.count ? levels[i] : 1
                g.fill(Path(ellipseIn: CGRect(x: CGFloat(x) - 3.6, y: 16.4, width: 7.2, height: 7.2)), with: .color(orange))
            }
        }
    }

    private static func plan(_ c: inout GraphicsContext, time: Double, reduce: Bool) {
        c.fill(Path(roundedRect: CGRect(x: 5, y: 6, width: 30, height: 28), cornerRadius: 2), with: .color(MascotPaint.color(0x1E4FA3)))
        c.stroke(SVGPath.make("M5 13h30M5 20h30M5 27h30M12 6v28M19 6v28M26 6v28"), with: .color(MascotPaint.color(0x5B86D6)), style: StrokeStyle(lineWidth: 1))
        let trim = ActivityMotion.planTrim(at: time, reduce: reduce)
        let drawn = SVGPath.make("M10 29V11h12v8h8v10z").trimmedPath(from: 0, to: trim)
        c.stroke(drawn, with: .color(.white), style: StrokeStyle(lineWidth: 2.2, lineJoin: .round))
        let pen = ActivityMotion.planShift(at: time, reduce: reduce)
        c.drawLayer { g in
            g.translateBy(x: pen.x, y: pen.y)
            g.fill(SVGPath.make("M33 2l4 4-16 16-5 1 1-5z"), with: .color(orange))
        }
    }

    private static func page(_ c: inout GraphicsContext, time: Double, reduce: Bool) {
        let pose = ActivityMotion.write(at: time, reduce: reduce)
        c.fill(Path(roundedRect: CGRect(x: 6, y: 5, width: 22, height: 30), cornerRadius: 2), with: .color(MascotPaint.color(0xF4F2EC)))
        let rows = ["M10 12h14", "M10 18h14", "M10 24h9"]
        for (i, d) in rows.enumerated() {
            let shown = i < pose.lines.count ? pose.lines[i] : 0
            guard shown > 0 else { continue }
            c.stroke(SVGPath.make(d).trimmedPath(from: 0, to: shown), with: .color(ink), style: StrokeStyle(lineWidth: 2, lineCap: .round))
        }
        c.drawLayer { g in
            g.translateBy(x: pose.pencil.x, y: pose.pencil.y)
            g.fill(SVGPath.make("M36 14 22 32l-5 2 1-5 14-18z"), with: .color(orange))
        }
    }

    private static func glass(_ c: inout GraphicsContext, time: Double, reduce: Bool) {
        let nudge = ActivityMotion.searchNudge(at: time, reduce: reduce)
        c.drawLayer { g in
            g.translateBy(x: nudge.width, y: nudge.height)
            let lens = Path(ellipseIn: CGRect(x: 5.5, y: 5.5, width: 21, height: 21))
            g.fill(lens, with: .color(line))
            g.stroke(lens, with: .color(MascotPaint.color(0xF4F2EC)), style: StrokeStyle(lineWidth: 3.4))
            g.stroke(SVGPath.make("M10.5 13.5a6 6 0 0 1 5-5"), with: .color(.white), style: StrokeStyle(lineWidth: 2.2, lineCap: .round))
            g.stroke(SVGPath.make("M23.6 23.6 26.5 26.5"), with: .color(MascotPaint.color(0xC9CDD6)), style: StrokeStyle(lineWidth: 3.4, lineCap: .round))
            g.stroke(SVGPath.make("M27 27 35 35"), with: .color(orange), style: StrokeStyle(lineWidth: 6, lineCap: .round))
        }
    }
}
