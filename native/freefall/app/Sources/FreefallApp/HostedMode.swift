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
    private var talkCapture: TalkCapture?
    private var pinHotkey: Hotkey?
    private var pointHotkey: Hotkey?
    private var samplingFromTalk = false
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
    private var clickMonitor: Any?
    private var clickLocal: Any?
    private var rightMonitor: Any?
    private var rightLocal: Any?
    private var lastRightAt: TimeInterval = -1
    private var hiddenIcon: NSStatusItem?
    private var pointEscape: Any?
    private var pointEscapeLocal: Any?
    private var escapes = KillSwitch()
    private var speechProblem: String?
    /// Shown once per launch when talk has no shortcut.
    private var offeredShortcut = false
    /// True only after the microphone has started for this hold.
    private var listeningNow = false
    private var askedMic = false
    private var askedSpeech = false
    private let decisionPath = FileManager.default.temporaryDirectory
        .appendingPathComponent("freefall-decision-\(UUID().uuidString).json").path
    /// How long the last review of a dictated order took. Nil when it did not run.
    private var lastCorrectionMs: Double?
    /// The words the recognizer returned, before a correction.
    private var lastHeard = ""
    /// The person is fixing what was heard: a question, or the type-in field after a miss.
    private var fixingHearing = false
    /// The order waiting on the bubble. Nil once Dani answers or it starts.
    private var remoteOrder: HostedAsk?
    private var remoteText = ""
    private var remoteStarted: TimeInterval?
    /// When the «¿Lo hago?» bubble went up. Nil once the order starts or drops.
    private var remoteHeldAt: TimeInterval?
    /// Last step or task notice while the order is running. The stall clock.
    private var remoteSignal: TimeInterval?
    /// The brain task this order latched onto. Empty until one starts for this ask.
    private var remoteLatch = RemoteLatch()
    private var remoteReport = false
    /// How many actions this remote order has started. There is no total.
    private var remoteStep = 0

    override init() {
        VisibleProduct.name = "Ghost"
        Theme.hostedSolid = true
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
        state.hostedTask = { [weak self] update in self?.noteRemote(update) }
        state.hostedCommand = { [weak self] line in self?.noteCommand(line) }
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
        state.overlay.model.onRemoteAnswer = { [weak self] yes in self?.answerRemote(yes) }
        state.overlay.model.onPickApp = { [weak self] name in self?.pickApp(name) }
        state.overlay.model.onOpenShortcuts = { [weak self] in self?.askForShortcut() }
        state.overlay.model.onHidden = { [weak self] in
            DispatchQueue.main.async { self?.syncHiddenIcon() }
        }
        DispatchQueue.global(qos: .utility).async { _ = InstalledApps.names() }
        state.overlay.model.onPlace = { MascotStore.save($0, MascotStore.defaults) }
        state.overlay.model.apply(MascotStore.load(MascotStore.defaults))
        state.overlay.model.hidesWhenIdle = true
        state.overlay.model.visible = true
        state.overlay.show()
        watchPointing()
        speech.warm()
        requestHearingIfNeeded()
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
        case .message(.stop):
            let started = remoteStarted != nil
            let pending = remoteOrder != nil
            dropRemote()
            if started {
                state.stop()
            } else if pending {
                publish()
            } else {
                state.stop()
            }
        case .message(.ask(let ask)):
            if ask.origin == "remote" {
                handleRemote(ask)
            } else {
                state.overlay.model.hostedReply = nil
                guard allowsCapture() else { publish(); return }
                state.ask(state.overlay.model.orderText(ask.text))
            }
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
        state.reviewDictation = next.reviewDictation
        state.correctionModel = next.correctionModel
        if !next.reviewDictation { lastCorrectionMs = nil }
        state.session?.noteHearing(review: next.reviewDictation, model: next.correctionModel)
        var companion = state.companion
        if let raw = next.talkShortcut {
            companion.talk = HostedShortcuts.shortcut(raw)
        }
        companion.memoryEnabled = false
        companion.open = nil
        if companion != state.companion { state.companion = companion }
        registerTalk()
        refreshSpeechLanguage()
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
        return HostedGate.allowsCapture(settings, extra: reportedCompanies())
    }

    /// Companies the connected brain named. The local decider and on-device speech add none.
    private func reportedCompanies() -> [String] {
        HostedGate.reportedCompanies(state.brainReportsSpecs)
    }

    /// A remote order never includes what was on screen, and the caller cannot confirm it.
    private func handleRemote(_ ask: HostedAsk) {
        let text = ask.text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let caller = ask.caller, caller == "claude" || caller == "grok" else {
            emitRemote(outcome: "failed", corrected: text, summary: "Esa orden no viene de Claude ni de Grok.", elapsedMs: 0)
            return
        }
        guard !text.isEmpty else {
            emitRemote(outcome: "failed", corrected: "", summary: "La orden está vacía.", elapsedMs: 0)
            return
        }
        guard allowsCapture() else {
            emitRemote(outcome: "failed", corrected: text, summary: "Ghost no está listo.", elapsedMs: 0)
            return
        }
        if remoteOrder != nil || remoteStarted != nil {
            let busy = RemoteOrder.busyLine(text: remoteOrder?.text ?? remoteText, waiting: remoteOrder != nil)
            emitRemote(outcome: "failed", corrected: text, summary: busy, elapsedMs: 0)
            return
        }
        if ask.hold || RemoteOrder.isDelicate(text) {
            remoteOrder = HostedAsk(text: text, origin: "remote", caller: caller, hold: true)
            remoteHeldAt = ProcessInfo.processInfo.systemUptime
            let who = caller == "grok" ? "Grok" : "Claude"
            state.overlay.model.showRemoteAsk(prompt: "\(who) pide: \(text) ¿Lo hago?")
            emitRemote(outcome: "waiting", corrected: text, summary: "esperando a Dani", elapsedMs: 0)
            publish()
            return
        }
        beginRemote(text: text, caller: caller, report: true)
    }

    private func answerRemote(_ yes: Bool) {
        guard let pending = remoteOrder, let caller = pending.caller else { return }
        remoteOrder = nil
        remoteHeldAt = nil
        guard yes else {
            state.overlay.model.remoteMark = nil
            state.overlay.model.remoteAsk = nil
            emitRemote(outcome: "failed", corrected: pending.text, summary: "Dani no lo hizo.", elapsedMs: 0)
            publish()
            return
        }
        beginRemote(text: pending.text, caller: caller, report: true)
    }

    /// Clears the remote slot without telling Corner. Corner already marked the order stopped.
    private func dropRemote() {
        remoteOrder = nil
        remoteHeldAt = nil
        remoteStarted = nil
        remoteSignal = nil
        remoteLatch = RemoteLatch()
        remoteReport = false
        remoteText = ""
        remoteStep = 0
        state.overlay.model.remoteMark = nil
        state.overlay.model.remoteAsk = nil
    }

    private func noteCommand(_ line: String) {
        guard remoteStarted != nil else { return }
        remoteSignal = ProcessInfo.processInfo.systemUptime
        remoteStep += 1
        guard let encoded = HostedRemote.stepLine(text: HostedRemote.stepText(line), index: remoteStep) else { return }
        var bytes = Array((encoded + "\n").utf8)
        _ = bytes.withUnsafeMutableBytes { Darwin.write(STDOUT_FILENO, $0.baseAddress, $0.count) }
    }

    private func beginRemote(text: String, caller: String, report: Bool) {
        guard state.checkReadiness(for: .typed) == nil else {
            state.overlay.model.remoteMark = nil
            if report {
                emitRemote(outcome: "failed", corrected: text, summary: "Ghost no está listo.", elapsedMs: 0)
            }
            publish()
            return
        }
        remoteText = text
        remoteReport = report
        let now = ProcessInfo.processInfo.systemUptime
        remoteHeldAt = nil
        remoteStarted = now
        remoteSignal = now
        remoteStep = 0
        remoteLatch = RemoteLatch()
        remoteLatch.open(at: now)
        state.overlay.model.remoteAsk = nil
        state.overlay.model.remoteMark = caller == "grok" ? "de Grok" : "de Claude"
        state.ask(text)
        publish()
    }

    private func noteRemote(_ update: TaskUpdated) {
        guard remoteStarted != nil else { return }
        let now = ProcessInfo.processInfo.systemUptime
        remoteSignal = now
        guard let end = remoteLatch.note(update, orderText: remoteText, now: now) else { return }
        finishRemote(ok: end.ok, summary: end.summary)
    }

    private func finishRemote(ok: Bool, summary: String) {
        let text = remoteText
        let started = remoteStarted
        let report = remoteReport
        remoteStarted = nil
        remoteLatch = RemoteLatch()
        remoteReport = false
        remoteText = ""
        state.overlay.model.remoteMark = nil
        if report, let started {
            let elapsed = max(0, Int((ProcessInfo.processInfo.systemUptime - started) * 1000))
            emitRemote(
                outcome: ok ? "done" : "failed",
                corrected: text,
                summary: summary,
                elapsedMs: elapsed)
        }
        publish()
    }

    private func emitRemote(outcome: String, corrected: String, summary: String, elapsedMs: Int) {
        guard let line = HostedRemote.line(outcome: outcome, corrected: corrected, summary: summary, elapsedMs: elapsedMs) else { return }
        var bytes = Array((line + "\n").utf8)
        _ = bytes.withUnsafeMutableBytes { Darwin.write(STDOUT_FILENO, $0.baseAddress, $0.count) }
    }

    /// The written line joins the same path as a finished voice turn.
    /// A dictated line arrives already reviewed. Typing in the field does not.
    private func sendOrder(_ raw: String, reviewed: Bool = false, spoken: Bool = false) {
        guard let text = TypedOrder.command(raw) else { return }
        if fixingHearing && !spoken {
            let heard = lastHeard.trimmingCharacters(in: .whitespacesAndNewlines)
            if !heard.isEmpty { HearingVocab.save(heard: heard, correct: text) }
            fixingHearing = false
            state.overlay.model.appChoice = nil
        }
        state.overlay.model.hostedReply = nil
        guard allowsCapture() else { publish(); return }
        state.ask(state.overlay.model.orderText(text), reviewed: reviewed, spoken: spoken)
    }

    /// One of the two buttons. The heard word is remembered as that app.
    private func pickApp(_ name: String) {
        guard let choice = state.overlay.model.appChoice, choice.options.contains(name) else { return }
        let order = DictationFix.replacing(choice.order, heard: choice.heard, with: name)
        HearingVocab.save(heard: choice.heard, correct: name)
        fixingHearing = false
        state.overlay.model.appChoice = nil
        state.overlay.model.transcript(order)
        sendOrder(order, reviewed: true, spoken: true)
    }

    private func registerTalk() {
        talkCapture?.stop()
        talkCapture = nil
        pinHotkey = nil
        pointHotkey = nil
        guard let settings else {
            shortcutTaken = false
            if !samplingFromTalk { state.overlay.model.onSample = nil }
            return
        }
        let plan = HostedShortcuts.plan(settings)
        if plan.point == nil, !samplingFromTalk { state.overlay.model.onSample = nil }
        var taken = false
        func keep(_ made: Hotkey, shortcut: Shortcut) -> Hotkey? {
            let held = SystemShortcuts.holds(shortcut, symbolicHotKeys: AppState.symbolicHotKeys,
                                             keyboardSources: AppState.keyboardSources)
            if !made.registered || held { taken = true }
            return made.registered ? made : nil
        }
        if let raw = plan.talk, let talk = TalkShortcutPolicy.kept(raw, chosen: settings.talkShortcutChosen) {
            state.overlay.model.shortcutPrompt = false
            let capture = TalkCapture(
                shortcut: talk,
                onDown: { [weak self] in self?.talkDown() },
                onUp: { [weak self] in self?.talkUp() })
            talkCapture = capture
            if !capture.registered { taken = true }
            GhostLog.shared.write(event: "shortcut-install", fields: [
                "registered": capture.registered ? "yes" : "no",
                "macos": TalkShortcutPolicy.macOSUses(talk) ? "yes" : "no",
            ])
        } else {
            if !offeredShortcut {
                offeredShortcut = true
                state.overlay.model.shortcutPrompt = true
            }
            GhostLog.shared.write(event: "shortcut-install", fields: ["registered": "none", "macos": "no"])
        }
        if let pin = plan.pin {
            pinHotkey = keep(Hotkey(id: 4, keyCode: UInt32(pin.keyCode), modifiers: pin.carbonModifiers,
                                    down: { [weak self] in
                                        self?.state.overlay.model.reveal()
                                        self?.state.overlay.model.togglePin()
                                    }, up: {}), shortcut: pin)
        }
        if let point = plan.point {
            pointHotkey = keep(Hotkey(id: 5, keyCode: UInt32(point.keyCode), modifiers: point.carbonModifiers,
                                      down: { [weak self] in self?.pointDown() },
                                      up: { [weak self] in self?.pointUp() }), shortcut: point)
        }
        shortcutTaken = taken
    }

    /// Hold the point shortcut: mark whatever is under the pointer. Releasing it keeps the mark.
    private func pointDown() {
        state.overlay.model.reveal()
        state.overlay.model.onSample = { [weak self] point in self?.sample(at: point) }
        sample(at: Displays.pointer)
    }

    private func pointUp() {
        if !samplingFromTalk { state.overlay.model.onSample = nil }
    }

    // MARK: speech

    private func talkDown() {
        GhostLog.shared.write(event: "shortcut", fields: ["edge": "down"])
        state.overlay.model.reveal()
        if let block = listenBlock() {
            showBlock(block)
            return
        }
        state.overlay.model.clearFix()
        guard !listeningNow else { return }
        let lang = settings?.uiLanguage ?? "es"
        let mic = microphone()
        let speechAuth = HostedSpeech.authorization()
        GhostLog.shared.write(event: "permissions", fields: ["mic": mic, "speech": speechAuth])
        let ids = HostedSpeech.onDeviceIdentifiers()
        let parts = speechParts()
        if !ids.isEmpty, SpeechLocalePick.pick(language: parts.language, region: parts.region, macLanguage: parts.mac, identifiers: ids) == nil {
            showHearing("speech-language")
            return
        }
        let locale = listenLocale(ids: ids, parts: parts)
        speechProblem = nil
        dropListen = false
        fixingHearing = false
        state.overlay.model.hearingNote = nil
        state.overlay.model.writeOffer = false
        state.overlay.model.appChoice = nil
        state.overlay.model.hostedReply = nil
        speech.warm()
        let pointWhileTalking = settings.map { HostedShortcuts.plan($0).pointWhileTalking } ?? true
        let hints = InstalledApps.hints()
        let review = settings?.reviewDictation ?? true
        do {
            listenTurn += 1
            try speech.start(locale: locale, hints: hints) { [weak self] text in
                guard let self else { return }
                let shown = review
                    ? DictationFix.preview(text, names: InstalledApps.names(), vocab: HearingVocab.load(), language: lang)
                    : text
                self.state.overlay.model.transcript(shown)
            }
            listeningNow = true
            state.overlay.model.set(state: .listening)
            GhostLog.shared.write(event: "listen-start", fields: ["locale": locale.identifier])
            watchEscape()
            if pointWhileTalking {
                samplingFromTalk = true
                state.overlay.model.onSample = { [weak self] point in self?.sample(at: point) }
                sample(at: Displays.pointer)
            }
        } catch HostedSpeechError.notOnDevice {
            showHearing("speech-language")
            return
        } catch HostedSpeechError.noAudio {
            showHearing("no-audio")
            return
        } catch HostedSpeechError.noPermission {
            showHearing(microphone() == "granted" ? "speech-permission" : "mic-permission")
            return
        } catch {
            showHearing("no-audio")
            return
        }
        publish()
    }

    /// The pet stays up and says why. The button opens the fix. Ghost does not come to the front.
    private func listenBlock() -> TalkBlock? {
        let missing = settings.map { HostedGate.missingRecipients($0, extra: reportedCompanies()) } ?? []
        return TalkGate.block(
            captureAllowed: allowsCapture(),
            missing: missing,
            screen: screen(),
            microphone: microphone(),
            speech: HostedSpeech.authorization(),
            linkReady: state.status == .connected,
            screenApp: HostedResponsibility.screenRecordingAppName())
    }

    private func showBlock(_ block: TalkBlock) {
        let lang = settings?.uiLanguage ?? "es"
        state.overlay.model.showFix(
            text: TalkGate.sentence(block, language: lang),
            title: TalkGate.buttonTitle(block, language: lang))
        state.overlay.model.onFix = { [weak self] in self?.openFix(block) }
        GhostLog.shared.write(event: "talk-blocked", fields: TalkGate.logFields(block))
        publish()
    }

    private func openFix(_ block: TalkBlock) {
        switch block {
        case .consent, .notReady:
            askForGhost()
        case .screen:
            openPermission("screen")
        case .microphone:
            openPermission("microphone")
        case .speech:
            openPermission("speech")
        }
    }

    /// Corner opens Ajustes › Ghost, without scrolling away from the accept button.
    private func askForGhost() {
        tellCorner("{\"type\":\"openSettings\",\"pane\":\"freefall\",\"section\":\"freefall\"}")
    }

    private func showHearing(_ code: String, sticky: Bool = true) {
        let lang = settings?.uiLanguage ?? "es"
        if sticky {
            speechProblem = code
        }
        let line = HearingLines.sentence(code, language: lang) ?? HostedStrings.problem(code, language: lang)
        state.overlay.model.hearingNote = line
        state.overlay.model.writeOffer = true
        state.overlay.model.set(state: .error, text: "")
        GhostLog.shared.write(event: "hear-error", fields: ["code": code])
        publish()
    }

    private func speechParts() -> (language: String, region: String, mac: String) {
        let region = Locale.current.region?.identifier ?? ""
        let mac = Locale.current.language.languageCode?.identifier ?? ""
        return (settings?.language ?? "", region, mac)
    }

    private func listenLocale(ids: [String], parts: (language: String, region: String, mac: String)) -> Locale {
        if let id = SpeechLocalePick.pick(language: parts.language, region: parts.region, macLanguage: parts.mac, identifiers: ids) {
            return Locale(identifier: id)
        }
        return Locale(identifier: SpeechLocalePick.guess(language: parts.language, region: parts.region, macLanguage: parts.mac))
    }

    private func refreshSpeechLanguage() {
        let ids = HostedSpeech.onDeviceIdentifiers()
        let parts = speechParts()
        if ids.isEmpty {
            if speechProblem == "speech-language" { speechProblem = nil }
            return
        }
        if SpeechLocalePick.pick(language: parts.language, region: parts.region, macLanguage: parts.mac, identifiers: ids) == nil {
            speechProblem = "speech-language"
        } else if speechProblem == "speech-language" {
            speechProblem = nil
        }
    }

    /// Corner opens Ajustes › Ghost › Atajos. Ghost itself does not become the front app.
    private func askForShortcut() {
        tellCorner("{\"type\":\"openSettings\",\"pane\":\"freefall\",\"section\":\"freefall-shortcuts\"}")
    }

    /// Corner turns Ghost off and then tells this process to quit.
    private func askToTurnOff() {
        tellCorner("{\"type\":\"turnOff\"}")
    }

    private func tellCorner(_ line: String) {
        var bytes = Array((line + "\n").utf8)
        _ = bytes.withUnsafeMutableBytes { Darwin.write(STDOUT_FILENO, $0.baseAddress, $0.count) }
    }

    private func talkUp() {
        GhostLog.shared.write(event: "shortcut", fields: ["edge": "up"])
        if samplingFromTalk {
            samplingFromTalk = false
            state.overlay.model.onSample = nil
        }
        silenceEscape()
        if dropListen {
            dropListen = false
            listeningNow = false
            speech.cancel()
            state.overlay.model.clearTranscript()
            publish()
            return
        }
        guard listeningNow else {
            publish()
            return
        }
        listeningNow = false
        let turn = listenTurn
        let review = settings?.reviewDictation ?? true
        let model = settings?.correctionModel ?? "haiku"
        let lang = settings?.uiLanguage ?? "es"
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            let text = self?.speech.finish() ?? ""
            let outcome = DictationFix.decide(
                heard: text, names: InstalledApps.names(), vocab: HearingVocab.load(),
                language: lang, enabled: review && !text.isEmpty
            ) { order, candidates in
                ClaudeHearing.review(order: order, candidates: candidates, model: model)
            }
            DispatchQueue.main.async {
                guard let self, turn == self.listenTurn, !self.dropListen else { return }
                let heard = text.trimmingCharacters(in: .whitespacesAndNewlines)
                GhostLog.shared.write(event: "listen-end", fields: [
                    "chars": String(text.count),
                    "empty": heard.isEmpty ? "yes" : "no",
                ])
                self.lastHeard = text
                self.lastCorrectionMs = outcome.milliseconds
                if heard.isEmpty {
                    self.fixingHearing = true
                    self.speechProblem = "nothing-heard"
                    self.state.overlay.model.misheard(HostedStrings.problem("nothing-heard", language: lang))
                } else if let question = outcome.question {
                    self.fixingHearing = true
                    self.speechProblem = nil
                    self.state.overlay.model.showAppChoice(BuddyModel.AppChoice(
                        prompt: question.prompt, options: question.options, heard: question.heard, order: text))
                } else {
                    self.fixingHearing = false
                    self.speechProblem = nil
                    self.state.overlay.model.transcript(outcome.text)
                    self.sendOrder(outcome.text, reviewed: true, spoken: true)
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
        listeningNow = false
        listenTurn += 1
        samplingFromTalk = false
        silenceEscape()
        speech.cancel()
        state.overlay.model.onSample = nil
        state.overlay.model.clearPoint()
        state.overlay.model.clearTranscript()
        state.overlay.model.set(state: .idle, text: "")
        publish()
    }

    /// Option-click marks the element under the pointer and opens the type-in field.
    /// Escape clears the mark. Neither monitor swallows the click.
    private func watchPointing() {
        clickMonitor = NSEvent.addGlobalMonitorForEvents(matching: .leftMouseDown) { [weak self] event in
            self?.optionClick(event)
        }
        clickLocal = NSEvent.addLocalMonitorForEvents(matching: .leftMouseDown) { [weak self] event in
            self?.optionClick(event)
            return event
        }
        rightMonitor = NSEvent.addGlobalMonitorForEvents(matching: .rightMouseDown) { [weak self] event in
            _ = self?.mascotRightClick(event)
        }
        rightLocal = NSEvent.addLocalMonitorForEvents(matching: .rightMouseDown) { [weak self] event in
            guard let self else { return event }
            return self.mascotRightClick(event) ? nil : event
        }
        pointEscape = NSEvent.addGlobalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard event.keyCode == Keys.escapeKeyCode else { return }
            DispatchQueue.main.async { self?.state.overlay.model.clearPoint() }
        }
        pointEscapeLocal = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard event.keyCode == Keys.escapeKeyCode else { return event }
            self?.state.overlay.model.clearPoint()
            return event
        }
    }

    private func silencePointing() {
        if let clickMonitor { NSEvent.removeMonitor(clickMonitor) }
        if let clickLocal { NSEvent.removeMonitor(clickLocal) }
        if let rightMonitor { NSEvent.removeMonitor(rightMonitor) }
        if let rightLocal { NSEvent.removeMonitor(rightLocal) }
        if let pointEscape { NSEvent.removeMonitor(pointEscape) }
        if let pointEscapeLocal { NSEvent.removeMonitor(pointEscapeLocal) }
        clickMonitor = nil
        clickLocal = nil
        rightMonitor = nil
        rightLocal = nil
        pointEscape = nil
        pointEscapeLocal = nil
    }

    private func optionClick(_ event: NSEvent) {
        let flags = event.modifierFlags.intersection(.deviceIndependentFlagsMask)
        if flags.contains(.control), !flags.contains(.option), !flags.contains(.command), event.buttonNumber == 0 {
            if mascotRightClick(event) { return }
        }
        guard flags.contains(.option), !flags.contains(.command), event.buttonNumber == 0 else { return }
        let point = event.cgEvent?.location ?? Displays.pointer
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.state.overlay.model.reveal()
            self.sample(at: point)
            self.state.overlay.model.openCompose()
        }
    }

    private func sample(at point: CGPoint) {
        guard let hit = MascotPoint.hit(at: point) else { return }
        state.overlay.model.showPoint(name: hit.name, line: hit.line, frame: hit.frame)
    }

    /// Right-click, or Control-click, on the pet. True when the menu opened.
    private func mascotRightClick(_ event: NSEvent) -> Bool {
        let model = state.overlay.model
        guard model.visible, !model.concealed else { return false }
        let point = event.cgEvent?.location ?? Displays.pointer
        guard model.petContains(point) else { return false }
        if event.timestamp == lastRightAt { return true }
        lastRightAt = event.timestamp
        DispatchQueue.main.async { [weak self] in self?.popMascotMenu(at: point) }
        return true
    }

    private func menuKeys() -> MascotMenu.Keys {
        guard let settings else { return MascotMenu.Keys() }
        return MascotMenu.Keys(pin: HostedShortcuts.plan(settings).pin)
    }

    private func popMascotMenu(at quartz: CGPoint) {
        let model = state.overlay.model
        let hidden = !model.visible || model.concealed
        let menu = MascotMenu.menu(pinned: model.pinned, hidden: hidden, keys: menuKeys(),
                                   target: self, action: #selector(mascotMenuAction(_:)))
        menu.popUp(positioning: nil, at: Displays.toAppKit(quartz), in: nil)
    }

    @objc private func mascotMenuAction(_ sender: NSMenuItem) {
        guard let id = sender.representedObject as? String else { return }
        let model = state.overlay.model
        switch id {
        case "write":
            model.reveal()
            model.openCompose()
        case "pin":
            if !model.visible || model.concealed { model.reveal() }
            model.togglePin()
        case "hide":
            if model.visible && !model.concealed { model.conceal() } else { model.reveal() }
        case "shortcuts":
            askForShortcut()
        case "settings":
            askForGhost()
        case "quit":
            askToTurnOff()
        default:
            break
        }
    }

    /// The menu-bar icon while the pet is hidden on purpose. A click brings it back.
    private func syncHiddenIcon() {
        guard state.overlay.model.concealed else {
            if let hiddenIcon {
                NSStatusBar.system.removeStatusItem(hiddenIcon)
                self.hiddenIcon = nil
            }
            return
        }
        guard hiddenIcon == nil else { return }
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        item.button?.image = StatusIcon.image(running: false)
        item.button?.imagePosition = .imageOnly
        item.button?.toolTip = "Mostrar"
        item.button?.setAccessibilityLabel("Mostrar")
        item.button?.target = self
        item.button?.action = #selector(hiddenIconClicked)
        item.button?.sendAction(on: [.leftMouseUp, .rightMouseUp])
        hiddenIcon = item
    }

    @objc private func hiddenIconClicked() {
        if let event = NSApp.currentEvent, event.type == .rightMouseUp || event.modifierFlags.contains(.control) {
            popMascotMenu(at: Displays.pointer)
            return
        }
        state.overlay.model.reveal()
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

    private func requestHearingIfNeeded() {
        let mic = microphone()
        let speechAuth = HostedSpeech.authorization()
        GhostLog.shared.write(event: "permissions", fields: ["mic": mic, "speech": speechAuth])
        if mic == "not-asked" {
            guard !askedMic else { return }
            askedMic = true
            AVCaptureDevice.requestAccess(for: .audio) { [weak self] granted in
                DispatchQueue.main.async {
                    GhostLog.shared.write(event: "permission-result", fields: ["mic": granted ? "granted" : "missing"])
                    self?.requestSpeechIfNeeded()
                    self?.permissionsTick()
                }
            }
            return
        }
        requestSpeechIfNeeded()
    }

    private func requestSpeechIfNeeded() {
        guard HostedSpeech.authorization() == "not-asked", !askedSpeech else { return }
        askedSpeech = true
        speech.requestAuthorization { [weak self] granted in
            DispatchQueue.main.async {
                GhostLog.shared.write(event: "permission-result", fields: ["speech": granted ? "granted" : "missing"])
                self?.permissionsTick()
            }
        }
    }

    private func permissionsTick() {
        // Corner is gone: the helper must not stay on screen by itself.
        if getppid() == 1 { shutdown(); return }
        commitRemoteLatch()
        expireRemote()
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

    /// The 1s tick is late enough for a 3s title grace. A task that already finished is closed here.
    private func commitRemoteLatch() {
        guard remoteStarted != nil else { return }
        guard let end = remoteLatch.commit(now: ProcessInfo.processInfo.systemUptime) else { return }
        finishRemote(ok: end.ok, summary: end.summary)
    }

    /// «¿Lo hago?» dies after 5 minutes. A running order with no step and no task notice dies after 2.
    private func expireRemote() {
        let now = ProcessInfo.processInfo.systemUptime
        if remoteOrder != nil, let held = remoteHeldAt,
           let summary = RemoteDeadline.waitingSummary(since: held, now: now) {
            releaseRemote(summary: summary, stopBrain: false)
            return
        }
        if remoteStarted != nil, let signal = remoteSignal,
           let summary = RemoteDeadline.stallSummary(lastSignal: signal, now: now) {
            releaseRemote(summary: summary, stopBrain: true)
        }
    }

    private func releaseRemote(summary: String, stopBrain: Bool) {
        let text = remoteOrder?.text ?? remoteText
        let started = remoteStarted
        dropRemote()
        if stopBrain { state.stop() }
        let elapsed = started.map { max(0, Int((ProcessInfo.processInfo.systemUptime - $0) * 1000)) } ?? 0
        emitRemote(outcome: "failed", corrected: text, summary: summary, elapsedMs: elapsed)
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
            engineVersion: state.reportedBrainVersion ?? Freefall.version, lastDecisionMs: decision.ms,
            lastCorrectionMs: lastCorrectionMs)
    }

    private func required() -> [String] {
        guard let settings else { return [] }
        let base = HostedGate.requiredRecipients(
            provider: settings.provider, model: settings.model,
            jev: HostedGate.jevWanted(settings), review: settings.reviewDictation)
        return base + reportedCompanies().filter { !base.contains($0) }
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
            let message = missing == "screen-permission"
                ? TalkGate.sentence(.screen(app: HostedResponsibility.screenRecordingAppName()), language: language)
                : HostedStrings.problem(missing, language: language)
            return HostedProblem(code: "unknown", message: message)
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
        talkCapture?.stop()
        talkCapture = nil
        silenceEscape()
        silencePointing()
        if let hiddenIcon {
            NSStatusBar.system.removeStatusItem(hiddenIcon)
            self.hiddenIcon = nil
        }
        speech.cancel()
        state.overlay.model.onSample = nil
        state.overlay.hide()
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
