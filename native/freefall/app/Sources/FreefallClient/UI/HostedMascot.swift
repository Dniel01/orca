import AppKit
import FreefallCore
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

/// The element under the pointer, in the same line the brain already reads
/// (`button "Search" @734,144`), plus the words the bubble shows.
public struct PointedElement: Equatable, Sendable {
    public var name: String
    public var line: String
    public var frame: CGRect

    public var center: CGPoint { CGPoint(x: frame.midX, y: frame.midY) }
}

public enum MascotPoint {
    /// Double-quoted, with the escapes the brain's line parser reads.
    public static func quote(_ text: String) -> String {
        let escaped = text
            .replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "\"", with: "\\\"")
            .replacingOccurrences(of: "\n", with: "\\n")
            .replacingOccurrences(of: "\t", with: "\\t")
        return "\"\(escaped)\""
    }

    public static func bubble(_ name: String) -> String {
        "esto: «\(name)»"
    }

    /// `button "Search" @734,144`. No table number: this is one element, not a row.
    /// The bubble name is «elemento» when the control has no name of its own.
    public static func line(role: String, subrole: String, title: String, label: String, placeholder: String,
                            help: String, identifier: String, value: String?, enabled: Bool, secure: Bool,
                            layer: String?, center: (x: Int, y: Int)) -> (name: String, line: String) {
        let reported = AXSearch.reportedRole(role: role, subrole: subrole)
        let bare = reported.hasPrefix("AX") ? String(reported.dropFirst(2)) : reported
        let kind = bare.isEmpty ? "element" : bare.lowercased()
        let named = ElementContext.name(title: title, label: label, placeholder: placeholder, help: help)
        let raw = named.isEmpty ? identifier.trimmingCharacters(in: .whitespacesAndNewlines) : named
        let clipped = String(raw.prefix(60))
        let bubbleName = clipped.isEmpty ? "elemento" : clipped
        var text = kind
        if !clipped.isEmpty { text += " " + quote(clipped) }
        if !secure, let value {
            let shown = String(value.prefix(60))
            if !shown.isEmpty, shown != clipped { text += " = " + quote(shown) }
        }
        if !enabled { text += " (disabled)" }
        if let layer, !layer.isEmpty { text += " (in open \(layer))" }
        text += " @\(center.x),\(center.y)"
        return (bubbleName, text)
    }

    /// The element under a Quartz point, skipping this helper's own windows.
    /// A password field is marked by its name only: its value is never read.
    public static func hit(at point: CGPoint, ownPID: pid_t = getpid()) -> PointedElement? {
        guard let node = AXNode.systemWide.element(at: point) else { return nil }
        if node.pid == ownPID || node.pid == 0 { return nil }
        let role = node.role
        if role.isEmpty || role == "AXApplication" { return nil }
        guard let frame = node.frame, frame.width > 1, frame.height > 1 else { return nil }
        let secure = ElementContext.isSecure(role: role, subrole: node.subrole)
        let center = CGPoint(x: frame.midX, y: frame.midY)
        let shot: (x: Int, y: Int)
        if let display = Displays.containing(center),
           let pixel = Displays.mapping(for: display).toShot(center.x, center.y) {
            shot = (pixel.x, pixel.y)
        } else {
            shot = (Int(center.x.rounded()), Int(center.y.rounded()))
        }
        let built = line(role: role, subrole: node.subrole, title: node.title, label: node.label,
                         placeholder: node.string("AXPlaceholderValue") ?? "",
                         help: node.string(kAXHelpAttribute) ?? "", identifier: node.identifier,
                         value: secure ? nil : node.value, enabled: node.enabled, secure: secure,
                         layer: ElementContext.layer(role: role, subrole: node.subrole), center: shot)
        return PointedElement(name: built.name, line: built.line, frame: frame)
    }
}

/// What the screen shows this frame. Reduce Motion leaves every part at rest.
public enum MascotSymbol: Equatable, Sendable {
    case eye, ear, dots, check, question
}

