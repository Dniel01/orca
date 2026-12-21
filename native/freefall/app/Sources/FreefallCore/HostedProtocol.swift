import Foundation

/// One JSON line between Corner and the `--hosted` helper. stdout is only this.
public struct HostedAsk: Equatable, Sendable {
    public var text: String
    public var origin: String
    public var caller: String?
    public var hold: Bool

    public init(text: String, origin: String, caller: String?, hold: Bool) {
        self.text = text
        self.origin = origin
        self.caller = caller
        self.hold = hold
    }
}

public enum HostedMessage: Equatable, Sendable {
    case settings(HostedSettings)
    case stop
    case ask(HostedAsk)
    case openPermission(String)
    case refresh
    case quit
}

public struct HostedShortcut: Equatable, Sendable {
    public var keyCode: Int
    public var control: Bool
    public var option: Bool
    public var shift: Bool
    public var command: Bool

    public init(keyCode: Int, control: Bool, option: Bool, shift: Bool, command: Bool) {
        self.keyCode = keyCode
        self.control = control
        self.option = option
        self.shift = shift
        self.command = command
    }
}

public struct HostedSettings: Equatable, Sendable {
    public var provider: String
    public var model: String
    public var talkShortcut: HostedShortcut?
    /// True after the person picks or clears talk. A saved ⌃Space without this is the old default.
    public var talkShortcutChosen: Bool
    /// Nil until the user picks one. The pin button still works.
    public var pinShortcut: HostedShortcut?
    /// Nil until the user picks one. Holding talk then points at the element under the pointer.
    public var pointShortcut: HostedShortcut?
    public var language: String
    public var speakReplies: Bool
    public var mode: String
    public var driveConsent: Bool
    public var captureMode: String
    public var captureApp: String
    public var acceptedRecipients: [String]
    public var uiLanguage: String
    public var useJev: Bool
    public var jevKey: String
    /// When omitted, the helper reviews dictated names before acting.
    public var reviewDictation: Bool
    /// `haiku` or `sonnet`. When omitted, Haiku.
    public var correctionModel: String

    public init(provider: String, model: String, talkShortcut: HostedShortcut? = nil, language: String, speakReplies: Bool,
                mode: String, driveConsent: Bool, captureMode: String, captureApp: String, acceptedRecipients: [String],
                uiLanguage: String, useJev: Bool = true, jevKey: String = "",
                pinShortcut: HostedShortcut? = nil, pointShortcut: HostedShortcut? = nil,
                reviewDictation: Bool = true, correctionModel: String = "haiku", talkShortcutChosen: Bool = false) {
        self.provider = provider
        self.model = model
        self.talkShortcut = talkShortcut
        self.talkShortcutChosen = talkShortcutChosen
        self.pinShortcut = pinShortcut
        self.pointShortcut = pointShortcut
        self.language = language
        self.speakReplies = speakReplies
        self.mode = mode
        self.driveConsent = driveConsent
        self.captureMode = captureMode
        self.captureApp = captureApp
        self.acceptedRecipients = acceptedRecipients
        self.uiLanguage = uiLanguage
        self.useJev = useJev
        self.jevKey = jevKey
        self.reviewDictation = reviewDictation
        self.correctionModel = correctionModel == "sonnet" ? "sonnet" : "haiku"
    }
}

/// Which shortcuts to register. Pin and point stay off until chosen. A repeat of another Freefall shortcut is dropped.
public struct HostedShortcutPlan: Equatable, Sendable {
    public var talk: Shortcut?
    public var pin: Shortcut?
    public var point: Shortcut?
    /// True when no point shortcut is chosen: holding talk points at the element under the pointer.
    public var pointWhileTalking: Bool
}

