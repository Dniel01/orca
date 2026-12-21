import AppKit
import Darwin
import Foundation

/// `--hosted` becomes its own responsible process once, keeping the same PID
/// so Corner's child is the process macOS asks for permissions.
enum HostedResponsibility {
    static let marker = "CORNER_FREEFALL_SELF_RESPONSIBLE"

    private struct API {
        typealias ResponsiblePid = @convention(c) (pid_t) -> pid_t
        typealias SetDisclaim = @convention(c) (UnsafeMutablePointer<posix_spawnattr_t?>, Bool) -> Int32
        let isSelfResponsible: Bool
        let setDisclaim: SetDisclaim

        static func resolve() -> API? {
            let handle = UnsafeMutableRawPointer(bitPattern: -2)
            guard let responsible = dlsym(handle, "responsibility_get_pid_responsible_for_pid"),
                  let disclaim = dlsym(handle, "responsibility_spawnattrs_setdisclaim") else { return nil }
            let pid = getpid()
            let owner = unsafeBitCast(responsible, to: ResponsiblePid.self)(pid)
            return API(isSelfResponsible: owner == pid, setDisclaim: unsafeBitCast(disclaim, to: SetDisclaim.self))
        }
    }

    /// No-op unless this launch is `--hosted`. One re-exec, then the marker stops a loop.
    static func relaunchOnce() {
        guard CommandLine.arguments.contains("--hosted") else { return }
        guard getenv(marker) == nil else { return }
        guard let api = API.resolve() else {
            fail("hosted: no se pudo separar el proceso")
        }
        if api.isSelfResponsible { return }
        setenv(marker, "1", 1)
        var attributes: posix_spawnattr_t?
        posix_spawnattr_init(&attributes)
        posix_spawnattr_setflags(&attributes, Int16(POSIX_SPAWN_SETEXEC))
        _ = api.setDisclaim(&attributes, true)
        let path = strdup(Bundle.main.executablePath ?? CommandLine.arguments[0])
        let status = posix_spawn(nil, path, nil, &attributes, CommandLine.unsafeArgv, environ)
        posix_spawnattr_destroy(&attributes)
        free(path)
        // SETEXEC does not return when it works. A failure exits once: no second try.
        fail("hosted: no se pudo relanzar el proceso (\(status))")
    }

    /// The app macOS asks for Screen Recording. Self-responsible Ghost is "Corner Ghost"; a parent would be that app.
    static func screenRecordingAppName() -> String {
        let pid = getpid()
        let owner = responsiblePid(of: pid)
        if owner == 0 || owner == pid { return ownDisplayName() }
        return NSRunningApplication(processIdentifier: owner)?.localizedName ?? "Corner"
    }

    private static func responsiblePid(of pid: pid_t) -> pid_t {
        let handle = UnsafeMutableRawPointer(bitPattern: -2)
        guard let symbol = dlsym(handle, "responsibility_get_pid_responsible_for_pid") else { return pid }
        typealias ResponsiblePid = @convention(c) (pid_t) -> pid_t
        return unsafeBitCast(symbol, to: ResponsiblePid.self)(pid)
    }

    private static func ownDisplayName() -> String {
        let bundle = Bundle.main
        if let name = bundle.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String, !name.isEmpty {
            return name
        }
        if let name = bundle.object(forInfoDictionaryKey: "CFBundleName") as? String, !name.isEmpty {
            return name
        }
        return "Corner Ghost"
    }

    /// stderr, then a hard exit. `_exit` skips handlers so this cannot start again.
    private static func fail(_ message: String) -> Never {
        fputs(message + "\n", stderr)
        fflush(stderr)
        _exit(70)
    }
}
