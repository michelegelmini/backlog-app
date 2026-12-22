#if DEBUG
import WebKit

/// Solo nelle build di prova (mai in quella firmata): apre l'app con i dati finti, controlla che archivio locale
/// e rete funzionino nella web view e scrive l'esito e un'immagine in Documents. Usato dal workflow "App iPhone e Mac".
@MainActor
enum SelfTest {
    static let checks = """
    const out = { secure: isSecureContext, origin: location.origin, width: innerWidth };
    const step = async (name, f) => { try { out[name] = await Promise.race([f(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 15000))]) } catch (e) { out[name] = 'ERROR ' + (e && e.message || e) } };
    await step('localStorage', async () => { localStorage.setItem('selftest', 'ok'); return localStorage.getItem('selftest') });
    await step('network', async () => (await fetch('https://store.steampowered.com/api/storesearch/?term=portal&l=english&cc=IT', { mode: 'no-cors' })).type);
    await step('bridge', async () => { try { await webkit.messageHandlers.backlog.postMessage({ type: 'nope' }) } catch (e) { return String(e.message || e) } });
    out.title = document.querySelector('h1')?.textContent ?? null;
    out.tiles = document.querySelectorAll('.tile').length;
    out.tabs = document.querySelectorAll('.tabbar button').length;
    out.cspErrors = window.__csp ?? [];
    return JSON.stringify(out);
    """

    static func start(_ model: WebModel) {
        let web = model.webView
        web.configuration.userContentController.addUserScript(WKUserScript(
            source: "window.__csp = []; addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI))",
            injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web.load(URLRequest(url: URL(string: WebModel.home.absoluteString + "?demo")!))
        Task {
            try? await Task.sleep(for: .seconds(8))
            let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            var result: String
            do {
                result = try await web.callAsyncJavaScript(checks, contentWorld: .page) as? String ?? "no result"
            } catch { result = "ERROR \(error)" }
            print("SELFTEST \(result)")
            fflush(stdout)
            if let image = try? await web.takeSnapshot(configuration: nil) {
                #if os(macOS)
                let png = image.tiffRepresentation.flatMap { NSBitmapImageRep(data: $0)?.representation(using: .png, properties: [:]) }
                #else
                let png = image.pngData()
                #endif
                try? png?.write(to: docs.appendingPathComponent("selftest.png"))
            }
            try? Data(result.utf8).write(to: docs.appendingPathComponent("selftest.json"))
        }
    }
}
#endif