public enum HostedShortcuts {
    public static func shortcut(_ raw: HostedShortcut) -> Shortcut {
        var mods = Set<Shortcut.Modifier>()
        if raw.control { mods.insert(.control) }
        if raw.option { mods.insert(.option) }
        if raw.shift { mods.insert(.shift) }
        if raw.command { mods.insert(.cmd) }
        let code = raw.keyCode < 0 ? 0 : min(raw.keyCode, Int(UInt16.max))
        return Shortcut(keyCode: UInt16(code), modifiers: mods)
    }

    public static func plan(_ settings: HostedSettings) -> HostedShortcutPlan {
        let talk = settings.talkShortcut.map(shortcut)
        let pin: Shortcut? = {
            guard let raw = settings.pinShortcut else { return nil }
            let chosen = shortcut(raw)
            if let talk, chosen == talk { return nil }
            return chosen
        }()
        let point: Shortcut? = {
            guard let raw = settings.pointShortcut else { return nil }
            let chosen = shortcut(raw)
            if let talk, chosen == talk { return nil }
            if let pin, chosen == pin { return nil }
            return chosen
        }()
        return HostedShortcutPlan(talk: talk, pin: pin, point: point, pointWhileTalking: point == nil)
    }
}

public struct HostedProblem: Equatable, Sendable {
    public var code: String
    public var message: String
    public init(code: String, message: String) {
        self.code = code
        self.message = message
    }
}

public struct HostedStatus: Equatable, Sendable {
    public var phase: String
    public var activity: String
    public var problem: HostedProblem?
    public var requiredRecipients: [String]
    public var permissions: [String: String]
    public var shortcutTaken: Bool
    public var lastResponseMs: Double?
    public var lastModelMs: Double?
    public var apps: [String]
    public var engineVersion: String
    public var lastDecisionMs: Double?
    /// How long the last dictation review took. Null when that review did not run.
    public var lastCorrectionMs: Double?

    public init(phase: String, activity: String, problem: HostedProblem?, requiredRecipients: [String],
                permissions: [String: String], shortcutTaken: Bool, lastResponseMs: Double?, lastModelMs: Double?,
                apps: [String], engineVersion: String, lastDecisionMs: Double? = nil, lastCorrectionMs: Double? = nil) {
        self.phase = phase
        self.activity = activity
        self.problem = problem
        self.requiredRecipients = requiredRecipients
        self.permissions = permissions
        self.shortcutTaken = shortcutTaken
        self.lastResponseMs = lastResponseMs
        self.lastModelMs = lastModelMs
        self.apps = apps
        self.engineVersion = engineVersion
        self.lastDecisionMs = lastDecisionMs
        self.lastCorrectionMs = lastCorrectionMs
    }

    /// One stdout line. Missing clocks and problem are JSON null.
    public func line() -> String? {
        var problemValue: Any = NSNull()
        if let problem {
            problemValue = ["code": problem.code, "message": problem.message]
        }
        let object: [String: Any] = [
            "type": "status",
            "phase": phase,
            "activity": activity,
            "problem": problemValue,
            "requiredRecipients": requiredRecipients,
            "permissions": permissions,
            "shortcutTaken": shortcutTaken,
            "lastResponseMs": lastResponseMs.map { $0 as Any } ?? NSNull(),
            "lastModelMs": lastModelMs.map { $0 as Any } ?? NSNull(),
            "lastDecisionMs": lastDecisionMs.map { $0 as Any } ?? NSNull(),
            "lastCorrectionMs": lastCorrectionMs.map { $0 as Any } ?? NSNull(),
            "apps": apps,
            "engineVersion": engineVersion,
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys]) else { return nil }
        return String(data: data, encoding: .utf8)
    }
}

public enum HostedInput: Equatable, Sendable {
    case exit
    /// Empty reason: ignore quietly (a blank line). Any other reason goes to stderr.
    case ignore(String)
    case message(HostedMessage)
}

public enum HostedEngineEffect: Equatable, Sendable {
    /// Talk key, language or spoken replies: the running engine stays.
    case keep
    /// Provider, model, or whether Jev may run: stop it and start it again.
    case restart
}

