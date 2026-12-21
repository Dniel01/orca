import AppKit
import FreefallCore
import SwiftUI

/// Transparent panel covering one screen at screen-saver level. Click-through
/// everywhere except over a pill (stop, cancel, now): `OverlayController`
/// turns mouse events on only while the pointer is over one. Never activates
/// Freefall. `sharingType = .none` keeps it out of ScreenCaptureKit unless the
/// user lets the model see Freefall.
final class OverlayPanel: NSPanel {
    let displayID: CGDirectDisplayID

    init(screen: NSScreen, displayID: CGDirectDisplayID) {
        self.displayID = displayID
        super.init(contentRect: screen.frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        level = .screenSaver
        isOpaque = false
        backgroundColor = .clear
        hasShadow = false
        ignoresMouseEvents = true
        isReleasedWhenClosed = false
        hidesOnDeactivate = false
        becomesKeyOnlyIfNeeded = true
        collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary, .ignoresCycle]
        sharingType = .none
        setFrame(screen.frame, display: false)
    }
    /// Drive mode lets clicks through this window only while it ignores mouse events.
    override var ignoresMouseEvents: Bool {
        didSet { OwnWindows.set(windowNumber, ignoresMouseEvents: ignoresMouseEvents) }
    }
    override var canBecomeKey: Bool { true }  // Esc on the confirmation pill
    override var canBecomeMain: Bool { false }

    /// Input Freefall posted itself never reaches the pill: the agent cannot
    /// answer its own question.
    override func sendEvent(_ event: NSEvent) {
        if Self.dropsInjected(event.type, event.cgEvent) { return }
        super.sendEvent(event)
    }

    static let inputTypes: Set<NSEvent.EventType> = [
        .keyDown, .keyUp, .flagsChanged, .leftMouseDown, .leftMouseUp, .rightMouseDown, .rightMouseUp,
        .otherMouseDown, .otherMouseUp,
    ]

    static func dropsInjected(_ type: NSEvent.EventType, _ event: CGEvent?) -> Bool {
        inputTypes.contains(type) && InjectedInput.isOurs(event)
    }
}

struct PillFrameKey: PreferenceKey {
    static var defaultValue: CGRect = .null
    static func reduce(value: inout CGRect, nextValue: () -> CGRect) {
        let n = nextValue()
        if !n.isNull { value = n }
    }
}

struct ReplyFrameKey: PreferenceKey {
    static var defaultValue: CGRect = .null
    static func reduce(value: inout CGRect, nextValue: () -> CGRect) {
        let n = nextValue()
        if !n.isNull { value = n }
    }
}

struct ReplySizeKey: PreferenceKey {
    static var defaultValue: CGSize = .zero
    static func reduce(value: inout CGSize, nextValue: () -> CGSize) {
        let n = nextValue()
        if n != .zero { value = n }
    }
}

/// Puts the reply beside the companion and keeps the whole card on screen.
enum HostedBubbleLayout {
    static func box(buddy: CGPoint, screen: CGSize, bubble: CGSize, margin: CGFloat = 8, gap: CGFloat = 16) -> CGRect {
        let edge = min(margin, max(0, min(screen.width, screen.height) / 4))
        let w = min(max(1, bubble.width), max(1, screen.width - edge * 2))
        let h = min(max(1, bubble.height), max(1, screen.height - edge * 2))
        let roomRight = screen.width - edge - (buddy.x + gap)
        let roomLeft = buddy.x - gap - edge
        let x = roomRight >= w || roomRight >= roomLeft ? buddy.x + gap : buddy.x - gap - w
        let y = buddy.y - h / 2
        let left = min(max(edge, x), max(edge, screen.width - edge - w))
        let top = min(max(edge, y), max(edge, screen.height - edge - h))
        return CGRect(x: left, y: top, width: w, height: h)
    }
}

/// Everything drawn on one screen: ink, trail, ripple, buddy, bubble, pill.
struct OverlayRootView: View {
    @ObservedObject var model: BuddyModel
    /// Quartz origin of this screen (global points, top-left).
    let origin: CGPoint
    let size: CGSize
    @ViewState private var replySize: CGSize?

