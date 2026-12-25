import SwiftUI
import WebKit

#if os(macOS)
typealias PlatformColor = NSColor
#else
typealias PlatformColor = UIColor
#endif

@MainActor
final class WebModel: NSObject, ObservableObject {
    static let home = URL(string: "\(WebFiles.scheme)://app/index.html")!

    let webView: WKWebView
    private let files = WebFiles()

    override init() {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(files, forURLScheme: WebFiles.scheme)
        config.websiteDataStore = .default()
        // trailer: parte al tocco su ▶ e resta dentro la scheda
        config.mediaTypesRequiringUserActionForPlayback = []
        #if os(iOS)
        config.allowsInlineMediaPlayback = true
        #endif
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "backlog")
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsLinkPreview = false
        webView.underPageBackgroundColor = Self.background
        #if os(iOS)
        webView.isOpaque = false
        webView.backgroundColor = Self.background
        webView.scrollView.backgroundColor = Self.background
        webView.scrollView.contentInsetAdjustmentBehavior = .never // i margini li gestisce il CSS (safe-area-inset)
        #endif
        NotificationCenter.default.addObserver(forName: .backlogOpenItem, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.openPendingItem() }
        }
        #if DEBUG
        SelfTest.start(self)
        #else
        webView.load(URLRequest(url: Self.home))
        #endif
    }

    // stessi colori di --bg in src/index.css: niente lampo bianco all'apertura
    static let background: PlatformColor = {
        let light = PlatformColor(red: 1, green: 1, blue: 1, alpha: 1)
        let dark = PlatformColor(red: 0, green: 0, blue: 0, alpha: 1)
        #if os(macOS)
        return NSColor(name: nil) { $0.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? dark : light }
        #else
        return UIColor { $0.userInterfaceStyle == .dark ? dark : light }
        #endif
    }()

    /// apre nell'app web la scheda del titolo dell'avviso toccato
    func openPendingItem() {
        guard let id = Push.shared.pendingItem else { return }
        // true solo se la pagina ha ricevuto l'avviso (chiama preventDefault)
        let js = "!window.dispatchEvent(new CustomEvent('backlog-open', { cancelable: true, detail: \(String(reflecting: id)) }))"
        webView.evaluateJavaScript(js) { result, _ in
            // se la pagina non è ancora pronta, resta in attesa: la chiede lei all'avvio (pendingItem)
            if result as? Bool == true { Task { @MainActor in if Push.shared.pendingItem == id { Push.shared.pendingItem = nil } } }
        }
    }

    /// ⌘N: riusa la scorciatoia "N" dell'app web (aggiungi un titolo)
    func addTitle() {
        webView.evaluateJavaScript("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', cancelable: true })); 0")
    }
}

// MARK: - Messaggi dall'app web (src/native.ts)

extension WebModel: WKScriptMessageHandlerWithReply {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == WebFiles.scheme,
              let body = message.body as? [String: Any], let type = body["type"] as? String else { return (nil, "Not allowed") }
        do {
            switch type {
            case "saveFile":
                guard let name = body["name"] as? String, let content = body["content"] as? String else { return (nil, "Invalid request") }
                try FileSaver.save(name: name, content: content, from: webView)
                return (NSNull(), nil)
            case "pushEnable":
                return (try await Push.shared.enable(), nil)
            case "pendingItem":
                let id = Push.shared.pendingItem
                Push.shared.pendingItem = nil
                return (id ?? NSNull(), nil)
            // Apple TV: le credenziali restano nel Portachiavi, all'app web vanno solo nomi
            case "atvList":
                return (AppleTVs.shared.devices().map { ["name": $0.name, "label": $0.label] }, nil)
            case "atvDiscover":
                let paired = Set(AppleTVs.shared.devices().map(\.name))
                return (await AppleTVs.shared.discover().map { ["name": $0.name, "model": $0.model, "paired": paired.contains($0.name)] as [String: Any] }, nil)
            case "atvPairBegin":
                guard let name = body["name"] as? String else { return (nil, "Invalid request") }
                try await AppleTVs.shared.pairBegin(name: name)
                return (true, nil)
            case "atvPairFinish":
                guard let pin = body["pin"] as? String else { return (nil, "Invalid request") }
                try await AppleTVs.shared.pairFinish(pin: pin, label: body["label"] as? String ?? "")
                return (true, nil)
            case "atvRemove":
                guard let name = body["name"] as? String else { return (nil, "Invalid request") }
                AppleTVs.shared.remove(name: name)
                return (true, nil)
            case "atvRename":
                guard let name = body["name"] as? String, let label = body["label"] as? String else { return (nil, "Invalid request") }
                AppleTVs.shared.rename(name: name, label: label)
                return (true, nil)
            case "atvPlay":
                guard let name = body["name"] as? String, let url = body["url"] as? String, url.hasPrefix("https://") || url.contains("://") else { return (nil, "Invalid request") }
                try await AppleTVs.shared.play(name: name, url: url)
                return (true, nil)
            default:
                return (nil, "Unknown request")
            }
        } catch {
            return (nil, error.localizedDescription)
        }
    }
}

// MARK: - Navigazione

extension WebModel: WKNavigationDelegate, WKUIDelegate {
    // dentro la finestra resta solo l'app; i link esterni si aprono nel browser
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if url.scheme == WebFiles.scheme { return .allow }
        // riquadri dentro la pagina (lettore dei trailer YouTube): restano dentro l'app
        if let frame = action.targetFrame, !frame.isMainFrame, url.scheme == "https" || url.absoluteString == "about:blank" || url.absoluteString == "about:srcdoc" { return .allow }
        if url.scheme == "https", action.navigationType == .linkActivated {
            #if os(macOS)
            NSWorkspace.shared.open(url)
            #else
            await UIApplication.shared.open(url)
            #endif
        }
        return .cancel
    }

    // iOS può chiudere il processo web in background: si ricarica invece di restare su una pagina bianca
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.load(URLRequest(url: Self.home))
    }

    #if os(macOS)
    // scelta dei file: su Mac va gestita qui
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo) async -> [URL]? {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        return await panel.begin() == .OK ? panel.urls : nil
    }
    #endif
}

// MARK: - SwiftUI

#if os(macOS)
struct WebView: NSViewRepresentable {
    let model: WebModel
    func makeNSView(context: Context) -> WKWebView { model.webView }
    func updateNSView(_ view: WKWebView, context: Context) {}
}
#else
struct WebView: UIViewRepresentable {
    let model: WebModel
    func makeUIView(context: Context) -> WKWebView { model.webView }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
#endif