public enum HostedLink: Equatable, Sendable {
    case off, starting, ready, working, failed
}

public enum HostedLine {
    public static let malformed = "hosted: mensaje mal formado"
    public static let unknown = "hosted: mensaje desconocido"
    public static let permissionNames = ["screen", "accessibility", "microphone", "speech"]
    public static let problemCodes: Set<String> = [
        "claude-missing", "claude-signed-out", "cursor-missing", "cursor-signed-out",
        "codex-missing", "codex-signed-out", "plan-limit", "engine-failed", "jev-key-invalid", "unknown",
    ]

    /// nil is a closed stdin: the helper stops and exits.
    public static func interpret(_ line: String?) -> HostedInput {
        guard let line else { return .exit }
        let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return .ignore("") }
        guard let data = trimmed.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let type = obj["type"] as? String else { return .ignore(malformed) }
        switch type {
        case "settings":
            guard let raw = obj["settings"] as? [String: Any], let settings = HostedSettings(json: raw) else {
                return .ignore(malformed)
            }
            return .message(.settings(settings))
        case "stop": return .message(.stop)
        case "ask":
            guard let text = obj["text"] as? String else { return .ignore(malformed) }
            let origin = obj["origin"] as? String ?? "user"
            if origin == "user" {
                return .message(.ask(HostedAsk(text: text, origin: "user", caller: nil, hold: false)))
            }
            guard origin == "remote",
                  let caller = obj["caller"] as? String,
                  caller == "claude" || caller == "grok" else { return .ignore(malformed) }
            let hold = obj["hold"] as? Bool ?? false
            return .message(.ask(HostedAsk(text: text, origin: "remote", caller: caller, hold: hold)))
        case "openPermission":
            guard let name = obj["permission"] as? String, permissionNames.contains(name) else { return .ignore(malformed) }
            return .message(.openPermission(name))
        case "refresh": return .message(.refresh)
        case "quit": return .message(.quit)
        default: return .ignore(unknown)
        }
    }

    /// One line from `fd`, without the newline. nil when the stream is closed and nothing is left.
    public static func readLine(fd: Int32) -> String? {
        var bytes: [UInt8] = []
        var byte: UInt8 = 0
        while true {
            let n = Darwin.read(fd, &byte, 1)
            if n == 0 { return bytes.isEmpty ? nil : String(bytes: bytes, encoding: .utf8) }
            if n < 0 {
                if errno == EINTR { continue }
                return bytes.isEmpty ? nil : String(bytes: bytes, encoding: .utf8)
            }
            if byte == 10 { return String(decoding: bytes, as: UTF8.self) }
            if bytes.count < 1_000_000 { bytes.append(byte) }
        }
    }
}

extension HostedSettings {
    init?(json: [String: Any]) {
        guard let provider = json["provider"] as? String,
              let model = json["model"] as? String,
              let talk = Self.optionalShortcut(json, "talkShortcut"),
              let pinShortcut = Self.optionalShortcut(json, "pinShortcut"),
              let pointShortcut = Self.optionalShortcut(json, "pointShortcut"),
              let language = json["language"] as? String,
              let speakReplies = json["speakReplies"] as? Bool,
              let mode = json["mode"] as? String,
              ["background", "drive", "guide", "dry-run"].contains(mode),
              let driveConsent = json["driveConsent"] as? Bool,
              let captureMode = json["captureMode"] as? String,
              ["screen", "app"].contains(captureMode),
              let captureApp = json["captureApp"] as? String,
              let accepted = json["acceptedRecipients"] as? [String],
              let uiLanguage = json["uiLanguage"] as? String,
              ["es", "en"].contains(uiLanguage),
              ["claude-cli", "cursor-cli", "chatgpt"].contains(provider),
              let useJev = Self.flag(json, "useJev", fallback: true),
              let jevKey = Self.text(json, "jevKey"),
              let reviewDictation = Self.flag(json, "reviewDictation", fallback: true),
              let correctionModel = Self.correctionModel(json),
              let talkShortcutChosen = Self.flag(json, "talkShortcutChosen", fallback: false)
        else { return nil }
        self.init(provider: provider, model: model,
                  talkShortcut: talk,
                  language: language, speakReplies: speakReplies, mode: mode, driveConsent: driveConsent,
                  captureMode: captureMode, captureApp: captureApp, acceptedRecipients: accepted, uiLanguage: uiLanguage,
              useJev: useJev, jevKey: jevKey, pinShortcut: pinShortcut, pointShortcut: pointShortcut,
              reviewDictation: reviewDictation, correctionModel: correctionModel, talkShortcutChosen: talkShortcutChosen)
    }