    func local(_ p: CGPoint) -> CGPoint { CGPoint(x: p.x - origin.x, y: p.y - origin.y) }

    var body: some View {
        let pose = model.pose
        let tip = local(pose.tip)
        let center = CGPoint(x: tip.x + Theme.Buddy.tipToCenter.width, y: tip.y + Theme.Buddy.tipToCenter.height)
        let onThisScreen = CGRect(origin: .zero, size: size).insetBy(dx: -60, dy: -60).contains(tip)
        ZStack(alignment: .topLeading) {
            Color.clear
            if Theme.hostedSolid, let mark = model.pointed {
                let r = CGRect(x: mark.frame.minX - origin.x, y: mark.frame.minY - origin.y,
                               width: mark.frame.width, height: mark.frame.height)
                Color.clear
                    .frame(width: max(1, r.width), height: max(1, r.height))
                    .overlay(Rectangle().stroke(CornerMascot.iris, lineWidth: 3))
                    .position(x: r.midX, y: r.midY)
                    .allowsHitTesting(false)
            }
            if !model.ink.isEmpty { InkLayer(inks: model.ink, origin: origin, time: pose.time) }
            if !pose.trail.isEmpty && !Theme.Motion.reduce {
                Canvas { ctx, _ in
                    for d in pose.trail {
                        let p = local(d.point)
                        ctx.fill(Path(ellipseIn: CGRect(x: p.x - d.size / 2, y: p.y - d.size / 2, width: d.size, height: d.size)),
                                 with: .color(Theme.Palette.canopy.opacity(d.alpha)))
                    }
                }
                .allowsHitTesting(false)
            }
            if let r = model.ripple {
                let k = max(0, (pose.time - r.time) / 0.6)
                Circle().stroke(Theme.Palette.canopy, lineWidth: 2)
                    .frame(width: 26, height: 26)
                    .scaleEffect(0.4 + 1.2 * k)
                    .opacity(max(0, 0.7 * (1 - k)))
                    .position(local(r.point))
                    .allowsHitTesting(false)
            }
            if model.visible && onThisScreen {
                if Theme.hostedSolid {
                    let burst = model.burstStart.map { pose.time - $0 }
                    let sinceError = model.errorStart.map { pose.time - $0 }
                    CornerMascotButton(model: model, time: pose.time, burst: burst, sinceError: sinceError)
                        .scaleEffect(pose.scale)
                        .rotationEffect(.degrees(pose.tilt))
                        .position(center)
                    CornerPinButton(model: model)
                        .position(CornerMascot.pinCenter(from: center))
                    if model.state == .thinking || model.state == .working {
                        let kind: ActivityKind = model.state == .thinking ? .think : model.activityKind
                        ThoughtBubble(kind: kind, time: pose.time, since: pose.time - model.lastStateChange)
                            .position(CornerMascot.thoughtCenter(from: center))
                    }
                    if model.bringOffer {
                        let onRight = CornerMascot.bringOnRight(centerX: center.x, screenWidth: size.width, bubble: model.bubble != nil)
                        CornerBringButton(action: { model.bring() })
                            .position(CornerMascot.bringCenter(from: center, onRight: onRight))
                    }
                } else {
                    BuddyView(state: model.state, micLevel: model.micLevel, time: pose.time, breath: pose.breath,
                              burst: model.burstStart.map { pose.time - $0 })
                        .scaleEffect(pose.scale, anchor: UnitPoint(x: 16 / 28, y: 16 / 28))
                        .rotationEffect(.degrees(pose.tilt), anchor: UnitPoint(x: 16 / 28, y: 16 / 28))
                        .position(x: tip.x - 3 + 14 + pose.shake, y: tip.y - 3 + 14)
                        .allowsHitTesting(false)
                }
                if let reply = model.hostedReply {
                    let maxBox = CGSize(width: min(340, max(1, size.width - 16)), height: min(300, max(1, size.height - 16)))
                    let measured = replySize ?? maxBox
                    let fitted = CGSize(width: min(measured.width, maxBox.width), height: min(max(measured.height, 1), maxBox.height))
                    let box = HostedBubbleLayout.box(buddy: center, screen: size, bubble: fitted)
                    HostedReplyBubble(text: reply, copyTitle: model.hostedCopyTitle, closeTitle: model.hostedCloseTitle,
                                      onCopy: { model.onCopyReply?(reply) }, onClose: { model.hostedReply = nil })
                        .frame(width: box.width, alignment: .leading)
                        .frame(maxHeight: maxBox.height, alignment: .top)
                        .fixedSize(horizontal: false, vertical: true)
                        .background(GeometryReader { g in
                            Color.clear
                                .preference(key: ReplyFrameKey.self, value: g.frame(in: .named("overlay")))
                                .preference(key: ReplySizeKey.self, value: g.size)
                        })
                        .position(x: box.midX, y: box.minY + fitted.height / 2)
                } else if let choice = model.appChoice {
                    let flip = center.x + 24 + 280 > size.width
                    let x = flip ? center.x - 16 - 140 : center.x + 16 + 140
                    AppChoiceBubble(choice: choice) { model.pickApp($0) }
                        .fixedSize()
                        .position(x: x, y: center.y)
                } else if let b = model.bubble {
                    let flip = center.x + 24 + 240 > size.width
                    let w: CGFloat = 264, h: CGFloat = 140
                    // Tail tip sits 16 pt from the body centre (bubble edge 24 pt).
                    let x = flip ? center.x - 16 - w / 2 : center.x + 16 + w / 2
                    SpeechBubble(bubble: b, time: pose.time, tailOnLeft: !flip)
                        .frame(width: w, height: h, alignment: flip ? .trailing : .leading)
                        .position(x: x, y: center.y)
                        .allowsHitTesting(false)
                }
                // Pill: centred on the body centre, its centre 22 pt + half height below it.
                PillContent(model: model, time: pose.time)
                    .background(GeometryReader { g in
                        Color.clear.preference(key: PillFrameKey.self, value: g.frame(in: .named("overlay")))
                    })
                    .frame(width: 600, height: 60)
                    .allowsHitTesting(model.confirm != nil || Self.labelShown(model))
                    .position(x: center.x, y: center.y + Theme.Buddy.pillGap + 15)
                if Theme.hostedSolid && model.shortcutPrompt {
                    let text = model.localize?("Choose a shortcut to talk to me") ?? "Choose a shortcut to talk to me"
                    let title = model.localize?("Shortcuts") ?? "Shortcuts"
                    CornerNoteBubble(text: text, actionTitle: title, action: { model.onOpenShortcuts?() })
                        .position(CornerMascot.noteCenter(from: center))
                } else if Theme.hostedSolid, let note = model.fixNote {
                    CornerNoteBubble(text: note, actionTitle: model.fixTitle, action: { model.onFix?() })
                        .position(CornerMascot.noteCenter(from: center))
                } else if Theme.hostedSolid, let note = model.hearingNote {
                    let title = model.localize?("Write it yourself") ?? "Write it yourself"
                    CornerNoteBubble(text: note, actionTitle: title, action: { model.openWrite() })
                        .position(CornerMascot.noteCenter(from: center))
                }
                if Theme.hostedSolid && model.composeOpen {
                    CornerComposeField(model: model)
                        .position(CornerMascot.fieldCenter(from: center, confirm: model.confirm != nil))
                }
                if Theme.hostedSolid, let prompt = model.remoteAsk {
                    CornerRemoteBubble(prompt: prompt, onYes: { model.answerRemote(true) }, onNo: { model.answerRemote(false) })
                        .position(CornerMascot.remoteCenter(from: center))
                }
                if Theme.hostedSolid, let mark = model.remoteMark {
                    CornerRemoteMark(title: mark)
                        .position(CornerMascot.markCenter(from: center))
                }
            }
        }
        .coordinateSpace(name: "overlay")
        .frame(width: size.width, height: size.height)
        .onPreferenceChange(PillFrameKey.self) { r in
            model.pillRect = r.isNull ? nil : r.offsetBy(dx: origin.x, dy: origin.y)
        }
        .onPreferenceChange(ReplyFrameKey.self) { r in
            model.replyRect = r.isNull ? nil : r.offsetBy(dx: origin.x, dy: origin.y)
        }
        .onPreferenceChange(ReplySizeKey.self) { next in
            if model.hostedReply == nil { replySize = nil }
            else if next != .zero, next != replySize { replySize = next }
        }
        .accessibilityHidden(model.confirm == nil)
    }

