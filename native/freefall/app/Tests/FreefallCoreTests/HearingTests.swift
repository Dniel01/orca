import Foundation
import Testing
@testable import FreefallCore

@Suite struct HearingTests {
    private let apps = ["Codex", "Safari", "Notes", "Visual Studio Code"]

    @Test func kodexBecomesCodex() {
        let done = Hearing.correct("abre kodex", names: apps)
        #expect(done.text == "abre Codex")
        #expect(done.question == nil)
    }

    @Test func sapariBecomesSafari() {
        let done = Hearing.correct("abre sapari", names: apps)
        #expect(done.text == "abre Safari")
        #expect(done.question == nil)
    }

    @Test func twoCloseAppsAskWithTwoNames() {
        let done = Hearing.correct("abre kodex", names: ["Codex", "Codecs", "Safari"])
        #expect(done.question?.options == ["Codex", "Codecs"])
        #expect(done.question?.prompt == "¿Codex o Codecs?")
        #expect(done.text == "abre kodex")
    }

    @Test func aNameHeardRightIsNotAQuestion() {
        let done = Hearing.correct("abre Codex", names: ["Codex", "Codecs", "Safari"])
        #expect(done.text == "abre Codex")
        #expect(done.question == nil)
    }

    @Test func visualStudioIsHeardInTwoWords() {
        let done = Hearing.local("abre bisual estudio", names: apps)
        #expect(done.text == "abre Visual Studio Code")
    }

    @Test func aSmallWordBetweenNamesStays() {
        let done = Hearing.local("abre kodex y sapari", names: apps)
        #expect(done.text == "abre Codex y Safari")
    }

    @Test func aSavedPairWinsNextTime() throws {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("vocabulario-hearing-\(UUID().uuidString).json")
        HearingVocab.save(heard: "kodex", correct: "Codex", to: url)
        let done = Hearing.correct("abre kodex", names: ["Codex", "Codecs"], vocab: HearingVocab.load(from: url))
        #expect(done.text == "abre Codex")
        #expect(done.question == nil)
        try? FileManager.default.removeItem(at: url)
    }

    @Test func localCompareStaysUnder30ms() {
        let names = (0..<300).map { "App Number \($0)" } + apps
        let sentence = "abre kodex y luego sapari por favor"
        _ = Hearing.local(sentence, names: names)
        let started = Date()
        let done = Hearing.local(sentence, names: names)
        #expect(Date().timeIntervalSince(started) * 1000 < 30)
        #expect(done.localMilliseconds < 30)
        #expect(done.text == "abre Codex y luego Safari por favor")
    }

    @Test func aReviewerSeesOnlyTheCandidates() {
        var seenOrder = ""
        var seen: [String] = []
        let done = Hearing.correct("abre saffarii", names: ["Safari", "Notes"]) { order, candidates in
            seenOrder = order
            seen = candidates
            return "abre Safari"
        }
        #expect(done.text == "abre Safari")
        #expect(seenOrder == "abre saffarii")
        #expect(seen == ["Safari"])
    }

    @Test func oneClearAppDoesNotGuessATie() {
        #expect(Hearing.oneClear("kodex", names: apps) == "Codex")
        #expect(Hearing.oneClear("kodex", names: ["Codex", "Codecs"]) == nil)
    }

    @Test func hintsKeepVocabAndStopAt300() {
        let others = (0..<400).map { "App \($0)" }
        let hints = SpeechHints.choose(running: ["Safari"], recent: ["Notes"], others: others, vocab: ["Codex"])
        #expect(hints.first == "Codex")
        #expect(hints.contains("Safari"))
        #expect(hints.count == 300)
    }
}
