import SwiftUI

// App per iPhone e Mac: la stessa app web di Backlog, contenuta nell'app (cartella web), con salvataggio file nativo.
@main
struct BacklogApp: App {
    @StateObject private var session = Session()
    #if os(macOS)
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    #else
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    #endif

    init() { Push.shared.start() }

    var body: some Scene {
        #if os(macOS)
        Window("Backlog", id: "main") {
            SessionView(session: session)
                .frame(minWidth: 380, minHeight: 560)
        }
        .defaultSize(width: 1100, height: 820)
        .commands {
            CommandGroup(replacing: .newItem) {
                Button("Add Title") { session.web?.addTitle() }
                    .keyboardShortcut("n")
                    .disabled(session.web == nil)
            }
        }
        #else
        WindowGroup {
            SessionView(session: session)
        }
        #endif
    }
}

/// L'app web si crea solo quando la finestra è sullo schermo: su iPhone, con l'SDK 26, una WKWebView creata prima
/// (es. come StateObject dell'app) fa chiudere l'app al primo tocco (stesso difetto trovato in Bilancio, build 8-14).
@MainActor
final class Session: ObservableObject {
    @Published private(set) var web: WebModel?

    func start() {
        guard web == nil else { return }
        web = WebModel()
    }
}

private struct SessionView: View {
    @ObservedObject var session: Session

    var body: some View {
        ZStack {
            if let web = session.web {
                #if os(macOS)
                WebView(model: web)
                #else
                WebView(model: web).ignoresSafeArea()
                #endif
            } else {
                Color(WebModel.background).ignoresSafeArea()
            }
        }
        .onAppear { session.start() }
    }
}
