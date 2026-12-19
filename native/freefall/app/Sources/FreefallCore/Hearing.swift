import Foundation

/// Misheard names, fixed before Freefall acts.
/// A clear match is replaced. A tie on "open" becomes a two-name question.
/// A reviewer, when one is passed, sees only this order and the few close names.
public enum Hearing {
    public static let clearScore = 0.82
    public static let doubtScore = 0.70
    public static let tieGap = 0.03
    public static let maxCandidates = 6

    public struct Question: Equatable, Sendable {
        public var prompt: String
        public var options: [String]
        public var heard: String
    }

    public struct Result: Equatable, Sendable {
        public var text: String
        public var question: Question?
        public var candidates: [String]
        public var doubt: Bool
        public var milliseconds: Double
        public var localMilliseconds: Double
    }

    public static func fold(_ text: String) -> String {
        text.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "en_US_POSIX"))
    }

    /// A small Spanish-friendly key: c/k/q, b/v, s/z and a silent h.
    public static func sound(_ text: String) -> String {
        let raw = Array(fold(text))
        var out = ""
        var i = 0
        while i < raw.count {
            let ch = raw[i]
            let next = i + 1 < raw.count ? raw[i + 1] : Character(" ")
            if ch == "h" {
                i += 1
                continue
            }
            if ch == "c" && next == "h" {
                out.append("x")
                i += 2
                continue
            }
            if ch == "l" && next == "l" {
                out.append("y")
                i += 2
                continue
            }
            if ch == "q" && next == "u" {
                out.append("k")
                i += 2
                continue
            }
            if ch == "g" && next == "u" && i + 2 < raw.count && (raw[i + 2] == "e" || raw[i + 2] == "i") {
                out.append("g")
                i += 2
                continue
            }
            if ch == "c" || ch == "k" || ch == "q" {
                out.append(ch == "c" && (next == "e" || next == "i") ? "s" : "k")
            } else if ch == "z" {
                out.append("s")
            } else if ch == "v" {
                out.append("b")
            } else if ch == "x" {
                out.append("ks")
            } else if ch == "y" {
                out.append("i")
            } else if ch == "w" {
                out.append("u")
            } else if ch.isLetter {
                out.append(ch)
            }
            i += 1
        }
        return out
    }

    public static func local(
        _ text: String,
        names: [String],
        vocab: [(String, String)] = [],
        language: String = "es"
    ) -> Result {
        let started = Date()
        let book = catalog(names)
        let tokens = wordSpans(text)
        var hits: [Hit] = []
        if !tokens.isEmpty {
            for size in 1...min(4, tokens.count) {
                for index in 0...(tokens.count - size) {
                    let window = Array(tokens[index..<(index + size)])
                    let span = spanText(text, window)
                    if window.allSatisfy({ stops.contains(fold($0.word)) }) { continue }
                    if fold(span).count < 4 && !vocab.contains(where: { fold($0.0) == fold(span) }) { continue }
                    guard let hit = consider(span, range: window[0].start..<window[window.count - 1].end, book: book, vocab: vocab) else {
                        continue
                    }
                    hits.append(hit)
                }
            }
        }
        func length(_ hit: Hit) -> Int { text.distance(from: hit.start, to: hit.end) }
        func offset(_ hit: Hit) -> Int { text.distance(from: text.startIndex, to: hit.start) }
        hits.sort { length($0) != length($1) ? length($0) > length($1) : offset($0) < offset($1) }
        var chosen: [Hit] = []
        for hit in hits where !chosen.contains(where: { hit.end > $0.start && hit.start < $0.end }) {
            chosen.append(hit)
        }
        var question: Question?
        if isOpen(text) {
            if let tie = chosen.first(where: { $0.kind == .tie && $0.options.count == 2 }) {
                question = Question(prompt: prompt(tie.options[0], tie.options[1], language: language),
                                    options: tie.options, heard: tie.heard)
            }
        }
        var pieces = ""
        var cursor = text.startIndex
        var doubt = false
        var candidates: [String] = []
        if question == nil {
            for hit in chosen.sorted(by: { $0.start < $1.start }) {
                if hit.kind == .clear {
                    pieces += text[cursor..<hit.start]
                    pieces += hit.replacement
                    cursor = hit.end
                } else {
                    doubt = true
                    for name in (hit.candidates.isEmpty ? hit.options : hit.candidates) where !candidates.contains(name) {
                        candidates.append(name)
                    }
                }
            }
            pieces += text[cursor...]
        }
        let elapsed = Date().timeIntervalSince(started) * 1000
        return Result(text: question == nil ? pieces : text, question: question,
                      candidates: Array(candidates.prefix(maxCandidates)), doubt: doubt,
                      milliseconds: elapsed, localMilliseconds: elapsed)
    }

    public static func correct(
        _ text: String,
        names: [String],
        vocab: [(String, String)] = [],
        language: String = "es",
        reviewer: ((String, [String]) -> String?)? = nil
    ) -> Result {
        let started = Date()
        let outcome = local(text, names: names, vocab: vocab, language: language)
        if outcome.question != nil || !outcome.doubt || reviewer == nil || outcome.candidates.isEmpty {
            return outcome
        }
        let line = reviewer?(outcome.text, outcome.candidates)
        guard let accepted = line.flatMap({ accept(order: outcome.text, line: $0, candidates: outcome.candidates) }) else {
            let elapsed = Date().timeIntervalSince(started) * 1000
            return Result(text: outcome.text, question: nil, candidates: [], doubt: false,
                          milliseconds: elapsed, localMilliseconds: outcome.localMilliseconds)
        }
        let again = local(accepted, names: names, vocab: vocab, language: language)
        let elapsed = Date().timeIntervalSince(started) * 1000
        if again.question != nil {
            return Result(text: again.text, question: again.question, candidates: [], doubt: false,
                          milliseconds: elapsed, localMilliseconds: outcome.localMilliseconds)
        }
        return Result(text: again.text, question: nil, candidates: [], doubt: false,
                      milliseconds: elapsed, localMilliseconds: outcome.localMilliseconds)
    }

    /// The model's line, or nil when it added words that were not candidates.
    public static func accept(order: String, line: String, candidates: [String]) -> String? {
        let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let first = trimmed.split(whereSeparator: \.isNewline).first else { return nil }
        var cleaned = String(first).trimmingCharacters(in: .whitespacesAndNewlines)
        if cleaned.hasPrefix("\""), cleaned.hasSuffix("\""), cleaned.count >= 2 { cleaned = String(cleaned.dropFirst().dropLast()) }
        if cleaned.hasPrefix("'"), cleaned.hasSuffix("'"), cleaned.count >= 2 { cleaned = String(cleaned.dropFirst().dropLast()) }
        guard !cleaned.isEmpty, cleaned.count <= 180, cleaned.allSatisfy({ !$0.isNewline && ($0.asciiValue ?? 32) >= 32 }) else {
            return nil
        }
        var allowed = Set(words(order).map(fold))
        allowed.formUnion(candidates.map(fold))
        allowed.formUnion(stops)
        for word in words(cleaned) where !allowed.contains(fold(word)) {
            return nil
        }
        return cleaned
    }

    /// One app, when this spoken name is clearly that app. A tie returns nil.
    public static func oneClear(_ spoken: String, names: [String]) -> String? {
        let result = local(spoken, names: names)
        if result.question != nil || result.doubt { return nil }
        let next = result.text.trimmingCharacters(in: .whitespacesAndNewlines)
        if fold(next) == fold(spoken) { return nil }
        return next
    }

    // MARK: - scoring

    private struct Name {
        var display: String
        var folded: String
        var sounded: String
        var words: [String]
        var wordSounds: [String]
        var headFolded: String
        var headSounded: String
    }

    private struct Book {
        var byLen: [Int: [Name]]
        var bySoundLen: [Int: [Name]]
        var byFirstLen: [Int: [Name]]
        var byFirstSoundLen: [Int: [Name]]
    }

    private struct Span {
        var start: String.Index
        var end: String.Index
        var word: String
    }

    private struct Hit {
        enum Kind { case clear, tie, doubt }
        var start: String.Index
        var end: String.Index
        var heard: String
        var kind: Kind
        var replacement: String = ""
        var options: [String] = []
        var candidates: [String] = []
    }

    private static let stops: Set<String> = [
        "a", "al", "abre", "abrir", "app", "aplicacion", "de", "el", "en", "ir",
        "la", "las", "los", "lleva", "my", "open", "para", "por", "the", "un",
        "una", "vamos", "ve", "favor",
    ]

    private static var cachedKey = ""
    private static var cachedBook = Book(byLen: [:], bySoundLen: [:], byFirstLen: [:], byFirstSoundLen: [:])

    private static func catalog(_ names: [String]) -> Book {
        let key = names.joined(separator: "\n")
        if key == cachedKey { return cachedBook }
        var byLen: [Int: [Name]] = [:]
        var bySoundLen: [Int: [Name]] = [:]
        var byFirstLen: [Int: [Name]] = [:]
        var byFirstSoundLen: [Int: [Name]] = [:]
        for name in names {
            let folded = fold(name)
            let words = folded.split(separator: " ").map(String.init)
            let sounds = name.split(separator: " ").map { sound(String($0)) }
            let headWords = words.dropLast()
            let head = headWords.joined(separator: " ")
            let prepared = Name(display: name, folded: folded, sounded: sound(name), words: words, wordSounds: sounds,
                                headFolded: head, headSounded: head.isEmpty ? "" : sound(head))
            byLen[folded.count, default: []].append(prepared)
            bySoundLen[prepared.sounded.count, default: []].append(prepared)
            if let first = words.first, let firstSound = sounds.first {
                byFirstLen[first.count, default: []].append(prepared)
                byFirstSoundLen[firstSound.count, default: []].append(prepared)
            }
        }
        let book = Book(byLen: byLen, bySoundLen: bySoundLen, byFirstLen: byFirstLen, byFirstSoundLen: byFirstSoundLen)
        cachedKey = key
        cachedBook = book
        return book
    }

    private static func band(_ length: Int) -> ClosedRange<Int> {
        guard length > 0 else { return 0...0 }
        let low = Int((Double(length) * doubtScore + 0.999).rounded(.down))
        let high = Int((Double(length) / doubtScore).rounded(.down))
        return low...max(low, high)
    }

    private static func candidates(_ book: Book, fold qFold: String, sound qSound: String, words qWords: [String], sounds qSounds: [String]) -> [Name] {
        var found: [Name] = []
        var seen = Set<String>()
        let firstFold = qWords.isEmpty ? Set<Int>() : Set(band(qWords[0].count))
        let firstSound = qSounds.isEmpty ? Set<Int>() : Set(band(qSounds[0].count))
        func add(_ name: Name) {
            guard !seen.contains(name.display), !name.words.isEmpty, qWords.count <= name.words.count else { return }
            if !qWords.isEmpty && !firstFold.contains(name.words[0].count) && !firstSound.contains(name.wordSounds[0].count) {
                return
            }
            seen.insert(name.display)
            found.append(name)
        }
        for length in band(qFold.count) {
            book.byLen[length]?.forEach(add)
        }
        for length in band(qSound.count) {
            book.bySoundLen[length]?.forEach(add)
        }
        guard !qWords.isEmpty else { return found }
        let wanted: Set<Int> = [qWords.count, qWords.count + 1]
        for length in firstFold {
            for name in book.byFirstLen[length] ?? [] where wanted.contains(name.words.count) { add(name) }
        }
        for length in firstSound {
            for name in book.byFirstSoundLen[length] ?? [] where wanted.contains(name.words.count) { add(name) }
        }
        return found
    }

    private static func consider(_ span: String, range: Range<String.Index>, book: Book, vocab: [(String, String)]) -> Hit? {
        for pair in vocab where fold(pair.0) == fold(span) {
            if fold(pair.1) == fold(span) { return nil }
            return Hit(start: range.lowerBound, end: range.upperBound, heard: span, kind: .clear, replacement: pair.1)
        }
        let ranked = rank(span, book: book)
        guard let best = ranked.first else { return nil }
        let second = ranked.count > 1 ? ranked[1] : Rank(score: 0, spelling: 0, name: "", exact: false)
        if best.exact {
            if second.exact {
                return Hit(start: range.lowerBound, end: range.upperBound, heard: span, kind: .tie, options: [best.name, second.name])
            }
            return nil
        }
        let close = ranked.filter { $0.score >= doubtScore && $0.score >= best.score - 0.12 }.prefix(maxCandidates).map(\.name)
        if best.score >= clearScore && (second.score <= best.score - 0.08 || second.score < doubtScore) {
            if fold(best.name) == fold(span) { return nil }
            return Hit(start: range.lowerBound, end: range.upperBound, heard: span, kind: .clear, replacement: best.name)
        }
        if best.score >= clearScore - 0.02 && second.score >= clearScore - 0.02 && best.score - second.score <= tieGap {
            return Hit(start: range.lowerBound, end: range.upperBound, heard: span, kind: .tie, options: [best.name, second.name])
        }
        if best.score >= doubtScore {
            return Hit(start: range.lowerBound, end: range.upperBound, heard: span, kind: .doubt, candidates: close)
        }
        return nil
    }

    private struct Rank {
        var score: Double
        var spelling: Double
        var name: String
        var exact: Bool
    }

    private static func rank(_ span: String, book: Book) -> [Rank] {
        let qFold = fold(span)
        let qWords = qFold.split(separator: " ").map(String.init)
        let qSound = sound(span)
        let qSounds = span.split(separator: " ").map { sound(String($0)) }
        var ranked: [Rank] = []
        for name in candidates(book, fold: qFold, sound: qSound, words: qWords, sounds: qSounds) {
            let exact = name.folded == qFold
            if exact {
                ranked.append(Rank(score: 1, spelling: 1, name: name.display, exact: true))
                continue
            }
            let score = phrase(qFold, qSound, qWords, qSounds, name)
            guard score >= doubtScore else { continue }
            let spelling = closeLen(qFold, name.folded) ? ratio(qFold, name.folded) : 0
            ranked.append(Rank(score: score, spelling: spelling, name: name.display, exact: false))
        }
        ranked.sort { lhs, rhs in
            if lhs.score != rhs.score { return lhs.score > rhs.score }
            if lhs.spelling != rhs.spelling { return lhs.spelling > rhs.spelling }
            return lhs.name.localizedCaseInsensitiveCompare(rhs.name) == .orderedAscending
        }
        return ranked
    }

    private static func phrase(_ qFold: String, _ qSound: String, _ qWords: [String], _ qSounds: [String], _ name: Name) -> Double {
        if qWords.count > name.words.count { return 0 }
        var best = pairScore(qFold, qSound, name.folded, name.sounded)
        if qWords.count > 1 && qWords.count == name.words.count && canCarry(qWords, qSounds, name) {
            let total = zip(zip(qWords, name.words), zip(qSounds, name.wordSounds)).reduce(0.0) { sum, pair in
                sum + pairScore(pair.0.0, pair.1.0, pair.0.1, pair.1.1)
            }
            best = max(best, total / Double(qWords.count))
        }
        if !qWords.isEmpty && name.words.count == qWords.count + 1 && canCarry(qWords, qSounds, name) {
            let headWords = name.words.dropLast()
            let headSounds = name.wordSounds.dropLast()
            let total = zip(zip(qWords, headWords), zip(qSounds, headSounds)).reduce(0.0) { sum, pair in
                sum + pairScore(pair.0.0, pair.1.0, pair.0.1, pair.1.1)
            }
            let head = pairScore(qFold, qSound, name.headFolded, name.headSounded)
            best = max(best, total / Double(qWords.count) - 0.02, head - 0.02)
        }
        return best
    }

    private static func canCarry(_ qWords: [String], _ qSounds: [String], _ name: Name) -> Bool {
        guard let first = qWords.first, let firstSound = qSounds.first, let nameFirst = name.words.first,
              let nameSound = name.wordSounds.first else { return false }
        if pairScore(first, firstSound, nameFirst, nameSound) > 0 { return true }
        if qWords.count <= 1 { return false }
        return Double(qWords.count - 1) / Double(qWords.count) - 0.02 >= doubtScore
    }

    private static func pairScore(_ aFold: String, _ aSound: String, _ bFold: String, _ bSound: String) -> Double {
        if aFold == bFold || aSound == bSound { return 1 }
        var best = closeLen(aFold, bFold) ? ratio(aFold, bFold) : 0
        if closeLen(aSound, bSound) { best = max(best, ratio(aSound, bSound)) }
        return best
    }

    private static func closeLen(_ a: String, _ b: String) -> Bool {
        guard !a.isEmpty, !b.isEmpty else { return false }
        return Double(abs(a.count - b.count)) / Double(max(a.count, b.count)) <= (1 - doubtScore)
    }

    private static func ratio(_ a: String, _ b: String) -> Double {
        if a == b { return 1 }
        guard !a.isEmpty, !b.isEmpty else { return 0 }
        let widest = max(a.count, b.count)
        let limit = Int((1 - doubtScore) * Double(widest))
        let dist = distance(Array(a), Array(b), limit: limit)
        if dist > limit { return 0 }
        return 1 - Double(dist) / Double(widest)
    }

    private static func distance(_ a: [Character], _ b: [Character], limit: Int) -> Int {
        if a == b { return 0 }
        if a.isEmpty { return b.count }
        if b.isEmpty { return a.count }
        if abs(a.count - b.count) > limit { return limit + 1 }
        var prev = Array(0...b.count)
        for i in 1...a.count {
            var cur = [i]
            var rowMin = i
            for j in 1...b.count {
                if abs(i - j) > limit {
                    cur.append(limit + 1)
                    continue
                }
                let val = min(cur[cur.count - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1))
                cur.append(val)
                if val < rowMin { rowMin = val }
            }
            if rowMin > limit { return limit + 1 }
            prev = cur
        }
        return prev[prev.count - 1]
    }

    private static func words(_ text: String) -> [String] {
        text.split(whereSeparator: { $0.isWhitespace }).map(String.init)
    }

    private static func wordSpans(_ text: String) -> [Span] {
        var spans: [Span] = []
        var index = text.startIndex
        while index < text.endIndex {
            while index < text.endIndex && text[index].isWhitespace { index = text.index(after: index) }
            guard index < text.endIndex else { break }
            let start = index
            while index < text.endIndex && !text[index].isWhitespace { index = text.index(after: index) }
            spans.append(Span(start: start, end: index, word: String(text[start..<index])))
        }
        return spans
    }

    private static func spanText(_ text: String, _ window: [Span]) -> String {
        guard let first = window.first, let last = window.last else { return "" }
        return String(text[first.start..<last.end])
    }

    private static func isOpen(_ text: String) -> Bool {
        var cleaned = fold(text).trimmingCharacters(in: .whitespaces)
        let polite = ["por favor ", "por favor,", "please ", "please,", "oye ", "oye,", "freefall ", "freefall,"]
        var changed = true
        while changed {
            changed = false
            for prefix in polite where cleaned.hasPrefix(prefix) {
                cleaned = String(cleaned.dropFirst(prefix.count)).trimmingCharacters(in: .whitespaces)
                changed = true
            }
        }
        let verbs = ["abre", "abrir", "open", "ve a", "ir a", "vamos a", "lleva a"]
        return verbs.contains { cleaned == $0 || cleaned.hasPrefix($0 + " ") }
    }

    private static func prompt(_ a: String, _ b: String, language: String) -> String {
        language.hasPrefix("en") ? "\(a) or \(b)?" : "¿\(a) o \(b)?"
    }
}