    /// The word under the mascot. Hidden while the type-in field is open, so the two don't stack.
    static func labelShown(_ model: BuddyModel) -> Bool {
        model.state != .idle && !model.labelText.isEmpty && !(Theme.hostedSolid && model.composeOpen)
    }
}

/// All ink on one screen, drawn in one canvas. Shapes are clipped to their
/// `clip` rects (the target app's windows); labels are not, so a label next
/// to a window edge stays readable.
struct InkLayer: View {
    let inks: [BuddyModel.Ink]
    let origin: CGPoint
    let time: Double

    var body: some View {
        Canvas { ctx, size in
            for ink in inks {
                var c = ctx
                c.opacity = ink.opacity(at: time)
                let r = ink.rect.offsetBy(dx: -origin.x, dy: -origin.y)
                if let clip = ink.clip, ink.shape != "label" {
                    var p = Path()
                    for w in clip { p.addRect(w.offsetBy(dx: -origin.x, dy: -origin.y)) }
                    c.clip(to: p)
                }
                switch ink.shape {
                case "circle":
                    c.stroke(Path(ellipseIn: r), with: .color(ink.color), lineWidth: 3)
                case "highlight":
                    let p = Path(roundedRect: r.insetBy(dx: -3, dy: -3), cornerRadius: 6)
                    c.fill(p, with: .color(ink.color.opacity(0.14)))
                    c.stroke(p, with: .color(ink.color), lineWidth: 2.5)
                case "arrow":
                    guard let e = ink.end else { continue }
                    Self.arrow(&c, from: r.origin, to: CGPoint(x: e.x - origin.x, y: e.y - origin.y), color: ink.color)
                case "label":
                    Self.label(&c, ink.text ?? "", near: r, size: size, color: ink.color)
                case "text":
                    c.draw(c.resolve(Text(ink.text ?? "").font(Theme.Typography.headline).foregroundColor(ink.color)),
                           at: CGPoint(x: r.midX, y: r.midY))
                default:  // rect (inspect)
                    c.stroke(Path(roundedRect: r, cornerRadius: 6), with: .color(ink.color),
                             style: StrokeStyle(lineWidth: 2, dash: [6, 4]))
                }
            }
        }
        .allowsHitTesting(false)
    }

