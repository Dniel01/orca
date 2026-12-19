import CoreGraphics
import Foundation
import Testing
@testable import FreefallClient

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

        m.dragBegan()
        m.dragMoved(by: CGSize(width: 36, height: -12))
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

    @Test func misheardOpensTheField() {
        let m = BuddyModel()
        m.misheard("No te entendí.")
        #expect(m.state == .error)
        #expect(m.composeOpen)
        #expect(!m.followPointer)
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
        let idle = MascotMotion.frame(state: .idle, time: 0.07, mic: 0, burst: nil, sinceError: nil, reduce: false)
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
        #expect(m.composeOpen)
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
        #expect(!source.contains(".shadow"))
        #expect(!source.contains("blur"))
        #expect(!source.contains("Material"))
        let icons = file.deletingLastPathComponent().appendingPathComponent("ActivityIcons.swift")
        let iconSource = try String(contentsOf: icons, encoding: .utf8)
        #expect(iconSource.contains("reduce: Theme.Motion.reduce"))
        #expect(!iconSource.contains(".shadow"))
        #expect(!iconSource.contains("blur"))
        #expect(!iconSource.contains("Material"))
    }

    @Test func theEyeReadsDownAndThinksUp() {
        let down = CornerMascot.side * 5 / 100
        for i in 0..<48 {
            let read = ReadingGaze.shift(at: Double(i) * 0.1, reduce: false)
            #expect(read.height >= down - 0.01)
        }
        let still = ReadingGaze.shift(at: 1.2, reduce: true)
        #expect(still.width == 0)
        #expect(abs(still.height - down) < 0.01)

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
        #expect(ThoughtEntrance.scale(since: 0, reduce: false) == 0.72)
        #expect(abs(ThoughtEntrance.scale(since: 0.16, reduce: false) - 1.08) < 0.001)
        #expect(ThoughtEntrance.scale(since: 0.32, reduce: false) == 1)
        #expect(ThoughtEntrance.scale(since: 0, reduce: true) == 1)
    }

    @Test func theIconsRestWhenMotionIsReduced() {
        let design = ActivityMotion.design(at: 1.1, reduce: true)
        #expect(design.mix == 1)
        let glow = ActivityMotion.codeGlow(at: 0.2, reduce: true)
        #expect(glow.0 == 1 && glow.1 == 1)
        let blinking = ActivityMotion.codeGlow(at: 0.2, reduce: false)
        #expect(blinking.0 > blinking.1)
        let later = ActivityMotion.codeGlow(at: 0.9, reduce: false)
        #expect(later.1 > later.0)
        #expect(ActivityMotion.bugSwing(at: 0.2, reduce: true) == 0)
        #expect(ActivityMotion.bugSwing(at: 0.175, reduce: false) != 0)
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
}
