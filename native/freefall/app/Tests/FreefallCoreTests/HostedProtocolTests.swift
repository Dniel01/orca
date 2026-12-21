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
        #expect(settings.talkShortcut?.keyCode == 49)
        #expect(settings.talkShortcut?.control == true && settings.talkShortcut?.command == false)
        #expect(!settings.talkShortcutChosen)
        #expect(settings.pinShortcut == nil)
        #expect(settings.pointShortcut == nil)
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

    @Test func aMissingTalkShortcutIsNone() throws {
        let line = """
        {"type":"settings","settings":{"acceptedRecipients":["Anthropic"],"captureApp":"","captureMode":"screen","driveConsent":false,"language":"es","mode":"background","model":"haiku","provider":"claude-cli","speakReplies":false,"talkShortcut":null,"uiLanguage":"es"}}
        """
        guard case .message(.settings(let settings)) = HostedLine.interpret(line) else {
            Issue.record("null talk did not parse")
            return
        }
        #expect(settings.talkShortcut == nil)
        #expect(!settings.talkShortcutChosen)
        let chosen = line.replacingOccurrences(of: "\"talkShortcut\":null", with: "\"talkShortcut\":{\"command\":false,\"control\":true,\"keyCode\":49,\"option\":false,\"shift\":false},\"talkShortcutChosen\":true")
        guard case .message(.settings(let kept)) = HostedLine.interpret(chosen) else {
            Issue.record("chosen talk did not parse")
            return
        }
        #expect(kept.talkShortcut?.keyCode == 49)
        #expect(kept.talkShortcutChosen)
    }

    @Test func theDefaultSetupCanCaptureOnceAnthropicIsAccepted() {
        var ready = sample
        ready.reviewDictation = true
        ready.useJev = true
        ready.jevKey = ""
        ready.acceptedRecipients = ["Anthropic"]
        #expect(HostedGate.requiredRecipients(provider: "claude-cli", model: "haiku", jev: false, review: true) == ["Anthropic"])
        #expect(HostedGate.allowsCapture(ready))
        #expect(HostedGate.reportedCompanies(["local", "off", "heuristic", Disclosure.unknownSpeechSpec]).isEmpty)
        #expect(HostedGate.allowsCapture(ready, extra: HostedGate.reportedCompanies(["local", "off"])))

        var cursor = ready
        cursor.provider = "cursor-cli"
        cursor.acceptedRecipients = ["Cursor"]
        #expect(!HostedGate.allowsCapture(cursor))
        cursor.acceptedRecipients = ["Cursor", "Anthropic"]
        #expect(HostedGate.allowsCapture(cursor))

        var waiting = ready
        waiting.acceptedRecipients = []
        #expect(!HostedGate.allowsCapture(waiting))
        #expect(HostedGate.missingRecipients(waiting) == ["Anthropic"])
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

    @Test func talkKeyDoesNotRestartTheEngine() throws {
        let base = sample
        var key = base
        var talk = try #require(key.talkShortcut)
        talk.keyCode = 123
        talk.shift = true
        key.talkShortcut = talk
        #expect(HostedGate.engineEffect(from: base, to: key) == .keep)
        var voice = base
        voice.language = "en"
        voice.speakReplies = true
        #expect(HostedGate.engineEffect(from: base, to: voice) == .keep)
        var pin = base
        pin.pinShortcut = HostedShortcut(keyCode: 3, control: false, option: true, shift: false, command: true)
        pin.pointShortcut = HostedShortcut(keyCode: 40, control: false, option: false, shift: false, command: true)
        #expect(HostedGate.engineEffect(from: base, to: pin) == .keep)
        var cleared = pin
        cleared.pinShortcut = nil
        cleared.pointShortcut = nil
        #expect(HostedGate.engineEffect(from: pin, to: cleared) == .keep)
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

    @Test func jevStaysOffUntilTypeSafeIsAccepted() {
        let key = "ff-test-key-not-real"
        var waiting = sample
        waiting.useJev = true
        waiting.jevKey = key
        waiting.acceptedRecipients = ["Anthropic"]
        #expect(HostedGate.jevWanted(waiting))
        #expect(!HostedGate.jevAllowed(waiting))
        #expect(HostedGate.engineKeys(waiting).isEmpty)
        #expect(HostedGate.requiredRecipients(provider: "claude-cli", model: "haiku", jev: true) == ["Anthropic", "TypeSafe"])
        #expect(!HostedGate.allowsCapture(waiting))

        let base = BrainLaunch.withoutInheritedJev([
            "PATH": "/usr/bin", "FREEFALL_DECIDER": "jev", "TYPESAFE_API_KEY": key,
        ])
        let blocked = BrainLaunch.childEnvironment(base: base, keys: HostedGate.engineKeys(waiting))
        #expect(blocked["TYPESAFE_API_KEY"] == nil)
        #expect(blocked["FREEFALL_DECIDER"] == nil)
        #expect(!blocked.values.contains(key))
        #expect(blocked["PATH"] == "/usr/bin")

        var allowed = waiting
        allowed.acceptedRecipients = ["Anthropic", "TypeSafe"]
        #expect(HostedGate.jevAllowed(allowed))
        #expect(HostedGate.engineEffect(from: waiting, to: allowed) == .restart)
        let child = BrainLaunch.childEnvironment(base: base, keys: HostedGate.engineKeys(allowed))
        #expect(child["TYPESAFE_API_KEY"] == key)
        #expect(child["FREEFALL_DECIDER"] == "jev")
        #expect(HostedGate.allowsCapture(allowed))

        var off = allowed
        off.useJev = false
        #expect(HostedGate.engineKeys(off).isEmpty)
        #expect(HostedGate.engineEffect(from: allowed, to: off) == .restart)
        let kept = BrainLaunch.withoutInheritedJev(["FREEFALL_DECIDER": "openai:gpt-6-luna"])
        #expect(kept["FREEFALL_DECIDER"] == "openai:gpt-6-luna")
    }

    @Test func aChangedKeyIsClearedAndNeverCopiedIntoStatus() throws {
        let oldKey = "ff-test-key-not-real"
        let newKey = "ff-test-key-other"
        var previous: HostedSettings? = sample
        previous?.jevKey = oldKey
        previous?.useJev = true
        previous?.acceptedRecipients = ["Anthropic", "TypeSafe"]
        var next = try #require(previous)
        next.jevKey = newKey
        HostedGate.retireKey(&previous, next)
        #expect(previous?.jevKey == "")
        previous = next
        #expect(previous?.jevKey == newKey)

        let stuffed = #"{"lastDecisionMs":300,"problem":"jev-key-invalid","TYPESAFE_API_KEY":"ff-test-key-not-real"}"#
        let data = try #require(stuffed.data(using: .utf8))
        let decision = HostedDecision.read(data)
        #expect(decision.ms == 300)
        #expect(decision.problem == "jev-key-invalid")
        let status = HostedStatus(
            phase: "ready", activity: "idle",
            problem: HostedProblem(code: "jev-key-invalid", message: HostedStrings.problem("jev-key-invalid", language: "es")),
            requiredRecipients: ["Anthropic", "TypeSafe"],
            permissions: ["screen": "granted", "accessibility": "granted", "microphone": "granted", "speech": "granted"],
            shortcutTaken: false, lastResponseMs: nil, lastModelMs: nil, apps: [], engineVersion: "0.3.0",
            lastDecisionMs: decision.ms)
        let line = try #require(status.line())
        #expect(line.contains("ff-test-key-not-real") == false)
        #expect(line.contains("jev-key-invalid"))
        #expect(line.contains("300"))
        #expect(HostedLine.interpret(#"{"type":"settings","settings":{"jevKey":1}}"#) == .ignore(HostedLine.malformed))
        #expect(HostedLine.malformed.contains(oldKey) == false)
    }

    @Test func pinAndPointArriveOnTheSettingsLine() throws {
        let line = """
        {"type":"settings","settings":{"acceptedRecipients":["Anthropic"],"captureApp":"","captureMode":"screen","driveConsent":false,"language":"es","mode":"background","model":"haiku","pinShortcut":null,"pointShortcut":{"command":true,"control":false,"keyCode":40,"option":false,"shift":false},"provider":"claude-cli","speakReplies":false,"talkShortcut":{"command":false,"control":true,"keyCode":49,"option":false,"shift":false},"uiLanguage":"es"}}
        """
        guard case .message(.settings(let settings)) = HostedLine.interpret(line) else {
            Issue.record("settings with shortcuts")
            return
        }
        #expect(settings.pinShortcut == nil)
        #expect(settings.pointShortcut?.keyCode == 40)
        #expect(settings.pointShortcut?.command == true)
        let bad = line.replacingOccurrences(of: "\"pinShortcut\":null", with: "\"pinShortcut\":4")
        #expect(HostedLine.interpret(bad) == .ignore(HostedLine.malformed))
    }

    @Test func missingJevFieldsKeepTheOldDecider() throws {
        guard case .message(.settings(let settings)) = HostedLine.interpret(settingsLine) else {
            Issue.record("settings did not parse")
            return
        }
        #expect(settings.useJev)
        #expect(settings.jevKey == "")
        #expect(settings.reviewDictation)
        #expect(settings.correctionModel == "haiku")
        #expect(HostedGate.engineKeys(settings).isEmpty)
    }

    @Test func aBadReviewModelRejectsTheLine() {
        let line = settingsLine.replacingOccurrences(of: "\"uiLanguage\":\"es\"", with: "\"uiLanguage\":\"es\",\"correctionModel\":\"opus\"")
        guard case .ignore = HostedLine.interpret(line) else {
            Issue.record("a bad model was accepted")
            return
        }
    }

    @Test func aPlainAskStaysFromTheUser() {
        guard case .message(.ask(let ask)) = HostedLine.interpret(#"{"type":"ask","text":"abre Notas"}"#) else {
            Issue.record("ask did not parse")
            return
        }
        #expect(ask.origin == "user")
        #expect(ask.caller == nil)
        #expect(ask.hold == false)
        #expect(ask.text == "abre Notas")
    }

    @Test func aRemoteAskNeedsACaller() {
        #expect(HostedLine.interpret(#"{"type":"ask","text":"abre","origin":"remote"}"#) == .ignore(HostedLine.malformed))
        guard case .message(.ask(let ask)) = HostedLine.interpret(
            #"{"type":"ask","text":"borra esto","origin":"remote","caller":"claude","hold":true}"#) else {
            Issue.record("remote ask did not parse")
            return
        }
        #expect(ask.caller == "claude")
        #expect(ask.hold)
        #expect(ask.origin == "remote")
    }

    @Test func delicateWordsWait() {
        #expect(RemoteOrder.isDelicate("borra el archivo"))
        #expect(RemoteOrder.isDelicate("Envía el correo"))
        #expect(RemoteOrder.isDelicate("please delete it"))
        #expect(!RemoteOrder.isDelicate("abre Notas"))
        #expect(!RemoteOrder.isDelicate("payload"))
    }

    @Test func theReviewSwitchDoesNotRestartTheEngine() {
        let base = sample
        var off = base
        off.reviewDictation = false
        off.correctionModel = "sonnet"
        #expect(HostedGate.engineEffect(from: base, to: off) == .keep)
    }

    private var sample: HostedSettings {
        HostedSettings(provider: "claude-cli", model: "haiku",
                       talkShortcut: HostedShortcut(keyCode: 49, control: true, option: false, shift: false, command: false),
                       language: "es", speakReplies: false, mode: "background", driveConsent: false,
                       captureMode: "screen", captureApp: "", acceptedRecipients: ["Anthropic"], uiLanguage: "es")
    }
}
