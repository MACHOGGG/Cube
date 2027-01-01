import Capacitor
import UIKit
import WebKit

/// 网页做不到、要靠手机系统做的两件小事。网页那一头在 jigsaw-app/web/shop.js 的 boot()。
///   tap   震动：iPhone 的网页没有震动接口（navigator.vibrate），开关开着也不震。
///   keep  把存档抄一份进 UserDefaults：网页的 localStorage 在手机空间不够时可能被系统清掉，过关记录就全没了。
@objc(PhonePlugin)
class PhonePlugin: CAPInstancePlugin, CAPBridgedPlugin {
    let identifier = "PhonePlugin"
    let jsName = "Phone"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "tap", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "keep", returnType: CAPPluginReturnPromise)
    ]

    /// 和 public/jigsaw/js/store.js 的 KEY 是同一把钥匙。
    private static let key = "jigdrop.v1"

    /// 只在网页那一份不见了的时候放回去；网页那一份还在，就以它为准。
    static func restoreScript() -> WKUserScript? {
        guard let saved = UserDefaults.standard.string(forKey: key),
              let data = try? JSONEncoder().encode(saved),
              let text = String(data: data, encoding: .utf8) else { return nil }
        let source = "try { if (!localStorage.getItem('\(key)')) localStorage.setItem('\(key)', \(text)); } catch (e) {}"
        return WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }

    @objc func keep(_ call: CAPPluginCall) {
        if let data = call.getString("data") { UserDefaults.standard.set(data, forKey: Self.key) }
        call.resolve()
    }

    @objc func tap(_ call: CAPPluginCall) {
        let kind = call.getString("kind")
        DispatchQueue.main.async {
            switch kind {
            case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
            case "error": UINotificationFeedbackGenerator().notificationOccurred(.error)
            default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
            }
            call.resolve()
        }
    }
}