    static func arrow(_ c: inout GraphicsContext, from a: CGPoint, to b: CGPoint, color: Color) {
        let angle = atan2(b.y - a.y, b.x - a.x), head: CGFloat = 14
        var line = Path()
        line.move(to: a)
        line.addLine(to: CGPoint(x: b.x - cos(angle) * head * 0.6, y: b.y - sin(angle) * head * 0.6))
        c.stroke(line, with: .color(color), style: StrokeStyle(lineWidth: 3, lineCap: .round))
        var tip = Path()
        tip.move(to: b)
        tip.addLine(to: CGPoint(x: b.x - cos(angle - .pi / 7) * head, y: b.y - sin(angle - .pi / 7) * head))
        tip.addLine(to: CGPoint(x: b.x - cos(angle + .pi / 7) * head, y: b.y - sin(angle + .pi / 7) * head))
        tip.closeSubpath()
        c.fill(tip, with: .color(color))
    }

    /// A bubble below the target (above it near the bottom edge), kept on screen.
    static func label(_ c: inout GraphicsContext, _ text: String, near r: CGRect, size: CGSize, color: Color) {
        guard !text.isEmpty else { return }
        let t = c.resolve(Text(text).font(Theme.Typography.headline).foregroundColor(.white))
        let m = t.measure(in: CGSize(width: 280, height: 60))
        let w = m.width + 20, h = m.height + 10
        let below = r.maxY + 10 + h < size.height
        let x = min(max(8, r.midX - w / 2), size.width - w - 8)
        let y = below ? r.maxY + 10 : r.minY - 10 - h
        let box = CGRect(x: x, y: y, width: w, height: h)
        c.fill(Path(roundedRect: box, cornerRadius: h / 2), with: .color(color))
        c.draw(t, in: box.insetBy(dx: 10, dy: 5))
    }
}

