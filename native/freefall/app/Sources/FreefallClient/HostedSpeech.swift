import AVFoundation
import Foundation
import Speech

public enum HostedSpeechError: Error, Equatable {
    case notOnDevice
    case noPermission
    case noAudio
}

/// When to stop waiting after the talk key comes up. Partial text that sits
/// still for 120 ms returns at once. Empty text waits longer, up to 600 ms.
public enum HostedSpeechPace {
    public static let stable: TimeInterval = 0.12
    public static let withText: TimeInterval = 0.45
    public static let empty: TimeInterval = 0.60

    public static func shouldReturn(text: String, elapsed: TimeInterval, unchangedFor: TimeInterval) -> Bool {
        if text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return elapsed >= empty }
        return unchangedFor >= stable || elapsed >= withText
    }
}

/// The microphone graph may be prepared only when listening is allowed and
/// an input device is actually there. Otherwise `AVAudioEngine.prepare`
/// raises and the process dies.
enum HostedAudioArm {
    static func allowed(microphoneAuthorized: Bool, inputDeviceCount: Int) -> Bool {
        microphoneAuthorized && inputDeviceCount > 0
    }
}

/// One press is one take. A newer take makes the previous result unusable.
public struct HostedSpeechTurn: Equatable, Sendable {
    public private(set) var id = 0
    public init() {}
    public mutating func start() -> Int {
        id += 1
        return id
    }
    public func isCurrent(_ turn: Int) -> Bool { id == turn }
}

/// Apple speech on this Mac, while the talk key is held. Partial results come
/// as the person speaks. Never falls back to Apple's servers.
public final class HostedSpeech: @unchecked Sendable {
    private let lock = NSLock()
    private let audioQ = DispatchQueue(label: "com.stablyai.orca.freefall.hosted-speech")
    private let engine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var tapOn = false
    private var latest = ""
    private var finalTurn: Int?
    private var turns = HostedSpeechTurn()
    /// True after a successful `prepare`. Stays false when the microphone
    /// is off or no input device exists, so nothing touches the engine.
    private var armed = false

    public init() {}

    public func supportsOnDevice(_ locale: Locale) -> Bool {
        SFSpeechRecognizer(locale: locale)?.supportsOnDeviceRecognition ?? false
    }

    /// Locale identifiers this Mac can recognize without sending audio away.
    public static func onDeviceIdentifiers() -> [String] {
        SFSpeechRecognizer.supportedLocales().compactMap { locale in
            guard SFSpeechRecognizer(locale: locale)?.supportsOnDeviceRecognition == true else { return nil }
            return locale.identifier.replacingOccurrences(of: "_", with: "-")
        }
    }

    public static func authorization() -> String {
        switch SFSpeechRecognizer.authorizationStatus() {
        case .authorized: return "granted"
        case .notDetermined: return "not-asked"
        default: return "missing"
        }
    }

    public func requestAuthorization(_ done: @escaping (Bool) -> Void) {
        SFSpeechRecognizer.requestAuthorization { done($0 == .authorized) }
    }

    /// Allocates the audio graph without starting it, so the first word is not
    /// lost to setup. The microphone stays off until `start` (no orange dot).
    /// No permission, or no input device: does nothing. Touching `inputNode`
    /// before the grant can hang, and `prepare` before that node exists raises.
    public func warm() {
        audioQ.sync { armEngine() }
    }

