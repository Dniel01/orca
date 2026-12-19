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

    @Test func theStatusLineUsesTheSameSentence() {
        #expect(HostedStrings.problem("nothing-heard", language: "es") == "No te oí, vuelve a intentarlo")
        #expect(HostedStrings.problem("mic-permission", language: "en") == "I don't have permission for the microphone. Allow it in Mac Settings.")
    }
}
