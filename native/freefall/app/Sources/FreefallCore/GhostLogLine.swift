import Foundation

/// One diagnostic line. No timestamp here: the writer adds it.
/// Values are states and lengths. Newlines are stripped so one event stays one line.
public enum GhostLogLine {
    public static let maxBytes = 1_048_576

    public static func needsRotation(byteCount: Int) -> Bool {
        byteCount >= maxBytes
    }

    public static func format(event: String, fields: [String: String]) -> String {
        let body = fields.keys.sorted().map { key in
            "\(scrub(key))=\(scrub(fields[key] ?? ""))"
        }.joined(separator: " ")
        let name = scrub(event)
        if body.isEmpty { return name }
        return name + " " + body
    }

    static func scrub(_ value: String) -> String {
        value.replacingOccurrences(of: "\n", with: " ").replacingOccurrences(of: "\r", with: " ")
    }
}
