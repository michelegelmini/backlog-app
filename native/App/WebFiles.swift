import Foundation
import UniformTypeIdentifiers
import WebKit

/// Serve i file dell'app web dalla cartella `web` dentro l'app. Nessun file arriva dalla rete.
final class WebFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "backlog-app"

    // copertine da Steam, PlayStation e Apple, trailer da Steam; le chiamate vanno solo in https al server collegato
    private static let csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        + "img-src 'self' data: blob: https:; media-src 'self' blob: https:; font-src 'self'; connect-src 'self' https:; "
        + "worker-src 'self'; frame-src https:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"

    private let root = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true).standardizedFileURL

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let path = url.path.isEmpty || url.path == "/" ? "/index.html" : url.path
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            reply(task, url, 404, "text/plain", Data())
            return
        }
        reply(task, url, 200, Self.mime(file.pathExtension), data)
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {}

    private func reply(_ task: any WKURLSchemeTask, _ url: URL, _ status: Int, _ mime: String, _ data: Data) {
        let headers = [
            "Content-Type": mime,
            "Content-Length": String(data.count),
            "Content-Security-Policy": Self.csp,
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "Cache-Control": "no-cache",
        ]
        task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }

    private static func mime(_ ext: String) -> String {
        switch ext {
        case "html": "text/html; charset=utf-8"
        case "js", "mjs": "text/javascript; charset=utf-8"
        case "css": "text/css; charset=utf-8"
        case "svg": "image/svg+xml"
        default: UTType(filenameExtension: ext)?.preferredMIMEType ?? "application/octet-stream"
        }
    }
}
