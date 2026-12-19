import Testing
@testable import FreefallCore

@Suite struct MascotShortcutTests {
    @Test func pinAndPointStartEmpty() {
        let plan = HostedShortcuts.plan(sample)
        #expect(plan.pin == nil)
        #expect(plan.point == nil)
        #expect(plan.pointWhileTalking)
        #expect(plan.talk == Shortcut.defaultTalk)
        #expect(plan.talk != Shortcut(keyCode: 3, modifiers: [.option, .cmd]))
    }

    @Test func aRepeatedShortcutIsNotRegistered() {
        var copied = sample
        copied.pinShortcut = copied.talkShortcut
        copied.pointShortcut = copied.talkShortcut
        let dropped = HostedShortcuts.plan(copied)
        #expect(dropped.pin == nil)
        #expect(dropped.point == nil)
        #expect(dropped.pointWhileTalking)

        var chosen = sample
        chosen.pinShortcut = HostedShortcut(keyCode: 3, control: false, option: true, shift: false, command: true)
        chosen.pointShortcut = chosen.pinShortcut
        let pinOnly = HostedShortcuts.plan(chosen)
        #expect(pinOnly.pin == Shortcut(keyCode: 3, modifiers: [.option, .cmd]))
        #expect(pinOnly.point == nil)
        #expect(pinOnly.pointWhileTalking)
    }

    private var sample: HostedSettings {
        HostedSettings(provider: "claude-cli", model: "haiku",
                       talkShortcut: HostedShortcut(keyCode: 49, control: true, option: false, shift: false, command: false),
                       language: "es", speakReplies: false, mode: "background", driveConsent: false,
                       captureMode: "screen", captureApp: "", acceptedRecipients: ["Anthropic"], uiLanguage: "es")
    }
}
