import AppKit
import Combine
import FreefallCore
import QuartzCore
import SwiftUI

/// State of the companion and everything around it (label pill, bubble,
/// confirmation pill, ink). Positions are Quartz global points. Advanced at
/// 60 Hz by `OverlayController`; views read `pose` and the published fields.
public final class BuddyModel: ObservableObject {
    public struct Pose: Equatable {
        public var tip: CGPoint = .zero
        public var tilt: Double = 0
        public var scale: Double = 1
        public var breath: Double = 0  // 0...1
        public var trail: [TrailDot] = []
        public var shake: CGFloat = 0
        public var time: Double = 0
        /// Pupil offset in points, y down, already eased. Zero unless the hosted eye is tracking.
        public var look: CGSize = .zero
    }

    public struct TrailDot: Equatable, Identifiable {
        public var id: Int
        public var point: CGPoint
        public var size: CGFloat
        public var alpha: Double
    }

    public struct Bubble: Equatable {
        public enum Style: Equatable { case transcript, say }
        public var text: String
        public var style: Style
        public var start: Double
        /// Characters visible at `time` (type-on 22 ms per char, capped 0.9 s).
        public func visible(at time: Double) -> Int {
            guard style == .say else { return text.count }
            let per = min(0.022, 0.9 / Double(max(1, text.count)))
            return min(text.count, max(0, Int((time - start) / per)))
        }
        public func expired(at time: Double) -> Bool {
            guard style == .say else { return false }
            let typed = min(0.9, 0.022 * Double(text.count))
            let words = Double(text.split(separator: " ").count)
            return time > start + typed + 3 + 0.04 * words + Theme.Duration.slow
        }
        public func opacity(at time: Double) -> Double {
            guard style == .say else { return 1 }
            let typed = min(0.9, 0.022 * Double(text.count))
            let words = Double(text.split(separator: " ").count)
            let fadeStart = start + typed + 3 + 0.04 * words
            return time < fadeStart ? 1 : max(0, 1 - (time - fadeStart) / Theme.Duration.slow)
        }
    }

    public struct Confirm: Equatable {
        public var id: String
        public var summary: String
        public var total: Double
        public var start: Double
        public var pausedFor: Double = 0
        public var hoverStart: Double?
        public func remaining(at time: Double) -> Double {
            let paused = pausedFor + (hoverStart.map { time - $0 } ?? 0)
            return max(0, total - (time - start - paused))
        }
    }

    /// A drawing on the overlay. Shapes: circle, rect (inspect), highlight,
    /// arrow (from `rect.origin` to `end`), label (a bubble next to `rect`),
    /// text. Fades out over its last `fade` seconds.
    public struct Ink: Identifiable, Equatable {
        public var id = UUID()
        public var shape: String
        public var rect: CGRect  // global points
        public var color: Color
        public var until: Double
        public var text: String?
        /// Arrow head, global points.
        public var end: CGPoint?
        /// Draw only inside these rects (the target app's windows, global
        /// points); nil draws anywhere.
        public var clip: [CGRect]?
        public var fade: Double = 0.8

        public func opacity(at t: Double) -> Double {
            guard fade > 0 else { return t < until ? 1 : 0 }
            return max(0, min(1, (until - t) / fade))
        }
    }

    /// How long Guide ink and points stay up (seconds), fading at the end.
    public static let guideInkSeconds = 6.0

    @Published public var state: BuddyState = .idle
    @Published public var labelText: String = ""
    @Published public private(set) var pose = Pose()
    @Published public var bubble: Bubble?
    /// Full reply next to the companion in `--hosted`. Stays until it is closed.
    @Published public var hostedReply: String?
    public var hostedCopyTitle = "Copy"
    public var hostedCloseTitle = "Close"
    public var onCopyReply: ((String) -> Void)?
    /// Global frame of the reply card, for click routing.
    public var replyRect: CGRect?
    /// `--hosted` translates labels, confirmations and errors. Model text is left as it is.
    public var localize: ((String) -> String)?
    @Published public var confirm: Confirm?
    /// The bubble «Claude pide: … ¿Lo hago?». Nil while the order is actually running.
    @Published public var remoteAsk: String?
    /// «de Claude» or «de Grok», only while a remote order is running.
    @Published public var remoteMark: String?
    /// Sí or No on the remote bubble. The caller cannot answer this.
    public var onRemoteAnswer: ((Bool) -> Void)?
    @Published public var micLevel: Double = 0
    @Published public var ink: [Ink] = []
    @Published public var visible = true
    @Published public private(set) var burstStart: Double?
    @Published public private(set) var ripple: (point: CGPoint, time: Double)? {
        didSet {}
    }