    /// Starts listening. Throws when this Mac cannot do `locale` on device.
    public func start(locale: Locale, hints: [String] = [], partial: @escaping (String) -> Void) throws {
        try audioQ.sync {
            let turn = withLock { turns.start() }
            haltEngine()
            guard SFSpeechRecognizer.authorizationStatus() == .authorized else { throw HostedSpeechError.noPermission }
            let authorized = Self.microphoneAuthorized
            let inputs = authorized ? Self.inputDeviceCount() : 0
            guard HostedAudioArm.allowed(microphoneAuthorized: authorized, inputDeviceCount: inputs) else {
                throw authorized ? HostedSpeechError.noAudio : HostedSpeechError.noPermission
            }
            guard let recognizer = SFSpeechRecognizer(locale: locale), recognizer.supportsOnDeviceRecognition else {
                throw HostedSpeechError.notOnDevice
            }
            let request = SFSpeechAudioBufferRecognitionRequest()
            request.requiresOnDeviceRecognition = true
            request.shouldReportPartialResults = true
            if !hints.isEmpty { request.contextualStrings = hints }
            do {
                try AVFAudioGuard.run {
                    let input = self.engine.inputNode
                    let format = MicStreamer.tapFormat(hardware: input.inputFormat(forBus: 0), node: input.outputFormat(forBus: 0))
                    guard format.sampleRate > 0, format.channelCount > 0 else { throw HostedSpeechError.noAudio }
                    input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
                        self?.append(buffer, turn: turn)
                    }
                    self.withLock { self.tapOn = true }
                    self.engine.prepare()
                    try self.engine.start()
                    self.armed = true
                }
            } catch {
                haltEngine()
                throw error is AVFAudioError ? HostedSpeechError.noAudio : error
            }
            let still = withLock { () -> Bool in
                guard turns.isCurrent(turn) else { return false }
                self.request = request
                return true
            }
            guard still else {
                haltEngine()
                return
            }
            let task = recognizer.recognitionTask(with: request) { [weak self] result, _ in
                guard let self, let text = result?.bestTranscription.formattedString else { return }
                let isFinal = result?.isFinal ?? false
                let current = self.withLock { () -> Bool in
                    guard self.turns.isCurrent(turn) else { return false }
                    self.latest = text
                    if isFinal { self.finalTurn = turn }
                    return true
                }
                guard current else { return }
                DispatchQueue.main.async { partial(text) }
            }
            withLock { self.task = task }
        }
    }

    /// Ends this take. A newer `start` or `cancel` makes this return "".
    public func finish() -> String {
        let turn = withLock { turns.id }
        audioQ.sync {
            let request = withLock { () -> SFSpeechAudioBufferRecognitionRequest? in
                turns.isCurrent(turn) ? self.request : nil
            }
            request?.endAudio()
        }
        let started = Date()
        var seen = withLock { latest }
        var changedAt = started
        while true {
            let now = Date()
            let snap = withLock { (turns.id, latest, finalTurn) }
            if snap.0 != turn { return "" }
            if snap.2 == turn { seen = snap.1; break }
            if snap.1 != seen {
                seen = snap.1
                changedAt = now
            }
            let elapsed = now.timeIntervalSince(started)
            if HostedSpeechPace.shouldReturn(text: seen, elapsed: elapsed, unchangedFor: now.timeIntervalSince(changedAt)) {
                break
            }
            Thread.sleep(forTimeInterval: 0.02)
        }
        let text = audioQ.sync { () -> String in
            let kept = withLock { () -> String? in
                guard turns.isCurrent(turn) else { return nil }
                return latest
            }
            guard let kept else { return "" }
            haltEngine()
            return kept
        }
        return text.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    public func cancel() {
        audioQ.sync {
            withLock { _ = turns.start() }
            haltEngine()
        }
    }

    private func append(_ buffer: AVAudioPCMBuffer, turn: Int) {
        let request = withLock { () -> SFSpeechAudioBufferRecognitionRequest? in
            turns.isCurrent(turn) ? self.request : nil
        }
        request?.append(buffer)
    }

    private func withLock<T>(_ body: () -> T) -> T {
        lock.lock()
        defer { lock.unlock() }
        return body()
    }

    /// Stops capture and leaves the engine prepared for the next press,
    /// but only when the microphone is still allowed. Does not touch the
    /// input when it was never opened.
    /// Call on `audioQ` only. Does not take `lock` across `engine.stop()`.
    private func haltEngine() {
        let (hadTap, request, task) = withLock { () -> (Bool, SFSpeechAudioBufferRecognitionRequest?, SFSpeechRecognitionTask?) in
            let had = tapOn
            tapOn = false
            let request = self.request
            let task = self.task
            self.request = nil
            self.task = nil
            latest = ""
            finalTurn = nil
            return (had, request, task)
        }
        request?.endAudio()
        task?.cancel()
        if hadTap {
            try? AVFAudioGuard.run { self.engine.inputNode.removeTap(onBus: 0) }
        }
        if engine.isRunning {
            try? AVFAudioGuard.run { self.engine.stop() }
        }
        try? AVFAudioGuard.run { self.engine.reset() }
        armed = false
        armEngine()
    }

    /// Touches the input node, then prepares. Both can raise. No-op without
    /// a granted microphone and a real input device. Call on `audioQ` only.
    private func armEngine() {
        guard !armed, !engine.isRunning else { return }
        let authorized = Self.microphoneAuthorized
        let inputs = authorized ? Self.inputDeviceCount() : 0
        guard HostedAudioArm.allowed(microphoneAuthorized: authorized, inputDeviceCount: inputs) else { return }
        var prepared = false
        do {
            try AVFAudioGuard.run {
                let input = self.engine.inputNode
                let format = input.outputFormat(forBus: 0)
                guard format.sampleRate > 0, format.channelCount > 0 else { return }
                self.engine.prepare()
                prepared = true
            }
        } catch {
            prepared = false
        }
        armed = prepared
    }

    private static var microphoneAuthorized: Bool {
        AVCaptureDevice.authorizationStatus(for: .audio) == .authorized
    }

    /// Listing inputs does not open the microphone.
    private static func inputDeviceCount() -> Int {
        CoreAudioInputs().inputDevices().count
    }
}
