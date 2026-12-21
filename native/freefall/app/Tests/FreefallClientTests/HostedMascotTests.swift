import AppKit
import CoreGraphics
import Foundation
import SwiftUI
import Testing
import FreefallCore
@testable import FreefallClient

private final class MenuProbe: NSObject {
    @objc func go(_ sender: NSMenuItem) {}
}

@Suite struct HostedMascotTests {
    @Test func pinningRemembersThePlace() throws {
        let name = "mascot-test-\(UUID().uuidString)"
        let store = try #require(UserDefaults(suiteName: name))
        defer { store.removePersistentDomain(forName: name) }

        let m = BuddyModel()
        let home = m.pose.tip
        m.onPlace = { MascotStore.save($0, store) }
        #expect(!m.pinned)
        #expect(m.followPointer)

        m.togglePin()
        #expect(m.pinned)
        #expect(!m.followPointer)
        #expect(m.pinnedPoint == home)

        let far = CGPoint(x: home.x + 500, y: home.y + 200)
        for i in 0..<40 {
            m.advance(pointer: far, now: 50 + Double(i) * 0.02)
        }
        #expect(abs(m.pose.tip.x - home.x) < 1)
        #expect(abs(m.pose.tip.y - home.y) < 1)

        m.dragBegan(at: home)
        m.dragMoved(to: CGPoint(x: home.x + 10, y: home.y))
        m.dragMoved(to: CGPoint(x: home.x + 36, y: home.y - 12))
        m.dragEnded()
        let parked = try #require(m.pinnedPoint)
        #expect(abs(parked.x - (home.x + 36)) < 0.1)
        #expect(abs(parked.y - (home.y - 12)) < 0.1)

        let saved = MascotStore.load(store)
        #expect(saved.pinned)
        let again = BuddyModel()
        again.apply(saved)
        #expect(again.pinned)
        #expect(!again.followPointer)
        #expect(again.pose.tip == parked)

        m.togglePin()
        #expect(!m.pinned)
        #expect(m.followPointer)
        #expect(!MascotStore.load(store).pinned)
        let loose = BuddyModel()
        loose.apply(MascotStore.load(store))
        #expect(!loose.pinned)
        #expect(loose.followPointer)

        for i in 0..<40 {
            m.advance(pointer: far, now: 80 + Double(i) * 0.02)
        }
        #expect(m.pose.tip.x > home.x + 30)
    }

    @Test func typedTextArrivesAsAnOrder() {
        let m = BuddyModel()
        #expect(m.followPointer)
        m.openCompose()
        #expect(m.composeOpen)
        #expect(!m.pinned)
        #expect(!m.followPointer)

        var orders: [String] = []
        m.onOrder = { orders.append($0) }
        m.draft = "   "
        m.submitCompose()
        #expect(orders.isEmpty)
        #expect(m.composeOpen)

        m.draft = "  abre notas  "
        m.submitCompose()
        #expect(orders == ["abre notas"])
        #expect(!m.composeOpen)
        #expect(m.draft.isEmpty)
        #expect(m.followPointer)
        #expect(TypedOrder.command("  abre notas  ") == "abre notas")
        #expect(TypedOrder.command(" \n") == nil)
    }

    @Test func escapeClosesTheTray() {
        let m = BuddyModel()
        var focus: [Bool] = []
        m.onCompose = { focus.append($0) }
        m.openCompose()
        m.draft = "hola"
        m.showPoint(name: "Buscar", line: "button \"Buscar\" @1,2", frame: CGRect(x: 0, y: 0, width: 8, height: 8))
        m.escapeCompose()
        #expect(!m.composeOpen)
        #expect(m.draft.isEmpty)
        #expect(m.pointed == nil)
        #expect(focus == [true, false])
    }

