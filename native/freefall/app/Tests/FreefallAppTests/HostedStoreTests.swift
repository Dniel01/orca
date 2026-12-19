import Foundation
import Testing
@testable import FreefallApp

@Suite struct HostedStoreTests {
    @Test func hostedSettingsAreNotStoredUnderTheBundleId() {
        #expect(HostedStore.name != "com.stablyai.orca.freefall")
        #expect(HostedStore.name != "ai.freefall.app")
        #expect(HostedStore.resolvedName != Bundle.main.bundleIdentifier)
        #expect(HostedStore.resolvedName != "com.stablyai.orca.freefall")
    }
}
