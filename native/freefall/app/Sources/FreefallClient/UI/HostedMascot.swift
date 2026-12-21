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

/// Where a click lands while the type-in tray is open.
public enum ComposeDismiss {
    /// Outside the tray closes it. A click on the pet is the second click, handled on its own.
    public static func outside(_ point: CGPoint, field: CGRect, pet: CGRect) -> Bool {
        let slop: CGFloat = 3
        return !field.insetBy(dx: -slop, dy: -slop).contains(point)
            && !pet.insetBy(dx: -slop, dy: -slop).contains(point)
    }
}

/// Right-click on the pet. Titles follow pin and hide. A shortcut is shown only when one was chosen.
public enum MascotMenu {
    public struct Keys: Equatable {
        public var write: Shortcut?
        public var pin: Shortcut?
        public var hide: Shortcut?
        public var shortcuts: Shortcut?
        public var settings: Shortcut?
        public var quit: Shortcut?

        public init(write: Shortcut? = nil, pin: Shortcut? = nil, hide: Shortcut? = nil,
                    shortcuts: Shortcut? = nil, settings: Shortcut? = nil, quit: Shortcut? = nil) {
            self.write = write
            self.pin = pin
            self.hide = hide
            self.shortcuts = shortcuts
            self.settings = settings
            self.quit = quit
        }
    }

    public enum Row: Equatable {
        case action(id: String, title: String, shortcut: Shortcut?)
        case separator
    }

    public static func rows(pinned: Bool, hidden: Bool, keys: Keys = Keys()) -> [Row] {
        [
            .action(id: "write", title: "Escribirle", shortcut: keys.write),
            .action(id: "pin", title: pinned ? "Soltar" : "Fijar aquí", shortcut: keys.pin),
            .action(id: "hide", title: hidden ? "Mostrar" : "Ocultar", shortcut: keys.hide),
            .separator,
            .action(id: "shortcuts", title: "Atajos…", shortcut: keys.shortcuts),
            .action(id: "settings", title: "Ajustes de Ghost…", shortcut: keys.settings),
            .separator,
            .action(id: "quit", title: "Apagar Ghost", shortcut: keys.quit),
        ]
    }

    public static func menu(pinned: Bool, hidden: Bool, keys: Keys, target: AnyObject, action: Selector) -> NSMenu {
        let menu = NSMenu()
        menu.autoenablesItems = false
        for row in rows(pinned: pinned, hidden: hidden, keys: keys) {
            switch row {
            case .separator:
                menu.addItem(.separator())
            case .action(let id, let title, let shortcut):
                let item = NSMenuItem(title: title, action: action, keyEquivalent: "")
                item.target = target
                item.representedObject = id
                item.isEnabled = true
                MenuShortcut.apply(shortcut, to: item)
                menu.addItem(item)
            }
        }
        return menu
    }
}

/// The chosen shortcut beside a menu row. Nothing is filled in when there is no choice.
enum MenuShortcut {
    static func apply(_ shortcut: Shortcut?, to item: NSMenuItem) {
        item.keyEquivalent = ""
        item.keyEquivalentModifierMask = []
        guard let shortcut, let key = character(for: shortcut.keyCode) else { return }
        item.keyEquivalent = key
        item.keyEquivalentModifierMask = flags(shortcut)
    }

    static func character(for code: UInt16) -> String? {
        switch code {
        case 36: return "\r"
        case 48: return "\t"
        case 49: return " "
        case 51: return String(UnicodeScalar(NSBackspaceCharacter)!)
        case 53: return String(UnicodeScalar(27))
        case 123: return String(UnicodeScalar(NSLeftArrowFunctionKey)!)
        case 124: return String(UnicodeScalar(NSRightArrowFunctionKey)!)
        case 125: return String(UnicodeScalar(NSDownArrowFunctionKey)!)
        case 126: return String(UnicodeScalar(NSUpArrowFunctionKey)!)
        default: break
        }
        let matches = Keys.codes.filter { $0.key.count == 1 && $0.value == code }
        if let letter = matches.first(where: { $0.key.rangeOfCharacter(from: .letters) != nil }) {
            return letter.key.lowercased()
        }
        return matches.first?.key
    }

