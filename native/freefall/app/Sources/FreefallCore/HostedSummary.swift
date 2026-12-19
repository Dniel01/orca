import Foundation

/// Words on the `--hosted` confirmation. Time running out cancels; it does not act.
public enum HostedConfirm {
    public static let seconds = 10

    public static func yes(language: String) -> String {
        language == "en" ? "Yes, do it" : "Sí, hazlo"
    }

    public static func no(language: String) -> String { "No" }

    public static func countdown(seconds: Int, language: String) -> String {
        language == "en" ? "cancels in \(seconds) s" : "se cancela en \(seconds) s"
    }

    public static func voice(summary: String, seconds: Int, language: String) -> String {
        "\(summary). \(countdown(seconds: seconds, language: language))"
    }
}

/// Spanish for the fixed confirmation lines the engine sends.
/// App names and the text to type stay inside their quotes.
public enum HostedSummary {
    public static func spanish(_ line: String) -> String? {
        let (body, held) = splitHeld(line)
        let (command, target) = splitTarget(body)
        guard let words = translateCommand(command) else { return nil }
        var out = words
        if let target { out += " (\(translateTarget(target)))" }
        if let held { out += " (con: \(held))" }
        return out
    }

    private static func splitHeld(_ line: String) -> (String, String?) {
        let marker = " (held: "
        guard line.hasSuffix(")"), let range = line.range(of: marker, options: .backwards) else { return (line, nil) }
        let inside = line[range.upperBound..<line.index(before: line.endIndex)]
        guard !inside.contains("("), !inside.contains(")") else { return (line, nil) }
        let body = String(line[..<range.lowerBound])
        return (body, String(inside))
    }

    /// The last parenthetical that sits outside quotes is the engine's target note.
    private static func splitTarget(_ line: String) -> (String, String?) {
        var quote: Character?
        var escaped = false
        var split: String.Index?
        var i = line.startIndex
        while i < line.endIndex {
            let c = line[i]
            if let q = quote {
                if escaped { escaped = false }
                else if c == "\\" { escaped = true }
                else if c == q { quote = nil }
            } else if c == "\"" || c == "'" {
                quote = c
            } else if c == "(", i > line.startIndex, line[line.index(before: i)] == " " {
                split = line.index(before: i)
            }
            i = line.index(after: i)
        }
        guard let split, line.hasSuffix(")") else { return (line, nil) }
        let command = String(line[..<split])
        let innerStart = line.index(after: split) // the "("
        let open = line.index(after: innerStart)
        let close = line.index(before: line.endIndex)
        guard open <= close else { return (line, nil) }
        return (command, String(line[open..<close]))
    }

    private static func translateCommand(_ line: String) -> String? {
        let p = tokens(line)
        guard let verb = p.first?.lowercased() else { return nil }
        switch verb {
        case "click": return click(p)
        case "double": return point(p, words: "doble clic en")
        case "move": return point(p, words: "mover a")
        case "drag":
            guard p.count == 5, nums(p, 1..<5) else { return nil }
            return "arrastrar de \(p[1]), \(p[2]) a \(p[3]), \(p[4])"
        case "scroll":
            guard p.count == 5, nums(p, 1..<5) else { return nil }
            return "desplazar \(p[3]), \(p[4]) en \(p[1]), \(p[2])"
        case "press":
            guard p.count == 2 else { return nil }
            return "pulsar \(p[1])"
        case "type":
            if p.count == 2, quoted(p[1]) { return "escribir \(p[1])" }
            if p.count == 3, p[1].hasPrefix("#"), quoted(p[2]) { return "escribir \(p[2]) en \(p[1])" }
            return nil
        case "open":
            guard p.count == 2, quoted(p[1]) else { return nil }
            return "abrir \(p[1])"
        case "focus":
            guard p.count == 2, p[1].hasPrefix("#") else { return nil }
            return "enfocar \(p[1])"
        case "hold": return hold(p)
        case "release": return release(p)
        case "wait":
            guard p.count == 2, num(p[1]) else { return nil }
            return "esperar \(p[1]) ms"
        case "point": return pointAt(p)
        default: return nil
        }
    }

    private static func click(_ p: [String]) -> String? {
        guard p.count >= 3, num(p[1]), num(p[2]) else { return nil }
        var button = "left"
        var count = 1
        for extra in p.dropFirst(3) {
            let t = extra.lowercased()
            if t == "left" || t == "right" || t == "middle" { button = t }
            else if let n = countToken(t) { count = n }
            else { return nil }
        }
        let kind = count == 2 ? "doble clic" : count == 3 ? "triple clic" : "clic"
        let side = button == "right" ? " derecho" : button == "middle" ? " central" : ""
        return "\(kind)\(side) en \(p[1]), \(p[2])"
    }

    private static func point(_ p: [String], words: String) -> String? {
        guard p.count == 3, num(p[1]), num(p[2]) else { return nil }
        return "\(words) \(p[1]), \(p[2])"
    }

    private static func hold(_ p: [String]) -> String? {
        guard p.count >= 2 else { return nil }
        if p[1].lowercased() == "mouse" {
            if p.count == 2 || (p.count == 3 && p[2].lowercased() == "left") { return "mantener el ratón" }
            if p.count == 3, p[2].lowercased() == "right" { return "mantener el botón derecho" }
            if p.count == 3, p[2].lowercased() == "middle" { return "mantener el botón central" }
            return nil
        }
        guard p.count == 2 else { return nil }
        return "mantener \(p[1])"
    }