public struct MascotFrame: Equatable, Sendable {
    public var symbol: MascotSymbol
    public var lid: Double
    public var look: CGSize
    public var sway: Double
    public var dots: [Double]
    public var pop: Double
    public var hop: CGFloat
    public var nod: Double
    public var animating: Bool
}

public enum MascotMotion {
    /// `burst` is seconds since Done. `sinceError` is seconds since the miss.
    /// `look` is the pupil offset in points (already eased). `looking` keeps the
    /// eye on a pointed element instead of the ear. `mic` is unused: the ear
    /// sways on its own, it does not pulse with the voice.
    public static func frame(state: BuddyState, time: Double, mic: Double, burst: Double?, sinceError: Double?,
                             reduce: Bool, look: CGSize = .zero, looking: Bool = false) -> MascotFrame {
        _ = mic
        let symbol = symbol(state: state, looking: looking)
        let lid = blink(state: state, time: time, reduce: reduce, looking: looking)
        let sway = swayDegrees(state: state, time: time, reduce: reduce, looking: looking)
        let dots = dotLevels(state: state, time: time, reduce: reduce)
        let pop = popScale(state: state, burst: burst, sinceError: sinceError, reduce: reduce)
        let hop = hopAmount(state: state, burst: burst, reduce: reduce)
        let nod = shake(state: state, sinceError: sinceError, reduce: reduce)
        let pupil = clamped(look, reduce: reduce)
        let dotsMoving = symbol == .dots && dots.contains { abs($0 - dots[0]) > 0.2 }
        let popMoving = pop > 0.02 && pop < 0.98
        let moving = lid > 0.02 || abs(sway) > 0.05 || hop > 0.05 || abs(nod) > 0.05 || popMoving || dotsMoving
        return MascotFrame(symbol: symbol, lid: lid, look: pupil, sway: sway, dots: dots, pop: pop, hop: hop, nod: nod, animating: moving)
    }

    static func symbol(state: BuddyState, looking: Bool) -> MascotSymbol {
        if looking, state == .idle || state == .listening { return .eye }
        switch state {
        case .idle, .waiting, .paused: return .eye
        case .listening: return .ear
        case .thinking, .working: return .dots
        case .done: return .check
        case .error: return .question
        }
    }

    /// At most 5/100 of the mascot. Reduce Motion keeps the pupil centred.
    static func clamped(_ look: CGSize, reduce: Bool) -> CGSize {
        if reduce { return .zero }
        let cap = CornerMascot.gazeMax
        let d = hypot(look.width, look.height)
        guard d > cap, d > 0 else { return look }
        return CGSize(width: look.width / d * cap, height: look.height / d * cap)
    }

    static func hopAmount(state: BuddyState, burst: Double?, reduce: Bool) -> CGFloat {
        guard !reduce, state == .done, let age = burst, age >= 0, age < 0.42 else { return 0 }
        return CGFloat(sin(age / 0.42 * .pi) * 6)
    }

    /// 0° to 8° and back, once a second.
    static func swayDegrees(state: BuddyState, time: Double, reduce: Bool, looking: Bool) -> Double {
        guard !reduce, state == .listening, !looking else { return 0 }
        var phase = time.truncatingRemainder(dividingBy: 1)
        if phase < 0 { phase += 1 }
        return 4 * (1 - cos(2 * .pi * phase))
    }

    /// One dot bright, then the next, across one second.
    static func dotLevels(state: BuddyState, time: Double, reduce: Bool) -> [Double] {
        guard state == .working || state == .thinking else { return [0, 0, 0] }
        if reduce { return [1, 1, 1] }
        var phase = time.truncatingRemainder(dividingBy: 1)
        if phase < 0 { phase += 1 }
        return (0..<3).map { i in
            var d = phase - Double(i) / 3
            if d < 0 { d += 1 }
            return d < 1.0 / 3.0 ? 1 : 0.28
        }
    }

