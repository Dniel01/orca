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

    /// What Corner says when a second order arrives. `waiting` is the «¿Lo hago?» bubble.
    public static func busyLine(text: String, waiting: Bool) -> String {
        let clip = text.count > 120 ? String(text.prefix(119)) + "…" : text
        if waiting {
            return "Ghost ya está en una orden: esperando que Dani diga sí a: «\(clip)»."
        }
        return "Ghost ya está en una orden: trabajando en: «\(clip)»."
    }
}

/// Deadlines for a remote order. Tests pass a shorter `limit`.
public enum RemoteDeadline {
    public static let waitForDani: TimeInterval = 300
    public static let stall: TimeInterval = 120

    public static func waitingSummary(since: TimeInterval, now: TimeInterval, limit: TimeInterval = waitForDani) -> String? {
        guard now - since >= limit else { return nil }
        return "Dani no contestó a tiempo."
    }

    public static func stallSummary(lastSignal: TimeInterval, now: TimeInterval, limit: TimeInterval = stall) -> String? {
        guard now - lastSignal >= limit else { return nil }
        return "Ghost se quedó parado sin avanzar."
    }
}

/// Which brain task belongs to the remote order that just started.
/// `state.ask` does not return a task id. The brain names the task with the
/// order text and marks a task the model added as origin "model".
public struct RemoteLatch: Equatable, Sendable {
    public var taskID: String?
    public var openedAt: TimeInterval?
    /// How long to wait for a matching title before taking the first live task.
    public var grace: TimeInterval
    /// First live task seen after open, kept until the grace ends or a title matches.
    var candidate: String?
    /// Terminal result of `candidate` that arrived before the grace ended.
    var pendingEnd: End?

    public init(grace: TimeInterval = 3) {
        self.grace = grace
        self.taskID = nil
        self.openedAt = nil
        self.candidate = nil
        self.pendingEnd = nil
    }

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

    public mutating func open(at now: TimeInterval) {
        taskID = nil
        openedAt = now
        candidate = nil
        pendingEnd = nil
    }

    /// Nil while the order is still open. A terminal update of any other task
    /// is ignored, including one that arrives before the order's own task.
    /// `now` is the helper's uptime. Tests pass it; the default keeps old callers.
    public mutating func note(_ update: TaskUpdated, orderText: String, now: TimeInterval = 0) -> End? {
        if taskID == nil {
            if Self.belongs(update, orderText: orderText) {
                taskID = update.task_id
                candidate = nil
                pendingEnd = nil
                return nil
            }
            if Self.canStart(update) {
                if candidate == nil { candidate = update.task_id }
            } else if let candidate, update.task_id == candidate, let end = Self.ending(update) {
                pendingEnd = end
            }
            return commit(now: now)
        }
        guard update.task_id == taskID else { return nil }
        return Self.ending(update)
    }

    /// After `grace` with no matching title, latch the first live task that
    /// arrived since `open`. If that task already finished, return its end.
    public mutating func commit(now: TimeInterval) -> End? {
        guard taskID == nil, let candidate, let openedAt, now - openedAt >= grace else { return nil }
        taskID = candidate
        self.candidate = nil
        let end = pendingEnd
        pendingEnd = nil
        return end
    }

    /// A task that starts with this order: not already finished, not one the
    /// model added, and titled with the order text. A missing origin counts.
    /// Case, spaces, accents and trailing punctuation do not count.
    public static func belongs(_ update: TaskUpdated, orderText: String) -> Bool {
        guard canStart(update) else { return false }
        return titlesMatch(update.title, orderText)
    }

    public static func titlesMatch(_ title: String, _ order: String) -> Bool {
        let orderFold = folded(order)
        return !orderFold.isEmpty && folded(title) == orderFold
    }

    /// Not finished, and not a task the model added on its own.
    public static func canStart(_ update: TaskUpdated) -> Bool {
        if update.origin == "model" { return false }
        return ending(update) == nil
    }

    public static func ending(_ update: TaskUpdated) -> End? {
        if update.state == "done" {
            return End(ok: true, estado: "terminó", summary: summary(ok: true, update: update))
        }
        if update.state == "stopped" || update.state == "failed" {
            return End(ok: false, estado: "falló", summary: summary(ok: false, update: update))
        }
        return nil
    }

    private static func folded(_ text: String) -> String {
        let lowered = text.folding(options: .diacriticInsensitive, locale: Locale(identifier: "es")).lowercased()
        var chars = Array(lowered)
        while let last = chars.last, last.isWhitespace || last.isPunctuation {
            chars.removeLast()
        }
        return String(chars.filter { !$0.isWhitespace })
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