/// Confirmation pill when a confirm is pending, else the label pill.
struct PillContent: View {
    @ObservedObject var model: BuddyModel
    let time: Double
    var body: some View {
        Group {
            if let c = model.confirm {
                ConfirmPill(summary: c.summary, remaining: c.remaining(at: time), total: c.total, hovering: c.hoverStart != nil,
                            onApprove: { model.answerConfirm(true, source: $0) }, onCancel: { model.answerConfirm(false) })
                    .onHover { model.hoverConfirm($0) }
            } else if OverlayRootView.labelShown(model) {
                LabelPill(state: model.state, text: model.labelText, time: time, onStop: { model.onStop?() })
            }
        }
        .animation(Theme.Motion.snappy, value: model.state)
    }
}

/// Owns the overlay windows and steps the model at 60 Hz.
public final class OverlayController {
    public let model: BuddyModel
    /// The drawing layer: shapes, ink and the answer card (DrawOverlay.swift).
    public let drawing = DrawOverlayController()
    var panels: [OverlayPanel] = []
    var timer: Timer?
    var observer: NSObjectProtocol?

    public init(model: BuddyModel = BuddyModel()) {
        self.model = model
    }

    public func show() {
        drawing.show()
        rebuild()
        timer?.invalidate()
        let t = Timer(timeInterval: 1.0 / 60, repeats: true) { [weak self] _ in self?.step() }
        RunLoop.main.add(t, forMode: .common)
        timer = t
        if observer == nil {
            observer = NotificationCenter.default.addObserver(
                forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main
            ) { [weak self] _ in
                self?.drawing.rebuild()
                self?.rebuild()
            }
        }
    }

    public func hide() {
        silenceTypingKeys()
        timer?.invalidate()
        timer = nil
        panels.forEach { $0.orderOut(nil) }
        OwnWindows.setTakingClicks([])
        drawing.hide()
    }

    /// Let the model see Freefall: include the overlay in screen capture.
    public func setVisibleToCapture(_ on: Bool) {
        visibleToCapture = on
        panels.forEach { $0.sharingType = on ? .readOnly : .none }
    }

    /// True when the user lets the model see Freefall: then anything on the
    /// pill can reach the model through a frame.
    public private(set) var visibleToCapture = false

    /// Window numbers to exclude from capture by id (belt and braces).
    public var windowNumbers: [Int] { panels.map(\.windowNumber) }