    /// 0 → 1.2 at 70% of 0.4 s, then back to 1. Reduce Motion shows it at full size.
    static func popScale(state: BuddyState, burst: Double?, sinceError: Double?, reduce: Bool) -> Double {
        let age = state == .done ? burst : state == .error ? sinceError : nil
        guard state == .done || state == .error else { return 1 }
        if reduce { return 1 }
        guard let age, age >= 0, age < 0.4 else { return 1 }
        if age < 0.28 { return (age / 0.28) * 1.2 }
        return 1.2 - (age - 0.28) / 0.12 * 0.2
    }

    static func blink(state: BuddyState, time: Double, reduce: Bool, looking: Bool) -> Double {
        guard !reduce, state == .idle, !looking else { return 0 }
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
    /// The hexagon is the screen. The type-in field keeps `fill`.
    static let screen = pupil
    /// Mockup symbols sit in a 100-unit box, scaled 1.55 around the centre, once.
    static var symbolScale: CGFloat { side / 100 * 1.55 }
    /// Pupil travel: 5 over 100 of the mascot.
    static var gazeMax: CGFloat { side * 0.05 }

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

/// A point of the mockup's 100-unit box, with the symbol scale applied once.
enum ScreenSpace {
    static var s: CGFloat { CornerMascot.symbolScale }
    static func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
        CGPoint(x: CornerMascot.side / 2 + (x - 50) * s, y: CornerMascot.side / 2 + (y - 50) * s)
    }
    static func q(_ x: CGFloat, _ y: CGFloat, in rect: CGRect) -> CGPoint {
        let s = min(rect.width, rect.height) / 100 * 1.55
        return CGPoint(x: rect.midX + (x - 50) * s, y: rect.midY + (y - 50) * s)
    }
}

struct ScreenEye: View {
    var lid: Double
    var look: CGSize

    var body: some View {
        let s = ScreenSpace.s
        ZStack {
            Circle().fill(CornerMascot.iris).frame(width: 20 * s, height: 20 * s)
            Circle().fill(CornerMascot.screen).frame(width: 9 * s, height: 9 * s).offset(look)
            Circle().fill(Color.white).frame(width: 3.6 * s, height: 3.6 * s)
                .offset(x: look.width + 2.5 * s, y: look.height - 2.5 * s)
        }
        .scaleEffect(x: 1, y: max(0.08, 1 - lid), anchor: .center)
    }
}

struct ScreenEar: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: ScreenSpace.q(44, 42, in: rect))
        path.addCurve(to: ScreenSpace.q(57, 49, in: rect), control1: ScreenSpace.q(50, 38, in: rect), control2: ScreenSpace.q(57, 42, in: rect))
        path.addCurve(to: ScreenSpace.q(52, 58, in: rect), control1: ScreenSpace.q(57, 54, in: rect), control2: ScreenSpace.q(53, 55, in: rect))
        path.addCurve(to: ScreenSpace.q(46, 63, in: rect), control1: ScreenSpace.q(51, 61, in: rect), control2: ScreenSpace.q(49, 63, in: rect))
        return path
    }
}

struct ScreenEarInner: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: ScreenSpace.q(47.5, 49, in: rect))
        path.addCurve(to: ScreenSpace.q(52.5, 50, in: rect), control1: ScreenSpace.q(48.5, 46, in: rect), control2: ScreenSpace.q(52.5, 46, in: rect))
        return path
    }
}

struct ScreenDots: View {
    var levels: [Double]

    var body: some View {
        let xs: [CGFloat] = [45, 50, 55]
        ZStack {
            ForEach(0..<3, id: \.self) { i in
                Circle().fill(CornerMascot.iris)
                    .frame(width: 3.2 * ScreenSpace.s, height: 3.2 * ScreenSpace.s)
                    .position(ScreenSpace.p(xs[i], 50))
                    .opacity(i < levels.count ? levels[i] : 0)
            }
        }
        .frame(width: CornerMascot.side, height: CornerMascot.side)
    }
}

