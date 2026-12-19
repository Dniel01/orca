import Testing
@testable import FreefallCore

@Suite struct TalkShortcutPolicyTests {
    @Test func nothingIsChosenUntilThePersonPicksOne() {
        #expect(TalkShortcutPolicy.kept(Shortcut.defaultTalk, chosen: false) == nil)
        let commandK = Shortcut(keyCode: 40, modifiers: [.cmd])
        #expect(TalkShortcutPolicy.kept(commandK, chosen: false) == commandK)
    }

    @Test func anExplicitControlSpaceStays() {
        #expect(TalkShortcutPolicy.kept(Shortcut.defaultTalk, chosen: true) == Shortcut.defaultTalk)
    }

    @Test func macOSCombinationsAreNamed() {
        #expect(TalkShortcutPolicy.macOSUses(Shortcut.defaultTalk))
        #expect(TalkShortcutPolicy.macOSUses(Shortcut(keyCode: 49, modifiers: [.cmd])))
        #expect(TalkShortcutPolicy.macOSUses(Shortcut(keyCode: 49, modifiers: [.control, .option])))
        #expect(!TalkShortcutPolicy.macOSUses(Shortcut(keyCode: 49, modifiers: [.control, .shift])))
        #expect(!TalkShortcutPolicy.macOSUses(Shortcut(keyCode: 40, modifiers: [.cmd])))
        #expect(TalkShortcutPolicy.macOSClashNote == "macOS ya usa este atajo")
    }
}
