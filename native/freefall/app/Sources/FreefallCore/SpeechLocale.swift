import Foundation

/// Picks an on-device speech locale. Empty `language` means the Mac's language.
/// Underscores and hyphens are the same. Nil when that language has no model in `identifiers`.
public enum SpeechLocalePick {
    public static func normalize(_ identifier: String) -> String {
        identifier.replacingOccurrences(of: "_", with: "-")
    }

    public static func pick(language: String, region: String, macLanguage: String, identifiers: [String]) -> String? {
        let raw = language.trimmingCharacters(in: .whitespacesAndNewlines)
        let code: String
        let preferredRegion: String
        if raw.isEmpty {
            code = macLanguage
            preferredRegion = region
        } else {
            let normalized = normalize(raw)
            if let dash = normalized.firstIndex(of: "-") {
                code = String(normalized[..<dash])
                preferredRegion = String(normalized[normalized.index(after: dash)...])
            } else {
                code = normalized
                preferredRegion = region
            }
        }
        let folded = code.lowercased()
        guard !folded.isEmpty else { return nil }
        let matches = identifiers.map(normalize).filter { id in
            let lower = id.lowercased()
            return lower == folded || lower.hasPrefix(folded + "-")
        }
        guard !matches.isEmpty else { return nil }
        var ranked: [String] = []
        func add(_ id: String) {
            let lower = id.lowercased()
            if !ranked.contains(lower) { ranked.append(lower) }
        }
        if !preferredRegion.isEmpty { add(folded + "-" + preferredRegion) }
        for suffix in ["es", "mx", "us", folded] { add(folded + "-" + suffix) }
        for candidate in ranked {
            if let hit = matches.first(where: { $0.lowercased() == candidate }) { return hit }
        }
        return matches.sorted { $0.lowercased() < $1.lowercased() }.first
    }

    /// A regional id to try when the on-device list is not ready yet. Not a claim that the model exists.
    public static func guess(language: String, region: String, macLanguage: String) -> String {
        let raw = normalize(language.trimmingCharacters(in: .whitespacesAndNewlines))
        if raw.isEmpty {
            let code = macLanguage.isEmpty ? "es" : macLanguage
            let reg = region.isEmpty ? "ES" : region
            return "\(code)-\(reg)"
        }
        if raw.contains("-") { return raw }
        let reg = region.isEmpty ? "ES" : region
        return "\(raw)-\(reg)"
    }
}
