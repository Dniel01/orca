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
        for state in BuddyState.allCases {
            let still = MascotMotion.frame(state: state, time: 4.07, mic: 1, burst: burst, sinceError: since, reduce: true)
            #expect(!still.animating)
            #expect(still.lid == 0)
            #expect(still.iris == 1)
            #expect(still.look == .zero)
            #expect(still.spin == 0)
            #expect(still.hop == 0)
            #expect(still.nod == 0)
            #expect(still.smile == (state == .done ? 1 : 0))
        }
    }

    @Test func eachStateMovesWhenMotionIsAllowed() {
        let idle = MascotMotion.frame(state: .idle, time: 0.07, mic: 0, burst: nil, sinceError: nil, reduce: false)
        #expect(idle.lid > 0.9)
        #expect(idle.animating)
        let between = MascotMotion.frame(state: .idle, time: 2, mic: 0, burst: nil, sinceError: nil, reduce: false)
        #expect(between.lid == 0)
        #expect(!between.animating)

        let listen = MascotMotion.frame(state: .listening, time: 0.2, mic: 0.8, burst: nil, sinceError: nil, reduce: false)
        #expect(listen.iris > 1.1)
        #expect(listen.animating)

        let work = MascotMotion.frame(state: .working, time: 1, mic: 0, burst: nil, sinceError: nil, reduce: false)
        #expect(work.spin == 40)
        #expect(work.look != .zero)
        #expect(work.animating)

        let done = MascotMotion.frame(state: .done, time: 3, mic: 0, burst: 0.1, sinceError: nil, reduce: false)
        #expect(done.smile > 0)
        #expect(done.hop > 0)
        #expect(done.animating)

        let missed = MascotMotion.frame(state: .error, time: 1, mic: 0, burst: nil, sinceError: 0.06, reduce: false)
        #expect(abs(missed.nod) > 1)
        #expect(missed.animating)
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
    }
}
