import Foundation

/// Hold to listen, release to send. One chord, exact modifiers on the way down.
/// A second press while held is swallowed. A space that was never held is left alone.
public struct TalkWatch: Equatable, Sendable {
    public enum Edge: Equatable, Sendable {
        case down, up, drop, pass
    }

    public struct Verdict: Equatable, Sendable {
        public var edge: Edge
        public var swallow: Bool
    }

    public private(set) var holding = false

    public init() {}

    public mutating func keyDown(keyCode: UInt16, modifiers: Set<Shortcut.Modifier>, shortcut: Shortcut, isRepeat: Bool) -> Verdict {
        let match = keyCode == shortcut.keyCode && modifiers == shortcut.modifiers
        if isRepeat && match { return Verdict(edge: .drop, swallow: true) }
        if holding {
            if match { return Verdict(edge: .drop, swallow: true) }
            return Verdict(edge: .pass, swallow: false)
        }
        guard match else { return Verdict(edge: .pass, swallow: false) }
        holding = true
        return Verdict(edge: .down, swallow: true)
    }

    public mutating func keyUp(keyCode: UInt16, shortcut: Shortcut) -> Verdict {
        guard holding, keyCode == shortcut.keyCode else { return Verdict(edge: .pass, swallow: false) }
        holding = false
        return Verdict(edge: .up, swallow: true)
    }

    /// Modifiers no longer match: end the hold. The flags event itself is not eaten.
    public mutating func flagsChanged(modifiers: Set<Shortcut.Modifier>, shortcut: Shortcut) -> Verdict {
        guard holding, modifiers != shortcut.modifiers else { return Verdict(edge: .pass, swallow: false) }
        holding = false
        return Verdict(edge: .up, swallow: false)
    }

    /// Carbon already matched the chord. A second down while held does not start again.
    public mutating func noteDown() -> Edge {
        if holding { return .drop }
        holding = true
        return .down
    }

    public mutating func noteUp() -> Edge {
        guard holding else { return .pass }
        holding = false
        return .up
    }
}