struct ScreenCheck: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: ScreenSpace.q(40, 50, in: rect))
        path.addLine(to: ScreenSpace.q(47, 57, in: rect))
        path.addLine(to: ScreenSpace.q(60, 44, in: rect))
        return path
    }
}

struct ScreenQuestionMark: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: ScreenSpace.q(45, 45, in: rect))
        path.addCurve(to: ScreenSpace.q(50, 39, in: rect), control1: ScreenSpace.q(45, 41, in: rect), control2: ScreenSpace.q(47.5, 39, in: rect))
        path.addCurve(to: ScreenSpace.q(55, 44, in: rect), control1: ScreenSpace.q(52.5, 39, in: rect), control2: ScreenSpace.q(55, 41, in: rect))
        path.addCurve(to: ScreenSpace.q(50, 52.5, in: rect), control1: ScreenSpace.q(55, 48, in: rect), control2: ScreenSpace.q(50, 48.5, in: rect))
        return path
    }
}

struct ScreenQuestion: View {
    var body: some View {
        ZStack {
            ScreenQuestionMark().stroke(CornerMascot.iris, style: StrokeStyle(lineWidth: 4 * ScreenSpace.s, lineCap: .round, lineJoin: .round))
            Circle().fill(CornerMascot.iris)
                .frame(width: 4.8 * ScreenSpace.s, height: 4.8 * ScreenSpace.s)
                .position(ScreenSpace.p(50, 59))
        }
        .frame(width: CornerMascot.side, height: CornerMascot.side)
    }
}

struct CornerMascotGlyph: View {
    var state: BuddyState
    var micLevel: Double
    var time: Double
    var burst: Double?
    var sinceError: Double?
    var look: CGSize = .zero
    var looking: Bool = false

    private var motion: MascotFrame {
        MascotMotion.frame(state: state, time: time, mic: micLevel, burst: burst, sinceError: sinceError,
                           reduce: Theme.Motion.reduce, look: look, looking: looking)
    }

    var body: some View {
        let m = motion
        ZStack {
            RoundedHexagon().fill(CornerMascot.screen)
            symbol(m)
        }
        .overlay(RoundedHexagon().stroke(Color.white, lineWidth: 3.2))
        .offset(x: m.nod, y: -m.hop)
        .frame(width: CornerMascot.side, height: CornerMascot.side)
        .accessibilityHidden(true)
    }

    @ViewBuilder private func symbol(_ m: MascotFrame) -> some View {
        let grown = (m.symbol == .check || m.symbol == .question) ? m.pop : 1
        Group {
            switch m.symbol {
            case .eye:
                ScreenEye(lid: m.lid, look: m.look)
            case .ear:
                ZStack {
                    ScreenEar().stroke(CornerMascot.iris, style: StrokeStyle(lineWidth: 4 * ScreenSpace.s, lineCap: .round, lineJoin: .round))
                    ScreenEarInner().stroke(Color.white, style: StrokeStyle(lineWidth: 3 * ScreenSpace.s, lineCap: .round))
                }
                .frame(width: CornerMascot.side, height: CornerMascot.side)
                .rotationEffect(.degrees(m.sway))
            case .dots:
                ScreenDots(levels: m.dots)
            case .check:
                ScreenCheck().stroke(CornerMascot.iris, style: StrokeStyle(lineWidth: 5 * ScreenSpace.s, lineCap: .round, lineJoin: .round))
                    .frame(width: CornerMascot.side, height: CornerMascot.side)
            case .question:
                ScreenQuestion()
            }
        }
        .scaleEffect(grown)
    }
}

struct CornerMascotButton: View {
    @ObservedObject var model: BuddyModel
    var time: Double
    var burst: Double?
    var sinceError: Double?

    var body: some View {
        Button(action: { model.openCompose() }) {
            CornerMascotGlyph(state: model.state, micLevel: model.micLevel, time: time, burst: burst, sinceError: sinceError,
                              look: model.pose.look, looking: model.pointed != nil)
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
