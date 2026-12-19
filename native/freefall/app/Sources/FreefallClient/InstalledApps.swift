import AppKit
import Foundation
import FreefallCore

/// Installed apps, including folders inside the usual application folders.
/// The list stays on this Mac. A scan is reused for about 30 seconds.
public enum InstalledApps {
    private struct App {
        var name: String
        var modified: Date
    }

    private static let lock = NSLock()
    private static var cache: (Date, [App])?

    public static func names() -> [String] {
        load().map(\.name)
    }

    /// Names for the recognizer: Dani's words, then apps in use, then recent ones.
    public static func hints() -> [String] {
        let apps = load()
        let running = NSWorkspace.shared.runningApplications.compactMap(\.localizedName)
        let recent = apps.sorted { $0.modified > $1.modified }.map(\.name)
        return SpeechHints.choose(running: running, recent: recent, others: apps.map(\.name),
                                   vocab: HearingVocab.correctNames())
    }

    private static func load() -> [App] {
        lock.lock()
        defer { lock.unlock() }
        if let cache, Date().timeIntervalSince(cache.0) < 30 { return cache.1 }
        let found = scan()
        cache = (Date(), found)
        return found
    }

    private static func scan() -> [App] {
        let home = FileManager.default.homeDirectoryForCurrentUser
        let roots = [
            URL(fileURLWithPath: "/Applications", isDirectory: true),
            URL(fileURLWithPath: "/System/Applications", isDirectory: true),
            home.appendingPathComponent("Applications", isDirectory: true),
        ]
        var found: [App] = []
        var seen = Set<String>()
        let keys: Set<URLResourceKey> = [.contentModificationDateKey]
        for root in roots {
            guard let walker = FileManager.default.enumerator(
                at: root, includingPropertiesForKeys: Array(keys), options: [.skipsHiddenFiles]) else { continue }
            for case let url as URL in walker {
                guard url.pathExtension == "app" else { continue }
                walker.skipDescendants()
                let name = url.deletingPathExtension().lastPathComponent
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                let key = Hearing.fold(name)
                guard !name.isEmpty, !seen.contains(key) else { continue }
                seen.insert(key)
                let date = (try? url.resourceValues(forKeys: keys).contentModificationDate) ?? .distantPast
                found.append(App(name: name, modified: date))
            }
        }
        return found
    }
}