    public var followPointer = true
    /// Corner mascot: pinned stays at `pinnedPoint` and can be dragged.
    /// Loose follows the pointer. Remembered by the caller (`onPlace`).
    @Published public private(set) var pinned = false
    public private(set) var pinnedPoint: CGPoint?
    /// Loose mascot held still while the type-in field is open.
    public private(set) var heldForTyping = false
    public private(set) var dragging = false
    /// Tip minus the pointer at the moment the drag started. The pointer is in screen points.
    var dragGrab = CGSize.zero
    /// Text the person types under the mascot. Enter sends it as an order.
    @Published public var draft = ""
    @Published public private(set) var composeOpen = false
    /// Hidden on purpose. Stays gone until a shortcut or the menu-bar icon shows it.
    public private(set) var concealed = false
    /// The icon in the menu bar should match `concealed`.
    public var onHidden: (() -> Void)?
    /// A full sentence under the pet when a listen fails. Stays until the next listen or until they write.
    @Published public var hearingNote: String?
    /// The «Escríbelo tú» button under `hearingNote`. The field stays closed until they press it.
    @Published public var writeOffer = false
    /// Why the shortcut cannot listen. The pet stays up until this clears.
    @Published public var fixNote: String?
    @Published public var fixTitle = ""
    /// Opens Ajustes or the Mac privacy pane. Does not bring Ghost to the front.
    public var onFix: (() -> Void)?
    /// First launch with no talk shortcut: «Elige un atajo para hablarme».
    @Published public var shortcutPrompt = false
    /// Opens Ajustes › Ghost › Atajos. The overlay does not take the keyboard for this.
    public var onOpenShortcuts: (() -> Void)?
    /// The trimmed line, the same text a finished voice turn would hand on.
    public var onOrder: ((String) -> Void)?
    /// True when the field opens, false when it closes. The window takes the
    /// keyboard for the open call and gives it back on the close call.
    public var onCompose: ((Bool) -> Void)?
    /// Pin, release, or a finished drag. The hosted app writes this to disk.
    public var onPlace: ((MascotPlace) -> Void)?
    /// Global frame of the visible pill (for click routing), set by the view.
    public var pillRect: CGRect?
    public var onStop: (() -> Void)?
    public var onConfirm: ((String, Bool) -> Void)?

    var flight: Flight?
    var landing: [(Double, () -> Void)] = []
    var velocity = CGPoint.zero
    var lastAdvance: Double = 0
    var lastStateChange: Double = 0
    var errorStart: Double?
    var stateReset: Double?
    var rawLevel: Double = 0

    public init() {
        let p = Displays.pointer
        pose.tip = CGPoint(x: p.x + Theme.Buddy.restOffset.width, y: p.y + Theme.Buddy.restOffset.height)
    }

    public static var now: Double { CACurrentMediaTime() }

    // MARK: - Commands from the session

    /// What the work is. `think` until a Working label names another.
    @Published public var activityKind: ActivityKind = .think
    /// The private screen has a window to bring back.
    @Published public var bringOffer = false
    public var onBring: (() -> Void)?

    public func setLabel(_ label: String, detail: String? = nil, activityKind rawKind: String? = nil) {
        let s = BuddyState(label: label)
        if s == .working {
            activityKind = ActivityKind(rawValue: rawKind ?? "") ?? .think
        } else if s != .working {
            activityKind = .think
        }
        if s == .working || s == .listening { bringOffer = false }
        set(state: s, text: s == .working ? String((detail ?? label).prefix(28)) : (s == .idle ? "" : label))
    }

    public func offerBring() {
        unconceal()
        bringOffer = true
    }