    @Test func aClickOutsideClosesTheTray() {
        let field = CGRect(x: 100, y: 200, width: 228, height: 36)
        let pet = CGRect(x: 192, y: 140, width: 44, height: 44)
        #expect(ComposeDismiss.outside(CGPoint(x: 10, y: 10), field: field, pet: pet))
        #expect(!ComposeDismiss.outside(CGPoint(x: 140, y: 210), field: field, pet: pet))
        #expect(!ComposeDismiss.outside(CGPoint(x: 200, y: 150), field: field, pet: pet))
        let m = BuddyModel()
        m.openCompose()
        m.draft = "hola"
        m.clickOutsideCompose()
        #expect(!m.composeOpen)
        #expect(m.draft.isEmpty)
    }

    @Test func anEmptyTrayClosesWhenFocusLeaves() {
        let m = BuddyModel()
        m.openCompose()
        m.draft = "  \n"
        m.composeFocusLeft()
        #expect(!m.composeOpen)
        m.openCompose()
        m.draft = "hola"
        m.composeFocusLeft()
        #expect(m.composeOpen)
        #expect(m.draft == "hola")
    }

    @Test func aSecondClickOnThePetClosesTheTray() {
        let m = BuddyModel()
        m.clickMascot()
        #expect(m.composeOpen)
        m.draft = "hola"
        m.clickMascot()
        #expect(!m.composeOpen)
        #expect(m.draft.isEmpty)
    }

    @Test func hidingStaysPutUntilItIsShownAgain() {
        let m = BuddyModel()
        m.hidesWhenIdle = true
        m.togglePin()
        m.openCompose()
        m.draft = "hola"
        m.conceal()
        #expect(m.concealed)
        #expect(!m.visible)
        #expect(!m.composeOpen)
        #expect(m.draft.isEmpty)
        m.advance(pointer: CGPoint(x: 500, y: 200), now: 40)
        #expect(!m.visible)
        #expect(m.pinned)
        m.reveal()
        #expect(m.visible)
        #expect(!m.concealed)
        #expect(m.pinned)
    }

