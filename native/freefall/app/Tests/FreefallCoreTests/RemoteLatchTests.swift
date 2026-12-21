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
}