    public func bring() {
        onBring?()
        bringOffer = false
    }

    public func set(state s: BuddyState, text: String? = nil) {
        let changed = s != state
        state = s
        let raw = text ?? s.word
        labelText = localize?(raw) ?? raw
        if changed {
            lastStateChange = Self.now
            let who = VisibleProduct.name
            let word = labelText.isEmpty ? (Theme.hostedSolid ? HostedStrings.ui("Idle", language: Theme.uiLanguage) : "idle") : labelText
            Announcer.shared.announce(Theme.hostedSolid ? "\(who), \(word)" : "\(who) is \(word)")
        }
        errorStart = s == .error ? Self.now : nil
        if s == .done { burstStart = Self.now }
        stateReset = (s == .error || s == .done) ? Self.now + 4 : nil
        if s != .waiting, let c = confirm {
            // Never drop a pending confirmation silently: the brain is blocked
            // on the reply. Leaving the waiting state answers no.
            confirm = nil
            cancelPreview()  // the previewed line will not run
            onConfirm?(c.id, false)
        }
    }

    /// A few plain words on the pill: 40 characters at most, never cut mid-word.
    public func showError(_ text: String) { set(state: .error, text: CompanionNotice.fit(text)) }

    public func say(_ text: String) { bubble = Bubble(text: text, style: .say, start: Self.now) }
    public func transcript(_ text: String) {
        if pointed != nil || appChoice != nil { return }
        bubble = Bubble(text: text, style: .transcript, start: Self.now)
    }
    public func clearTranscript() { if bubble?.style == .transcript { bubble = nil } }

    /// Two apps were too close to guess. The buttons are the only way forward.
    public struct AppChoice: Equatable {
        public var prompt: String
        public var options: [String]
        public var heard: String
        public var order: String
        public init(prompt: String, options: [String], heard: String, order: String) {
            self.prompt = prompt
            self.options = options
            self.heard = heard
            self.order = order
        }
    }

    @Published public var appChoice: AppChoice?
    /// The chosen name. The caller reads `appChoice` and then this returns.
    public var onPickApp: ((String) -> Void)?

    public func showAppChoice(_ choice: AppChoice) {
        appChoice = choice
        if bubble?.style == .transcript { bubble = nil }
    }

    public func pickApp(_ name: String) {
        guard let choice = appChoice, choice.options.contains(name) else { return }
        onPickApp?(name)
        if appChoice == choice { appChoice = nil }
    }

    /// Who answered the confirmation pill; logged with every approval.
    public enum ConfirmSource: String, Sendable {
        case click, key
        case accessibility = "accessibility action"
        case program  // Freefall itself: a time-out, a state change, a demo
    }

    /// No approval counts in the first `approveSettle` seconds of a pill: an
    /// input already on its way (a Return from the agent's typed line, a
    /// click near where the pill appears) cannot press it.
    public static let approveSettle = 0.5
    var clock: () -> Double = { BuddyModel.now }
    /// Why the input being handled now cannot be the user's (it was posted
    /// by Freefall, or the executor is acting), or nil.
    var injectedReason: () -> String? = { BuddyModel.liveInjectedReason() }
    /// Local log lines (approvals and ignored approvals, with their source).
    public var onLog: ((String) -> Void)?

    static func liveInjectedReason() -> String? {
        if let e = (NSApp as NSApplication?)?.currentEvent, InjectedInput.isOurs(e.cgEvent) {
            return "the event was posted by Freefall"
        }
        return InjectedInput.shared.posting ? "Freefall was posting input" : nil
    }

    /// Why this approval does not count, or nil.
    static func approvalRefusal(sinceShown: Double, injected: String?) -> String? {
        if sinceShown < approveSettle { return "it came less than \(approveSettle) s after the pill appeared" }
        return injected
    }

    public func requestConfirm(id: String, summary: String, countdown: Double) {
        let shown = localize?(summary) ?? summary
        confirm = Confirm(id: id, summary: shown, total: max(1, countdown), start: clock())
        set(state: .waiting, text: "Waiting for you")
        let seconds = Int(countdown)
        let voice = Theme.hostedSolid
            ? HostedConfirm.voice(summary: shown, seconds: seconds, language: Theme.uiLanguage == "en" ? "en" : "es")
            : "\(VisibleProduct.name) wants to \(summary.lowercased()) in \(seconds) seconds"
        Announcer.shared.announce(voice, high: true)
    }

