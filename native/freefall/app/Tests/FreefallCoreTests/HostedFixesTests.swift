import Foundation
import Testing
@testable import FreefallCore

@Suite struct HostedProblemTests {
    @Test func accountAndPlanReachSettings() {
        let missing = "Freefall could not find a trusted Claude CLI. Install it yourself, sign in with `claude login`."
        #expect(HostedProblems.settingsCode(missing) == "claude-missing")
        #expect(HostedProblems.settingsCode("the Claude CLI is not signed in. Run `claude login`.") == "claude-signed-out")
        #expect(HostedProblems.settingsCode("Freefall could not find a trusted Cursor CLI. Install cursor-agent, sign in.") == "cursor-missing")
        #expect(HostedProblems.settingsCode("the Cursor CLI is not signed in. Run `cursor-agent login`.") == "cursor-signed-out")
        #expect(HostedProblems.settingsCode("Freefall could not find a trusted Codex CLI. Run `codex login`.") == "codex-missing")
        #expect(HostedProblems.settingsCode("the Codex CLI is not signed in. Run `codex login`.") == "codex-signed-out")
        #expect(HostedProblems.settingsCode("your Claude plan limit looks exhausted; try again later.") == "plan-limit")
        #expect(HostedProblems.settingsCode("your Cursor plan limit looks exhausted.") == "plan-limit")
        #expect(HostedProblems.settingsCode("rate limit") == "plan-limit")
        #expect(HostedProblems.settingsCode("out of extra usage") == "plan-limit")
        #expect(HostedProblems.settingsCode("cuota") == "plan-limit")
        #expect(HostedProblems.settingsCode("el uso está agotado") == "plan-limit")
        #expect(HostedProblems.settingsCode("se llegó al límite") == "plan-limit")
    }

    @Test func otherTaskErrorsStayOutOfSettings() {
        #expect(HostedProblems.settingsCode("upgrade your plan") == nil)
        #expect(HostedProblems.settingsCode("el plan de hoy") == nil)
        #expect(HostedProblems.settingsCode("plan") == nil)
        #expect(HostedProblems.settingsCode("redesign the button") == nil)
        #expect(HostedProblems.settingsCode("That command did not run") == nil)
        #expect(HostedProblems.settingsCode("add a payment method") == nil)
        #expect(HostedProblems.engineCode("the brain is down") == "engine-failed")
    }

    @Test func aLiteralCodeWinsAndAGoodAnswerClearsTheNote() {
        #expect(HostedProblems.engineCode("see claude-signed-out") == "claude-signed-out")
        let kept = HostedProblems.keepNote(answer: "your Claude plan limit looks exhausted", isProblem: true, providerChanged: false)
        #expect(HostedProblems.settingsCode(kept ?? "") == "plan-limit")
        #expect(HostedProblems.keepNote(answer: "Listo", isProblem: false, providerChanged: false) == nil)
        #expect(HostedProblems.keepNote(answer: "your Claude plan limit looks exhausted", isProblem: true, providerChanged: true) == nil)
    }
}

@Suite struct HostedClockTests {
    @Test func modelTimeUpdatesOnEveryRequest() {
        var clocks = HostedClocks()
        clocks.beat("asked", value: nil, now: 10)
        clocks.beat("model", value: 80, now: 10.2)
        #expect(clocks.lastModelMs == 80)
        #expect(clocks.modelOpen == false)
        clocks.beat("answer", value: nil, now: 12)
        #expect(clocks.lastModelMs == 80)

        clocks.beat("asked", value: nil, now: 20)
        #expect(clocks.modelOpen == true)
        clocks.beat("model", value: 40, now: 20.1)
        #expect(clocks.lastModelMs == 40)
        #expect(clocks.modelOpen == false)
    }

    @Test func answerUsesTheWallClockOnlyWhenTheEngineSentNone() {
        var clocks = HostedClocks()
        clocks.beat("asked", value: nil, now: 2)
        clocks.beat("answer", value: nil, now: 2.5)
        #expect(clocks.lastModelMs == 500)
        #expect(clocks.modelOpen == false)
    }
}

@Suite struct HostedConfirmCopyTests {
    @Test func hostedWaitCancelsAndSpeaksSpanish() {
        #expect(HostedConfirm.seconds == 10)
        #expect(HostedConfirm.yes(language: "es") == "Sí, hazlo")
        #expect(HostedConfirm.no(language: "es") == "No")
        #expect(HostedConfirm.countdown(seconds: 10, language: "es") == "se cancela en 10 s")
        #expect(HostedConfirm.voice(summary: "pulsar space", seconds: 10, language: "es") == "pulsar space. se cancela en 10 s")
        #expect(HostedConfirm.yes(language: "en") == "Yes, do it")
        #expect(HostedConfirm.countdown(seconds: 10, language: "en") == "cancels in 10 s")
    }

    @Test func engineSummariesKeepNamesAndTypedText() {
        #expect(HostedSummary.spanish(#"press space (button "Delete selected")"#) == #"pulsar space (botón "Delete selected")"#)
        #expect(HostedSummary.spanish(#"press #2 (button "OK" in dialog "Save")"#) == #"pulsar #2 (botón "OK" en el diálogo "Save")"#)
        #expect(HostedSummary.spanish(#"press return (the focused element is unknown)"#) == "pulsar return (no se sabe qué está enfocado)")
        #expect(HostedSummary.spanish(#"press return (the focused element is textfield "Message", where Return may send)"#)
                == #"pulsar return (lo enfocado es campo "Message", y Return puede enviar)"#)
        #expect(HostedSummary.spanish(#"type "Hola (mundo)""#) == #"escribir "Hola (mundo)""#)
        #expect(HostedSummary.spanish(#"open "Notes""#) == #"abrir "Notes""#)
        #expect(HostedSummary.spanish(#"click 10 20 (held: cmd, shift)"#) == "clic en 10, 20 (con: cmd, shift)")
        #expect(HostedSummary.spanish("scroll 10 20 0 -3") == "desplazar 0, -3 en 10, 20")
        #expect(HostedSummary.spanish("hola") == nil)
        #expect(HostedStrings.ui(#"open "Notes""#, language: "es") == #"abrir "Notes""#)
        #expect(HostedStrings.ui(#"open "Notes""#, language: "en") == #"open "Notes""#)
        #expect(HostedStrings.ui("hola", language: "es") == "hola")
    }
}
