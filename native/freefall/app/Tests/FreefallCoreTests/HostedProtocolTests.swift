import Foundation
import Testing
@testable import FreefallCore

@Suite struct HostedProtocolTests {
    private let settingsLine = """
    {"type":"settings","settings":{"acceptedRecipients":["Anthropic"],"captureApp":"","captureMode":"screen","driveConsent":false,"language":"es","mode":"background","model":"haiku","provider":"claude-cli","speakReplies":false,"talkShortcut":{"command":false,"control":true,"keyCode":49,"option":false,"shift":false},"uiLanguage":"es"}}
    """

    @Test func readsAndWritesTheProtocol() throws {
        guard case .message(.settings(let settings)) = HostedLine.interpret(settingsLine) else {
            Issue.record("settings did not parse")
            return
        }
        #expect(settings.provider == "claude-cli")
        #expect(settings.model == "haiku")
        #expect(settings.talkShortcut.keyCode == 49)
        #expect(settings.talkShortcut.control && !settings.talkShortcut.command)
        #expect(settings.uiLanguage == "es")
        #expect(settings.acceptedRecipients == ["Anthropic"])

        let status = HostedStatus(phase: "needs-consent", activity: "idle", problem: nil,
                                  requiredRecipients: ["Anthropic"],
                                  permissions: ["screen": "not-asked", "accessibility": "not-asked", "microphone": "not-asked", "speech": "not-asked"],
                                  shortcutTaken: false, lastResponseMs: nil, lastModelMs: 120,
                                  apps: [], engineVersion: "0.3.0")
        let line = try #require(status.line())
        let data = try #require(line.data(using: .utf8))
        let obj = try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any])
        #expect(obj["type"] as? String == "status")
        #expect(obj["phase"] as? String == "needs-consent")
        #expect(obj["requiredRecipients"] as? [String] == ["Anthropic"])
        #expect(obj["lastModelMs"] as? Double == 120)
        #expect(obj["lastResponseMs"] is NSNull)
        #expect(obj["problem"] is NSNull)
        guard case .message(.quit) = HostedLine.interpret(#"{"type":"quit"}"#) else {
            Issue.record("quit")
            return
        }
        #expect(HostedLine.interpret(#"{"type":"nope"}"#) == .ignore(HostedLine.unknown))
        #expect(HostedLine.interpret("not json") == .ignore(HostedLine.malformed))
    }

    @Test func needsConsentDoesNotCapture() {
        var blocked = sample
        blocked.acceptedRecipients = []
        #expect(!HostedGate.allowsCapture(blocked))
        #expect(HostedGate.phase(captureAllowed: false, permissionsReady: true, link: .ready) == "needs-consent")
        var covered = sample
        covered.acceptedRecipients = ["Anthropic"]
        #expect(HostedGate.allowsCapture(covered))
        #expect(!HostedGate.allowsCapture(covered, extra: ["Cursor"]))
    }

    @Test func talkKeyDoesNotRestartTheEngine() {
        let base = sample
        var key = base
        key.talkShortcut.keyCode = 123
        key.talkShortcut.shift = true
        #expect(HostedGate.engineEffect(from: base, to: key) == .keep)
        var voice = base
        voice.language = "en"
        voice.speakReplies = true
        #expect(HostedGate.engineEffect(from: base, to: voice) == .keep)
        var model = base
        model.model = "sonnet"
        #expect(HostedGate.engineEffect(from: base, to: model) == .restart)
        var provider = base
        provider.provider = "cursor-cli"
        #expect(HostedGate.engineEffect(from: base, to: provider) == .restart)
    }

    @Test func closedStdinExits() throws {
        #expect(HostedLine.interpret(nil) == .exit)
        let pipe = Pipe()
        try pipe.fileHandleForWriting.close()
        #expect(HostedLine.readLine(fd: pipe.fileHandleForReading.fileDescriptor) == nil)
    }

    @Test func newProvidersNameTheirCompanies() {
        #expect(Disclosure.company(vendor: "claude-cli") == "Anthropic")
        #expect(Disclosure.company(vendor: "cursor-cli") == "Cursor")
        #expect(BrainLaunch.provider(named: "claude-cli").keyAccount == nil)
        #expect(BrainLaunch.provider(named: "cursor-cli").keyAccount == nil)
        #expect(HostedGate.requiredRecipients(provider: "claude-cli", model: "") == ["Anthropic"])
        #expect(HostedGate.requiredRecipients(provider: "cursor-cli", model: "composer") == ["Cursor"])
        #expect(HostedGate.requiredRecipients(provider: "chatgpt", model: "") == ["OpenAI"])
    }

    @Test func brainRootPythonWins() throws {
        let bundle = "/app/Freefall.app"
        let bundled = BrainLaunch.bundledPython(bundlePath: bundle)
        let root = "/repo"
        let py = root + "/.venv/bin/python"
        let cmd = try BrainLaunch.pythonCommand(["-m", "freefall.cli", "serve"], install: nil, bundlePath: bundle,
                                                uvCandidates: [], brainRoot: root,
                                                exists: { $0 == py || $0 == bundled })
        #expect(cmd.executable == py)
        #expect(!cmd.bundled)
    }

    private var sample: HostedSettings {
        HostedSettings(provider: "claude-cli", model: "haiku",
                       talkShortcut: HostedShortcut(keyCode: 49, control: true, option: false, shift: false, command: false),
                       language: "es", speakReplies: false, mode: "background", driveConsent: false,
                       captureMode: "screen", captureApp: "", acceptedRecipients: ["Anthropic"], uiLanguage: "es")
    }
}
