import AppKit
import SwiftUI

/// Where the Corner mascot was left. The hosted settings suite is wiped on
/// every launch, so this lives in its own store.
public struct MascotPlace: Equatable, Sendable {
    public var pinned: Bool
    public var x: Double?
    public var y: Double?

    public init(pinned: Bool, x: Double?, y: Double?) {
        self.pinned = pinned
        self.x = x
        self.y = y
    }

    public var point: CGPoint? {
        guard pinned, let x, let y else { return nil }
        return CGPoint(x: x, y: y)
    }

    public static let loose = MascotPlace(pinned: false, x: nil, y: nil)

    public static func pinned(at p: CGPoint) -> MascotPlace {
        MascotPlace(pinned: true, x: p.x, y: p.y)
    }
}

public enum MascotStore {
    public static let suite = "com.stablyai.orca.freefall.mascot"
    static let pinnedKey = "pinned"
    static let xKey = "x"
    static let yKey = "y"

    public static var defaults: UserDefaults {
        UserDefaults(suiteName: suite) ?? .standard
    }

    public static func load(_ store: UserDefaults) -> MascotPlace {
        guard store.bool(forKey: pinnedKey),
              store.object(forKey: xKey) != nil,
              store.object(forKey: yKey) != nil
        else { return .loose }
        return MascotPlace(pinned: true, x: store.double(forKey: xKey), y: store.double(forKey: yKey))
    }

    public static func save(_ place: MascotPlace, _ store: UserDefaults) {
        if let p = place.point {
            store.set(true, forKey: pinnedKey)
            store.set(p.x, forKey: xKey)
            store.set(p.y, forKey: yKey)
        } else {
            store.set(false, forKey: pinnedKey)
            store.removeObject(forKey: xKey)
            store.removeObject(forKey: yKey)
        }
    }
}

/// A typed line becomes the same order a finished voice turn would.
public enum TypedOrder {
    public static func command(_ raw: String) -> String? {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        return text.isEmpty ? nil : text
    }
}

/// One frame of the mascot. With Reduce Motion every moving part is at rest.
public struct MascotFrame: Equatable, Sendable {
    public var lid: Double
    public var iris: Double
    public var look: CGSize
    public var spin: Double
    public var hop: CGFloat
    public var nod: Double
    public var smile: Double
    public var animating: Bool
}

public enum MascotMotion {
    /// `burst` is seconds since Done. `sinceError` is seconds since the miss.
    public static func frame(state: BuddyState, time: Double, mic: Double, burst: Double?, sinceError: Double?, reduce: Bool) -> MascotFrame {
        let smile = smileAmount(state: state, burst: burst, reduce: reduce)
        let hop = hopAmount(state: state, burst: burst, reduce: reduce)
        let iris = irisScale(state: state, time: time, mic: mic, reduce: reduce)
        let look = pupil(state: state, time: time, reduce: reduce)
        let spin = rotation(state: state, time: time, reduce: reduce)
        let lid = blink(state: state, time: time, reduce: reduce)
        let nod = shake(state: state, sinceError: sinceError, reduce: reduce)
        let moving = lid > 0.02 || abs(iris - 1) > 0.02 || look != .zero
            || abs(spin) > 0.05 || hop > 0.05 || abs(nod) > 0.05
            || (smile > 0.02 && smile < 0.98)
        return MascotFrame(lid: lid, iris: iris, look: look, spin: spin, hop: hop, nod: nod, smile: smile, animating: moving)
    }

    static func smileAmount(state: BuddyState, burst: Double?, reduce: Bool) -> Double {
        guard state == .done else { return 0 }
        if reduce { return 1 }
        if let age = burst, age >= 0, age < 0.16 { return age / 0.16 }
        return 1
    }

    static func hopAmount(state: BuddyState, burst: Double?, reduce: Bool) -> CGFloat {
        guard !reduce, state == .done, let age = burst, age >= 0, age < 0.42 else { return 0 }
        return CGFloat(sin(age / 0.42 * .pi) * 6)
    }

    static func irisScale(state: BuddyState, time: Double, mic: Double, reduce: Bool) -> Double {
        guard !reduce, state == .listening else { return 1 }
        let pulse = 0.5 + 0.5 * sin(time * 2 * .pi / 0.7)
        return 1 + 0.07 * pulse + 0.18 * min(1, max(0, mic))
    }

