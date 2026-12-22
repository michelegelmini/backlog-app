import SwiftUI

// App per iPhone e Mac: la stessa app web di Backlog, contenuta nell'app (cartella web), con salvataggio file nativo.
@main
struct BacklogApp: App {
    @StateObject private var web = WebModel()

    var body: some Scene {
        #if os(macOS)
        Window("Backlog", id: "main") {
            WebView(model: web)
                .frame(minWidth: 380, minHeight: 560)
        }
        .defaultSize(width: 1100, height: 820)
        .commands {
            CommandGroup(replacing: .newItem) {
                Button("Add Title") { web.addTitle() }
                    .keyboardShortcut("n")
            }
        }
        #else
        WindowGroup {
            WebView(model: web)
                .ignoresSafeArea()
        }
        #endif
    }
}
