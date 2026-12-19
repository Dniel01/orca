import AppKit
import SwiftUI

/// Motion for the thought-bubble icons. Reduce Motion is the finished, still frame.
enum ActivityMotion {
    struct DesignPose: Equatable {
        var brush: CGPoint
        var mix: CGFloat
        var well: Int
    }

    struct WritePose: Equatable {
        var lines: [CGFloat]
        var pencil: CGPoint
    }

    static let wells: [CGPoint] = [
        CGPoint(x: 9, y: 16),
        CGPoint(x: 14, y: 9),
        CGPoint(x: 20, y: 15),
        CGPoint(x: 15, y: 21),
    ]
    static let mixPoint = CGPoint(x: 14, y: 15)

    /// Outer rectangle, then the two inner lines. The pencil follows this, in a 28-point box.
    static let planSegments: [(CGPoint, CGPoint)] = [
        (CGPoint(x: 5, y: 5), CGPoint(x: 23, y: 5)),
        (CGPoint(x: 23, y: 5), CGPoint(x: 23, y: 21)),
        (CGPoint(x: 23, y: 21), CGPoint(x: 5, y: 21)),
        (CGPoint(x: 5, y: 21), CGPoint(x: 5, y: 5)),
        (CGPoint(x: 7, y: 12), CGPoint(x: 21, y: 12)),
        (CGPoint(x: 14, y: 7), CGPoint(x: 14, y: 19)),
    ]

    static func design(at time: Double, reduce: Bool) -> DesignPose {
        if reduce { return DesignPose(brush: mixPoint, mix: 1, well: 4) }
        let period = 3.2
        var t = time.truncatingRemainder(dividingBy: period)
        if t < 0 { t += period }
        let seg = period / 5
        let i = min(4, Int(t / seg))
        let local = CGFloat((t - Double(i) * seg) / seg)
        let from = i == 0 ? wells[0] : (i == 4 ? wells[3] : wells[i - 1])
        let to = i == 4 ? mixPoint : wells[i]
        let k: CGFloat = local < 0.7 ? 0 : (local - 0.7) / 0.3
        return DesignPose(
            brush: CGPoint(x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k),
            mix: i == 4 ? k : 0,
            well: i
        )
    }

    /// First half lights «<», second half lights «>». The bar stays on.
    static func codeGlow(at time: Double, reduce: Bool) -> (Double, Double) {
        if reduce { return (1, 1) }
        var t = time.truncatingRemainder(dividingBy: 1.2)
        if t < 0 { t += 1.2 }
        return t < 0.6 ? (1, 0.28) : (0.28, 1)
    }

    /// Degrees. The body does not use this.
    static func bugSwing(at time: Double, reduce: Bool) -> Double {
        if reduce { return 0 }
        return sin(2 * .pi * time / 0.7) * 24
    }

    static func planTrim(at time: Double, reduce: Bool) -> CGFloat {
        if reduce { return 1 }
        var t = time.truncatingRemainder(dividingBy: 3.2)
        if t < 0 { t += 3.2 }
        return t >= 2.4 ? 1 : CGFloat(t / 2.4)
    }

    static func planPoint(_ trim: CGFloat) -> CGPoint {
        let lengths = planSegments.map { hypot($0.1.x - $0.0.x, $0.1.y - $0.0.y) }
        let total = lengths.reduce(0, +)
        var remain = min(1, max(0, trim)) * total
        for (index, seg) in planSegments.enumerated() {
            let len = lengths[index]
            if remain <= len || index == planSegments.count - 1 {
                let k = len == 0 ? 1 : min(1, remain / len)
                return CGPoint(x: seg.0.x + (seg.1.x - seg.0.x) * k, y: seg.0.y + (seg.1.y - seg.0.y) * k)
            }
            remain -= len
        }
        return planSegments[0].0
    }

    /// Three lines, each drawn in 0.8 s, then a short pause. Pencil follows the stroke.
    static func write(at time: Double, reduce: Bool) -> WritePose {
        let ys: [CGFloat] = [8, 12.5, 17]
        if reduce { return WritePose(lines: [1, 1, 1], pencil: CGPoint(x: 19, y: ys[2])) }
        let lineDur = 0.8
        let step = lineDur + 0.25
        var t = time.truncatingRemainder(dividingBy: step * 3)
        if t < 0 { t += step * 3 }
        var lines = [CGFloat](repeating: 0, count: 3)
        var pencil = CGPoint(x: 9, y: ys[0])
        for i in 0..<3 {
            let local = t - Double(i) * step
            let along: CGFloat
            if local <= 0 { along = 0 }
            else if local >= lineDur { along = 1 }
            else { along = CGFloat(local / lineDur) }
            lines[i] = along
            if local >= 0, local < step {
                pencil = CGPoint(x: 9 + 10 * along, y: ys[i])
            }
        }
        return WritePose(lines: lines, pencil: pencil)
    }

