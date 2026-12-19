import Foundation
import FreefallCore

/// `~/Library/Logs/Freefall/ghost.log`, rotated at 1 MB. Write failures are ignored.
/// Callers pass states and lengths only.
final class GhostLog: @unchecked Sendable {
    static let shared = GhostLog()

    private let queue = DispatchQueue(label: "com.stablyai.orca.freefall.ghost-log")
    private let fileURL: URL
    private let rotatedURL: URL

    init(directory: URL? = nil) {
        let folder = directory ?? FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Logs/Freefall", isDirectory: true)
        fileURL = folder.appendingPathComponent("ghost.log")
        rotatedURL = folder.appendingPathComponent("ghost.log.1")
    }

    func write(event: String, fields: [String: String]) {
        let stamp = ISO8601DateFormatter().string(from: Date())
        let line = stamp + " " + GhostLogLine.format(event: event, fields: fields) + "\n"
        let fileURL = self.fileURL
        let rotatedURL = self.rotatedURL
        queue.async {
            do {
                try FileManager.default.createDirectory(at: fileURL.deletingLastPathComponent(), withIntermediateDirectories: true)
                if FileManager.default.fileExists(atPath: fileURL.path),
                   let size = (try FileManager.default.attributesOfItem(atPath: fileURL.path)[.size] as? NSNumber)?.intValue,
                   GhostLogLine.needsRotation(byteCount: size) {
                    if FileManager.default.fileExists(atPath: rotatedURL.path) {
                        try FileManager.default.removeItem(at: rotatedURL)
                    }
                    try FileManager.default.moveItem(at: fileURL, to: rotatedURL)
                }
                let data = Data(line.utf8)
                if FileManager.default.fileExists(atPath: fileURL.path) {
                    let handle = try FileHandle(forWritingTo: fileURL)
                    defer { try? handle.close() }
                    try handle.seekToEnd()
                    try handle.write(contentsOf: data)
                } else {
                    try data.write(to: fileURL)
                }
            } catch {
                return
            }
        }
    }
}
