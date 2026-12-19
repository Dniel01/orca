import Foundation

/// On-screen phrases for `--hosted`. The key is the English line the app
/// already uses. Spanish is the default (`uiLanguage` `es`): short, neutral, tú.
public enum HostedStrings {
    /// A long notice next to the pet. Spanish when Corner's helper is speaking Spanish.
    public static func seen(_ text: String, language: String) -> String {
        guard language != "en" else { return text }
        let name = VisibleProduct.name
        if text.hasPrefix("\(name) lost its connection") {
            return "Se cortó la conexión de \(name) con el motor. Lo intenta otra vez solo. Hasta que vuelva, no hace nada."
        }
        if text.hasPrefix("\(name) is connected to the brain again") {
            return "\(name) volvió a conectar con el motor. Si había algo a medias, se paró. Pídelo otra vez."
        }
        if text.hasPrefix("\(name) could not reach the brain") {
            return "\(name) no llegó al motor. Mira Ajustes o pídelo otra vez."
        }
        if text.hasPrefix("\(name) cannot see the screen") {
            return "\(name) no ve la pantalla. Actívalo en Ajustes del Sistema, Privacidad, Grabación de pantalla."
        }
        if text.hasPrefix("\(name) cannot read or use other apps") {
            return "\(name) no puede usar las otras apps. Actívalo en Ajustes del Sistema, Privacidad, Accesibilidad."
        }
        if text.hasPrefix("\(name) cannot hear you") {
            return "\(name) no te oye. Activa el micrófono en Ajustes del Sistema, Privacidad, o escríbelo."
        }
        return text
    }

    public static func ui(_ key: String, language: String) -> String {
        if language == "en" { return key }
        if let line = spanish[key] { return line }
        return HostedSummary.spanish(key) ?? key
    }

    public static func problem(_ code: String, language: String) -> String {
        if let line = HearingLines.sentence(code, language: language) { return line }
        let key = "problem." + code
        if language == "en" { return englishProblem[code] ?? "Something went wrong." }
        return spanish[key] ?? "Algo no salió bien."
    }

    static let englishProblem: [String: String] = [
        "claude-missing": "Claude is not on this Mac.",
        "claude-signed-out": "Claude is not signed in.",
        "cursor-missing": "Cursor is not on this Mac.",
        "cursor-signed-out": "Cursor is not signed in.",
        "codex-missing": "Codex is not on this Mac.",
        "codex-signed-out": "Codex is not signed in.",
        "plan-limit": "The plan has no uses left.",
        "engine-failed": "The engine did not start.",
        "jev-key-invalid": "The TypeSafe key does not work. Decisions stay with the one already in use.",
        "unknown": "Something went wrong.",
        "speech-language": "This Mac cannot recognize that language here.",
        "speech-permission": "Speech recognition is off.",
        "mic-permission": "The microphone is off.",
        "screen-permission": "Screen permission is off.",
        "accessibility-permission": "Accessibility permission is off.",
        "nothing-heard": "I didn't catch that.",
    ]

    static let spanish: [String: String] = [
        "Listening": "Escuchando",
        "Thinking": "Pensando",
        "Working": "Trabajando",
        "Waiting for you": "Esperándote",
        "Paused": "En pausa",
        "Error": "Algo falló",
        "Done": "Listo",
        "Idle": "Listo",
        "Cancel": "Cancelar",
        "Now": "Ahora",
        "Copy": "Copiar",
        "Copied": "Copiado",
        "Close": "Cerrar",
        "Choose a shortcut to talk to me": "Elige un atajo para hablarme",
        "Shortcuts": "Atajos",
        "Write it yourself": "Escríbelo tú",
        "Microphone unavailable": "No puedo usar el micrófono",
        "No microphone audio": "No llega sonido",
        "Microphone stopped: no sound": "Paré: no llega sonido",
        "Microphone stopped: Live is off": "Paré el micrófono",
        "No brain to talk to: Live is off": "No hay motor",
        "Took too long, so I stopped": "Tardó mucho y paré",
        "Stuck on the same step, so I stopped": "Me atasqué y paré",
        "Ran out of steps before finishing": "Se acabaron los pasos",
        "Done, but I could not confirm it": "Listo, pero no pude comprobarlo",
        "That command did not run": "Eso no se hizo",
        "I could not hear that": "No te entendí",
        "Screen capture stopped": "Dejé de ver la pantalla",
        "That did not work": "Eso no salió",
        "Lost the brain. Reconnecting": "Se cortó. Lo intento otra vez",
        "Back online": "Ya volví",
        "Can't reach the brain": "No llego al motor",
        "problem.claude-missing": "No encuentro Claude en este Mac.",
        "problem.claude-signed-out": "Claude no tiene la sesión iniciada.",
        "problem.cursor-missing": "No encuentro Cursor en este Mac.",
        "problem.cursor-signed-out": "Cursor no tiene la sesión iniciada.",
        "problem.codex-missing": "No encuentro Codex en este Mac.",
        "problem.codex-signed-out": "Codex no tiene la sesión iniciada.",
        "problem.plan-limit": "Se agotó el plan.",
        "problem.engine-failed": "El motor no arrancó.",
        "problem.jev-key-invalid": "La llave de TypeSafe no vale. Sigo con la decisión de ahora.",
        "problem.unknown": "Algo no salió bien.",
        "problem.speech-language": "Este Mac no reconoce ese idioma aquí.",
        "problem.speech-permission": "Falta el permiso de la voz.",
        "problem.mic-permission": "Falta el permiso del micrófono.",
        "problem.screen-permission": "Falta el permiso de la pantalla.",
        "problem.accessibility-permission": "Falta el permiso de accesibilidad.",
        "problem.nothing-heard": "No te entendí.",
        "Allow Screen Recording for Ghost": "Falta la pantalla",
        "Allow Accessibility for Ghost": "Falta accesibilidad",
        "Allow Ghost in Protection Override": "Falta el permiso de control",
        "Allow the microphone for Ghost": "Falta el micrófono",
    ]
}