    static func shortcut(from raw: [String: Any]) -> HostedShortcut? {
        guard let keyCode = HostedJSON.int(raw["keyCode"]),
              let control = raw["control"] as? Bool,
              let option = raw["option"] as? Bool,
              let shift = raw["shift"] as? Bool,
              let command = raw["command"] as? Bool else { return nil }
        return HostedShortcut(keyCode: keyCode, control: control, option: option, shift: shift, command: command)
    }

    /// Missing or JSON null means none. A present value of the wrong shape rejects the line.
    static func optionalShortcut(_ json: [String: Any], _ key: String) -> HostedShortcut?? {
        if json[key] == nil || json[key] is NSNull { return .some(nil) }
        guard let raw = json[key] as? [String: Any], let shortcut = shortcut(from: raw) else { return nil }
        return .some(shortcut)
    }

    /// Missing `useJev` means on. A present value of the wrong type rejects the line.
    static func flag(_ json: [String: Any], _ key: String, fallback: Bool) -> Bool? {
        if json[key] == nil { return fallback }
        return json[key] as? Bool
    }

    /// Missing `jevKey` means none. A present value that is not a string rejects the line.
    static func text(_ json: [String: Any], _ key: String) -> String? {
        if json[key] == nil { return "" }
        return json[key] as? String
    }

    /// Missing means Haiku. Any other string rejects the line.
    static func correctionModel(_ json: [String: Any]) -> String? {
        if json["correctionModel"] == nil { return "haiku" }
        guard let raw = json["correctionModel"] as? String, raw == "haiku" || raw == "sonnet" else { return nil }
        return raw
    }
}

enum HostedJSON {
    static func int(_ value: Any?) -> Int? {
        if let n = value as? Int { return n }
        if let n = value as? NSNumber { return n.intValue }
        return nil
    }
}

public enum HostedGate {
    public static let typeSafeCompany = "TypeSafe"

    /// Protocol id to the name stored on the provider list. nil when it is not one of the three.
    public static func appProviderName(_ id: String) -> String? {
        switch id {
        case "claude-cli": return "claude-cli"
        case "cursor-cli": return "cursor-cli"
        case "chatgpt": return ChatGPTPlan.providerName
        default: return nil
        }
    }