public enum SpeechHints {
    /// Vocab first, then apps in use, then recent, then the rest. About 300 names.
    public static func choose(running: [String], recent: [String], others: [String], vocab: [String], limit: Int = 300) -> [String] {
        var seen = Set<String>()
        var out: [String] = []
        func add(_ name: String) {
            let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
            let key = Hearing.fold(trimmed)
            guard !trimmed.isEmpty, !seen.contains(key), out.count < limit else { return }
            seen.insert(key)
            out.append(trimmed)
        }
        vocab.forEach(add)
        running.forEach(add)
        recent.forEach(add)
        others.forEach(add)
        return out
    }
}

public enum HearingVocab {
    public static let fileName = "vocabulario.json"
    public static let maxPairs = 400

    public static func fileURL() -> URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSHomeDirectory() + "/Library/Application Support", isDirectory: true)
        return base.appendingPathComponent("Freefall", isDirectory: true).appendingPathComponent(fileName)
    }

    public static func load(from url: URL = fileURL()) -> [(String, String)] {
        guard let data = try? Data(contentsOf: url),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let rows = obj["pairs"] as? [[String: Any]] else { return [] }
        var pairs: [(String, String)] = []
        for row in rows {
            guard let heard = row["heard"] as? String, let correct = row["correct"] as? String else { continue }
            let left = heard.trimmingCharacters(in: .whitespacesAndNewlines)
            let right = correct.trimmingCharacters(in: .whitespacesAndNewlines)
            if !left.isEmpty && !right.isEmpty { pairs.append((left, right)) }
        }
        return Array(pairs.suffix(maxPairs))
    }

    public static func correctNames(from url: URL = fileURL()) -> [String] {
        load(from: url).map(\.1)
    }

    public static func save(heard: String, correct: String, to url: URL = fileURL()) {
        let left = heard.trimmingCharacters(in: .whitespacesAndNewlines)
        let right = correct.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !left.isEmpty, !right.isEmpty, Hearing.fold(left) != Hearing.fold(right) else { return }
        var pairs = load(from: url).filter { Hearing.fold($0.0) != Hearing.fold(left) }
        pairs.append((left, right))
        let body: [String: Any] = ["pairs": pairs.suffix(maxPairs).map { ["heard": $0.0, "correct": $0.1] }]
        guard let data = try? JSONSerialization.data(withJSONObject: body) else { return }
        try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        let tmp = url.deletingLastPathComponent().appendingPathComponent(fileName + ".tmp")
        do {
            try data.write(to: tmp, options: .atomic)
            _ = try FileManager.default.replaceItemAt(url, withItemAt: tmp)
        } catch {
            try? data.write(to: url, options: .atomic)
        }
    }
}

public enum DictationFix {
    public struct Outcome: Equatable, Sendable {
        public var text: String
        public var question: Hearing.Question?
        public var milliseconds: Double?
    }

    /// Local compare, then the reviewer only when a name is still in doubt.
    public static func decide(
        heard: String,
        names: [String],
        vocab: [(String, String)] = [],
        language: String = "es",
        enabled: Bool = true,
        reviewer: ((String, [String]) -> String?)? = nil
    ) -> Outcome {
        guard enabled else { return Outcome(text: heard, question: nil, milliseconds: nil) }
        let result = Hearing.correct(heard, names: names, vocab: vocab, language: language, reviewer: reviewer)
        return Outcome(text: result.text, question: result.question, milliseconds: result.milliseconds)
    }

    /// Partials: clear replacements only. No question and no model.
    public static func preview(_ text: String, names: [String], vocab: [(String, String)] = [], language: String = "es") -> String {
        let result = Hearing.local(text, names: names, vocab: vocab, language: language)
        return result.question == nil ? result.text : text
    }

    public static func replacing(_ order: String, heard: String, with chosen: String) -> String {
        guard let range = order.range(of: heard) else { return order }
        var copy = order
        copy.replaceSubrange(range, with: chosen)
        return copy
    }
}
