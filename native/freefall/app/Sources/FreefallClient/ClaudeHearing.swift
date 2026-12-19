import Foundation
import FreefallCore

/// One short `claude` call when a dictated name is still in doubt.
/// The prompt carries only that order and its few candidates.
public enum ClaudeHearing {
    private static let lock = NSLock()
    private static var binary: String?

    public static func review(order: String, candidates: [String], model: String) -> String? {
        guard let binary = find() else { return nil }
        let chosen = model == "sonnet" ? "sonnet" : "haiku"
        let names = candidates.prefix(Hearing.maxCandidates).joined(separator: ", ")
        let prompt = """
        Corrige solo los nombres mal oídos de esta orden. Responde con una sola línea: la orden corregida.
        Orden: \(order)
        Candidatos: \(names)
        No expliques nada.
        """
        let process = Process()
        process.executableURL = URL(fileURLWithPath: binary)
        process.arguments = [
            "-p", "--model", chosen, "--tools", "",
            "--strict-mcp-config", "--setting-sources", "",
            "--no-session-persistence", prompt,
        ]
        process.currentDirectoryURL = FileManager.default.temporaryDirectory
        process.environment = childEnv(binary: binary)
        let out = Pipe()
        process.standardOutput = out
        process.standardError = FileHandle.nullDevice
        do { try process.run() } catch { return nil }
        let deadline = Date().addingTimeInterval(12)
        while process.isRunning && Date() < deadline {
            Thread.sleep(forTimeInterval: 0.05)
        }
        if process.isRunning {
            process.terminate()
            return nil
        }
        guard process.terminationStatus == 0 else { return nil }
        let data = out.fileHandleForReading.readDataToEndOfFile()
        let line = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return line.isEmpty ? nil : line
    }

    private static func find() -> String? {
        lock.lock()
        defer { lock.unlock() }
        if let binary { return binary }
        let env = ProcessInfo.processInfo.environment
        if let set = env["FREEFALL_CLAUDE_BIN"], FileManager.default.isExecutableFile(atPath: set) {
            binary = set
            return set
        }
        let which = Process()
        which.executableURL = URL(fileURLWithPath: "/usr/bin/which")
        which.arguments = ["claude"]
        let out = Pipe()
        which.standardOutput = out
        which.standardError = FileHandle.nullDevice
        which.environment = env
        guard (try? which.run()) != nil else { return nil }
        which.waitUntilExit()
        guard which.terminationStatus == 0 else { return nil }
        let path = String(data: out.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8)?
            .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        guard !path.isEmpty, FileManager.default.isExecutableFile(atPath: path) else { return nil }
        binary = path
        return path
    }

    private static func childEnv(binary: String) -> [String: String] {
        let env = ProcessInfo.processInfo.environment
        let keep: Set<String> = ["HOME", "USER", "LOGNAME", "LANG", "TMPDIR", "PATH", "SHELL"]
        var out: [String: String] = [:]
        for (key, value) in env where (keep.contains(key) || key.hasPrefix("LC_"))
            && !key.hasPrefix("ANTHROPIC_") && !key.hasPrefix("CLAUDE_API_") {
            out[key] = value
        }
        let folder = URL(fileURLWithPath: binary).deletingLastPathComponent().path
        if var path = out["PATH"], !path.split(separator: ":").contains(Substring(folder)) {
            path = folder + ":" + path
            out["PATH"] = path
        } else if out["PATH"] == nil {
            out["PATH"] = folder
        }
        out["MAX_THINKING_TOKENS"] = "0"
        return out
    }
}
