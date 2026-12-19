import Foundation

/// One plain sentence for a missed listen. The write button is a second choice, not the only one.
public enum HearingLines {
    public static func sentence(_ code: String, language: String) -> String? {
        let english = language == "en"
        switch code {
        case "mic-permission":
            return english
                ? "I don't have permission for the microphone. Allow it in Mac Settings."
                : "No tengo permiso para el micrófono: dale permiso en Ajustes del Mac"
        case "speech-permission":
            return english
                ? "I don't have permission to recognize speech. Allow it in Mac Settings."
                : "No tengo permiso para reconocer la voz: dale permiso en Ajustes del Mac"
        case "nothing-heard":
            return english
                ? "I didn't hear you. Try again."
                : "No te oí, vuelve a intentarlo"
        case "speech-language":
            return english
                ? "This Mac does not have on-device recognition for that language."
                : "Este Mac no tiene el reconocimiento de ese idioma en el dispositivo."
        case "no-audio":
            return english
                ? "No sound is coming from the microphone. Try again."
                : "No llega sonido del micrófono. Vuelve a intentarlo."
        case "ask-permission":
            return english
                ? "I need permission for the microphone and for speech. When you allow it, hold the shortcut again."
                : "Te pido permiso para el micrófono y la voz. Cuando lo des, mantén el atajo otra vez."
        default:
            return nil
        }
    }
}