    static func searchNudge(at time: Double, reduce: Bool) -> CGSize {
        if reduce { return .zero }
        return CGSize(width: 3.2 * sin(2 * .pi * time / 2.4), height: 2.1 * sin(2 * .pi * time / 1.2))
    }

    static func thinkDots(at time: Double, reduce: Bool) -> [Double] {
        if reduce { return [1, 1, 1] }
        var phase = time.truncatingRemainder(dividingBy: 1)
        if phase < 0 { phase += 1 }
        return (0..<3).map { i in
            var d = phase - Double(i) / 3
            if d < 0 { d += 1 }
            return d < 1.0 / 3.0 ? 1 : 0.28
        }
    }
}

struct ThoughtBubble: View {
    var kind: ActivityKind
    var time: Double
    var since: Double

    var body: some View {
        let scale = ThoughtEntrance.scale(since: since, reduce: Theme.Motion.reduce)
        ZStack {
            Circle().fill(CornerMascot.thought).frame(width: 5, height: 5).offset(x: -24, y: 22)
            Circle().fill(CornerMascot.thought).frame(width: 8, height: 8).offset(x: -16, y: 15)
            ActivityIcon(kind: kind, time: time)
                .frame(width: 28, height: 28)
                .padding(7)
                .background(
                    RoundedRectangle(cornerRadius: Theme.Radius.button, style: .continuous)
                        .fill(CornerMascot.thought)
                )
        }
        .scaleEffect(scale)
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }
}

struct ActivityIcon: View {
    var kind: ActivityKind
    var time: Double

    var body: some View {
        let reduce = Theme.Motion.reduce
        switch kind {
        case .design:
            PaletteIcon(pose: ActivityMotion.design(at: time, reduce: reduce))
        case .code:
            CodeIcon(glow: ActivityMotion.codeGlow(at: time, reduce: reduce))
        case .debug:
            BugIcon(swing: ActivityMotion.bugSwing(at: time, reduce: reduce))
        case .think:
            ThinkDotsIcon(levels: ActivityMotion.thinkDots(at: time, reduce: reduce))
        case .plan:
            PlanIcon(trim: ActivityMotion.planTrim(at: time, reduce: reduce))
        case .write:
            WriteIcon(pose: ActivityMotion.write(at: time, reduce: reduce))
        case .search:
            SearchIcon(nudge: ActivityMotion.searchNudge(at: time, reduce: reduce))
        }
    }
}

private struct PaletteIcon: View {
    var pose: ActivityMotion.DesignPose
    private let colors: [UInt32] = [0xFF4D14, 0xF5C542, 0x3D7EFF, 0x3DDC97]

    var body: some View {
        let tip = pose.well < colors.count ? colors[pose.well] : 0xF4F1EA
        ZStack {
            Ellipse().fill(Color.white).frame(width: 22, height: 16).offset(y: 2)
            ForEach(0..<ActivityMotion.wells.count, id: \.self) { i in
                Circle().fill(Color(nsColor: NSColor(hex: colors[i])))
                    .frame(width: 4.5, height: 4.5)
                    .position(ActivityMotion.wells[i])
            }
            Circle().fill(Color(nsColor: NSColor(hex: 0xF4F1EA)))
                .frame(width: 5, height: 5)
                .position(ActivityMotion.mixPoint)
                .opacity(pose.mix)
            Capsule().fill(Color(nsColor: NSColor(hex: 0x2B2F38)))
                .frame(width: 11, height: 2.2)
                .rotationEffect(.degrees(-48))
                .position(x: pose.brush.x + 4, y: pose.brush.y - 5)
            Circle().fill(Color(nsColor: NSColor(hex: tip)))
                .frame(width: 3.6, height: 3.6)
                .position(pose.brush)
        }
        .frame(width: 28, height: 28)
    }
}

