import AVFoundation
import Foundation
import Testing
@testable import FreefallClient

@Suite struct HostedSpeechArmTests {
    @Test func audioArmsOnlyWithPermissionAndAnInput() {
        #expect(!HostedAudioArm.allowed(microphoneAuthorized: false, inputDeviceCount: 1))
        #expect(!HostedAudioArm.allowed(microphoneAuthorized: true, inputDeviceCount: 0))
        #expect(!HostedAudioArm.allowed(microphoneAuthorized: false, inputDeviceCount: 0))
        #expect(HostedAudioArm.allowed(microphoneAuthorized: true, inputDeviceCount: 2))
    }

    /// `prepare` with no input node raises an uncaught exception. Launch calls
    /// `warm` before any grant: it has to return.
    @Test func warmAndCancelDoNotCrashWhenTheEngineIsCold() {
        let speech = HostedSpeech()
        speech.warm()
        speech.cancel()
    }

    @Test func startWithoutAGrantDoesNotCrash() throws {
        let mic = AVCaptureDevice.authorizationStatus(for: .audio) == .authorized
        guard !mic || HostedSpeech.authorization() != "granted" else { return }
        let speech = HostedSpeech()
        #expect(throws: HostedSpeechError.noPermission) {
            try speech.start(locale: Locale(identifier: "es-DO")) { _ in }
        }
    }

    @Test func anAVFAudioExceptionDoesNotKillTheProcess() {
        #expect(throws: AVFAudioError.exception) {
            try AVFAudioGuard.run {
                NSException(name: NSExceptionName("com.apple.coreaudio.avfaudio"), reason: "inputNode != nullptr", userInfo: nil).raise()
            }
        }
    }
}
