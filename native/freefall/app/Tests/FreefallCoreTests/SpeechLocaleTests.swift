import Testing
@testable import FreefallCore

@Suite struct SpeechLocaleTests {
    @Test func spanishPrefersTheRegionThenSpain() {
        let ids = ["en-US", "es-MX", "es-ES"]
        #expect(SpeechLocalePick.pick(language: "es", region: "MX", macLanguage: "en", identifiers: ids) == "es-MX")
        #expect(SpeechLocalePick.pick(language: "es", region: "DO", macLanguage: "en", identifiers: ids) == "es-ES")
        #expect(SpeechLocalePick.pick(language: "es-MX", region: "ES", macLanguage: "en", identifiers: ids) == "es-MX")
        #expect(SpeechLocalePick.pick(language: "es_ES", region: "US", macLanguage: "en", identifiers: ids) == "es-ES")
    }

    @Test func anEmptyLanguageUsesTheMac() {
        let ids = ["es-ES", "en-US"]
        #expect(SpeechLocalePick.pick(language: "", region: "US", macLanguage: "en", identifiers: ids) == "en-US")
        #expect(SpeechLocalePick.pick(language: "", region: "DO", macLanguage: "es", identifiers: ids) == "es-ES")
    }

    @Test func aLanguageWithNoModelIsNil() {
        #expect(SpeechLocalePick.pick(language: "fr", region: "FR", macLanguage: "es", identifiers: ["es-ES", "en-US"]) == nil)
        #expect(SpeechLocalePick.pick(language: "es", region: "ES", macLanguage: "es", identifiers: []) == nil)
    }

    @Test func theFirstSortedMatchIsTheFallback() {
        #expect(SpeechLocalePick.pick(language: "pt", region: "ZZ", macLanguage: "es", identifiers: ["pt-BR", "pt-AO"]) == "pt-AO")
    }
}