    /// A "no" always counts. A "yes" counts only from the user: never in the
    /// first `approveSettle` seconds, never from input Freefall posted.
    public func answerConfirm(_ approved: Bool, source: ConfirmSource = .program) {
        guard let c = confirm else { return }
        if approved {
            if let why = Self.approvalRefusal(sinceShown: clock() - c.start, injected: injectedReason()) {
                onLog?("confirmation \(c.id): approval by \(source.rawValue) ignored: \(why)")
                return
            }
            onLog?("confirmation \(c.id) approved (\(source.rawValue))")
        }
        confirm = nil
        if !approved { cancelPreview() }  // declined or timed out: the previewed line will not run
        onConfirm?(c.id, approved)
        set(state: approved ? .working : .idle)
    }

    public func hoverConfirm(_ inside: Bool) {
        guard var c = confirm else { return }
        let t = Self.now
        if inside, c.hoverStart == nil { c.hoverStart = t }
        if !inside, let h = c.hoverStart { c.pausedFor += t - h; c.hoverStart = nil }
        confirm = c
    }

    public func setMicLevel(_ level: Double) { rawLevel = min(1, max(0, level)) }

    // MARK: - Corner mascot (hosted)

    public var currentPlace: MascotPlace {
        if pinned, let p = pinnedPoint { return .pinned(at: p) }
        return .loose
    }

    /// Restores a place saved on a previous launch. Does not write it back.
    public func apply(_ place: MascotPlace) {
        guard let p = place.point else {
            pinned = false
            pinnedPoint = nil
            if !composeOpen {
                heldForTyping = false
                followPointer = true
            }
            return
        }
        pinned = true
        pinnedPoint = p
        followPointer = false
        heldForTyping = false
        velocity = .zero
        var next = pose
        next.tip = p
        pose = next
    }

    /// The pin shortcut, when the user has chosen one, and the pin button. While the field is open, releasing
    /// the pin keeps the mascot still until the field closes.
    public func togglePin() {
        if pinned {
            pinned = false
            pinnedPoint = nil
            if composeOpen {
                heldForTyping = true
                followPointer = false
            } else {
                heldForTyping = false
                followPointer = true
            }
        } else {
            pinned = true
            pinnedPoint = pose.tip
            heldForTyping = false
            followPointer = false
        }
        velocity = .zero
        visible = true
        hideAt = nil
        if concealed {
            concealed = false
            onHidden?()
        }
        onPlace?(currentPlace)
    }

    public var mascotCenter: CGPoint {
        CGPoint(x: pose.tip.x + Theme.Buddy.tipToCenter.width, y: pose.tip.y + Theme.Buddy.tipToCenter.height)
    }

    /// A Quartz point is on the pet, with the same slack a tray click uses.
    public func petContains(_ point: CGPoint) -> Bool {
        CornerMascot.bodyRect(around: mascotCenter).insetBy(dx: -3, dy: -3).contains(point)
    }

    /// Set when the mouse goes down on the pet and that already closed the tray,
    /// so the click that follows does not open it again.
    var mascotClickAlreadyClosed = false

    /// A click on the pet. The second one closes the tray.
    public func clickMascot() {
        if mascotClickAlreadyClosed {
            mascotClickAlreadyClosed = false
            return
        }
        if composeOpen { closeCompose() } else { openCompose() }
    }

    /// The pointer went down on the pet while the tray was open.
    public func mascotClickClosesTray() {
        guard composeOpen else { return }
        mascotClickAlreadyClosed = true
        closeCompose()
    }

    /// A click on the mascot, or a turn the helper did not understand.
    public func openCompose() {
        let opening = !composeOpen
        if !pinned {
            heldForTyping = true
            followPointer = false
            velocity = .zero
        }
        composeOpen = true
        if opening { onCompose?(true) }
    }

