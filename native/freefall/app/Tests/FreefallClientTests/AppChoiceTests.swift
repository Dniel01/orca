import FreefallCore
import Testing
@testable import FreefallClient

@Suite struct AppChoiceTests {
    @Test func twoCloseAppsBecomeTwoButtons() {
        let heard = Hearing.local("abre kodex", names: ["Codex", "Codecs", "Safari"])
        let question = heard.question
        #expect(question?.options == ["Codex", "Codecs"])
        #expect(question?.prompt == "¿Codex o Codecs?")
        let model = BuddyModel()
        model.showAppChoice(BuddyModel.AppChoice(
            prompt: question?.prompt ?? "", options: question?.options ?? [], heard: question?.heard ?? "", order: heard.text))
        #expect(model.appChoice?.options == ["Codex", "Codecs"])
        #expect(model.appChoice?.prompt == "¿Codex o Codecs?")
        #expect(model.bubble == nil)
    }
}
