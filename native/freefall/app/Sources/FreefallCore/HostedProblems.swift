import Foundation

/// Turns a brain note into the status `code` Corner already knows.
/// A bare "plan" is not a plan limit: that needs a limit, a quota, or used-up usage.
public enum HostedProblems {
    public static let accountOrPlan: Set<String> = [
        "claude-missing", "claude-signed-out", "cursor-missing", "cursor-signed-out",
        "codex-missing", "codex-signed-out", "plan-limit",
    ]

    public static func engineCode(_ note: String) -> String {
        for code in HostedLine.problemCodes.sorted() where note.contains(code) { return code }
        let lower = note.lowercased()
        if let vendor = vendorCode(lower) { return vendor }
        if isPlanLimit(lower) { return "plan-limit" }
        return "engine-failed"
    }

    /// Account or plan code for a task error. nil: Settings should not hear about it.
    public static func settingsCode(_ note: String) -> String? {
        let code = engineCode(note)
        return accountOrPlan.contains(code) ? code : nil
    }

    /// The note Settings may still show. A good answer, or a new provider, drops it.
    public static func keepNote(answer: String?, isProblem: Bool, providerChanged: Bool) -> String? {
        if providerChanged || !isProblem { return nil }
        return answer
    }

    private static func vendorCode(_ lower: String) -> String? {
        for (word, id) in [("claude", "claude"), ("cursor", "cursor"), ("codex", "codex")] where lower.contains(word) {
            if isMissing(lower) { return "\(id)-missing" }
            if isSignedOut(lower) { return "\(id)-signed-out" }
        }
        return nil
    }

    private static func isMissing(_ lower: String) -> Bool {
        lower.contains("not found") || lower.contains("no such") || lower.contains("could not find")
            || lower.contains("can't find") || lower.contains("cannot find")
    }

    private static func isSignedOut(_ lower: String) -> Bool {
        lower.contains("not signed") || lower.contains("signed out") || lower.contains("sign in")
            || lower.contains("not logged") || lower.contains("login")
    }

    /// Limit, quota, or usage that ran out. The word "plan" by itself is not enough.
    private static func isPlanLimit(_ lower: String) -> Bool {
        if lower.contains("quota") || lower.contains("cuota") { return true }
        if lower.contains("límite") { return true }
        if lower.range(of: #"(?<![a-z])limite(?![a-z])"#, options: .regularExpression) != nil { return true }
        if lower.contains("rate limit") || lower.contains("rate-limit") { return true }
        if lower.contains("usage limit") || lower.contains("usage-limit") { return true }
        if lower.contains("plan limit") || lower.contains("plan-limit") { return true }
        if lower.contains("limit reached") { return true }
        if lower.contains("out of extra usage") { return true }
        let usage = lower.contains("usage") || lower.contains("uso")
        let spent = lower.contains("exhaust") || lower.contains("agot")
        return usage && spent
    }
}

/// Clocks for one `--hosted` session. `lastModelMs` is the engine's figure for
/// the latest request, and the request closes when that figure arrives.
public struct HostedClocks: Equatable, Sendable {
    public var modelOpen = false
    public private(set) var lastResponseMs: Double?
    public private(set) var lastModelMs: Double?
    private var askedAt: TimeInterval?
    private var releasedAt: TimeInterval?
    private var responseOpen = false

    public init() {}

    public mutating func beat(_ kind: String, value: Double?, now: TimeInterval) {
        switch kind {
        case "asked":
            askedAt = now
            modelOpen = true
            if releasedAt == nil {
                releasedAt = now
                responseOpen = true
            }
        case "released":
            releasedAt = now
            responseOpen = true
        case "answer":
            noteResponse(now)
            if modelOpen, let askedAt {
                lastModelMs = (now - askedAt) * 1000
                modelOpen = false
            }
        case "action":
            noteResponse(now)
        case "model":
            if modelOpen, let value {
                lastModelMs = value
                modelOpen = false
            }
        default:
            break
        }
    }

    private mutating func noteResponse(_ now: TimeInterval) {
        guard responseOpen, let releasedAt else { return }
        lastResponseMs = (now - releasedAt) * 1000
        responseOpen = false
    }
}
