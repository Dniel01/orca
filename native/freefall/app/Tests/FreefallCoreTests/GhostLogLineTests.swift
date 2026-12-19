import Testing
@testable import FreefallCore

@Suite struct GhostLogLineTests {
    @Test func fieldsStaySortedAndOnOneLine() {
        let line = GhostLogLine.format(event: "listen-end", fields: ["empty": "yes", "chars": "0", "note": "a\nb"])
        #expect(line == "listen-end chars=0 empty=yes note=a b")
        #expect(!line.contains("\n"))
    }

    @Test func theFileRotatesAtOneMegabyte() {
        #expect(GhostLogLine.maxBytes == 1_048_576)
        #expect(!GhostLogLine.needsRotation(byteCount: 1_048_575))
        #expect(GhostLogLine.needsRotation(byteCount: 1_048_576))
    }
}