    public func closeCompose() {
        guard composeOpen else { return }
        composeOpen = false
        draft = ""
        if heldForTyping {
            heldForTyping = false
            if !pinned { followPointer = true }
        }
        velocity = .zero
        onCompose?(false)
    }

    /// Escape closes the tray and clears a pointed element.
    public func escapeCompose() {
        clearPoint()
        closeCompose()
    }

    /// A click that is neither the tray nor the pet.
    public func clickOutsideCompose() {
        guard composeOpen else { return }
        closeCompose()
    }

    /// The tray lost the keyboard. An empty one closes. Typed text stays.
    public func composeFocusLeft() {
        guard composeOpen, TypedOrder.command(draft) == nil else { return }
        closeCompose()
    }

    /// Hide until a shortcut or the menu-bar icon brings it back. Even a pinned pet stays gone.
    public func conceal() {
        if composeOpen { closeCompose() }
        concealed = true
        visible = false
        hideAt = nil
        dragging = false
        onHidden?()
    }

    /// Blank text stays in the field. Anything else is one order, then the field closes.
    public func submitCompose() {
        guard let text = TypedOrder.command(draft) else { return }
        closeCompose()
        onOrder?(text)
    }

    /// The reason stays on the pet. Writing is a button, so the field does not take the keyboard by itself.
    public func misheard(_ text: String) {
        hearingNote = text
        writeOffer = true
        shortcutPrompt = false
        set(state: .error, text: "")
    }

    /// The shortcut could not listen. One sentence and one button, and the pet does not hide itself.
    public func showFix(text: String, title: String) {
        unconceal()
        fixNote = text
        fixTitle = title
        hearingNote = nil
        writeOffer = false
        shortcutPrompt = false
        set(state: .error, text: "")
    }

    public func clearFix() {
        fixNote = nil
        fixTitle = ""
        onFix = nil
    }

    /// The person asked to type. Only then does the field open.
    public func openWrite() {
        hearingNote = nil
        writeOffer = false
        openCompose()
    }

    /// `pointer` is the screen position. The grab offset keeps the pet on the same pixel of the cursor.
    public func dragBegan(at pointer: CGPoint) {
        guard !dragging, flight == nil, pinned || heldForTyping else { return }
        dragGrab = CGSize(width: pose.tip.x - pointer.x, height: pose.tip.y - pointer.y)
        dragging = true
        velocity = .zero
        var p = pose
        p.tilt = 0
        p.scale = 1
        p.trail = []
        pose = p
    }

    public func dragMoved(to pointer: CGPoint) {
        guard dragging else { return }
        let next = CGPoint(x: pointer.x + dragGrab.width, y: pointer.y + dragGrab.height)
        var p = pose
        p.tip = next
        p.tilt = 0
        p.scale = 1
        p.trail = []
        pose = p
        velocity = .zero
        if pinned { pinnedPoint = next }
    }

    public func dragEnded() {
        let was = dragging
        dragging = false
        dragGrab = .zero
        if was, pinned { onPlace?(currentPlace) }
    }

    /// Hosted mascot only. When set, an unused loose mascot stays where it is
    /// and hides itself. The normal Drop leaves this off and keeps following.
    public var hidesWhenIdle = false
    /// The element the person pointed at. The border stays until the order
    /// ends or Escape. `pointLine` is that element's engine line, once.
    @Published public private(set) var pointed: PointedElement?
    var pointLine: String?
    var hideAt: Double?
    /// While the talk key is held, the hosted app samples the element under the pointer.
    public var onSample: ((CGPoint) -> Void)?
    var sampleAt = -1.0
    var samplePoint = CGPoint.zero

    /// Show a hidden mascot. A loose one appears next to the pointer.
    public func reveal() {
        let wasHidden = !visible || concealed
        concealed = false
        visible = true
        hideAt = nil
        if wasHidden, !pinned {
            let p = Displays.pointer
            var next = pose
            next.tip = CGPoint(x: p.x + Theme.Buddy.restOffset.width, y: p.y + Theme.Buddy.restOffset.height)
            next.look = .zero
            pose = next
            velocity = .zero
            if !heldForTyping { followPointer = true }
        }
        if wasHidden { onHidden?() }
    }

