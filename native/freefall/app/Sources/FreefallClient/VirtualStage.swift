import AppKit
import CornerVirtualDisplay
import CoreGraphics
import Foundation

/// Where the private screen sits, and where a window goes on it.
/// Pure geometry: no display is created here.
enum StageGeometry {
    static let size = CGSize(width: 1920, height: 1080)
    /// Far enough that the pointer cannot walk onto it. Displays only join
    /// along a shared edge, and this gap leaves none.
    static let gap: CGFloat = 4000

    /// Down and to the right of every rect, on the diagonal, not touching any.
    static func origin(avoiding rects: [CGRect], size: CGSize = StageGeometry.size, gap: CGFloat = StageGeometry.gap) -> CGPoint {
        let union = rects.reduce(CGRect.null) { $0.union($1) }
        var origin = union.isNull ? CGPoint(x: gap, y: gap) : CGPoint(x: union.maxX + gap, y: union.maxY + gap)
        var step = 0
        while step < 8 {
            let mine = CGRect(origin: origin, size: size)
            let touching = rects.contains { $0.insetBy(dx: -1, dy: -1).intersects(mine) }
            if !touching { return origin }
            origin.x += gap
            origin.y += gap
            step += 1
        }
        return origin
    }

    /// Move a display once. This is its place, not its mode.
    static func place(_ id: CGDirectDisplayID, at origin: CGPoint) -> Bool {
        var config: CGDisplayConfigRef?
        guard CGBeginDisplayConfiguration(&config) == .success, let config else { return false }
        if CGConfigureDisplayOrigin(config, id, Int32(origin.x.rounded()), Int32(origin.y.rounded())) != .success {
            CGCancelDisplayConfiguration(config)
            return false
        }
        return CGCompleteDisplayConfiguration(config, .forSession) == .success
    }
}

/// Top-left corners that keep each window inside `stage`.
/// Down the left column, then the next column when the first one is full.
enum WindowSlots {
    static func origins(stage: CGRect, sizes: [CGSize], margin: CGFloat = 40) -> [CGPoint] {
        guard stage.width > margin * 2, stage.height > margin * 2 else {
            return Array(repeating: stage.origin, count: sizes.count)
        }
        let minX = stage.minX + margin
        let minY = stage.minY + margin
        let limitX = stage.maxX - margin
        let limitY = stage.maxY - margin
        var x = minX
        var y = minY
        var colW: CGFloat = 0
        var out: [CGPoint] = []
        for size in sizes {
            let w = min(max(size.width, 0), limitX - minX)
            let h = min(max(size.height, 0), limitY - minY)
            if y > minY, y + h > limitY {
                y = minY
                x += colW + 24
                colW = 0
            }
            if x + w > limitX { x = minX }
            out.append(CGPoint(x: min(x, max(minX, limitX - w)), y: min(y, max(minY, limitY - h))))
            colW = max(colW, w)
            y += h + 24
        }
        return out
    }
}

/// Said once, ever, when the private screen cannot be opened.
enum StageNotice {
    static let key = "virtualDisplayFallbackTold"
    static let text = "De fondo sigue en tu pantalla. No pude abrir una aparte."

    /// True the first time. Later calls stay quiet.
    @discardableResult
    static func tellOnce(_ store: UserDefaults, say: (String) -> Void) -> Bool {
        if store.bool(forKey: key) { return false }
        store.set(true, forKey: key)
        say(text)
        return true
    }
}

/// The private 1920×1080 screen Freefall works on in Background mode.
/// Holding `box` is what keeps the screen alive. Dropping it removes the screen.
/// Its mode is applied once, inside `start`, and never again.
final class VirtualStage {
    let id: CGDirectDisplayID
    let bounds: CGRect
    private let box: CornerVirtualDisplay
    private var parked: [pid_t] = []
    private(set) var removed = false

    var hasParked: Bool { !removed && !parked.isEmpty }

    init(box: CornerVirtualDisplay, id: CGDirectDisplayID, bounds: CGRect) {
        self.box = box
        self.id = id
        self.bounds = bounds
    }

    /// Nil when this macOS has no such screen, or it cannot be parked off to the side.
    /// On failure nothing is left behind.
    static func open() -> VirtualStage? {
        let box = CornerVirtualDisplay()
        guard box.start() else { return nil }
        let id = box.displayID
        guard waitOnline(id) else {
            box.remove()
            return nil
        }
        let others = Displays.all().filter { $0.id != id }.map {
            CGRect(x: $0.x, y: $0.y, width: $0.widthPt, height: $0.heightPt)
        }
        let origin = StageGeometry.origin(avoiding: others)
        guard StageGeometry.place(id, at: origin) else {
            box.remove()
            return nil
        }
        let bounds = CGDisplayBounds(id)
        if others.contains(where: { $0.insetBy(dx: -2, dy: -2).intersects(bounds) }) {
            box.remove()
            return nil
        }
        return VirtualStage(box: box, id: id, bounds: bounds)
    }

    func remove() {
        guard !removed else { return }
        removed = true
        parked.removeAll()
        box.remove()
    }

    /// The app just opened, without being brought forward. Slide its windows onto this screen.
    func park(_ pid: pid_t) {
        guard !removed, pid > 0 else { return }
        if !parked.contains(pid) { parked.append(pid) }
        nudge(pid, tries: 8)
    }

    /// Back to the main screen. The person asked, so the window is also raised.
    func bringToMain() {
        guard !removed else { return }
        let main = CGDisplayBounds(CGMainDisplayID()).insetBy(dx: 80, dy: 48)
        let pids = parked
        parked.removeAll()
        for pid in pids {
            let windows = AXNode.application(pid: pid).allWindows
            guard !windows.isEmpty else { continue }
            let sizes = windows.map { $0.frame?.size ?? CGSize(width: 800, height: 600) }
            let origins = WindowSlots.origins(stage: main, sizes: sizes, margin: 16)
            for (window, origin) in zip(windows, origins) {
                window.setPosition(origin)
                window.perform(kAXRaiseAction)
            }
        }
    }

    private func nudge(_ pid: pid_t, tries: Int) {
        guard !removed else { return }
        let windows = AXNode.application(pid: pid).allWindows
        if windows.isEmpty {
            guard tries > 0 else { return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
                self?.nudge(pid, tries: tries - 1)
            }
            return
        }
        let sizes = windows.map { $0.frame?.size ?? CGSize(width: 960, height: 640) }
        let origins = WindowSlots.origins(stage: bounds, sizes: sizes)
        for (window, origin) in zip(windows, origins) {
            window.setPosition(origin)
        }
    }

    private static func waitOnline(_ id: CGDirectDisplayID) -> Bool {
        let deadline = Date().addingTimeInterval(2)
        while Date() < deadline {
            if CGDisplayIsOnline(id) != 0 { return true }
            RunLoop.current.run(until: Date().addingTimeInterval(0.05))
        }
        return CGDisplayIsOnline(id) != 0
    }

    deinit {
        if !removed { box.remove() }
    }
}
