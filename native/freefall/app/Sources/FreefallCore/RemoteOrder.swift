import Foundation

/// Words that must wait for Dani. The same list lives in ghost-bridge.ts.
public enum RemoteOrder {
    private static let delicate: Set<String> = [
        "borrar", "borra", "borre", "borren", "borralo", "borrala",
        "eliminar", "elimina", "eliminarlos",
        "enviar", "envia", "envie", "envialo", "enviala",
        "manda", "mandar", "mandalo", "mandala",
        "pagar", "paga", "pague", "paguen", "pago", "pagos",
        "comprar", "compra", "compre", "compralo", "comprala",
        "publicar", "publica", "publique", "publicalo", "publicala",
        "delete", "erase", "send", "pay", "buy", "purchase", "publish",
    ]

    public static func isDelicate(_ text: String) -> Bool {
        let folded = text.folding(options: .diacriticInsensitive, locale: Locale(identifier: "es")).lowercased()
        return folded.split { !$0.isLetter && !$0.isNumber }.contains { delicate.contains(String($0)) }
    }
}

public enum HostedRemote {
    /// stdout line. The corrected text is the order, never what was on screen.
    public static func line(outcome: String, corrected: String, summary: String, elapsedMs: Int) -> String? {
        let obj: [String: Any] = [
            "type": "remoteResult",
            "outcome": outcome,
            "corrected": corrected,
            "summary": summary,
            "elapsedMs": elapsedMs,
        ]
        return json(obj)
    }

    /// One sentence for the action that is about to run. There is no total, so this is not a percent.
    public static func stepText(_ line: String) -> String {
        let word = line.split(whereSeparator: \.isWhitespace).first.map(String.init) ?? "accion"
        return "Hace \(word)."
    }

    public static func stepLine(text: String, index: Int) -> String? {
        json(["type": "remoteStep", "text": text, "index": index])
    }

    private static func json(_ obj: [String: Any]) -> String? {
        guard let data = try? JSONSerialization.data(withJSONObject: obj),
              let text = String(data: data, encoding: .utf8) else { return nil }
        return text
    }
}