    @MainActor @Test func theMenuFollowsWhetherItIsPinnedOrHidden() {
        func titles(_ rows: [MascotMenu.Row]) -> [String] {
            rows.compactMap { if case .action(_, let title, _) = $0 { return title } else { return nil } }
        }
        func shortcut(_ id: String, _ rows: [MascotMenu.Row]) -> Shortcut? {
            for case .action(let rowID, _, let chosen) in rows where rowID == id { return chosen }
            return nil
        }
        let loose = MascotMenu.rows(pinned: false, hidden: false)
        let pinned = MascotMenu.rows(pinned: true, hidden: false)
        let hidden = MascotMenu.rows(pinned: false, hidden: true)
        let both = MascotMenu.rows(pinned: true, hidden: true)
        #expect(titles(loose) == ["Escribirle", "Fijar aquí", "Ocultar", "Atajos…", "Ajustes de Ghost…", "Apagar Ghost"])
        #expect(titles(pinned).contains("Soltar"))
        #expect(!titles(pinned).contains("Fijar aquí"))
        #expect(titles(hidden).contains("Mostrar"))
        #expect(!titles(hidden).contains("Ocultar"))
        #expect(titles(both).contains("Soltar"))
        #expect(titles(both).contains("Mostrar"))
        #expect(loose.filter { if case .separator = $0 { return true } else { return false } }.count == 2)

        let chosen = Shortcut(keyCode: 40, modifiers: [.option, .cmd])
        let withKey = MascotMenu.rows(pinned: true, hidden: false, keys: .init(pin: chosen))
        #expect(shortcut("pin", withKey) == chosen)
        #expect(shortcut("quit", withKey) == nil)
        #expect(shortcut("write", withKey) == nil)
        #expect(shortcut("hide", withKey) == nil)
        #expect(shortcut("settings", withKey) == nil)
        #expect(shortcut("shortcuts", withKey) == nil)

        let probe = MenuProbe()
        let menu = MascotMenu.menu(pinned: true, hidden: false, keys: .init(pin: chosen),
                                   target: probe, action: #selector(MenuProbe.go(_:)))
        let pinItem = menu.items.first { $0.title == "Soltar" }
        let quitItem = menu.items.first { $0.title == "Apagar Ghost" }
        #expect(pinItem?.keyEquivalent == "k")
        #expect(pinItem?.keyEquivalentModifierMask.contains(.option) == true)
        #expect(pinItem?.keyEquivalentModifierMask.contains(.command) == true)
        #expect(quitItem?.keyEquivalent == "")
        let plain = MascotMenu.menu(pinned: false, hidden: true, keys: .init(),
                                    target: probe, action: #selector(MenuProbe.go(_:)))
        #expect(plain.items.allSatisfy { $0.keyEquivalent.isEmpty })
        #expect(plain.items.contains { $0.title == "Mostrar" })
        #expect(plain.items.contains { $0.title == "Fijar aquí" })
    }

    @Test func misheardOpensTheField() {
        let m = BuddyModel()
        m.misheard("No te entendí.")
        #expect(m.state == .error)
        #expect(!m.composeOpen)
        #expect(m.writeOffer)
        #expect(m.hearingNote == "No te entendí.")
        #expect(m.followPointer)
    }

    @Test func reduceMotionHoldsTheMascotStill() {
        let burst = 0.12
        let since = 0.06
        let pushed = CGSize(width: 4, height: -3)
        for state in BuddyState.allCases {
            let still = MascotMotion.frame(state: state, time: 4.07, mic: 1, burst: burst, sinceError: since, reduce: true, look: pushed)
            #expect(!still.animating)
            #expect(still.lid == 0)
            #expect(still.look == .zero)
            #expect(still.sway == 0)
            #expect(still.hop == 0)
            #expect(still.nod == 0)
            #expect(still.pop == 1)
        }
    }

    @Test func eachStateMovesWhenMotionIsAllowed() {
        let idle = MascotMotion.frame(state: .idle, time: 4.2 * 0.94, mic: 0, burst: nil, sinceError: nil, reduce: false)
        #expect(idle.symbol == .eye)
        #expect(idle.lid > 0.9)
        #expect(idle.animating)
        let between = MascotMotion.frame(state: .idle, time: 2, mic: 0, burst: nil, sinceError: nil, reduce: false)
        #expect(between.lid == 0)
        #expect(!between.animating)

        let listen = MascotMotion.frame(state: .listening, time: 0.5, mic: 0.8, burst: nil, sinceError: nil, reduce: false)
        #expect(listen.symbol == .ear)
        #expect(listen.sway > 7)
        #expect(listen.animating)
        let aimed = MascotMotion.frame(state: .listening, time: 0.5, mic: 0, burst: nil, sinceError: nil, reduce: false, looking: true)
        #expect(aimed.symbol == .eye)
        #expect(aimed.sway == 0)

        let work = MascotMotion.frame(state: .working, time: 0, mic: 0, burst: nil, sinceError: nil, reduce: false)
        #expect(work.symbol == .eye)
        let readEarly = ReadingGaze.shift(at: 0.15, reduce: false)
        let readLater = ReadingGaze.shift(at: 1.05, reduce: false)
        #expect(readLater.width > readEarly.width)

        let think = MascotMotion.frame(state: .thinking, time: 0.4, mic: 0, burst: nil, sinceError: nil, reduce: false)
        #expect(think.symbol == .eye)
        let upLeft = ThinkGaze.shift(at: 0, reduce: false)
        let upRight = ThinkGaze.shift(at: 1.5, reduce: false)
        #expect(upLeft.height < 0)
        #expect(upRight.height < 0)
        #expect(upLeft.width != upRight.width)

        let done = MascotMotion.frame(state: .done, time: 3, mic: 0, burst: 0.1, sinceError: nil, reduce: false)
        #expect(done.symbol == .check)
        #expect(done.pop > 0)
        #expect(done.pop < 1.2)
        #expect(done.hop > 0)
        #expect(done.animating)

        let missed = MascotMotion.frame(state: .error, time: 1, mic: 0, burst: nil, sinceError: 0.06, reduce: false)
        #expect(missed.symbol == .question)
        #expect(abs(missed.nod) > 1)
        #expect(missed.pop > 0)
        #expect(missed.animating)
    }

    @Test func thePupilStaysInsideFivePercent() {
        let far = MascotMotion.frame(state: .idle, time: 2, mic: 0, burst: nil, sinceError: nil, reduce: false,
                                    look: CGSize(width: 20, height: -10))
        let reach = hypot(far.look.width, far.look.height)
        #expect(reach <= CornerMascot.gazeMax + 0.001)
        #expect(reach > CornerMascot.gazeMax - 0.001)
    }

    @Test func aReasonStaysOnScreen() {
        let m = BuddyModel()
        m.hidesWhenIdle = true
        let block = TalkGate.block(
            captureAllowed: false, missing: ["Anthropic"], screen: "granted",
            microphone: "granted", speech: "granted", linkReady: false, screenApp: "Corner Ghost")
        let text = TalkGate.sentence(block ?? .notReady, language: "es")
        m.showFix(text: text, title: TalkGate.buttonTitle(block ?? .notReady, language: "es"))
        m.advance(pointer: .zero, now: 1)
        m.advance(pointer: .zero, now: 30)
        #expect(m.visible)
        #expect(m.fixNote == text)
        #expect(!text.isEmpty)
    }

    @Test func aLooseMascotHidesWhenNothingIsHappening() {
        let m = BuddyModel()
        m.hidesWhenIdle = true
        let home = m.pose.tip
        let far = CGPoint(x: home.x + 400, y: home.y + 200)
        for i in 0..<20 {
            m.advance(pointer: far, now: 1 + Double(i) * 0.05)
        }
        #expect(abs(m.pose.tip.x - home.x) < 1)
        #expect(m.visible)
        m.advance(pointer: far, now: 5.1)
        #expect(!m.visible)

        m.togglePin()
        #expect(m.pinned)
        #expect(m.visible)
        m.advance(pointer: far, now: 30)
        #expect(m.visible)
    }

    @Test func closingTheFieldHidesFourSecondsLater() {
        let m = BuddyModel()
        m.hidesWhenIdle = true
        m.openCompose()
        m.advance(pointer: .zero, now: 1)
        #expect(m.visible)
        #expect(m.composeOpen)
        m.closeCompose()
        m.advance(pointer: .zero, now: 2)
        #expect(m.visible)
        m.advance(pointer: .zero, now: 6.1)
        #expect(!m.visible)
    }

    @Test func theQuietEyeEasesTowardThePointer() {
        let m = BuddyModel()
        m.hidesWhenIdle = true
        let home = m.pose.tip
        let pointer = CGPoint(x: home.x + 300, y: home.y)
        for i in 0..<40 {
            m.advance(pointer: pointer, now: Double(i) * 0.05)
        }
        if Theme.Motion.reduce {
            #expect(m.pose.look == .zero)
        } else {
            #expect(m.pose.look.width > 1)
            #expect(m.pose.look.width <= CornerMascot.gazeMax + 0.01)
        }
    }

    @Test func aPointedElementRidesOnlyTheNextOrder() {
        let m = BuddyModel()
        let line = "button \"Descargar PDF\" @10,20"
        m.showPoint(name: "Descargar PDF", line: line, frame: CGRect(x: 0, y: 0, width: 40, height: 20))
        #expect(m.bubble?.text == "esto: «Descargar PDF»")
        #expect(m.pointed != nil)
        m.misheard("No te entendí.")
        #expect(m.pointed != nil)
        #expect(!m.composeOpen)
        #expect(m.writeOffer)
        #expect(m.orderText("abre esto") == "abre esto\n" + line)
        #expect(m.orderText("otra") == "otra")
        #expect(m.pointed != nil)
        m.clearPoint()
        #expect(m.pointed == nil)
        #expect(m.bubble == nil)
    }

    @Test func theElementLineMatchesTheEngine() {
        let named = MascotPoint.line(role: "AXButton", subrole: "", title: "Search", label: "", placeholder: "",
                                    help: "", identifier: "", value: nil, enabled: true, secure: false,
                                    layer: nil, center: (734, 144))
        #expect(named.name == "Search")
        #expect(named.line == "button \"Search\" @734,144")

        let quoted = MascotPoint.line(role: "AXButton", subrole: "", title: "Say \"hi\"", label: "", placeholder: "",
                                     help: "", identifier: "", value: nil, enabled: false, secure: false,
                                     layer: "menu", center: (1, 2))
        #expect(quoted.line == "button \"Say \\\"hi\\\"\" (disabled) (in open menu) @1,2")

        let blank = MascotPoint.line(role: "AXButton", subrole: "", title: "", label: "", placeholder: "",
                                    help: "", identifier: "", value: "secret", enabled: true, secure: true,
                                    layer: nil, center: (3, 4))
        #expect(blank.name == "elemento")
        #expect(blank.line == "button @3,4")
    }

    @Test func theMascotReadsReduceMotion() throws {
        let file = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/FreefallClient/UI/HostedMascot.swift")
        let source = try String(contentsOf: file, encoding: .utf8)
        #expect(source.contains("reduce: Theme.Motion.reduce"))
        #expect(source.contains(".help(\"Cerrar\")"))
        #expect(!source.contains(".shadow"))
        #expect(!source.contains("blur"))
        #expect(!source.contains("Material"))
        #expect(!source.contains("NSVisualEffectView"))
        let icons = file.deletingLastPathComponent().appendingPathComponent("ActivityIcons.swift")
        let iconSource = try String(contentsOf: icons, encoding: .utf8)
        #expect(iconSource.contains("reduce: Theme.Motion.reduce"))
        #expect(!iconSource.contains(".shadow"))
        #expect(!iconSource.contains("blur"))
        #expect(!iconSource.contains("Material"))
    }

    @Test func theEyeReadsDownAndThinksUp() {
        let side = CornerMascot.side
        func unit(_ s: CGSize) -> (CGFloat, CGFloat) { (s.width / side * 100, s.height / side * 100) }
        let start = unit(ReadingGaze.shift(at: 0, reduce: false))
        #expect(abs(start.0 - (-5)) < 0.05)
        #expect(abs(start.1 - 3.5) < 0.05)
        let line2 = unit(ReadingGaze.shift(at: 4.8 * 0.48, reduce: false))
        #expect(abs(line2.1 - 5.5) < 0.05)
        let line3 = unit(ReadingGaze.shift(at: 4.8 * 0.80, reduce: false))
        #expect(abs(line3.1 - 7.5) < 0.05)
        let still = ReadingGaze.shift(at: 1.2, reduce: true)
        #expect(still.width == 0)
        #expect(abs(still.height - side * 5 / 100) < 0.01)

        for i in 0..<30 {
            let up = ThinkGaze.shift(at: Double(i) * 0.1, reduce: false)
            let unit = up.width / CornerMascot.side * 100
            #expect(unit >= 3 - 0.01)
            #expect(unit <= 5.5 + 0.01)
            #expect(abs(up.height + CornerMascot.side * 0.05) < 0.01)
        }
        let frozen = ThinkGaze.shift(at: 1, reduce: true)
        #expect(abs(frozen.width / CornerMascot.side * 100 - 4.25) < 0.01)
        #expect(frozen.height < 0)
    }

    @Test func theLaptopRisesAndTheBubblePops() {
        #expect(LaptopEntrance.shown(since: 0, reduce: false) == 0)
        #expect(LaptopEntrance.shown(since: 0.45, reduce: false) == 1)
        #expect(LaptopEntrance.shown(since: 0, reduce: true) == 1)
        #expect(ThoughtEntrance.scale(since: 0, reduce: false) == 0)
        #expect(abs(ThoughtEntrance.scale(since: 0.245, reduce: false) - 1.2) < 0.001)
        #expect(ThoughtEntrance.scale(since: 0.35, reduce: false) == 1)
        #expect(ThoughtEntrance.scale(since: 0, reduce: true) == 1)
    }

    @Test func theIconsRestWhenMotionIsReduced() {
        let design = ActivityMotion.design(at: 1.1, reduce: true)
        #expect(design.mix == 1)
        let glow = ActivityMotion.codeGlow(at: 0.2, reduce: true)
        #expect(glow.0 == 1 && glow.1 == 1)
        let blinking = ActivityMotion.codeGlow(at: 0.4, reduce: false)
        #expect(blinking.0 < blinking.1)
        let later = ActivityMotion.codeGlow(at: 1.2, reduce: false)
        #expect(later.1 < later.0)
        #expect(ActivityMotion.bugSwing(at: 0.2, reduce: true) == 0)
        #expect(ActivityMotion.bugSwing(at: 0, reduce: false) != 0)
        #expect(ActivityMotion.planTrim(at: 0, reduce: false) == 0)
        #expect(ActivityMotion.planTrim(at: 2.4, reduce: false) == 1)
        #expect(ActivityMotion.planTrim(at: 0.2, reduce: true) == 1)
        let written = ActivityMotion.write(at: 0.4, reduce: true)
        #expect(written.lines == [1, 1, 1])
        let writing = ActivityMotion.write(at: 0.4, reduce: false)
        #expect(writing.lines[0] > 0.4 && writing.lines[0] < 0.6)
        #expect(writing.lines[1] == 0)
        #expect(ActivityMotion.searchNudge(at: 0.3, reduce: true) == .zero)
        #expect(ActivityMotion.thinkDots(at: 0.1, reduce: true) == [1, 1, 1])
    }

    @Test func bringStaysUntilSheIsAsked() {
        let m = BuddyModel()
        m.hidesWhenIdle = true
        m.offerBring()
        m.advance(pointer: .zero, now: 20)
        #expect(m.visible)
        #expect(m.bringOffer)
        m.setLabel("Working", activityKind: "code")
        #expect(m.activityKind == .code)
        #expect(!m.bringOffer)
        m.setLabel("Working", activityKind: "nope")
        #expect(m.activityKind == .think)
        m.offerBring()
        m.bring()
        #expect(!m.bringOffer)
    }

    @Test func theMockupPathsKeepTheirBoxes() {
        let hex = SVGPath.make("M92 50 71 86H29L8 50 29 14h42Z").boundingRect
        #expect(abs(hex.minX - 8) < 0.1)
        #expect(abs(hex.minY - 14) < 0.1)
        #expect(abs(hex.maxX - 92) < 0.1)
        #expect(abs(hex.maxY - 86) < 0.1)
        let logo = SVGPath.make("M59 83 54.5 90.8h-9L41 83l4.5-7.8h9Z").boundingRect
        #expect(abs(logo.minX - 41) < 0.1)
        #expect(abs(logo.maxX - 59) < 0.1)
        let bite = SVGPath.make("M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z").boundingRect
        #expect(bite.width > 15)
        #expect(bite.height > 15)
        let shine = SVGPath.make("M10.5 13.5a6 6 0 0 1 5-5").boundingRect
        #expect(shine.width > 3)
        #expect(shine.height > 3)
        let tip = SVGPath.make("M.8-1.6C-.9-1.6-2.4 0-2.4 2c0 1 .5 1.6 1.2 1.6 1.9 0 3.4-1.7 3.4-3.6 0-.9-.6-1.6-1.4-1.6z").boundingRect
        #expect(tip.width > 2)
        #expect(tip.height > 2)
    }

    @Test @MainActor func mascotSheetsLandInTheCache() throws {
        _ = NSApplication.shared
        let dir = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent(".cache/freefall-mascota")
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)

        let cards: [(String, BuddyState, ActivityKind, Double, CGSize, Double?, Double?, Bool)] = [
            ("estado-quieto", .idle, .think, 1, .zero, nil, nil, false),
            ("estado-mirando", .idle, .think, 1, CGSize(width: 5, height: 4), nil, nil, false),
            ("estado-escuchando", .listening, .think, 0.5, .zero, nil, nil, false),
            ("estado-esperando", .waiting, .think, 1, .zero, nil, nil, false),
            ("estado-pausa", .paused, .think, 1, .zero, nil, nil, false),
            ("estado-hecho", .done, .think, 1, .zero, 0.16, nil, false),
            ("estado-error", .error, .think, 1, .zero, nil, 0.11, false),
            ("estado-pensando", .thinking, .think, 0, .zero, nil, nil, true),
            ("estado-trabajando-diseno", .working, .design, 0.48, .zero, nil, nil, true),
            ("estado-trabajando-codigo", .working, .code, 0.4, .zero, nil, nil, true),
            ("estado-trabajando-bicho", .working, .debug, 0, .zero, nil, nil, true),
            ("estado-trabajando-puntos", .working, .think, 0.5, .zero, nil, nil, true),
            ("estado-trabajando-plano", .working, .plan, 1.05, .zero, nil, nil, true),
            ("estado-trabajando-hoja", .working, .write, 1.5, .zero, nil, nil, true),
            ("estado-trabajando-lupa", .working, .search, 0.6, .zero, nil, nil, true),
            ("estado-portatil-entrando", .working, .code, 0.2, .zero, nil, nil, false),
        ]
        for card in cards {
            let since = card.0 == "estado-portatil-entrando" ? 0.12 : 10.0
            let view = MascotProof(state: card.1, kind: card.2, time: card.3, look: card.4,
                                   burst: card.5, sinceError: card.6, since: since, bubble: card.7)
            try saveProof(view, card.0, CGSize(width: 200, height: 260), dir)
        }
        let icons: [(String, ActivityKind, Double)] = [
            ("icono-paleta", .design, 0.48),
            ("icono-codigo", .code, 0.4),
            ("icono-bicho", .debug, 0),
            ("icono-puntos", .think, 0.5),
            ("icono-plano", .plan, 1.05),
            ("icono-hoja", .write, 1.5),
            ("icono-lupa", .search, 0.6),
        ]
        for icon in icons {
            try saveProof(IconProof(kind: icon.1, time: icon.2), icon.0, CGSize(width: 220, height: 220), dir)
        }
    }
}

private struct MascotProof: View {
    var state: BuddyState
    var kind: ActivityKind
    var time: Double
    var look: CGSize
    var burst: Double?
    var sinceError: Double?
    var since: Double
    var bubble: Bool