    func rebuild() {
        for p in panels {
            p.orderOut(nil)
            OwnWindows.set(p.windowNumber, ignoresMouseEvents: false)  // the number may go to another window of ours
        }
        panels = NSScreen.screens.map { screen in
            let id = (screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?.uint32Value ?? CGMainDisplayID()
            let p = OverlayPanel(screen: screen, displayID: id)
            let b = CGDisplayBounds(id)
            let host = NSHostingView(rootView: OverlayRootView(model: model, origin: b.origin, size: b.size))
            p.contentView = host
            p.orderFrontRegardless()
            OwnWindows.set(p.windowNumber, ignoresMouseEvents: p.ignoresMouseEvents)
            return p
        }
    }

    func step() {
        let pointer = Displays.pointer
        model.advance(pointer: pointer)
        drawing.step(pointer: pointer, now: model.pose.time)
        // Clicks pass through except over a pill, the hosted reply, or the mascot.
        let reply = model.hostedReply == nil ? nil : model.replyRect
        var hot = [model.pillRect, reply].compactMap { $0?.insetBy(dx: -2, dy: -2) }
        if Theme.hostedSolid && model.visible {
            let c = CGPoint(x: model.pose.tip.x + Theme.Buddy.tipToCenter.width,
                            y: model.pose.tip.y + Theme.Buddy.tipToCenter.height)
            let screen = Displays.containing(c)
            let onRight = CornerMascot.bringOnRight(
                centerX: c.x - (screen?.x ?? 0), screenWidth: screen?.widthPt ?? 0, bubble: model.bubble != nil)
            hot.append(contentsOf: CornerMascot.hotRects(
                around: c, typing: model.composeOpen, confirm: model.confirm != nil,
                bring: model.bringOffer, bringOnRight: onRight, remote: model.remoteAsk != nil,
                note: model.shortcutPrompt || model.hearingNote != nil || model.fixNote != nil))
        }
        // The pill takes clicks once the pointer reaches it, so drive mode
        // treats it as a window on top even while the panel lets clicks through.
        OwnWindows.setTakingClicks(hot)
        let overHot = hot.contains { $0.contains(pointer) } || model.dragging
        for p in panels where p.ignoresMouseEvents == overHot {
            p.ignoresMouseEvents = !overHot
        }
    }

    /// The type-in field needs the keyboard. On close, focus goes back to the app that had it.
    public func setTyping(_ open: Bool) {
        if open {
            let front = NSWorkspace.shared.frontmostApplication
            let mine = Bundle.main.bundleIdentifier
            focusPID = front?.bundleIdentifier == mine ? nil : front?.processIdentifier
            guard let panel = panel(at: model.pose.tip) else { return }
            panel.ignoresMouseEvents = false
            NSApp.activate(ignoringOtherApps: true)
            panel.makeKey()
            watchTypingKeys()
            DispatchQueue.main.async { [weak panel] in panel?.makeKey() }
        } else {
            silenceTypingKeys()
            let pid = focusPID
            focusPID = nil
            panels.forEach { if $0.isKeyWindow { $0.resignKey() } }
            if let pid, let app = NSRunningApplication(processIdentifier: pid), !app.isTerminated {
                app.activate()
            } else {
                NSApp.deactivate()
            }
        }
    }

    private var focusPID: pid_t?
    private var typingKeys: Any?
    private var typingClicks: [Any] = []

    private func panel(at tip: CGPoint) -> OverlayPanel? {
        panels.first { CGDisplayBounds($0.displayID).contains(tip) } ?? panels.first
    }

    private func watchTypingKeys() {
        silenceTypingKeys()
        typingKeys = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard let self, self.model.composeOpen, event.keyCode == Keys.escapeKeyCode else { return event }
            self.model.escapeCompose()
            return nil
        }
        let down: (NSEvent) -> Void = { [weak self] event in self?.outsideClick(event) }
        if let global = NSEvent.addGlobalMonitorForEvents(matching: .leftMouseDown, handler: down) {
            typingClicks.append(global)
        }
        if let local = NSEvent.addLocalMonitorForEvents(matching: .leftMouseDown, handler: { event in
            down(event)
            return event
        }) {
            typingClicks.append(local)
        }
    }

    private func outsideClick(_ event: NSEvent) {
        guard model.composeOpen, model.visible else { return }
        let point = event.cgEvent?.location ?? Displays.pointer
        let field = CornerMascot.fieldRect(around: model.mascotCenter, confirm: model.confirm != nil)
        let pet = CornerMascot.bodyRect(around: model.mascotCenter)
        if pet.insetBy(dx: -3, dy: -3).contains(point) {
            model.mascotClickClosesTray()
            return
        }
        guard ComposeDismiss.outside(point, field: field, pet: pet) else { return }
        model.clickOutsideCompose()
    }

    private func silenceTypingKeys() {
        if let typingKeys { NSEvent.removeMonitor(typingKeys) }
        typingKeys = nil
        for monitor in typingClicks { NSEvent.removeMonitor(monitor) }
        typingClicks.removeAll()
    }
}
