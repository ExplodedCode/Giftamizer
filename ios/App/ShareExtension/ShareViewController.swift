import UIKit
import UniformTypeIdentifiers

/// "Share to Giftamizer" from Safari, store apps and anything else that shares a link or text.
///
/// It has no screen of its own: it saves what was shared into the App Group and sends the person
/// into the app. @capgo/capacitor-share-target reads "share-target-data" from the same group and
/// raises a `shareReceived` event, which NativeBridge turns into the new-item dialog. If iOS refuses
/// to open the app from here, the app picks the data up the next time it opens.
class ShareViewController: UIViewController {
    private let appGroupId = "group.com.giftamizer.giftamizer"
    private let appURL = URL(string: "com.giftamizer.giftamizer://share")!

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .clear
        Task { await handleShare() }
    }

    private func handleShare() async {
        guard let item = extensionContext?.inputItems.first as? NSExtensionItem else {
            return finish()
        }

        var texts: [String] = []
        for provider in item.attachments ?? [] {
            if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier),
               let value = try? await provider.loadItem(forTypeIdentifier: UTType.url.identifier) {
                if let url = value as? URL { texts.append(url.absoluteString) }
                else if let text = value as? String { texts.append(text) }
            } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier),
                      let value = try? await provider.loadItem(forTypeIdentifier: UTType.plainText.identifier),
                      let text = value as? String {
                texts.append(text)
            }
        }
        guard !texts.isEmpty else { return finish() }

        let title = item.attributedContentText?.string ?? item.attributedTitle?.string ?? ""
        let defaults = UserDefaults(suiteName: appGroupId)
        defaults?.set(["title": title, "texts": texts, "files": [[String: Any]]()] as [String: Any], forKey: "share-target-data")
        defaults?.synchronize()

        openHostApp()
        finish()
    }

    /// Share extensions are not allowed to open their app through `extensionContext.open`, so walk
    /// the responder chain to the UIApplication instead. Best effort: the data is already saved.
    private func openHostApp() {
        var responder: UIResponder? = self
        while let current = responder {
            if let application = current as? UIApplication {
                application.open(appURL, options: [:], completionHandler: nil)
                return
            }
            responder = current.next
        }
    }

    private func finish() {
        extensionContext?.completeRequest(returningItems: [], completionHandler: nil)
    }
}