    var body: some View {
        let center = CGPoint(x: 78, y: 168)
        ZStack {
            Color(nsColor: NSColor(hex: 0x1B1E25))
            CornerMascotGlyph(state: state, kind: kind, micLevel: 0, time: time, since: since,
                              burst: burst, sinceError: sinceError, look: look, reduceMotion: false)
                .position(center)
            if bubble {
                ThoughtBubble(kind: state == .thinking ? .think : kind, time: time, since: since, reduceMotion: false)
                    .position(CornerMascot.thoughtCenter(from: center))
            }
        }
        .frame(width: 200, height: 260)
    }
}

private struct IconProof: View {
    var kind: ActivityKind
    var time: Double

    var body: some View {
        ZStack {
            Color(nsColor: NSColor(hex: 0x1B1E25))
            ActivityIcon(kind: kind, time: time, reduceMotion: false)
                .frame(width: 80, height: 80)
        }
        .frame(width: 220, height: 220)
    }
}

@MainActor
private func saveProof<V: View>(_ view: V, _ name: String, _ size: CGSize, _ dir: URL) throws {
    let image = try #require(DrawShots.render(view, size: size, scale: 2))
    #expect(image.width > 100)
    try DrawShots.writePNG(image, to: dir.appendingPathComponent("\(name).png"))
}
