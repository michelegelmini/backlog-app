import WebKit

/// Backup: finestra Save su Mac, foglio di condivisione (Save to Files) su iPhone.
@MainActor
enum FileSaver {
    static func save(name: String, content: String, from webView: WKWebView) throws {
        let safeName = (name as NSString).lastPathComponent
        #if os(macOS)
        let panel = NSSavePanel()
        panel.nameFieldStringValue = safeName
        if panel.runModal() == .OK, let url = panel.url {
            try Data(content.utf8).write(to: url, options: .atomic)
        }
        #else
        // il file può contenere dati in chiaro: sta in una cartella sua, protetta, e si cancella alla chiusura del foglio
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let file = dir.appendingPathComponent(safeName)
        try Data(content.utf8).write(to: file, options: [.atomic, .completeFileProtection])
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: dir) }
        sheet.popoverPresentationController?.sourceView = webView
        sheet.popoverPresentationController?.sourceRect = CGRect(x: webView.bounds.midX, y: webView.bounds.midY, width: 1, height: 1)
        var top = webView.window?.rootViewController
        while let next = top?.presentedViewController { top = next }
        top?.present(sheet, animated: true)
        #endif
    }
}
