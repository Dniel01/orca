import AppKit
import AVFoundation
import Combine
import FreefallClient
import FreefallCore

/// Corner's helper: no menu, windows, welcome, updater or login item.
/// The companion, bubbles, confirmations, drawings, the talk key, Esc twice,
/// the safety gate and SecureFieldMask stay.
final class HostedDelegate: NSObject, NSApplicationDelegate {
    let state: AppState
    let speech = HostedSpeech()
    private var settings: HostedSettings?
    private var hotkey: Hotkey?
    private var pinHotkey: Hotkey?
    private var shortcutTaken = false
    private var askedScreen = false
    private var askedAccessibility = false
    private var lastLine = ""
    private var exiting = false
    private var watch: AnyCancellable?
    private var poll: Timer?
    private var clocks = HostedClocks()
    private var taskNote: String?
    private var listenTurn = 0
    private var dropListen = false
    private var escMonitor: Any?
    private var escapes = KillSwitch()
    private var speechProblem: String?
    private let decisionPath = FileManager.default.temporaryDirectory
        .appendingPathComponent("freefall-decision-\(UUID().uuidString).json").path

    override init() {
        HistoryStore.enabled = false
        let store = HostedStore.make()
        state = AppState(store: store, memory: MemoryStore(persists: false))
        super.init()
        state.hostedDirectSpeech = true
        state.brain.brainRoot = Self.brainRoot(CommandLine.arguments)
        state.hasOpenAIKey = { false }
        state.readOpenAIKey = { nil }
        state.keyIsSaved = { _ in false }
        state.brain.baseEnvironment = BrainLaunch.withoutInheritedJev(ProcessInfo.processInfo.environment)
        state.brainKeys = { [weak self] _ in self?.engineEnvironment() ?? [:] }
        state.savedKeyAccounts = { [] }
        state.recordReadiness = { _ in }
        state.showDisclosure = {}
        state.runOnboarding = {}
        state.openUpdate = {}
        var companion = state.companion
        companion.memoryEnabled = false
        companion.open = nil
        state.companion = companion
        state.hostedBeat = { [weak self] kind, value in self?.beat(kind, value) }
        state.overlay.model.onCopyReply = { text in
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(text, forType: .string)
        }
    }

