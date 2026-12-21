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

/// Which brain task belongs to the remote order that just started.
/// `state.ask` does not return a task id. The brain names the task with the
/// order text and marks a task the model added as origin "model".
public struct RemoteLatch: Equatable, Sendable {
    public var taskID: String?
    public init() {}

    public struct End: Equatable, Sendable {
        public var ok: Bool
        /// "terminó" when the latched task finished, "falló" when it did not.
        public var estado: String
        public var summary: String
        public init(ok: Bool, estado: String, summary: String) {
            self.ok = ok
            self.estado = estado
            self.summary = summary
        }
    }

    /// Nil while the order is still open. A terminal update of any other task
    /// is ignored, including one that arrives before the order's own task.
    public mutating func note(_ update: TaskUpdated, orderText: String) -> End? {
        if taskID == nil {
            guard Self.belongs(update, orderText: orderText) else { return nil }
            taskID = update.task_id
            return nil
        }
        guard update.task_id == taskID else { return nil }
        if update.state == "done" {
            return End(ok: true, estado: "terminó", summary: Self.summary(ok: true, update: update))
        }
        if update.state == "stopped" || update.state == "failed" {
            return End(ok: false, estado: "falló", summary: Self.summary(ok: false, update: update))
        }
        return nil
    }

    /// A task that starts with this order: not already finished, not one the
    /// model added, and titled with the order text. A missing origin counts.
    public static func belongs(_ update: TaskUpdated, orderText: String) -> Bool {
        if update.origin == "model" { return false }
        if update.state == "done" || update.state == "stopped" || update.state == "failed" { return false }
        let title = update.title.trimmingCharacters(in: .whitespacesAndNewlines)
        let order = orderText.trimmingCharacters(in: .whitespacesAndNewlines)
        return !order.isEmpty && title == order
    }

    /// The last note when the brain wrote one. Otherwise "Hecho." or the
    /// state and the title, never a bare "No pude."
    public static func summary(ok: Bool, update: TaskUpdated) -> String {
        if let note = update.notes?.last?.trimmingCharacters(in: .whitespacesAndNewlines), !note.isEmpty {
            return note
        }
        if ok { return "Hecho." }
        let label: String
        switch update.state {
        case "stopped": label = "Parada"
        case "failed": label = "Falló"
        default: label = update.state.isEmpty ? "Falló" : update.state
        }
        let title = update.title.trimmingCharacters(in: .whitespacesAndNewlines)
        if title.isEmpty { return label }
        return "\(label): \(title)"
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
