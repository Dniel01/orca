import Testing
@testable import FreefallCore

@Suite struct MascotShortcutTests {
    @Test func pinShortcutIsOptionCommandF() {
        let pin = Shortcut.defaultPin
        #expect(pin == Shortcut("option+cmd+f"))
        #expect(pin.display == "⌥⌘F")
        #expect(pin.carbonModifiers == 0x0900)
        #expect(ShortcutRules.conflict(pin) == nil)
        #expect(pin != Shortcut.defaultTalk)
        #expect(pin != Shortcut.defaultOpen)
    }
}