    public static func trimmedKey(_ settings: HostedSettings) -> String {
        settings.jevKey.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// The switch is on and a key is saved. Acceptance is separate.
    public static func jevWanted(_ settings: HostedSettings) -> Bool {
        settings.useJev && !trimmedKey(settings).isEmpty
    }

    /// Wanted, and the user has accepted TypeSafe. Only then may the engine see the key.
    public static func jevAllowed(_ settings: HostedSettings) -> Bool {
        jevWanted(settings) && settings.acceptedRecipients.contains(typeSafeCompany)
    }

    /// Keys for the engine process only. Empty unless Jev may actually run.
    public static func engineKeys(_ settings: HostedSettings) -> [String: String] {
        guard jevAllowed(settings) else { return [:] }
        return ["TYPESAFE_API_KEY": trimmedKey(settings), "FREEFALL_DECIDER": "jev"]
    }

    /// Drop the previous key from the stored copy when it changes.
    public static func retireKey(_ previous: inout HostedSettings?, _ next: HostedSettings) {
        if var old = previous, old.jevKey != next.jevKey {
            old.jevKey = ""
            previous = old
        }
    }

    /// Companies that would receive data with these settings. No API key is assumed.
    /// `review` adds Anthropic: the dictation check talks to Claude even when the planner is someone else.
    public static func requiredRecipients(provider: String, model: String, jev: Bool = false, review: Bool = false) -> [String] {
        guard let name = appProviderName(provider) else { return [] }
        let trimmed = model.trimmingCharacters(in: .whitespacesAndNewlines)
        var names = Disclosure.recipients(provider: name, model: trimmed.isEmpty ? nil : trimmed, liveProvider: nil, openAIKey: false)
        if review, let anthropic = Disclosure.company(vendor: "claude"), !names.contains(anthropic) {
            names.append(anthropic)
        }
        if jev, !names.contains(typeSafeCompany) { names.append(typeSafeCompany) }
        return names
    }

    /// Companies a connected brain named. On-device speech and a local decider add nobody.
    public static func reportedCompanies(_ specs: [String]) -> [String] {
        var out: [String] = []
        for spec in specs {
            if spec == Disclosure.unknownSpeechSpec { continue }
            guard let name = Disclosure.recipient(spec: spec), !out.contains(name) else { continue }
            out.append(name)
        }
        return out
    }

    /// True only when every required company is in `acceptedRecipients`. Nothing is captured before that.
    public static func allowsCapture(_ settings: HostedSettings, extra: [String] = []) -> Bool {
        let need = neededRecipients(settings, extra: extra)
        guard !need.isEmpty else { return false }
        return Set(need).isSubset(of: Set(settings.acceptedRecipients))
    }

    /// Names still missing from `acceptedRecipients`. Company names only.
    public static func missingRecipients(_ settings: HostedSettings, extra: [String] = []) -> [String] {
        neededRecipients(settings, extra: extra).filter { !settings.acceptedRecipients.contains($0) }
    }

    private static func neededRecipients(_ settings: HostedSettings, extra: [String]) -> [String] {
        var need = requiredRecipients(
            provider: settings.provider, model: settings.model,
            jev: jevWanted(settings), review: settings.reviewDictation)
        for name in extra where !need.contains(name) { need.append(name) }
        return need
    }

    public static func engineEffect(from old: HostedSettings, to new: HostedSettings) -> HostedEngineEffect {
        if old.provider != new.provider || old.model != new.model { return .restart }
        if engineKeys(old) != engineKeys(new) { return .restart }
        return .keep
    }

    /// `needs-consent` wins over a live link: no capture and no send.
    public static func phase(captureAllowed: Bool, permissionsReady: Bool, link: HostedLink) -> String {
        if !captureAllowed { return "needs-consent" }
        if !permissionsReady { return "off" }
        switch link {
        case .off: return "off"
        case .starting: return "starting"
        case .ready: return "ready"
        case .working: return "working"
        case .failed: return "error"
        }
    }
}

public enum HostedDecision {
    /// The engine's decision note. Only the two known fields come back; anything else is ignored.
    public static func read(_ data: Data) -> (ms: Double?, problem: String?) {
        guard let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return (nil, nil)
        }
        var ms: Double?
        if let number = obj["lastDecisionMs"] as? Double, number.isFinite, number >= 0 {
            ms = number
        } else if let number = obj["lastDecisionMs"] as? Int, number >= 0 {
            ms = Double(number)
        }
        let problem = obj["problem"] as? String == "jev-key-invalid" ? "jev-key-invalid" : nil
        return (ms, problem)
    }

    public static func readFile(_ path: String) -> (ms: Double?, problem: String?) {
        guard let attrs = try? FileManager.default.attributesOfItem(atPath: path),
              let size = (attrs[.size] as? NSNumber)?.intValue,
              size > 0, size <= 4096,
              let data = FileManager.default.contents(atPath: path) else {
            return (nil, nil)
        }
        return read(data)
    }
}
