import Foundation
import Testing
import FreefallClient

@Suite struct HostedSpeechPaceTests {
    @Test func partialTextReturnsOnceItSitsStill() {
        #expect(HostedSpeechPace.shouldReturn(text: "hola", elapsed: 0.05, unchangedFor: 0.12))
        #expect(!HostedSpeechPace.shouldReturn(text: "hola", elapsed: 0.05, unchangedFor: 0.11))
        #expect(HostedSpeechPace.shouldReturn(text: "hola", elapsed: 0.45, unchangedFor: 0))
        #expect(!HostedSpeechPace.shouldReturn(text: "hola", elapsed: 0.44, unchangedFor: 0.11))
    }

    @Test func emptyTextWaitsLonger() {
        #expect(!HostedSpeechPace.shouldReturn(text: "", elapsed: 0.59, unchangedFor: 1))
        #expect(!HostedSpeechPace.shouldReturn(text: "   ", elapsed: 0.59, unchangedFor: 1))
        #expect(HostedSpeechPace.shouldReturn(text: "", elapsed: 0.60, unchangedFor: 0))
    }

    @Test func aNewTakeDropsThePreviousOne() {
        var turns = HostedSpeechTurn()
        let first = turns.start()
        let second = turns.start()
        #expect(first != second)
        #expect(!turns.isCurrent(first))
        #expect(turns.isCurrent(second))
    }
}
