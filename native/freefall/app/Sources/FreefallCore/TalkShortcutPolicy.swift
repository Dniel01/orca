import Foundation

/// Ghost's talk shortcut. Nothing is chosen until the person picks one.
/// A saved ⌃Space counts only when they chose it on purpose: the old default is removed.
public enum TalkShortcutPolicy {
    /// Shown on the shortcut row when macOS already uses that combination.
    public static let macOSClashNote = "macOS ya usa este atajo"

    /// True for the combinations in `ShortcutRules`, including ⌃Space and ⌘Space.
    public static func macOSUses(_ shortcut: Shortcut) -> Bool {
        ShortcutRules.table[shortcut] != nil
    }

    /// `chosen` is false for a shortcut the person never saved themselves.
    /// Only the factory ⌃Space is dropped in that case. Anything else stays.
    public static func kept(_ shortcut: Shortcut, chosen: Bool) -> Shortcut? {
        if !chosen && shortcut == Shortcut.defaultTalk { return nil }
        return shortcut
    }
}
