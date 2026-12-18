import Darwin
import Foundation

/// An Objective-C exception from AVFAudio. Swift does not catch those, and
/// `prepare`, `start` and `installTap` raise them instead of throwing.
enum AVFAudioError: Error, Equatable {
    case exception
}

/// Runs audio work without letting an AVFAudio exception kill the process.
enum AVFAudioGuard {
    static func run(_ body: () throws -> Void) throws {
        try AVFAudioCatcher.run(body)
    }
}

/// `setjmp` buffer for the thread that is inside `run`.
private var avfJumpKey: pthread_key_t = {
    var key = pthread_key_t()
    pthread_key_create(&key, nil)
    return key
}()

private var avfPreviousHandler: NSUncaughtExceptionHandler?

@_silgen_name("_setjmp")
@discardableResult
private func avfSetjmp(_ env: UnsafeMutablePointer<jmp_buf>) -> Int32

@_silgen_name("_longjmp")
private func avfLongjmp(_ env: UnsafeMutablePointer<jmp_buf>, _ val: Int32) -> Never

/// Must be a real function: a closure that captures context cannot be an
/// uncaught-exception handler, and the handler has to longjmp back into `run`.
private func avfOnUncaught(_ exception: NSException) {
    if let raw = pthread_getspecific(avfJumpKey) {
        avfLongjmp(raw.assumingMemoryBound(to: jmp_buf.self), 1)
    }
    avfPreviousHandler?(exception)
}

private let avfInstallHandler: Void = {
    avfPreviousHandler = NSGetUncaughtExceptionHandler()
    NSSetUncaughtExceptionHandler(avfOnUncaught)
}()

private enum AVFAudioCatcher {
    /// `@inline(never)` so the optimizer cannot reuse the jump buffer across
    /// the two returns of `setjmp`.
    @inline(never)
    static func run(_ body: () throws -> Void) throws {
        _ = avfInstallHandler
        let env = UnsafeMutablePointer<jmp_buf>.allocate(capacity: 1)
        let old = pthread_getspecific(avfJumpKey)
        pthread_setspecific(avfJumpKey, UnsafeRawPointer(env))
        var swiftError: Error?
        let jumped: Bool
        if avfSetjmp(env) == 0 {
            do { try body() } catch { swiftError = error }
            jumped = false
        } else {
            jumped = true
        }
        pthread_setspecific(avfJumpKey, old)
        env.deallocate()
        if jumped { throw AVFAudioError.exception }
        if let swiftError { throw swiftError }
    }
}