    /// Mark an element. The next order (spoken or typed) carries `line` once.
    public func showPoint(name: String, line: String, frame: CGRect) {
        let changed = pointed?.line != line
        pointed = PointedElement(name: name, line: line, frame: frame)
        if changed { pointLine = line }
        visible = true
        hideAt = nil
        let text = MascotPoint.bubble(name)
        if bubble?.text != text {
            bubble = Bubble(text: text, style: .transcript, start: Self.now)
        }
    }

    /// Escape, or the order finished. The border and the "esto" bubble go.
    public func clearPoint() {
        guard pointed != nil || pointLine != nil else { return }
        pointed = nil
        pointLine = nil
        if bubble?.text.hasPrefix("esto: «") == true { bubble = nil }
    }

    public func showRemoteAsk(prompt: String) {
        unconceal()
        remoteAsk = prompt
        remoteMark = nil
    }

    /// A notice has to be seen. This does not move the pet.
    private func unconceal() {
        if concealed {
            concealed = false
            onHidden?()
        }
        visible = true
        hideAt = nil
    }

    public func answerRemote(_ yes: Bool) {
        remoteAsk = nil
        onRemoteAnswer?(yes)
    }

    /// The order, with the pointed element on the next line. One order only.
    public func orderText(_ command: String) -> String {
        guard let line = pointLine else { return command }
        pointLine = nil
        return command + "\n" + line
    }

    /// Where the mascot rests this frame. Nil keeps the last tip (a drag, a
    /// typed line, or a flight). Pinned wins over the pointer. A loose hosted
    /// mascot follows only while it is in use, never while it sits idle.
    func homeTarget(pointer: CGPoint) -> CGPoint? {
        if dragging { return nil }
        if pinned, let point = pinnedPoint { return point }
        if heldForTyping || !followPointer { return nil }
        if hidesWhenIdle {
            if !visible { return nil }
            switch state {
            case .listening, .thinking, .working, .waiting: break
            default: return nil
            }
        }
        return CGPoint(x: pointer.x + Theme.Buddy.restOffset.width, y: pointer.y + Theme.Buddy.restOffset.height)
    }

    func stepLook(pointer: CGPoint, dt: Double, into p: inout Pose) {
        guard hidesWhenIdle else {
            p.look = .zero
            return
        }
        let center = CGPoint(x: p.tip.x + Theme.Buddy.tipToCenter.width, y: p.tip.y + Theme.Buddy.tipToCenter.height)
        let reduce = Theme.Motion.reduce
        let locked = pointed != nil && (state == .idle || state == .listening)
        let target: CGSize
        if reduce {
            target = .zero
        } else if locked, let element = pointed {
            target = Self.lookOffset(from: center, to: element.center, max: CornerMascot.gazeMax)
        } else if state == .idle {
            target = Self.lookOffset(from: center, to: pointer, max: CornerMascot.gazeMax)
        } else {
            target = .zero
        }
        if reduce {
            p.look = .zero
            return
        }
        let k = 1 - exp(-dt / 0.12)
        p.look = CGSize(width: p.look.width + (target.width - p.look.width) * k,
                        height: p.look.height + (target.height - p.look.height) * k)
    }

    static func lookOffset(from: CGPoint, to: CGPoint, max: CGFloat) -> CGSize {
        let dx = to.x - from.x
        let dy = to.y - from.y
        let d = hypot(dx, dy)
        guard d > 1 else { return .zero }
        return CGSize(width: dx / d * max, height: dy / d * max)
    }

    func stepHide(at t: Double) {
        guard hidesWhenIdle else { return }
        if concealed {
            if visible { visible = false }
            hideAt = nil
            return
        }
        if pinned {
            hideAt = nil
            if !visible { visible = true }
            return
        }
        let busy = composeOpen || pointed != nil || bringOffer || fixNote != nil || hearingNote != nil
            || state == .listening || state == .thinking || state == .working || state == .waiting
        if busy {
            hideAt = nil
            if !visible { visible = true }
            return
        }
        if hideAt == nil { hideAt = t + 4 }
        if let h = hideAt, t >= h, visible {
            visible = false
            hideAt = nil
        }
    }

