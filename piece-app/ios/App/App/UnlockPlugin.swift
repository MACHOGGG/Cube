import Capacitor
import StoreKit
import UIKit

/// 一次付款解锁付费章（非消耗型商品），直接用系统自带的 StoreKit 2，不经第三方、不要服务器。
/// 网页那一头是 piece-app/web/shop.js，四个方法和一个事件写在那个文件开头。
///
/// 有没有买过不自己记账：每次问 `Transaction.currentEntitlements`——换手机、重装之后它自己就有，退款之后它自己就没了。
@objc(UnlockPlugin)
class UnlockPlugin: CAPInstancePlugin, CAPBridgedPlugin {
    let identifier = "UnlockPlugin"
    let jsName = "Unlock"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "product", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "buy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise)
    ]

    /// App Store Connect 里建的商品要用同一个 ID。建好之后不能改，也不能重用。
    private static let productId = "com.piece.shapepuzzle.full"
    private var updates: Task<Void, Never>?

    /// 一启动就听：家长批准的购买、没收尾的交易、退款都从这里来。
    override func load() {
        updates = Task { [weak self] in
            for await result in StoreKit.Transaction.updates {
                guard case .verified(let transaction) = result, transaction.productID == Self.productId else { continue }
                await transaction.finish()
                let owned = await Self.owned()
                self?.notifyListeners("change", data: ["owned": owned])
            }
        }
    }

    deinit { updates?.cancel() }

    private static func owned() async -> Bool {
        for await result in StoreKit.Transaction.currentEntitlements {
            if case .verified(let transaction) = result, transaction.productID == productId { return true }
        }
        return false
    }

    private static func fetchProduct() async throws -> Product? {
        try await Product.products(for: [productId]).first
    }

    @objc func status(_ call: CAPPluginCall) {
        Task { call.resolve(["owned": await Self.owned()]) }
    }

    @objc func product(_ call: CAPPluginCall) {
        Task {
            do {
                guard let product = try await Self.fetchProduct() else { return call.reject("no product") }
                call.resolve(["price": product.displayPrice, "canBuy": AppStore.canMakePayments])
            } catch { call.reject(error.localizedDescription) }
        }
    }

    @objc func buy(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                guard let product = try await Self.fetchProduct() else { return call.reject("no product") }
                let result: Product.PurchaseResult
                if #available(iOS 17.0, *), let scene = self.bridge?.viewController?.view.window?.windowScene {
                    result = try await product.purchase(confirmIn: scene)
                } else {
                    result = try await product.purchase()
                }
                switch result {
                case .success(.verified(let transaction)):
                    await transaction.finish()
                    call.resolve(["result": "owned"])
                case .pending:
                    call.resolve(["result": "pending"])
                case .userCancelled:
                    call.resolve(["result": "cancelled"])
                default:
                    call.reject("unverified")
                }
            } catch { call.reject(error.localizedDescription) }
        }
    }

    /// 只在玩家点了「恢复购买」时调：`AppStore.sync()` 会弹出系统的登录框。
    @objc func restore(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                call.resolve(["owned": await Self.owned()])
            } catch StoreKitError.userCancelled {
                call.resolve(["cancelled": true])
            } catch { call.reject(error.localizedDescription) }
        }
    }
}

/// Capacitor 自带的那一屏，加上购买插件、震动和进度备份（PhonePlugin.swift）。
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(UnlockPlugin())
        bridge?.registerPluginInstance(PhonePlugin())
        // 这里网页还没开始载入，所以页面头一次读存档之前，备份就已经放回去了。
        if let script = PhonePlugin.restoreScript() {
            bridge?.webView?.configuration.userContentController.addUserScript(script)
        }
    }
}
