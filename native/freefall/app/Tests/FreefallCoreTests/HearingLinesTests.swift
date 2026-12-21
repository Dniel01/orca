import Testing
@testable import FreefallCore

@Suite struct HearingLinesTests {
    @Test func spanishSaysWhy() {
        #expect(HearingLines.sentence("mic-permission", language: "es") == "No tengo permiso para el micrófono: dale permiso en Ajustes del Mac")
        #expect(HearingLines.sentence("speech-permission", language: "es") == "No tengo permiso para reconocer la voz: dale permiso en Ajustes del Mac")
        #expect(HearingLines.sentence("nothing-heard", language: "es") == "No te oí, vuelve a intentarlo")
        #expect(HearingLines.sentence("speech-language", language: "es") == "Este Mac no tiene el reconocimiento de ese idioma en el dispositivo.")
        #expect(HearingLines.sentence("no-audio", language: "es") == "No llega sonido del micrófono. Vuelve a intentarlo.")
        #expect(HearingLines.sentence("ask-permission", language: "es") == "Te pido permiso para el micrófono y la voz. Cuando lo des, mantén el atajo otra vez.")
        #expect(HearingLines.sentence("nope", language: "es") == nil)
    }

    @Test func aBlockedTalkStaysVisibleAndSaysWhy() {
        let consent = TalkGate.block(
            captureAllowed: false, missing: ["Anthropic"], screen: "granted",
            microphone: "granted", speech: "granted", linkReady: true, screenApp: "Corner Ghost")
        #expect(consent == .consent(missing: ["Anthropic"]))
        let consentLine = TalkGate.sentence(consent!, language: "es")
        #expect(consentLine.contains("Ajustes"))
        #expect(!consentLine.isEmpty)
        #expect(TalkGate.logFields(consent!) == ["reason": "consent", "missing": "Anthropic"])

        let screen = TalkGate.block(
            captureAllowed: true, missing: [], screen: "not-asked",
            microphone: "granted", speech: "granted", linkReady: false, screenApp: "Corner Ghost")
        #expect(screen == .screen(app: "Corner Ghost"))
        let screenLine = TalkGate.sentence(screen!, language: "es")
        #expect(screenLine.contains("Corner Ghost"))
        #expect(screenLine.contains("Ajustes del Sistema"))
        #expect(TalkGate.logFields(screen!) == ["reason": "screen", "app": "Corner Ghost"])
        #expect(TalkGate.buttonTitle(screen!, language: "es") == "Ajustes del Sistema")

        let mic = TalkGate.block(
            captureAllowed: true, missing: [], screen: "granted",
            microphone: "missing", speech: "granted", linkReady: true, screenApp: "Corner Ghost")
        #expect(mic == .microphone)
        let speech = TalkGate.block(
            captureAllowed: true, missing: [], screen: "granted",
            microphone: "granted", speech: "missing", linkReady: true, screenApp: "Corner Ghost")
        #expect(speech == .speech)
        let waiting = TalkGate.block(
            captureAllowed: true, missing: [], screen: "granted",
            microphone: "granted", speech: "granted", linkReady: false, screenApp: "Corner Ghost")
        #expect(waiting == .notReady)
        #expect(TalkGate.block(
            captureAllowed: true, missing: [], screen: "granted",
            microphone: "granted", speech: "granted", linkReady: true, screenApp: "Corner Ghost") == nil)
    }

    @Test func theStatusLineUsesTheSameSentence() {
        #expect(HostedStrings.problem("nothing-heard", language: "es") == "No te oí, vuelve a intentarlo")
        #expect(HostedStrings.problem("mic-permission", language: "en") == "I don't have permission for the microphone. Allow it in Mac Settings.")
    }
}