    public func draw(_ i: Ink) {
        ink.append(i)
        if ink.count > 24 { ink.removeFirst(ink.count - 24) }
    }

    /// `clear`, and Esc: every drawing goes at once.
    public func clearInk() {
        if !ink.isEmpty { ink.removeAll() }
        holdUntil = nil
        tracePath = nil
    }

    /// While set and in the future, the companion stays where it landed
    /// instead of following the pointer (a Guide point).
    public private(set) var holdUntil: Double?

    /// Guide: fly to a target and stay there for `hold` seconds. The user's
    /// real pointer never moves: only the overlay does.
    public func point(to target: CGPoint, hold: Double = BuddyModel.guideInkSeconds) {
        fly(to: target)
        holdUntil = Self.now + hold + (flight?.duration ?? 0)
    }

    /// The current flight (or where it parked) is a gate preview: nothing was
    /// clicked, so it lands with no ripple and `cancelPreview` takes it back.
    public private(set) var previewing = false
    /// Whether the current flight ends with a click ripple.
    var flightRipples = true

    /// The gate is deciding a line that acts at `target`: fly there now, as
    /// feedback only. No ripple on landing; the line itself, if it comes,
    /// flies again with the normal `fly(to:)`.
    public func preview(to target: CGPoint) {
        fly(to: target)
        flightRipples = false
        previewing = true
    }

    /// The previewed line will not run (blocked, declined, timed out, stopped,
    /// or dropped by the brain): end the flight and go back to the pointer,
    /// instead of staying parked on a target nothing acts on. No ripple.
    public func cancelPreview(pointer: CGPoint = Displays.pointer) {
        guard previewing else { return }
        previewing = false
        holdUntil = nil
        let home = CGPoint(x: pointer.x + Theme.Buddy.restOffset.width, y: pointer.y + Theme.Buddy.restOffset.height)
        var p = pose
        p.trail = []
        p.tilt = 0
        p.scale = 1
        if Theme.Motion.reduce {
            p.tip = home
            flight = nil
        } else {
            flight = Flight.plan(from: p.tip, to: home, at: Self.now)
        }
        pose = p
        flightRipples = false
    }

    /// Fly the tip to a global point; `then` runs 50 ms after landing (the click).
    public func fly(to target: CGPoint, then: (() -> Void)? = nil) {
        let t = Self.now
        holdUntil = nil
        previewing = false
        flightRipples = true
        if Theme.Motion.reduce {
            pose.tip = target
            flight = nil
            if let then { landing.append((t + 0.15, then)) }
            return
        }
        flight = Flight.plan(from: pose.tip, to: target, at: t)
        if let then, let f = flight { landing.append((f.startTime + f.duration + 0.05, then)) }
    }

    /// Ink: fly to the start of `points`, then move along them for `duration`
    /// seconds, like a hand holding the pen. Returns when the ink starts
    /// (seconds from now). Reduce Motion: no flight, no trace, 0.
    @discardableResult
    public func trace(_ points: [CGPoint], duration: Double) -> Double {
        guard let first = points.first, !Theme.Motion.reduce else { return 0 }
        fly(to: first)
        let t = Self.now
        let begin = (flight.map { $0.startTime + $0.duration } ?? t) + 0.05
        tracePath = (points, begin, duration)
        holdUntil = begin + duration + 1.5
        return begin - t
    }

    var tracePath: (points: [CGPoint], start: Double, duration: Double)?

