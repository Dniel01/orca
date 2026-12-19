import CoreGraphics
import Foundation
import Testing
@testable import FreefallClient

@Suite struct VirtualStageTests {
    @Test func thePrivateScreenSitsClearOfTheOthers() {
        let empty = StageGeometry.origin(avoiding: [])
        #expect(empty == CGPoint(x: StageGeometry.gap, y: StageGeometry.gap))

        let screen = CGRect(x: 0, y: 0, width: 1440, height: 900)
        let origin = StageGeometry.origin(avoiding: [screen])
        let mine = CGRect(origin: origin, size: StageGeometry.size)
        #expect(origin.x >= screen.maxX + StageGeometry.gap - 0.1)
        #expect(origin.y >= screen.maxY + StageGeometry.gap - 0.1)
        #expect(!screen.insetBy(dx: -1, dy: -1).intersects(mine))
    }

    @Test func windowsStayOnThePrivateScreen() {
        let stage = CGRect(x: 4000, y: 4000, width: 1920, height: 1080)
        let sizes = [
            CGSize(width: 800, height: 600),
            CGSize(width: 800, height: 600),
            CGSize(width: 400, height: 300),
        ]
        let origins = WindowSlots.origins(stage: stage, sizes: sizes)
        #expect(origins.count == sizes.count)
        let box = stage.insetBy(dx: 40, dy: 40)
        for (origin, size) in zip(origins, sizes) {
            #expect(box.contains(CGRect(origin: origin, size: size)))
        }
        #expect(origins[1].x > origins[0].x)
        #expect(origins[1].y == origins[0].y)
    }

    @Test func aLockedCaptureNeverChangesScreen() {
        #expect(CaptureDisplay.choose(requested: 7, locked: true, windowDisplay: 3, available: [7, 3]) == 7)
        #expect(CaptureDisplay.choose(requested: 7, locked: true, windowDisplay: 3, available: [3, 1]) == nil)
        #expect(CaptureDisplay.choose(requested: 7, locked: false, windowDisplay: 3, available: [7, 3]) == 3)
        #expect(CaptureDisplay.choose(requested: 7, locked: false, windowDisplay: nil, available: [7, 3]) == 7)
        #expect(CaptureDisplay.choose(requested: 9, locked: false, windowDisplay: nil, available: [3, 1]) == 3)
    }

    @Test func theFallbackIsSaidOnce() throws {
        let name = "stage-notice-\(UUID().uuidString)"
        let store = try #require(UserDefaults(suiteName: name))
        defer { store.removePersistentDomain(forName: name) }
        var said: [String] = []
        #expect(StageNotice.tellOnce(store) { said.append($0) })
        #expect(said == [StageNotice.text])
        #expect(!StageNotice.tellOnce(store) { said.append($0) })
        #expect(said.count == 1)
    }
}