    static func flags(_ shortcut: Shortcut) -> NSEvent.ModifierFlags {
        var mask: NSEvent.ModifierFlags = []
        if shortcut.modifiers.contains(.control) { mask.insert(.control) }
        if shortcut.modifiers.contains(.option) { mask.insert(.option) }
        if shortcut.modifiers.contains(.shift) { mask.insert(.shift) }
        if shortcut.modifiers.contains(.cmd) { mask.insert(.command) }
        return mask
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

/// What the work is. The engine sends it with the Working label. Unclear work is think.
public enum ActivityKind: String, Equatable, Sendable {
    case design, code, debug, think, plan, write, search
}

/// The reading eye, in the same units as `@keyframes read` (the 100-box, before the face scale).
enum ReadingGaze {
    static let cycle = 4.8
    /// Three lines, 4.8 s, linear. Then it jumps back to the first line.
    static let keys: [(Double, CGFloat, CGFloat)] = [
        (0, -5, 3.5), (0.08, -2.5, 3.5), (0.12, -2, 3.5), (0.20, 1, 3.5),
        (0.24, 1.5, 3.5), (0.30, 5, 3.5), (0.33, -5, 5.5), (0.41, -2, 5.5),
        (0.45, -1.5, 5.5), (0.55, 2, 5.5), (0.59, 2.5, 5.5), (0.63, 5, 5.5),
        (0.66, -5, 7.5), (0.76, -1, 7.5), (0.80, -0.5, 7.5), (0.92, 5, 7.5),
        (0.97, 5, 7.5), (1, -5, 3.5),
    ]

    static func shift(at time: Double, reduce: Bool) -> CGSize {
        let side = CornerMascot.side
        func pt(_ unit: CGFloat) -> CGFloat { side * unit / 100 }
        if reduce { return CGSize(width: 0, height: pt(5)) }
        var t = time.truncatingRemainder(dividingBy: cycle)
        if t < 0 { t += cycle }
        let p = CSSSample.point(keys, at: t / cycle) { $0 }
        return CGSize(width: pt(p.x), height: pt(p.y))
    }
}

/// Up and to the right, between (3, −5) and (5.5, −5) over 3 s. It never drops.
enum ThinkGaze {
    static func shift(at time: Double, reduce: Bool) -> CGSize {
        let side = CornerMascot.side
        let unit: CGFloat
        if reduce {
            unit = 4.25
        } else {
            var t = time.truncatingRemainder(dividingBy: 3)
            if t < 0 { t += 3 }
            let p = t / 3
            let u = p <= 0.5 ? CSSEase.inOut(p / 0.5) : 1 - CSSEase.inOut((p - 0.5) / 0.5)
            unit = 3 + 2.5 * CGFloat(u)
        }
        return CGSize(width: side * unit / 100, height: -side * 0.05)
    }
}

enum LaptopEntrance {
    static let duration = 0.45
    /// 0 is still 22 units below, and invisible. 1 has arrived. Reduce Motion is already there.
    static func shown(since: Double, reduce: Bool) -> CGFloat {
        if reduce { return 1 }
        let t = min(1, max(0, since / duration))
        return CGFloat(CSSEase.out(t))
    }
}

enum ThoughtEntrance {
    /// The mockup `pop`: 0 → 1.2 at 70% of 0.35 s, then back to 1. Reduce Motion is full size at once.
    static func scale(since: Double, reduce: Bool) -> CGFloat {
        if reduce { return 1 }
        if since <= 0 { return 0 }
        if since >= 0.35 { return 1 }
        let p = since / 0.35
        if p <= 0.70 { return CGFloat(CSSEase.out(p / 0.70)) * 1.2 }
        let u = CGFloat(CSSEase.out((p - 0.70) / 0.30))
        return 1.2 + (1 - 1.2) * u
    }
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
        case .idle, .waiting, .paused, .thinking, .working: return .eye
        case .listening: return .ear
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

    /// The whole icon hops 10 units up at 40% of 0.6 s, then lands. Once.
    static func hopAmount(state: BuddyState, burst: Double?, reduce: Bool) -> CGFloat {
        guard !reduce, state == .done, let age = burst, age >= 0, age < 0.6 else { return 0 }
        let p = age / 0.6
        let units: CGFloat
        if p <= 0.40 {
            units = -10 * CGFloat(CSSEase.out(p / 0.40))
        } else {
            units = -10 + 10 * CGFloat(CSSEase.out((p - 0.40) / 0.60))
        }
        return -units * CornerMascot.side / 100
    }

    /// 0° to 8° and back, once a second.
    static func swayDegrees(state: BuddyState, time: Double, reduce: Bool, looking: Bool) -> Double {
        guard !reduce, state == .listening, !looking else { return 0 }
        var phase = time.truncatingRemainder(dividingBy: 1)
        if phase < 0 { phase += 1 }
        let u = phase <= 0.5 ? CSSEase.inOut(phase / 0.5) : 1 - CSSEase.inOut((phase - 0.5) / 0.5)
        return 8 * u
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

    /// Open, then a blink near the end of each 4.2 s. 1 is fully shut (scaleY 0.08).
    static func blink(state: BuddyState, time: Double, reduce: Bool, looking: Bool) -> Double {
        guard !reduce, state == .idle, !looking else { return 0 }
        let cycle = 4.2
        var phase = time.truncatingRemainder(dividingBy: cycle)
        if phase < 0 { phase += cycle }
        let p = phase / cycle
        let scaleY: Double
        if p <= 0.90 {
            scaleY = 1
        } else if p <= 0.94 {
            let u = CSSEase.ease((p - 0.90) / 0.04)
            scaleY = 1 + (0.08 - 1) * u
        } else {
            let u = CSSEase.ease((p - 0.94) / 0.06)
            scaleY = 0.08 + (1 - 0.08) * u
        }
        return 1 - scaleY
    }

    /// Three shakes of 0.45 s: left 5, then right 5.
    static func shake(state: BuddyState, sinceError: Double?, reduce: Bool) -> Double {
        guard !reduce, state == .error, let e = sinceError, e >= 0, e < 1.35 else { return 0 }
        let local = e.truncatingRemainder(dividingBy: 0.45)
        let p = local / 0.45
        let keys: [(Double, CGFloat)] = [(0, 0), (0.25, -5), (0.75, 5), (1, 0)]
        let units = CSSSample.value(keys, at: p, ease: CSSEase.inOut)
        return Double(units * CornerMascot.side / 100)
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
    static let thought = Color(nsColor: NSColor(hex: 0x2B2F38))
    static let bringSize = CGSize(width: 72, height: 28)
    static let remoteSize = CGSize(width: 280, height: 112)
    static let noteSize = CGSize(width: 260, height: 120)
    /// The face symbols sit in the 100-box, then scale 1.55 around the centre.
    static let faceScale: CGFloat = 1.55
    /// Pupil travel: 5 over 100 of the mascot, in the face's own units.
    static var gazeMax: CGFloat { side * 0.05 }
    /// The task card draws the mascot at 86px. The bubble uses that same layout, scaled to `side`.
    static var card: CGFloat { side / 86 }
    static var thoughtSize: CGSize { CGSize(width: 68 * card, height: 58 * card) }
    static var iconBox: CGFloat { 40 * card }

    static func pinCenter(from c: CGPoint) -> CGPoint {
        CGPoint(x: c.x + side / 2 + 4, y: c.y - side / 2 + 8)
    }

    static func bodyRect(around c: CGPoint) -> CGRect {
        CGRect(x: c.x - side / 2, y: c.y - side / 2, width: side, height: side)
    }

    static func fieldCenter(from c: CGPoint, confirm: Bool) -> CGPoint {
        let extra: CGFloat = confirm ? 48 : 0
        return CGPoint(x: c.x, y: c.y + side / 2 + 8 + fieldSize.height / 2 + extra)
    }

    static func fieldRect(around c: CGPoint, confirm: Bool) -> CGRect {
        let f = fieldCenter(from: c, confirm: confirm)
        return CGRect(x: f.x - fieldSize.width / 2, y: f.y - fieldSize.height / 2,
                      width: fieldSize.width, height: fieldSize.height)
    }

    /// Opposite the speech bubble, so «Traer» is not sitting on «Hecho».
    static func bringOnRight(centerX: CGFloat, screenWidth: CGFloat, bubble: Bool) -> Bool {
        let speechOnRight = bubble && centerX + 24 + 240 <= screenWidth
        return !speechOnRight
    }

    static func bringCenter(from c: CGPoint, onRight: Bool) -> CGPoint {
        let dx = side / 2 + 8 + bringSize.width / 2
        return CGPoint(x: c.x + (onRight ? dx : -dx), y: c.y + 4)
    }

    /// The bubble centre. In the task card it sits up and to the right of an 86px mascot.
    static func thoughtCenter(from c: CGPoint) -> CGPoint {
        let dx = -side / 2 + 106 * card
        let dy = -side / 2 - 63 * card
        return CGPoint(x: c.x + dx, y: c.y + dy)
    }

    static func remoteCenter(from c: CGPoint) -> CGPoint {
        CGPoint(x: c.x, y: c.y + side / 2 + 8 + remoteSize.height / 2)
    }

    static func noteCenter(from c: CGPoint) -> CGPoint {
        CGPoint(x: c.x, y: c.y + side / 2 + 8 + noteSize.height / 2)
    }

    static func markCenter(from c: CGPoint) -> CGPoint {
        CGPoint(x: c.x, y: c.y - side / 2 - 14)
    }

    static func hotRects(around c: CGPoint, typing: Bool, confirm: Bool, bring: Bool = false, bringOnRight: Bool = true, remote: Bool = false, note: Bool = false) -> [CGRect] {
        let pin = pinCenter(from: c)
        var rects = [
            bodyRect(around: c).insetBy(dx: -3, dy: -3),
            CGRect(x: pin.x - pinSide / 2, y: pin.y - pinSide / 2, width: pinSide, height: pinSide).insetBy(dx: -3, dy: -3),
        ]
        if typing {
            rects.append(fieldRect(around: c, confirm: confirm).insetBy(dx: -3, dy: -3))
        }
        if bring {
            let b = bringCenter(from: c, onRight: bringOnRight)
            rects.append(CGRect(x: b.x - bringSize.width / 2, y: b.y - bringSize.height / 2,
                                width: bringSize.width, height: bringSize.height).insetBy(dx: -3, dy: -3))
        }
        if remote {
            let r = remoteCenter(from: c)
            rects.append(CGRect(x: r.x - remoteSize.width / 2, y: r.y - remoteSize.height / 2,
                                width: remoteSize.width, height: remoteSize.height).insetBy(dx: -3, dy: -3))
        }
        if note {
            let n = noteCenter(from: c)
            rects.append(CGRect(x: n.x - noteSize.width / 2, y: n.y - noteSize.height / 2,
                                width: noteSize.width, height: noteSize.height).insetBy(dx: -3, dy: -3))
        }
        return rects
    }
}

/// The Corner icon, copied from the mockup's 100-box: hexagon, face, and the laptop lid.
enum MascotArt {
    static let hex = "M92 50 71 86H29L8 50 29 14h42Z"
    static let ear = "M44 42c6-4 13 0 13 7 0 5-4 6-5 9-1 3-3 5-6 5"
    static let earIn = "M47.5 49c1-3 5-3 5 1"
    static let check = "M40 50l7 7 13-13"
    static let question = "M45 45c0-4 2.5-6 5-6s5 2 5 5c0 4-5 4.5-5 8.5"
    static let logo = "M59 83 54.5 90.8h-9L41 83l4.5-7.8h9Z"

    static func paint(_ c: inout GraphicsContext, symbol: MascotSymbol, lid: Double, sway: Double, pop: Double,
                      shift: CGSize, reading: Bool, since: Double, reduce: Bool) {
        let hexPath = SVGPath.make(hex)
        c.fill(hexPath, with: .color(CornerMascot.screen))
        c.stroke(hexPath, with: .color(.white), style: StrokeStyle(lineWidth: 9, lineJoin: .round))
        c.drawLayer { face in
            face.translateBy(x: 50, y: 50)
            face.scaleBy(x: CornerMascot.faceScale, y: CornerMascot.faceScale)
            face.translateBy(x: -50, y: -50)
            switch symbol {
            case .eye, .dots:
                eye(&face, shift: shift, lid: lid)
            case .ear:
                ear(&face, sway: sway)
            case .check:
                mark(&face, pop: pop)
            case .question:
                ask(&face, pop: pop)
            }
        }
        if reading { laptop(&c, since: since, reduce: reduce) }
    }

    /// Gaze is in the face's own units, inside the 1.55 scale, same as the mockup.
    private static func eye(_ c: inout GraphicsContext, shift: CGSize, lid: Double) {
        let scaleY = 1 - lid
        c.drawLayer { g in
            g.translateBy(x: 50, y: 50)
            g.scaleBy(x: 1, y: scaleY)
            g.translateBy(x: shift.width, y: shift.height)
            g.translateBy(x: -50, y: -50)
            disk(&g, 50, 50, 10, CornerMascot.iris)
            disk(&g, 50, 50, 4.5, CornerMascot.screen)
            disk(&g, 52.5, 47.5, 1.8, .white)
        }
    }

    private static func ear(_ c: inout GraphicsContext, sway: Double) {
        c.drawLayer { g in
            g.translateBy(x: 50, y: 50)
            g.rotate(by: .degrees(sway))
            g.translateBy(x: -50, y: -50)
            g.stroke(SVGPath.make(ear), with: .color(CornerMascot.iris),
                     style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
            g.stroke(SVGPath.make(earIn), with: .color(.white), style: StrokeStyle(lineWidth: 3, lineCap: .round))
        }
    }

    private static func mark(_ c: inout GraphicsContext, pop: Double) {
        c.drawLayer { g in
            aroundCenter(&g, scale: pop)
            g.stroke(SVGPath.make(check), with: .color(CornerMascot.iris),
                     style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
        }
    }

    private static func ask(_ c: inout GraphicsContext, pop: Double) {
        c.drawLayer { g in
            aroundCenter(&g, scale: pop)
            g.stroke(SVGPath.make(question), with: .color(CornerMascot.iris),
                     style: StrokeStyle(lineWidth: 4, lineCap: .round))
            disk(&g, 50, 59, 2.4, CornerMascot.iris)
        }
    }

    /// Orange lid, 72×40 at (14, 63), white hexagon stroke, no base. It rises 22 units in 0.45 s.
    private static func laptop(_ c: inout GraphicsContext, since: Double, reduce: Bool) {
        let rise = LaptopEntrance.shown(since: since, reduce: reduce)
        c.drawLayer { g in
            g.opacity = Double(rise)
            g.translateBy(x: 0, y: (1 - rise) * 22)
            let rect = Path(roundedRect: CGRect(x: 14, y: 63, width: 72, height: 40), cornerRadius: 4)
            g.fill(rect, with: .color(CornerMascot.iris))
            g.stroke(SVGPath.make(logo), with: .color(.white), style: StrokeStyle(lineWidth: 2.8, lineJoin: .round))
        }
    }

    private static func aroundCenter(_ c: inout GraphicsContext, scale: Double) {
        c.translateBy(x: 50, y: 50)
        c.scaleBy(x: scale, y: scale)
        c.translateBy(x: -50, y: -50)
    }

    private static func disk(_ c: inout GraphicsContext, _ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ color: Color) {
        c.fill(Path(ellipseIn: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2)), with: .color(color))
    }
}

struct CornerMascotGlyph: View {
    var state: BuddyState
    var kind: ActivityKind = .think
    var micLevel: Double
    var time: Double
    var since: Double = 0
    var burst: Double?
    var sinceError: Double?
    var look: CGSize = .zero
    var looking: Bool = false
    /// Proofs pass false so a still Mac still shows a moving pose. Nil follows the system.
    var reduceMotion: Bool? = nil

    private var motion: MascotFrame {
        let live = MascotMotion.frame(state: state, time: time, mic: micLevel, burst: burst, sinceError: sinceError,
                                     reduce: Theme.Motion.reduce, look: look, looking: looking)
        guard let reduceMotion else { return live }
        return MascotMotion.frame(state: state, time: time, mic: micLevel, burst: burst, sinceError: sinceError,
                                  reduce: reduceMotion, look: look, looking: looking)
    }

    private var thinking: Bool { state == .thinking || (state == .working && kind == .think) }
    private var reading: Bool { state == .working && kind != .think }

    /// Face units of the 100-box. Reading and thinking replace the pointer look.
    private var faceShift: CGSize {
        let reduce = reduceMotion ?? Theme.Motion.reduce
        let points: CGSize
        if thinking { points = ThinkGaze.shift(at: time, reduce: reduce) }
        else if reading { points = ReadingGaze.shift(at: time, reduce: reduce) }
        else { points = motion.look }
        return CGSize(width: points.width / CornerMascot.side * 100, height: points.height / CornerMascot.side * 100)
    }

    var body: some View {
        let m = motion
        let side = CornerMascot.side
        Color.clear
            .frame(width: side, height: side)
            .overlay(alignment: .top) {
                Canvas { context, _ in
                    let unit = side / 100
                    var ctx = context
                    ctx.scaleBy(x: unit, y: unit)
                    MascotArt.paint(&ctx, symbol: m.symbol, lid: m.lid, sway: m.sway, pop: m.pop,
                                    shift: faceShift, reading: reading, since: since,
                                    reduce: reduceMotion ?? Theme.Motion.reduce)
                }
                .frame(width: side, height: side * 1.32)
                .allowsHitTesting(false)
            }
            .contentShape(Rectangle())
            .offset(x: m.nod, y: -m.hop)
            .accessibilityHidden(true)
    }
}

struct CornerMascotButton: View {
    @ObservedObject var model: BuddyModel
    var time: Double
    var burst: Double?
    var sinceError: Double?

    var body: some View {
        Button(action: { model.clickMascot() }) {
            CornerMascotGlyph(state: model.state, kind: model.activityKind, micLevel: model.micLevel, time: time,
                              since: time - model.lastStateChange, burst: burst, sinceError: sinceError,
                              look: model.pose.look, looking: model.pointed != nil,
                              reduceMotion: model.dragging ? true : nil)
        }
        .buttonStyle(.plain)
        .help("Escríbelo tú")
        .accessibilityLabel("Escríbelo tú")
        .simultaneousGesture(drag)
    }

    private var drag: some Gesture {
        DragGesture(minimumDistance: 8)
            .onChanged { _ in
                let pointer = Displays.pointer
                if !model.dragging { model.dragBegan(at: pointer) }
                model.dragMoved(to: pointer)
            }
            .onEnded { _ in model.dragEnded() }
    }
}

struct CornerNoteBubble: View {
    var text: String
    var actionTitle: String
    var action: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(text)
                .font(Theme.Typography.body)
                .foregroundStyle(Color.white)
                .fixedSize(horizontal: false, vertical: true)
            Button(action: action) {
                Text(actionTitle)
                    .font(Theme.Typography.label)
                    .foregroundStyle(Color.white)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 4)
                    .background(RoundedRectangle(cornerRadius: Theme.Radius.button, style: .continuous).fill(CornerMascot.iris))
            }
            .buttonStyle(.plain)
        }
        .padding(12)
        .frame(width: CornerMascot.noteSize.width, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous).fill(CornerMascot.fill))
    }
}

struct CornerBringButton: View {
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            Text("Traer")
                .font(Theme.Typography.label)
                .foregroundStyle(Color.white)
                .frame(width: CornerMascot.bringSize.width, height: CornerMascot.bringSize.height)
                .background(RoundedRectangle(cornerRadius: Theme.Radius.button, style: .continuous).fill(CornerMascot.fill))
        }
        .buttonStyle(.plain)
        .help("Traer")
        .accessibilityLabel("Traer")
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

struct CornerRemoteMark: View {
    var title: String

