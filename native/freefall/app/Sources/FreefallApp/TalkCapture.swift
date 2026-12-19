import AppKit
import Carbon
import FreefallCore

/// The talk chord, from a system event tap that can swallow the key, with Carbon as the reserve.
/// Both paths share one hold, so a chord that arrives twice does not start a second listen.
final class TalkCapture {
    let shortcut: Shortcut
    private(set) var registered: Bool
    private var hotkey: Hotkey?
    private var tap: CFMachPort?
    private var source: CFRunLoopSource?
    private var watch = TalkWatch()
    private let onDown: () -> Void
    private let onUp: () -> Void

    init(shortcut: Shortcut, onDown: @escaping () -> Void, onUp: @escaping () -> Void) {
        self.shortcut = shortcut
        self.onDown = onDown
        self.onUp = onUp
        self.registered = false
        let tapOn = installTap()
        hotkey = Hotkey(id: 1, keyCode: UInt32(shortcut.keyCode), modifiers: shortcut.carbonModifiers,
                        down: { [weak self] in self?.carbonDown() },
                        up: { [weak self] in self?.carbonUp() })
        registered = tapOn || (hotkey?.registered ?? false)
    }

    deinit { stop() }

    func stop() {
        hotkey = nil
        if let tap { CGEvent.tapEnable(tap: tap, enable: false) }
        if let source { CFRunLoopRemoveSource(CFRunLoopGetMain(), source, .commonModes) }
        tap = nil
        source = nil
    }

    private func carbonDown() {
        if watch.noteDown() == .down { onDown() }
    }

    private func carbonUp() {
        if watch.noteUp() == .up { onUp() }
    }

    private func installTap() -> Bool {
        let mask = (CGEventMask(1) << CGEventType.keyDown.rawValue)
            | (CGEventMask(1) << CGEventType.keyUp.rawValue)
            | (CGEventMask(1) << CGEventType.flagsChanged.rawValue)
        let me = Unmanaged.passUnretained(self).toOpaque()
        guard let port = CGEvent.tapCreate(
            tap: .cghidEventTap,
            place: .headInsertEventTap,
            options: .defaultTap,
            eventsOfInterest: mask,
            callback: { _, type, event, userInfo in
                guard let userInfo else { return Unmanaged.passUnretained(event) }
                let capture = Unmanaged<TalkCapture>.fromOpaque(userInfo).takeUnretainedValue()
                return capture.receive(type: type, event: event)
            },
            userInfo: me
        ) else { return false }
        tap = port
        let src = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, port, 0)
        source = src
        CFRunLoopAddSource(CFRunLoopGetMain(), src, .commonModes)
        CGEvent.tapEnable(tap: port, enable: true)
        return true
    }

    private func receive(type: CGEventType, event: CGEvent) -> Unmanaged<CGEvent>? {
        if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
            if let tap { CGEvent.tapEnable(tap: tap, enable: true) }
            return Unmanaged.passUnretained(event)
        }
        let code = UInt16(truncatingIfNeeded: event.getIntegerValueField(.keyboardEventKeycode))
        let mods = Shortcut.modifiers(fromFlags: UInt64(event.flags.rawValue))
        let verdict: TalkWatch.Verdict
        switch type {
        case .keyDown:
            let isRepeat = event.getIntegerValueField(.keyboardEventAutorepeat) != 0
            verdict = watch.keyDown(keyCode: code, modifiers: mods, shortcut: shortcut, isRepeat: isRepeat)
        case .keyUp:
            verdict = watch.keyUp(keyCode: code, shortcut: shortcut)
        case .flagsChanged:
            verdict = watch.flagsChanged(modifiers: mods, shortcut: shortcut)
        default:
            return Unmanaged.passUnretained(event)
        }
        if verdict.edge == .down { onDown() }
        if verdict.edge == .up { onUp() }
        return verdict.swallow ? nil : Unmanaged.passUnretained(event)
    }
}