    static func pupil(state: BuddyState, time: Double, reduce: Bool) -> CGSize {
        guard !reduce, state == .working else { return .zero }
        return CGSize(width: cos(time * 1.4) * 2.4, height: sin(time * 1.1) * 1.7)
    }

    static func rotation(state: BuddyState, time: Double, reduce: Bool) -> Double {
        guard !reduce, state == .working else { return 0 }
        return time * 40
    }

    static func blink(state: BuddyState, time: Double, reduce: Bool) -> Double {
        let resting = state == .idle || state == .thinking || state == .waiting || state == .paused
        guard !reduce, resting else { return 0 }
        var phase = time.truncatingRemainder(dividingBy: 4)
        if phase < 0 { phase += 4 }
        guard phase < 0.14 else { return 0 }
        return sin(phase / 0.14 * .pi)
    }

    /// Three nods across 0.72 s.
    static func shake(state: BuddyState, sinceError: Double?, reduce: Bool) -> Double {
        guard !reduce, state == .error, let e = sinceError, e >= 0, e < 0.72 else { return 0 }
        return sin(e / 0.72 * 6 * .pi) * 5 * (1 - e / 0.72)
    }
}

/// Layout shared by the overlay and the click targets. Points are in the same
/// space as `center` (local on screen, or global).
enum CornerMascot {
    static let side: CGFloat = 44
    static let pinSide: CGFloat = 18
    static let fieldSize = CGSize(width: 228, height: 36)
    static let fill = Color(nsColor: NSColor(hex: 0x22252D))
    static let iris = Color(nsColor: NSColor(hex: 0xFF4D14))
    static let pupil = Color(nsColor: NSColor(hex: 0x14161B))

    static func pinCenter(from c: CGPoint) -> CGPoint {
        CGPoint(x: c.x + side / 2 + 4, y: c.y - side / 2 + 8)
    }

    static func fieldCenter(from c: CGPoint, confirm: Bool) -> CGPoint {
        let extra: CGFloat = confirm ? 48 : 0
        return CGPoint(x: c.x, y: c.y + side / 2 + 8 + fieldSize.height / 2 + extra)
    }

    static func hotRects(around c: CGPoint, typing: Bool, confirm: Bool) -> [CGRect] {
        let pin = pinCenter(from: c)
        var rects = [
            CGRect(x: c.x - side / 2, y: c.y - side / 2, width: side, height: side).insetBy(dx: -3, dy: -3),
            CGRect(x: pin.x - pinSide / 2, y: pin.y - pinSide / 2, width: pinSide, height: pinSide).insetBy(dx: -3, dy: -3),
        ]
        if typing {
            let f = fieldCenter(from: c, confirm: confirm)
            rects.append(CGRect(x: f.x - fieldSize.width / 2, y: f.y - fieldSize.height / 2,
                                width: fieldSize.width, height: fieldSize.height).insetBy(dx: -3, dy: -3))
        }
        return rects
    }
}

/// Flat-top hexagon with rounded corners. The Corner icon, drawn, not an image.
struct RoundedHexagon: Shape {
    func path(in rect: CGRect) -> Path {
        let box = rect.insetBy(dx: 2.4, dy: 2.4)
        let c = CGPoint(x: box.midX, y: box.midY)
        let radius = min(box.width, box.height) / 2
        let cut = radius * 0.32
        var vertices: [CGPoint] = []
        for i in 0..<6 {
            let a = CGFloat(i) * .pi / 3
            vertices.append(CGPoint(x: c.x + cos(a) * radius, y: c.y - sin(a) * radius))
        }
        var path = Path()
        for i in 0..<6 {
            let prev = vertices[(i + 5) % 6]
            let curr = vertices[i]
            let next = vertices[(i + 1) % 6]
            let p1 = step(from: curr, toward: prev, distance: cut)
            let p2 = step(from: curr, toward: next, distance: cut)
            if i == 0 { path.move(to: p1) } else { path.addLine(to: p1) }
            path.addQuadCurve(to: p2, control: curr)
        }
        path.closeSubpath()
        return path
    }

    private func step(from: CGPoint, toward: CGPoint, distance: CGFloat) -> CGPoint {
        let dx = toward.x - from.x
        let dy = toward.y - from.y
        let length = max(0.001, hypot(dx, dy))
        return CGPoint(x: from.x + dx / length * distance, y: from.y + dy / length * distance)
    }
}

