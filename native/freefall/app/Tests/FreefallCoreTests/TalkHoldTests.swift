import Testing
@testable import FreefallCore

@Suite struct TalkHoldTests {
    private let chord = Shortcut(keyCode: 49, modifiers: [.control])

    @Test func holdStartsAndReleaseSends() {
        var watch = TalkWatch()
        let down = watch.keyDown(keyCode: 49, modifiers: [.control], shortcut: chord, isRepeat: false)
        #expect(down == TalkWatch.Verdict(edge: .down, swallow: true))
        #expect(watch.holding)
        let again = watch.keyDown(keyCode: 49, modifiers: [.control], shortcut: chord, isRepeat: false)
        #expect(again == TalkWatch.Verdict(edge: .drop, swallow: true))
        let up = watch.keyUp(keyCode: 49, shortcut: chord)
        #expect(up == TalkWatch.Verdict(edge: .up, swallow: true))
        #expect(!watch.holding)
    }

    @Test func aRepeatDoesNotStartAnotherListen() {
        var watch = TalkWatch()
        let repeatDown = watch.keyDown(keyCode: 49, modifiers: [.control], shortcut: chord, isRepeat: true)
        #expect(repeatDown == TalkWatch.Verdict(edge: .drop, swallow: true))
        #expect(!watch.holding)
    }

    @Test func aSpaceThatWasNeverHeldIsLeftAlone() {
        var watch = TalkWatch()
        let up = watch.keyUp(keyCode: 49, shortcut: chord)
        #expect(up == TalkWatch.Verdict(edge: .pass, swallow: false))
        let other = watch.keyDown(keyCode: 49, modifiers: [.shift], shortcut: chord, isRepeat: false)
        #expect(other.swallow == false)
        #expect(other.edge == .pass)
    }

    @Test func lettingGoOfTheModifierEndsTheHold() {
        var watch = TalkWatch()
        _ = watch.keyDown(keyCode: 49, modifiers: [.control], shortcut: chord, isRepeat: false)
        let flags = watch.flagsChanged(modifiers: [], shortcut: chord)
        #expect(flags == TalkWatch.Verdict(edge: .up, swallow: false))
        #expect(!watch.holding)
        let stray = watch.keyUp(keyCode: 49, shortcut: chord)
        #expect(stray.swallow == false)
    }

    @Test func carbonAndTheTapShareOneHold() {
        var watch = TalkWatch()
        #expect(watch.noteDown() == .down)
        #expect(watch.noteDown() == .drop)
        #expect(watch.noteUp() == .up)
        #expect(watch.noteUp() == .pass)
    }
}