    var body: some View {
        Text(title)
            .font(Theme.Typography.label)
            .foregroundStyle(Color.white)
            .padding(.horizontal, 6)
            .padding(.vertical, 2)
            .background(RoundedRectangle(cornerRadius: Theme.Radius.button, style: .continuous).fill(CornerMascot.fill))
            .overlay(RoundedRectangle(cornerRadius: Theme.Radius.button, style: .continuous).stroke(Color.white, lineWidth: 1))
            .allowsHitTesting(false)
            .accessibilityLabel(title)
    }
}

struct CornerRemoteBubble: View {
    var prompt: String
    var onYes: () -> Void
    var onNo: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(prompt)
                .font(Theme.Typography.body)
                .foregroundStyle(Color.white)
                .lineLimit(4)
                .multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 16) {
                Button(action: onYes) {
                    Text("Sí")
                        .font(Theme.Typography.label)
                        .foregroundStyle(CornerMascot.iris)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Sí")
                Button(action: onNo) {
                    Text("No")
                        .font(Theme.Typography.label)
                        .foregroundStyle(Color.white)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("No")
            }
        }
        .padding(10)
        .frame(width: CornerMascot.remoteSize.width, height: CornerMascot.remoteSize.height, alignment: .topLeading)
        .background(RoundedRectangle(cornerRadius: Theme.Radius.field, style: .continuous).fill(CornerMascot.fill))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.field, style: .continuous).stroke(Color.white, lineWidth: 1))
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
            Button(action: { model.closeCompose() }) {
                Image(systemName: "xmark")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(Color.white)
                    .frame(width: 16, height: 16)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .help("Cerrar")
            .accessibilityLabel("Cerrar")
        }
        .padding(.horizontal, 10)
        .frame(width: CornerMascot.fieldSize.width, height: CornerMascot.fieldSize.height)
        .background(RoundedRectangle(cornerRadius: Theme.Radius.field, style: .continuous).fill(CornerMascot.fill))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.field, style: .continuous).stroke(Color.white, lineWidth: 1))
        .focusEffectDisabled()
        .onAppear { DispatchQueue.main.async { typing = true } }
        .onExitCommand { model.escapeCompose() }
        .onChange(of: typing) { _, focused in
            if !focused { model.composeFocusLeft() }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Escríbelo tú")
    }
}