struct CornerSmile: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        let c = CGPoint(x: r.midX, y: r.midY - 1)
        p.addArc(center: c, radius: min(r.width, r.height) * 0.22,
                 startAngle: .degrees(20), endAngle: .degrees(160), clockwise: false)
        return p
    }
}

struct CornerMascotGlyph: View {
    var state: BuddyState
    var micLevel: Double
    var time: Double
    var burst: Double?
    var sinceError: Double?

    private var motion: MascotFrame {
        MascotMotion.frame(state: state, time: time, mic: micLevel, burst: burst, sinceError: sinceError,
                           reduce: Theme.Motion.reduce)
    }

    var body: some View {
        let m = motion
        let look = m.look
        ZStack {
            RoundedHexagon()
                .fill(CornerMascot.fill)
                .overlay(RoundedHexagon().stroke(Color.white, lineWidth: 3.2))
                .rotationEffect(.degrees(m.spin))
            ZStack {
                Circle().fill(CornerMascot.iris).frame(width: 18, height: 18).scaleEffect(m.iris)
                Circle().fill(CornerMascot.pupil).frame(width: 8.4, height: 8.4).offset(look)
                Circle().fill(Color.white).frame(width: 3.2, height: 3.2)
                    .offset(x: look.width + 2.2, y: look.height - 2.2)
            }
            .scaleEffect(x: 1, y: max(0.08, 1 - m.lid), anchor: .center)
            .opacity(1 - m.smile)
            CornerSmile()
                .stroke(CornerMascot.iris, style: StrokeStyle(lineWidth: 2.6, lineCap: .round))
                .opacity(m.smile)
        }
        .offset(x: m.nod, y: -m.hop)
        .frame(width: CornerMascot.side, height: CornerMascot.side)
        .accessibilityHidden(true)
    }
}

struct CornerMascotButton: View {
    @ObservedObject var model: BuddyModel
    var time: Double
    var burst: Double?
    var sinceError: Double?

    var body: some View {
        Button(action: { model.openCompose() }) {
            CornerMascotGlyph(state: model.state, micLevel: model.micLevel, time: time, burst: burst, sinceError: sinceError)
        }
        .buttonStyle(.plain)
        .help("Escríbelo tú")
        .accessibilityLabel("Escríbelo tú")
        .simultaneousGesture(drag)
    }

    private var drag: some Gesture {
        DragGesture(minimumDistance: 8)
            .onChanged { value in
                if !model.dragging { model.dragBegan() }
                model.dragMoved(by: value.translation)
            }
            .onEnded { _ in model.dragEnded() }
    }
}

struct CornerPinButton: View {
    @ObservedObject var model: BuddyModel

    var body: some View {
        let title = model.pinned ? "Suelta" : "Fija"
        Button(action: { model.togglePin() }) {
            Image(systemName: model.pinned ? "pin.fill" : "pin")
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(CornerMascot.iris)
                .frame(width: CornerMascot.pinSide, height: CornerMascot.pinSide)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .help(title)
        .accessibilityLabel(title)
    }
}

struct CornerComposeField: View {
    @ObservedObject var model: BuddyModel
    @FocusState private var typing: Bool

    var body: some View {
        HStack(spacing: 8) {
            TextField("", text: $model.draft, prompt: Text("Escríbelo tú").foregroundColor(Color.white.opacity(0.72)))
                .textFieldStyle(.plain)
                .font(Theme.Typography.body)
                .foregroundStyle(Color.white)
                .focused($typing)
                .onSubmit { model.submitCompose() }
            Button(action: { model.submitCompose() }) {
                Text("Enviar")
                    .font(Theme.Typography.label)
                    .foregroundStyle(CornerMascot.iris)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Enviar")
        }
        .padding(.horizontal, 10)
        .frame(width: CornerMascot.fieldSize.width, height: CornerMascot.fieldSize.height)
        .background(RoundedRectangle(cornerRadius: Theme.Radius.field, style: .continuous).fill(CornerMascot.fill))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.field, style: .continuous).stroke(Color.white, lineWidth: 1))
        .focusEffectDisabled()
        .onAppear { DispatchQueue.main.async { typing = true } }
        .onExitCommand { model.closeCompose() }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Escríbelo tú")
    }
}
