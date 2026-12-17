import Foundation

/// One JSON line between Corner and the `--hosted` helper. stdout is only this.
public enum HostedMessage: Equatable, Sendable {
    case settings(HostedSettings)
    case stop
    case ask(String)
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
    public var talkShortcut: HostedShortcut
    public var language: String
    public var speakReplies: Bool
    public var mode: String
    public var driveConsent: Bool
    public var captureMode: String
    public var captureApp: String
    public var acceptedRecipients: [String]
    public var uiLanguage: String

    public init(provider: String, model: String, talkShortcut: HostedShortcut, language: String, speakReplies: Bool,
                mode: String, driveConsent: Bool, captureMode: String, captureApp: String, acceptedRecipients: [String],
                uiLanguage: String) {
        self.provider = provider
        self.model = model
        self.talkShortcut = talkShortcut
        self.language = language
        self.speakReplies = speakReplies
        self.mode = mode
        self.driveConsent = driveConsent
        self.captureMode = captureMode
        self.captureApp = captureApp
        self.acceptedRecipients = acceptedRecipients
        self.uiLanguage = uiLanguage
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

    public init(phase: String, activity: String, problem: HostedProblem?, requiredRecipients: [String],
                permissions: [String: String], shortcutTaken: Bool, lastResponseMs: Double?, lastModelMs: Double?,
                apps: [String], engineVersion: String) {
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
    /// Provider or model: stop it and start it again.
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
        "codex-missing", "codex-signed-out", "plan-limit", "engine-failed", "unknown",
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
            return .message(.ask(text))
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
              let talk = json["talkShortcut"] as? [String: Any],
              let keyCode = HostedJSON.int(talk["keyCode"]),
              let control = talk["control"] as? Bool,
              let option = talk["option"] as? Bool,
              let shift = talk["shift"] as? Bool,
              let command = talk["command"] as? Bool,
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
              ["claude-cli", "cursor-cli", "chatgpt"].contains(provider)
        else { return nil }
        self.init(provider: provider, model: model,
                  talkShortcut: HostedShortcut(keyCode: keyCode, control: control, option: option, shift: shift, command: command),
                  language: language, speakReplies: speakReplies, mode: mode, driveConsent: driveConsent,
                  captureMode: captureMode, captureApp: captureApp, acceptedRecipients: accepted, uiLanguage: uiLanguage)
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
    /// Protocol id to the name stored on the provider list. nil when it is not one of the three.
    public static func appProviderName(_ id: String) -> String? {
        switch id {
        case "claude-cli": return "claude-cli"
        case "cursor-cli": return "cursor-cli"
        case "chatgpt": return ChatGPTPlan.providerName
        default: return nil
        }
    }

    /// Companies that would receive data with these settings. No API key is assumed.
    public static func requiredRecipients(provider: String, model: String) -> [String] {
        guard let name = appProviderName(provider) else { return [] }
        let trimmed = model.trimmingCharacters(in: .whitespacesAndNewlines)
        return Disclosure.recipients(provider: name, model: trimmed.isEmpty ? nil : trimmed, liveProvider: nil, openAIKey: false)
    }

    /// True only when every required company is in `acceptedRecipients`. Nothing is captured before that.
    public static func allowsCapture(_ settings: HostedSettings, extra: [String] = []) -> Bool {
        var need = requiredRecipients(provider: settings.provider, model: settings.model)
        for name in extra where !need.contains(name) { need.append(name) }
        guard !need.isEmpty else { return false }
        return Set(need).isSubset(of: Set(settings.acceptedRecipients))
    }

    public static func engineEffect(from old: HostedSettings, to new: HostedSettings) -> HostedEngineEffect {
        if old.provider != new.provider || old.model != new.model { return .restart }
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
