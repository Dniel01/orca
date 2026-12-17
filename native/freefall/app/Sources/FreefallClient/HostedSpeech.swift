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

    public init() {}

    public func supportsOnDevice(_ locale: Locale) -> Bool {
        SFSpeechRecognizer(locale: locale)?.supportsOnDeviceRecognition ?? false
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
    public func warm() {
        audioQ.sync {
            guard !engine.isRunning else { return }
            engine.prepare()
        }
    }

    /// Starts listening. Throws when this Mac cannot do `locale` on device.
    public func start(locale: Locale, partial: @escaping (String) -> Void) throws {
        try audioQ.sync {
            let turn = withLock { turns.start() }
            haltEngine()
            guard SFSpeechRecognizer.authorizationStatus() == .authorized else { throw HostedSpeechError.noPermission }
            guard let recognizer = SFSpeechRecognizer(locale: locale), recognizer.supportsOnDeviceRecognition else {
                throw HostedSpeechError.notOnDevice
            }
            let request = SFSpeechAudioBufferRecognitionRequest()
            request.requiresOnDeviceRecognition = true
            request.shouldReportPartialResults = true
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else { throw HostedSpeechError.noAudio }
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
                self?.append(buffer, turn: turn)
            }
            withLock { tapOn = true }
            engine.prepare()
            do { try engine.start() } catch {
                haltEngine()
                throw error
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

    /// Stops capture and leaves the engine prepared for the next press.
    /// Does not touch the input when the microphone was never opened.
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
        if hadTap { engine.inputNode.removeTap(onBus: 0) }
        if engine.isRunning { engine.stop() }
        engine.reset()
        engine.prepare()
    }
}
