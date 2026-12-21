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

/// Why the talk shortcut cannot listen, and the one sentence the pet says.
public enum TalkBlock: Equatable, Sendable {
    case consent(missing: [String])
    case screen(app: String)
    case microphone
    case speech
    case notReady
}

public enum TalkGate {
    /// Nil when the shortcut can listen. Consent wins, then each permission, then a brain that is not up.
    public static func block(
        captureAllowed: Bool,
        missing: [String],
        screen: String,
        microphone: String,
        speech: String,
        linkReady: Bool,
        screenApp: String
    ) -> TalkBlock? {
        if !captureAllowed { return .consent(missing: missing) }
        if screen != "granted" { return .screen(app: screenApp) }
        if microphone != "granted" { return .microphone }
        if speech != "granted" { return .speech }
        if !linkReady { return .notReady }
        return nil
    }

    public static func sentence(_ block: TalkBlock, language: String) -> String {
        let english = language == "en"
        switch block {
        case .consent:
            return english
                ? "Ghost cannot look until you accept who receives the picture. Open Settings."
                : "Falta que aceptes a quién puede mirar Ghost. Ábrelo en Ajustes."
        case .screen(let app):
            return english
                ? "Screen Recording for \(app) is off. Turn it on in System Settings."
                : "Falta el permiso de grabación de pantalla de \(app). Actívalo en Ajustes del Sistema."
        case .microphone:
            return english
                ? "The microphone is off. Turn it on in System Settings."
                : "Falta el permiso del micrófono. Actívalo en Ajustes del Sistema."
        case .speech:
            return english
                ? "Speech Recognition is off. Turn it on in System Settings."
                : "Falta el permiso de reconocimiento de voz. Actívalo en Ajustes del Sistema."
        case .notReady:
            return english
                ? "Ghost is not ready yet. Open Settings."
                : "Ghost todavía no está listo. Ábrelo en Ajustes."
        }
    }

    public static func buttonTitle(_ block: TalkBlock, language: String) -> String {
        let english = language == "en"
        switch block {
        case .consent, .notReady:
            return english ? "Settings" : "Ajustes"
        case .screen, .microphone, .speech:
            return english ? "System Settings" : "Ajustes del Sistema"
        }
    }

    /// `ghost.log` fields. Company names only; nothing the person said.
    public static func logFields(_ block: TalkBlock) -> [String: String] {
        switch block {
        case .consent(let missing):
            var fields = ["reason": "consent"]
            if !missing.isEmpty { fields["missing"] = missing.joined(separator: ",") }
            return fields
        case .screen(let app):
            return ["reason": "screen", "app": app]
        case .microphone:
            return ["reason": "microphone"]
        case .speech:
            return ["reason": "speech"]
        case .notReady:
            return ["reason": "not-ready"]
        }
    }
}