    func applicationDidFinishLaunching(_ n: Notification) {
        Theme.hostedSolid = true
        Theme.uiLanguage = "es"
        state.overlay.model.localize = { HostedStrings.ui($0, language: "es") }
        state.overlay.model.hostedCopyTitle = HostedStrings.ui("Copy", language: "es")
        state.overlay.model.hostedCloseTitle = HostedStrings.ui("Close", language: "es")
        state.overlay.model.onCompose = { [weak self] open in self?.state.overlay.setTyping(open) }
        state.overlay.model.onOrder = { [weak self] text in self?.sendOrder(text) }
        state.overlay.model.onPlace = { MascotStore.save($0, MascotStore.defaults) }
        state.overlay.model.apply(MascotStore.load(MascotStore.defaults))
        state.overlay.model.visible = true
        state.overlay.show()
        registerPin()
        speech.warm()
        state.shortcutsChanged = { [weak self] in self?.registerTalk() }
        SecureFieldMask.restoreAfterCrash()
        watch = state.objectWillChange.sink { [weak self] _ in
            DispatchQueue.main.async { self?.publish() }
        }
        poll = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.permissionsTick() }
        startStdin()
        publish(force: true)
    }

    func applicationWillTerminate(_ n: Notification) {
        cleanup()
    }

    // MARK: stdin

    private func startStdin() {
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            while true {
                let line = HostedLine.readLine(fd: STDIN_FILENO)
                let input = HostedLine.interpret(line)
                DispatchQueue.main.async { self?.handle(input) }
                if case .exit = input { return }
            }
        }
    }

    private func handle(_ input: HostedInput) {
        switch input {
        case .exit: shutdown()
        case .ignore(let reason):
            if !reason.isEmpty { fputs(reason + "\n", stderr) }
        case .message(.settings(let next)): apply(next)
        case .message(.stop): state.stop()
        case .message(.ask(let text)):
            state.overlay.model.hostedReply = nil
            guard allowsCapture() else { publish(); return }
            state.ask(text)
        case .message(.openPermission(let name)): openPermission(name)
        case .message(.refresh): publish(force: true)
        case .message(.quit): shutdown()
        }
    }

    // MARK: settings

    private func apply(_ next: HostedSettings) {
        if settings?.provider != next.provider {
            taskNote = HostedProblems.keepNote(answer: nil, isProblem: false, providerChanged: true)
        }
        let effect = settings.map { HostedGate.engineEffect(from: $0, to: next) }
        HostedGate.retireKey(&settings, next)
        settings = next
        if !HostedGate.jevAllowed(next) { clearDecisionFile() }
        Theme.uiLanguage = next.uiLanguage
        let lang = next.uiLanguage
        state.overlay.model.localize = { HostedStrings.ui($0, language: lang) }
        state.overlay.model.hostedCopyTitle = HostedStrings.ui("Copy", language: lang)
        state.overlay.model.hostedCloseTitle = HostedStrings.ui("Close", language: lang)
        state.consent = Disclosure.Consent(accepted: Set(next.acceptedRecipients))
        if let name = HostedGate.appProviderName(next.provider), state.provider != name { state.provider = name }
        if state.model != next.model { state.model = next.model }
        state.driveConsent = next.driveConsent
        if let mode = InputMode(rawValue: next.mode), state.mode != mode { state.mode = mode }
        if let capture = CaptureMode(rawValue: next.captureMode), state.captureMode != capture { state.captureMode = capture }
        if state.privateApp != next.captureApp { state.privateApp = next.captureApp }
        state.voiceLanguage = next.language
        if state.voiceOn != next.speakReplies { state.voiceOn = next.speakReplies }
        var companion = state.companion
        companion.talk = shortcut(next.talkShortcut)
        companion.memoryEnabled = false
        companion.open = nil
        if companion != state.companion { state.companion = companion } else { registerTalk() }
        let locale = SpeechFallback.locale(voiceLanguage: next.language)
        if !speech.supportsOnDevice(locale) {
            speechProblem = "speech-language"
        } else if speechProblem == "speech-language" {
            speechProblem = nil
        }
        guard allowsCapture() else {
            state.session?.close()
            state.session = nil
            state.status = .off
            publish()
            return
        }
        guard permissionsReady() else { publish(); return }
        switch effect {
        case .restart:
            state.applyBrainSettings()
            if state.session == nil, state.status != .connecting { state.connect() }
        case .keep, nil:
            if state.session == nil, state.status != .connecting { state.connect() }
        }
        publish()
    }

    private func allowsCapture() -> Bool {
        guard let settings else { return false }
        return HostedGate.allowsCapture(settings, extra: extraRecipients(settings))
    }

    private func extraRecipients(_ settings: HostedSettings) -> [String] {
        let base = HostedGate.requiredRecipients(
            provider: settings.provider, model: settings.model, jev: HostedGate.jevWanted(settings))
        return state.recipients(includeLive: false).filter { !base.contains($0) }
    }

    private func shortcut(_ talk: HostedShortcut) -> Shortcut {
        var mods = Set<Shortcut.Modifier>()
        if talk.control { mods.insert(.control) }
        if talk.option { mods.insert(.option) }
        if talk.shift { mods.insert(.shift) }
        if talk.command { mods.insert(.cmd) }
        return Shortcut(keyCode: UInt16(clamping: talk.keyCode), modifiers: mods)
    }

    /// The written line joins the same path as a finished voice turn.
    private func sendOrder(_ raw: String) {
        guard let text = TypedOrder.command(raw) else { return }
        state.overlay.model.hostedReply = nil
        guard allowsCapture() else { publish(); return }
        state.ask(text)
    }

    private func registerTalk() {
        hotkey = nil
        registerPin()
        guard let settings else { return }
        let talk = shortcut(settings.talkShortcut)
        let h = Hotkey(id: 1, keyCode: UInt32(talk.keyCode), modifiers: talk.carbonModifiers,
                       down: { [weak self] in self?.talkDown() },
                       up: { [weak self] in self?.talkUp() })
        let held = SystemShortcuts.holds(talk, symbolicHotKeys: AppState.symbolicHotKeys,
                                         keyboardSources: AppState.keyboardSources)
        shortcutTaken = !h.registered || held
        if h.registered { hotkey = h }
    }

    /// ⌥⌘F pins or releases the mascot. Yields when the talk shortcut is the same keys.
    private func registerPin() {
        pinHotkey = nil
        if let settings, shortcut(settings.talkShortcut) == Shortcut.defaultPin { return }
        let pin = Shortcut.defaultPin
        let h = Hotkey(id: 4, keyCode: UInt32(pin.keyCode), modifiers: pin.carbonModifiers,
                       down: { [weak self] in self?.state.overlay.model.togglePin() }, up: {})
        if h.registered { pinHotkey = h }
    }

    // MARK: speech

    private func talkDown() {
        guard allowsCapture() else { return }
        listenTurn += 1
        dropListen = false
        state.overlay.model.hostedReply = nil
        watchEscape()
        let lang = settings?.uiLanguage ?? "es"
        let locale = SpeechFallback.locale(voiceLanguage: settings?.language ?? "")
        if !speech.supportsOnDevice(locale) {
            speechProblem = "speech-language"
            state.overlay.model.showError(HostedStrings.problem("speech-language", language: lang))
            publish()
            return
        }
        if HostedSpeech.authorization() != "granted" {
            speechProblem = "speech-permission"
            state.overlay.model.showError(HostedStrings.problem("speech-permission", language: lang))
            publish()
            return
        }
        if microphone() != "granted" {
            speechProblem = "mic-permission"
            state.overlay.model.showError(HostedStrings.problem("mic-permission", language: lang))
            publish()
            return
        }
        speechProblem = nil
        speech.warm()
        do {
            try speech.start(locale: locale) { [weak self] text in
                self?.state.overlay.model.transcript(text)
            }
            state.overlay.model.set(state: .listening)
        } catch HostedSpeechError.notOnDevice {
            speechProblem = "speech-language"
            state.overlay.model.showError(HostedStrings.problem("speech-language", language: lang))
        } catch {
            speechProblem = "mic-permission"
            state.overlay.model.showError(HostedStrings.problem("mic-permission", language: lang))
        }
        publish()
    }

    private func talkUp() {
        silenceEscape()
        if dropListen {
            dropListen = false
            speech.cancel()
            state.overlay.model.clearTranscript()
            publish()
            return
        }
        let turn = listenTurn
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            let text = self?.speech.finish() ?? ""
            DispatchQueue.main.async {
                guard let self, turn == self.listenTurn, !self.dropListen else { return }
                if text.isEmpty {
                    self.speechProblem = "nothing-heard"
                    let lang = self.settings?.uiLanguage ?? "es"
                    self.state.overlay.model.misheard(HostedStrings.problem("nothing-heard", language: lang))
                } else {
                    self.speechProblem = nil
                    self.sendOrder(text)
                }
                self.publish()
            }
        }
    }

    /// Esc twice while the key is held drops the take. Nothing is sent.
    private func watchEscape() {
        silenceEscape()
        escapes.reset()
        escMonitor = NSEvent.addGlobalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard event.keyCode == Keys.escapeKeyCode else { return }
            DispatchQueue.main.async {
                guard let self else { return }
                if self.escapes.onEscape(at: ProcessInfo.processInfo.systemUptime) { self.cancelListen() }
            }
        }
    }

    private func silenceEscape() {
        if let escMonitor { NSEvent.removeMonitor(escMonitor) }
        escMonitor = nil
    }

    private func cancelListen() {
        dropListen = true
        listenTurn += 1
        silenceEscape()
        speech.cancel()
        state.overlay.model.clearTranscript()
        state.overlay.model.set(state: .idle, text: "")
        publish()
    }

    // MARK: clocks

    private func beat(_ kind: String, _ value: Double?) {
        clocks.beat(kind, value: value, now: ProcessInfo.processInfo.systemUptime)
        if kind == "answer" {
            taskNote = HostedProblems.keepNote(answer: state.answer, isProblem: state.answerIsProblem, providerChanged: false)
            if let text = state.answer, !text.isEmpty { state.overlay.model.hostedReply = text }
        }
        publish()
    }

    // MARK: permissions

    private func permissionsTick() {
        // The grant can arrive after launch (the prompt, or System Settings).
        // Prepare then. Without the grant, warm() leaves the engine alone.
        if microphone() == "granted" { speech.warm() }
        guard allowsCapture(), permissionsReady(), state.session == nil, state.status != .connecting else {
            publish()
            return
        }
        state.connect()
        publish()
    }

    private func permissionsReady() -> Bool {
        screen() == "granted" && accessibility() == "granted" && microphone() == "granted" && HostedSpeech.authorization() == "granted"
    }

    private func screen() -> String {
        if CGPreflightScreenCaptureAccess() { return "granted" }
        return askedScreen ? "missing" : "not-asked"
    }

    private func accessibility() -> String {
        if AXIsProcessTrusted() { return "granted" }
        return askedAccessibility ? "missing" : "not-asked"
    }

    private func microphone() -> String {
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized: return "granted"
        case .notDetermined: return "not-asked"
        default: return "missing"
        }
    }

    private func openPermission(_ name: String) {
        switch name {
        case "screen":
            if screen() == "not-asked" {
                askedScreen = true
                _ = CGRequestScreenCaptureAccess()
            } else { openPane("Privacy_ScreenCapture") }
        case "accessibility":
            if accessibility() == "not-asked" {
                askedAccessibility = true
                _ = AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt": true] as CFDictionary)
            } else { openPane("Privacy_Accessibility") }
        case "microphone":
            if microphone() == "not-asked" {
                AVCaptureDevice.requestAccess(for: .audio) { [weak self] _ in
                    DispatchQueue.main.async { self?.permissionsTick() }
                }
            } else { openPane("Privacy_Microphone") }
        case "speech":
            if HostedSpeech.authorization() == "not-asked" {
                speech.requestAuthorization { [weak self] _ in
                    DispatchQueue.main.async { self?.permissionsTick() }
                }
            } else { openPane("Privacy_SpeechRecognition") }
        default: break
        }
        publish()
    }

    private func openPane(_ pane: String) {
        guard let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?\(pane)") else { return }
        NSWorkspace.shared.open(url)
    }

    // MARK: status

    private func publish(force: Bool = false) {
        guard let line = makeStatus().line() else { return }
        if !force, line == lastLine { return }
        lastLine = line
        var bytes = Array((line + "\n").utf8)
        _ = bytes.withUnsafeMutableBytes { Darwin.write(STDOUT_FILENO, $0.baseAddress, $0.count) }
    }

    private func makeStatus() -> HostedStatus {
        let lang = settings?.uiLanguage ?? "es"
        let allowed = allowsCapture()
        let ready = permissionsReady()
        let phase = settings == nil ? "off" : HostedGate.phase(captureAllowed: allowed, permissionsReady: ready, link: link())
        let decision = settings.map { HostedGate.jevAllowed($0) } == true
            ? HostedDecision.readFile(decisionPath) : (ms: nil as Double?, problem: nil as String?)
        return HostedStatus(
            phase: phase, activity: activity(), problem: problem(language: lang, phase: phase, decision: decision.problem),
            requiredRecipients: required(), permissions: permissionMap(), shortcutTaken: shortcutTaken,
            lastResponseMs: clocks.lastResponseMs, lastModelMs: clocks.lastModelMs, apps: AppState.shareableApps(),
            engineVersion: state.reportedBrainVersion ?? Freefall.version, lastDecisionMs: decision.ms)
    }

    private func required() -> [String] {
        guard let settings else { return [] }
        let base = HostedGate.requiredRecipients(
            provider: settings.provider, model: settings.model, jev: HostedGate.jevWanted(settings))
        return base + extraRecipients(settings)
    }

    private func permissionMap() -> [String: String] {
        ["screen": screen(), "accessibility": accessibility(), "microphone": microphone(), "speech": HostedSpeech.authorization()]
    }

    private func link() -> HostedLink {
        switch state.status {
        case .off: return .off
        case .connecting: return .starting
        case .connected:
            switch activity() {
            case "thinking", "working", "waiting": return .working
            default: return .ready
            }
        case .unreachable: return .failed
        }
    }

    private func activity() -> String {
        switch state.overlay.model.state {
        case .listening: return "listening"
        case .thinking: return "thinking"
        case .working: return "working"
        case .waiting: return "waiting"
        default: return state.listening ? "listening" : "idle"
        }
    }

    private func problem(language: String, phase: String, decision: String?) -> HostedProblem? {
        if case .unreachable(let why) = state.status {
            let code = HostedProblems.engineCode(why)
            return HostedProblem(code: code, message: HostedStrings.problem(code, language: language))
        }
        if let taskNote, let code = HostedProblems.settingsCode(taskNote) {
            return HostedProblem(code: code, message: HostedStrings.problem(code, language: language))
        }
        if let decision, settings.map(HostedGate.jevWanted) == true {
            return HostedProblem(code: decision, message: HostedStrings.problem(decision, language: language))
        }
        if let speechProblem, phase == "ready" || phase == "working" || phase == "off" || phase == "error" {
            return HostedProblem(code: "unknown", message: HostedStrings.problem(speechProblem, language: language))
        }
        if phase == "off", settings != nil, allowsCapture(), let missing = firstMissing() {
            return HostedProblem(code: "unknown", message: HostedStrings.problem(missing, language: language))
        }
        return nil
    }

    private func firstMissing() -> String? {
        if screen() != "granted" { return "screen-permission" }
        if accessibility() != "granted" { return "accessibility-permission" }
        if microphone() != "granted" { return "mic-permission" }
        if HostedSpeech.authorization() != "granted" { return "speech-permission" }
        return nil
    }

    // MARK: exit

    private func shutdown() {
        guard !exiting else { return }
        exiting = true
        cleanup()
        exit(0)
    }

    private func cleanup() {
        poll?.invalidate()
        silenceEscape()
        speech.cancel()
        state.session?.close()
        state.brain.stop()
        clearDecisionFile()
        SecureFieldMask.restoreManualAccessibility()
        HostedStore.wipe()
    }

    private func engineEnvironment() -> [String: String] {
        var keys = settings.map { HostedGate.engineKeys($0) } ?? [:]
        keys["FREEFALL_DECISION_STATUS"] = decisionPath
        return keys
    }

    private func clearDecisionFile() {
        if FileManager.default.fileExists(atPath: decisionPath) {
            try? FileManager.default.removeItem(atPath: decisionPath)
        }
    }

    static func brainRoot(_ argv: [String]) -> String? {
        guard argv.contains("--hosted"), let i = argv.firstIndex(of: "--brain-root"), i + 1 < argv.count else { return nil }
        let root = argv[i + 1]
        if root.hasPrefix("-") { return nil }
        return root
    }
}

enum HostedStore {
    /// Not the app's bundle id. A suite with that name is ignored and logs
    /// "Using your own bundle identifier as an NSUserDefaults suite name".
    /// Corner Freefall's id is `com.stablyai.orca.freefall`.
    static let name = "com.stablyai.orca.freefall.hosted"

    static var resolvedName: String {
        let bundle = Bundle.main.bundleIdentifier
        if name != bundle { return name }
        let fallback = "ai.freefall.hosted"
        if fallback != bundle { return fallback }
        return "freefall.hosted.settings"
    }

    static func make() -> UserDefaults {
        let suite = resolvedName
        let store = UserDefaults(suiteName: suite) ?? UserDefaults.standard
        store.removePersistentDomain(forName: suite)
        store.set("claude-cli", forKey: "provider")
        store.set("", forKey: "model")
        store.set(HostedConfirm.seconds, forKey: "countdown")
        return store
    }

    static func wipe() {
        let suite = resolvedName
        UserDefaults(suiteName: suite)?.removePersistentDomain(forName: suite)
    }
}