    /// Async variant for the executor: returns once the Drop has landed.
    public func flyAndLand(to target: CGPoint) async {
        await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
            DispatchQueue.main.async { self.fly(to: target) { c.resume() } }
        }
    }

    public func clickRipple(at p: CGPoint) { ripple = (p, Self.now) }

    // MARK: - Frame step

    public func advance(pointer: CGPoint, now t: Double = BuddyModel.now) {
        let dt = lastAdvance == 0 ? 1.0 / 60 : min(0.05, t - lastAdvance)
        lastAdvance = t
        var p = pose
        p.time = t
        // mic level: 40 ms attack, 180 ms release
        let tau = rawLevel > micLevel ? 0.04 : 0.18
        let lv = micLevel + (rawLevel - micLevel) * (1 - exp(-dt / tau))
        if abs(lv - micLevel) > 0.002 { micLevel = lv }

        if let tr = tracePath, t >= tr.start, flight.map({ $0.finished(at: t) }) ?? true {
            flight = nil  // landed on the pen's start
            let done = t >= tr.start + tr.duration
            p.tip = (done ? tr.points.last : Polyline.point(tr.points, at: (t - tr.start) / max(tr.duration, 0.01))) ?? p.tip
            p.trail = []
            p.tilt = 0
            p.scale = 1
            if done { tracePath = nil }
        } else if let f = flight {
            let pz = f.pose(at: t)
            p.tip = pz.point
            p.tilt = pz.tilt
            p.scale = pz.scale
            p.trail = f.trail(at: t).enumerated().map { TrailDot(id: $0.offset, point: $0.element.0, size: $0.element.1, alpha: $0.element.2) }
            if f.finished(at: t) {
                flight = nil
                p.trail = []
                p.tilt = 0
                p.scale = 1
                if flightRipples { clickRipple(at: f.end) }
            }
        } else if let target = homeTarget(pointer: pointer), state != .working, state != .waiting,
                  !(holdUntil.map { t < $0 } ?? false) {
            // Critically-damped-ish spring toward the pointer, or the pinned point.
            let k = 120.0, damp = 2 * sqrt(k) * 0.72
            let ax = k * (target.x - p.tip.x) - damp * velocity.x
            let ay = k * (target.y - p.tip.y) - damp * velocity.y
            velocity = CGPoint(x: velocity.x + ax * dt, y: velocity.y + ay * dt)
            p.tip = CGPoint(x: p.tip.x + velocity.x * dt, y: p.tip.y + velocity.y * dt)
            p.trail = []
        }
        // landing callbacks
        if !landing.isEmpty {
            let due = landing.filter { $0.0 <= t }
            landing.removeAll { $0.0 <= t }
            due.forEach { $0.1() }
        }
        // idle breathing 2 s after the last state change
        if !Theme.Motion.reduce, flight == nil, t - lastStateChange > 2 {
            p.breath = (1 - cos(2 * .pi * (t - lastStateChange - 2) / Theme.Buddy.breathPeriod)) / 2
        } else {
            p.breath = 0
        }
        // error shake: 3 cycles, 6 pt, 0.4 s
        if let e = errorStart, t - e < 0.4, !Theme.Motion.reduce {
            p.shake = 6 * sin((t - e) / 0.4 * 3 * 2 * .pi) * (1 - (t - e) / 0.4)
        } else {
            p.shake = 0
        }
        if let r = stateReset, t > r { stateReset = nil; set(state: .idle, text: "") }
        if let b = bubble, b.expired(at: t) { bubble = nil }
        if let c = confirm, c.remaining(at: t) <= 0 { answerConfirm(false) }  // time-out means no
        if ink.contains(where: { $0.until < t }) { ink.removeAll { $0.until < t } }
        if let h = holdUntil, t >= h { holdUntil = nil; velocity = .zero }
        if let r = ripple, t - r.time > 0.6 { ripple = nil }
        if let b = burstStart, t - b > 0.7 { burstStart = nil }
        stepLook(pointer: pointer, dt: dt, into: &p)
        pose = p
        stepHide(at: t)
        if let onSample {
            let moved = hypot(pointer.x - samplePoint.x, pointer.y - samplePoint.y) > 3
            if sampleAt < 0 || t - sampleAt >= 0.1 || moved {
                sampleAt = t
                samplePoint = pointer
                onSample(pointer)
            }
        }
    }
}

/// VoiceOver announcements, throttled to one per 1.5 s (high priority skips the throttle).
public final class Announcer {
    public static let shared = Announcer()
    var last: Double = 0
    public func announce(_ text: String, high: Bool = false) {
        let t = CACurrentMediaTime()
        guard high || t - last > 1.5 else { return }
        last = t
        let priority: NSAccessibilityPriorityLevel = high ? .high : .medium
        NSAccessibility.post(element: NSApp as Any, notification: .announcementRequested,
                             userInfo: [.announcement: text, .priority: priority.rawValue])
    }
}