private struct CodeIcon: View {
    var glow: (Double, Double)

    var body: some View {
        HStack(spacing: 0) {
            Text("<").opacity(glow.0)
            Text("/")
            Text(">").opacity(glow.1)
        }
        .font(.system(size: 14, weight: .bold, design: .monospaced))
        .foregroundStyle(Color.white)
        .frame(width: 28, height: 28)
    }
}

private struct BugIcon: View {
    var swing: Double

    var body: some View {
        ZStack {
            legs(side: -1)
            legs(side: 1)
            Ellipse().fill(Color.white).frame(width: 10, height: 13)
            Circle().fill(Color.white).frame(width: 6.5, height: 6.5).offset(y: -8)
            Capsule().fill(Color.white).frame(width: 1.2, height: 4.5)
                .rotationEffect(.degrees(-28)).offset(x: -2.5, y: -12)
            Capsule().fill(Color.white).frame(width: 1.2, height: 4.5)
                .rotationEffect(.degrees(28)).offset(x: 2.5, y: -12)
        }
        .frame(width: 28, height: 28)
    }

    private func legs(side: CGFloat) -> some View {
        ZStack {
            ForEach(0..<3, id: \.self) { i in
                Capsule().fill(Color.white)
                    .frame(width: 7.5, height: 1.5)
                    .rotationEffect(.degrees((i == 1 ? -swing : swing) + Double(i - 1) * 28),
                                    anchor: side < 0 ? .trailing : .leading)
                    .offset(x: 5.5 * side, y: CGFloat(i - 1) * 4.2)
            }
        }
    }
}

private struct ThinkDotsIcon: View {
    var levels: [Double]

    var body: some View {
        HStack(spacing: 4) {
            ForEach(0..<3, id: \.self) { i in
                Circle().fill(Color.white)
                    .frame(width: 5, height: 5)
                    .opacity(i < levels.count ? levels[i] : 0)
            }
        }
        .frame(width: 28, height: 28)
    }
}

private struct PlanShape: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        for seg in ActivityMotion.planSegments {
            path.move(to: seg.0)
            path.addLine(to: seg.1)
        }
        return path
    }
}

private struct PlanIcon: View {
    var trim: CGFloat

    var body: some View {
        ZStack {
            PlanShape()
                .trim(from: 0, to: trim)
                .stroke(Color(nsColor: NSColor(hex: 0x5B8DEF)), style: StrokeStyle(lineWidth: 1.4, lineCap: .round, lineJoin: .round))
            PencilMark()
                .position(ActivityMotion.planPoint(trim))
        }
        .frame(width: 28, height: 28)
    }
}

private struct WriteIcon: View {
    var pose: ActivityMotion.WritePose

    var body: some View {
        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: 2, style: .continuous)
                .fill(Color.white)
                .frame(width: 16, height: 20)
                .offset(x: 6, y: 4)
            ForEach(0..<3, id: \.self) { i in
                Rectangle().fill(CornerMascot.pupil)
                    .frame(width: max(0, 10 * pose.lines[i]), height: 1.3)
                    .offset(x: 9, y: [8, 12.5, 17][i] - 0.65)
            }
            PencilMark().position(pose.pencil)
        }
        .frame(width: 28, height: 28)
    }
}

private struct SearchIcon: View {
    var nudge: CGSize

    var body: some View {
        ZStack {
            Circle().stroke(Color.white, lineWidth: 2).frame(width: 12, height: 12).offset(x: -2, y: -2)
            RoundedRectangle(cornerRadius: 1).fill(Color.white)
                .frame(width: 6.5, height: 2)
                .rotationEffect(.degrees(45))
                .offset(x: 5, y: 5)
        }
        .offset(nudge)
        .frame(width: 28, height: 28)
    }
}

/// A short pencil. The lead points down-left, the way it travels along a stroke.
private struct PencilMark: View {
    var body: some View {
        ZStack {
            Capsule().fill(Color(nsColor: NSColor(hex: 0xF2C14E))).frame(width: 9, height: 2.2)
            TriangleTip().fill(CornerMascot.iris).frame(width: 3.2, height: 3.2).offset(x: -5.2)
        }
        .rotationEffect(.degrees(-42))
        .frame(width: 14, height: 14)
        .allowsHitTesting(false)
    }
}

private struct TriangleTip: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.midY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        path.closeSubpath()
        return path
    }
}