    private static func release(_ p: [String]) -> String? {
        guard p.count >= 2 else { return nil }
        if p[1].lowercased() == "all", p.count == 2 { return "soltar todo" }
        if p[1].lowercased() == "mouse" { return "soltar el ratón" }
        guard p.count == 2 else { return nil }
        return "soltar \(p[1])"
    }

    private static func pointAt(_ p: [String]) -> String? {
        if p.count >= 2, p[1].hasPrefix("#") {
            if p.count == 2 { return "señalar \(p[1])" }
            if p.count == 3 { return "señalar \(p[1]) \(p[2])" }
            return nil
        }
        if p.count == 3, num(p[1]), num(p[2]) { return "señalar \(p[1]), \(p[2])" }
        if p.count == 4, num(p[1]), num(p[2]) { return "señalar \(p[1]), \(p[2]) \(p[3])" }
        return nil
    }

    private static func translateTarget(_ raw: String) -> String {
        if raw == "the focused element is unknown" { return "no se sabe qué está enfocado" }
        let send = ", where Return may send"
        var body = raw
        var maySend = false
        if body.hasSuffix(send) {
            body.removeLast(send.count)
            maySend = true
        }
        let focus = "the focused element is "
        if body.hasPrefix(focus) { body = String(body.dropFirst(focus.count)) }
        let element = translateElement(body)
        let named = raw.hasPrefix(focus) || raw == "the focused element is unknown"
        let base = named ? "lo enfocado es \(element)" : element
        return maySend ? base + ", y Return puede enviar" : base
    }

    private static func translateElement(_ raw: String) -> String {
        if let (head, dialog) = cut(raw, " in dialog "), dialog.first == "\"" {
            return translateElement(head) + " en el diálogo " + dialog
        }
        guard let (role, rest) = roleSplit(raw) else { return raw }
        let name = spanishRole(role)
        if rest.hasPrefix("in ") { return name + " en " + rest.dropFirst(3) }
        if rest.isEmpty { return name }
        return name + " " + rest
    }

    private static func cut(_ raw: String, _ marker: String) -> (String, String)? {
        var quote: Character?
        var escaped = false
        var last: Range<String.Index>?
        var i = raw.startIndex
        while i < raw.endIndex {
            let c = raw[i]
            if let q = quote {
                if escaped { escaped = false }
                else if c == "\\" { escaped = true }
                else if c == q { quote = nil }
            } else if c == "\"" || c == "'" {
                quote = c
            } else if raw[i...].hasPrefix(marker) {
                last = i..<raw.index(i, offsetBy: marker.count)
            }
            i = raw.index(after: i)
        }
        guard let last else { return nil }
        return (String(raw[..<last.lowerBound]), String(raw[last.upperBound...]))
    }

    private static func roleSplit(_ raw: String) -> (String, String)? {
        guard let space = raw.firstIndex(of: " ") else {
            return raw.allSatisfy({ $0.isLetter }) ? (raw, "") : nil
        }
        let role = raw[..<space]
        guard !role.isEmpty, role.allSatisfy({ $0.isLetter }) else { return nil }
        return (String(role), String(raw[raw.index(after: space)...]))
    }

    private static func spanishRole(_ role: String) -> String {
        switch role.lowercased() {
        case "button": return "botón"
        case "textfield", "textarea", "combobox": return "campo"
        case "statictext": return "texto"
        case "checkbox": return "casilla"
        case "radiobutton": return "opción"
        case "link": return "enlace"
        case "menu", "popupbutton": return "menú"
        case "menuitem": return "opción de menú"
        case "image": return "imagen"
        case "window", "sheet": return "ventana"
        case "dialog": return "diálogo"
        case "slider": return "control"
        case "cell", "row": return "fila"
        default: return role
        }
    }

    private static func tokens(_ line: String) -> [String] {
        var out: [String] = []
        var current = ""
        var quote: Character?
        var escaped = false
        for c in line {
            if let q = quote {
                current.append(c)
                if escaped { escaped = false }
                else if c == "\\" { escaped = true }
                else if c == q { quote = nil }
                continue
            }
            if c == "\"" || c == "'" {
                quote = c
                current.append(c)
                continue
            }
            if c == " " || c == "\t" {
                if !current.isEmpty { out.append(current); current = "" }
                continue
            }
            current.append(c)
        }
        if !current.isEmpty { out.append(current) }
        return out
    }

    private static func quoted(_ token: String) -> Bool {
        token.count >= 2 && (token.hasPrefix("\"") || token.hasPrefix("'"))
    }

    private static func num(_ token: String) -> Bool {
        token.range(of: #"^-?\d+(\.\d+)?$"#, options: .regularExpression) != nil
    }

    private static func nums(_ p: [String], _ range: Range<Int>) -> Bool {
        range.allSatisfy { num(p[$0]) }
    }

    private static func countToken(_ token: String) -> Int? {
        guard token.count == 2, token.first == "x", let n = Int(token.dropFirst()), (1...3).contains(n) else { return nil }
        return n
    }
}
