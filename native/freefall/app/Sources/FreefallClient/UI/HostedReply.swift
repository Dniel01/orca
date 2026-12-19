import AppKit
import FreefallCore
import SwiftUI

/// The full reply beside the companion. Solid surface, readable, closable, with copy.
struct HostedReplyBubble: View {
    let text: String
    let copyTitle: String
    let closeTitle: String
    var onCopy: () -> Void
    var onClose: () -> Void
    @ViewState private var copied = false

    var body: some View {
        let copyHelp = copied ? HostedStrings.ui("Copied", language: Theme.uiLanguage) : copyTitle
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 4) {
                Spacer(minLength: 0)
                iconButton(copied ? "checkmark" : "doc.on.doc", help: copyHelp) {
                    onCopy()
                    copied = true
                }
                iconButton("xmark", help: closeTitle, action: onClose)
            }
            ScrollView(.vertical) {
                Text(text)
                    .font(Theme.Typography.body)
                    .foregroundStyle(Theme.Palette.ink)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .textSelection(.enabled)
            }
            .frame(maxHeight: 240)
        }
        .padding(12)
        .floatingSurface(RoundedRectangle(cornerRadius: Theme.Radius.bubble, style: .continuous))
        .accessibilityElement(children: .contain)
    }

    private func iconButton(_ symbol: String, help: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(Theme.Palette.ink)
                .frame(width: 28, height: 28)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .help(help)
        .accessibilityLabel(help)
    }
}
