import SwiftUI
import UserNotifications

/// Notifiche Apple (APNs): l'app chiede il permesso, prende il "token" del dispositivo e lo dà all'app web,
/// che lo registra sul server. Il server manda gli avvisi (es. un film della wishlist arrivato su Netflix).
@MainActor
final class Push: NSObject {
    static let shared = Push()
    /// titolo da aprire toccando un avviso (l'app web lo chiede all'avvio, o lo riceve subito se è già aperta)
    var pendingItem: String?
    private var waiting: CheckedContinuation<Data, Error>?
    private var center: UNUserNotificationCenter { .current() }

    func start() { center.delegate = self }

    /// Permesso + registrazione. Restituisce token (esadecimale), ambiente (development/production) e piattaforma
    func enable() async throws -> [String: String] {
        guard try await center.requestAuthorization(options: [.alert, .sound, .badge]) else {
            throw NSError(domain: "Push", code: 1, userInfo: [NSLocalizedDescriptionKey: "Notifications are turned off for Backlog in Settings"])
        }
        let token: Data = try await withCheckedThrowingContinuation { done in
            waiting?.resume(throwing: CancellationError())
            waiting = done
            #if os(macOS)
            NSApplication.shared.registerForRemoteNotifications()
            #else
            UIApplication.shared.registerForRemoteNotifications()
            #endif
        }
        #if os(macOS)
        let platform = "macos"
        #else
        let platform = "ios"
        #endif
        return ["token": token.map { String(format: "%02x", $0) }.joined(), "env": Self.environment, "platform": platform,
                "topic": Bundle.main.bundleIdentifier ?? ""]
    }

    fileprivate func registered(_ token: Data) { waiting?.resume(returning: token); waiting = nil }
    fileprivate func failed(_ error: Error) { waiting?.resume(throwing: error); waiting = nil }

    /// Le build installate col cavo usano i server di prova di Apple, TestFlight e App Store quelli veri:
    /// lo dice il profilo dentro l'app (assente nelle build dell'App Store)
    static var environment: String {
        #if os(macOS)
        let url = Bundle.main.bundleURL.appending(path: "Contents/embedded.provisionprofile")
        #else
        let url = Bundle.main.bundleURL.appending(path: "embedded.mobileprovision")
        #endif
        guard let data = try? Data(contentsOf: url), let text = String(data: data, encoding: .isoLatin1) else { return "production" }
        let compact = text.replacingOccurrences(of: "\\s", with: "", options: .regularExpression)
        return compact.contains("<key>aps-environment</key><string>development</string>")
            || compact.contains("<key>com.apple.developer.aps-environment</key><string>development</string>") ? "development" : "production"
    }
}

extension Notification.Name { static let backlogOpenItem = Notification.Name("backlogOpenItem") }

extension Push: UNUserNotificationCenterDelegate {
    // toccando l'avviso si apre il link (es. il film su Netflix)
    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        let info = response.notification.request.content.userInfo
        let link = info["link"] as? String
        let item = info["item"] as? String
        Task { @MainActor in
            // avviso di un titolo: si apre la sua scheda dentro l'app (Michele, 25/12), non il sito del servizio
            if let item, item.range(of: "^[A-Za-z0-9_.-]{1,100}$", options: .regularExpression) != nil {
                Push.shared.pendingItem = item
                NotificationCenter.default.post(name: .backlogOpenItem, object: item)
            } else if let link, let url = URL(string: link), url.scheme == "https" {
                #if os(macOS)
                NSWorkspace.shared.open(url)
                #else
                await UIApplication.shared.open(url)
                #endif
            }
        }
        completionHandler()
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list, .sound])
    }
}

// Il token arriva al delegato dell'applicazione
#if os(macOS)
final class AppDelegate: NSObject, NSApplicationDelegate {
    func application(_ application: NSApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        Task { @MainActor in Push.shared.registered(deviceToken) }
    }
    func application(_ application: NSApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        Task { @MainActor in Push.shared.failed(error) }
    }
}
#else
final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        Task { @MainActor in Push.shared.registered(deviceToken) }
    }
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        Task { @MainActor in Push.shared.failed(error) }
    }
}
#endif
