import Testing
@testable import FreefallCore

@Suite struct RemoteLatchTests {
    private let order = "Abre la app Notas y crea una nota nueva titulada \"Compras\""

    @Test func aPreviousStopDoesNotCloseTheOrder() {
        var latch = RemoteLatch()
        let stopped = TaskUpdated(taskID: "1", state: "stopped", title: "abre la app Notas", notes: ["se paró"], origin: "user")
        #expect(latch.note(stopped, orderText: order) == nil)
        #expect(latch.taskID == nil)

        let other = TaskUpdated(taskID: "3", state: "queued", title: "otra cosa", origin: "user")
        #expect(latch.note(other, orderText: order) == nil)
        #expect(latch.taskID == nil)

        let born = TaskUpdated(taskID: "2", state: "active", title: order, origin: "user")
        #expect(latch.note(born, orderText: order) == nil)
        #expect(latch.taskID == "2")

        let again = TaskUpdated(taskID: "1", state: "failed", title: "abre la app Notas", origin: "user")
        #expect(latch.note(again, orderText: order) == nil)
        #expect(latch.taskID == "2")
    }

    @Test func aModelTaskIsIgnored() {
        var latch = RemoteLatch()
        let model = TaskUpdated(taskID: "9", state: "active", title: order, origin: "model")
        #expect(latch.note(model, orderText: order) == nil)
        #expect(latch.taskID == nil)
        let modelFailed = TaskUpdated(taskID: "9", state: "failed", title: order, notes: ["no"], origin: "model")
        #expect(latch.note(modelFailed, orderText: order) == nil)

        let born = TaskUpdated(taskID: "10", state: "queued", title: "  \(order)  ", origin: nil)
        #expect(latch.note(born, orderText: order) == nil)
        #expect(latch.taskID == "10")
    }

    @Test func doneOfTheGoodTaskFinishes() {
        var latch = RemoteLatch()
        let early = TaskUpdated(taskID: "2", state: "done", title: order, notes: ["tarde"], origin: "user")
        #expect(latch.note(early, orderText: order) == nil)
        #expect(latch.taskID == nil)

        let born = TaskUpdated(taskID: "2", state: "active", title: order, origin: "user")
        #expect(latch.note(born, orderText: order) == nil)
        let done = TaskUpdated(taskID: "2", state: "done", title: order, notes: ["Nota Compras creada"])
        let end = latch.note(done, orderText: order)
        #expect(end?.ok == true)
        #expect(end?.estado == "terminó")
        #expect(end?.summary == "Nota Compras creada")
    }

    @Test func aFailureCarriesTheReason() {
        var noted = RemoteLatch()
        #expect(noted.note(TaskUpdated(taskID: "4", state: "active", title: order), orderText: order) == nil)
        let withNote = noted.note(
            TaskUpdated(taskID: "4", state: "failed", title: order, notes: ["", "no está Notas"]),
            orderText: order)
        #expect(withNote?.estado == "falló")
        #expect(withNote?.summary == "no está Notas")

        var bare = RemoteLatch()
        #expect(bare.note(TaskUpdated(taskID: "5", state: "active", title: order), orderText: order) == nil)
        let stopped = bare.note(TaskUpdated(taskID: "5", state: "stopped", title: order), orderText: order)
        #expect(stopped?.estado == "falló")
        #expect(stopped?.ok == false)
        #expect(stopped?.summary == "Parada: \(order)")

        #expect(RemoteLatch.summary(ok: true, update: TaskUpdated(taskID: "6", state: "done", title: order)) == "Hecho.")
    }

    @Test func titlesMatchWithoutCaseSpacesOrFinalPunctuation() {
        #expect(RemoteLatch.titlesMatch("Abre la Calculadora.", "abre la calculadora"))
        #expect(RemoteLatch.titlesMatch("  abre   la\tcalculadora  ", "abre la calculadora"))
        #expect(RemoteLatch.titlesMatch("nota \"Compras\".", "nota \"compras\""))
        #expect(RemoteLatch.titlesMatch("Envía el correo", "envia el correo"))
        #expect(!RemoteLatch.titlesMatch("abre Notas", "cierra Notas"))
        #expect(!RemoteLatch.titlesMatch("abre Notas", ""))
    }

    @Test func aLooseTitleLatchesAtOnce() {
        var latch = RemoteLatch()
        latch.open(at: 10)
        let born = TaskUpdated(taskID: "2", state: "active", title: "ABRE LA CALCULADORA.", origin: "user")
        #expect(latch.note(born, orderText: "abre la calculadora", now: 10) == nil)
        #expect(latch.taskID == "2")
    }

    @Test func aDifferentTitleWaitsOutTheGraceThenKeepsTheFirstLiveTask() {
        var latch = RemoteLatch()
        latch.open(at: 0)
        let model = TaskUpdated(taskID: "8", state: "active", title: "titulo viejo", origin: "model")
        #expect(latch.note(model, orderText: order, now: 0.2) == nil)
        let born = TaskUpdated(taskID: "4", state: "active", title: "titulo viejo", origin: "user")
        #expect(latch.note(born, orderText: order, now: 0.4) == nil)
        #expect(latch.taskID == nil)
        let done = TaskUpdated(taskID: "4", state: "done", title: "titulo viejo", notes: ["lista escrita"])
        #expect(latch.note(done, orderText: order, now: 1) == nil)
        #expect(latch.taskID == nil)
        let end = latch.commit(now: 3)
        #expect(latch.taskID == "4")
        #expect(end?.ok == true)
        #expect(end?.summary == "lista escrita")
    }

    @Test func afterTheGraceTheNextLiveTaskLatchesAndAModelTaskDoesNot() {
        var latch = RemoteLatch(grace: 3)
        latch.open(at: 10)
        let early = TaskUpdated(taskID: "1", state: "queued", title: "otra", origin: "user")
        #expect(latch.note(early, orderText: order, now: 12) == nil)
        #expect(latch.taskID == nil)
        let model = TaskUpdated(taskID: "2", state: "active", title: "otra", origin: "model")
        #expect(latch.note(model, orderText: order, now: 12.5) == nil)
        #expect(latch.taskID == nil)
        #expect(latch.commit(now: 13) == nil)
        #expect(latch.taskID == "1")
        let stopped = latch.note(TaskUpdated(taskID: "1", state: "stopped", title: "otra"), orderText: order, now: 20)
        #expect(stopped?.ok == false)
        #expect(stopped?.estado == "falló")

        var onlyModel = RemoteLatch()
        onlyModel.open(at: 0)
        #expect(onlyModel.note(model, orderText: order, now: 5) == nil)
        #expect(onlyModel.commit(now: 5) == nil)
        #expect(onlyModel.taskID == nil)
    }

    @Test func deadlinesAreInjectable() {
        #expect(RemoteDeadline.waitingSummary(since: 0, now: 299, limit: 300) == nil)
        #expect(RemoteDeadline.waitingSummary(since: 0, now: 300, limit: 300) == "Dani no contestó a tiempo.")
        #expect(RemoteDeadline.stallSummary(lastSignal: 10, now: 129, limit: 120) == nil)
        #expect(RemoteDeadline.stallSummary(lastSignal: 10, now: 130, limit: 120) == "Ghost se quedó parado sin avanzar.")
        #expect(RemoteOrder.busyLine(text: "borra el archivo", waiting: true).contains("esperando que Dani diga sí a:"))
        #expect(RemoteOrder.busyLine(text: "abre Notas", waiting: false).contains("trabajando en:"))
    }
}
