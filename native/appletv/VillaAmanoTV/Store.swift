import Foundation
import Security
import SwiftUI

/// Houdt de tv-status bij: koppelen, elke 15 s tv-state ophalen, ontbijt bestellen.
@MainActor
final class Store: ObservableObject {
    static let base = URL(string: "https://www.villa-amano.be")!
    static let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0.0"

    @Published var state: TVState?
    @Published var pairCode: String?
    @Published var offline = false
    @Published var lang = "nl"
    @Published var toast: String?
    private var secret: String? = Keychain.get("va_tv_s")
    private var fastUntil = Date.distantPast
    private var task: Task<Void, Never>?
    private var lastMsg: Double = 0

    func start() {
        task?.cancel()
        if let d = UserDefaults.standard.data(forKey: "va_tv_d"), let s = try? JSONDecoder().decode(TVState.self, from: d) { state = s; lang = s.lang ?? "nl" }
        task = Task { [weak self] in
            while !Task.isCancelled {
                guard let self else { return }
                let wait = await self.poll()
                try? await Task.sleep(nanoseconds: UInt64(wait * 1_000_000_000))
            }
        }
    }
    func refreshSoon() { fastUntil = Date().addingTimeInterval(120); start() }

    private func request(_ a: String, method: String = "GET", body: [String: Any]? = nil) -> URLRequest {
        var r = URLRequest(url: URL(string: "/api/ops?a=\(a)", relativeTo: Store.base)!)
        r.httpMethod = method; r.cachePolicy = .reloadIgnoringLocalCacheData; r.timeoutInterval = 15
        r.setValue("application/json", forHTTPHeaderField: "content-type")
        r.setValue(secret ?? "", forHTTPHeaderField: "x-tv")
        r.setValue("appletv", forHTTPHeaderField: "x-tv-platform")
        r.setValue(Store.version, forHTTPHeaderField: "x-tv-version")
        if let body { r.httpBody = try? JSONSerialization.data(withJSONObject: body) }
        return r
    }

    /// Eén ronde; geeft terug hoeveel seconden te wachten.
    private func poll() async -> Double {
        do {
            if secret == nil {
                let (d, _) = try await URLSession.shared.data(for: request("tv-pair-start", method: "POST", body: [:]))
                let p = try JSONDecoder().decode(PairStart.self, from: d)
                secret = p.secret; Keychain.set("va_tv_s", p.secret); pairCode = p.code; offline = false
                return 5
            }
            let (d, _) = try await URLSession.shared.data(for: request("tv-state"))
            let s = try JSONDecoder().decode(TVState.self, from: d)
            offline = false
            if s.paired {
                pairCode = nil
                if state?.lang != s.lang { lang = s.lang ?? "nl" }
                if let m = s.msg, m.t != lastMsg { if lastMsg != 0 || Date().timeIntervalSince1970 * 1000 - m.t < 120_000 { show(m.text) }; lastMsg = m.t }
                if state != s { state = s; UserDefaults.standard.set(d, forKey: "va_tv_d") }
                return Date() < fastUntil ? 5 : 15
            }
            if let c = s.code { pairCode = c; return 5 }
            secret = nil; Keychain.delete("va_tv_s"); state = nil
            return 1
        } catch {
            offline = true
            return 30
        }
    }

    func show(_ t: String) { toast = t; Task { try? await Task.sleep(nanoseconds: 8_000_000_000); if toast == t { toast = nil } } }

    func setLang(_ l: String) async {
        lang = l
        _ = try? await URLSession.shared.data(for: request("tv-lang", method: "POST", body: ["lang": l]))
    }

    func order(items: [String: Int], extras: [String], date: String, time: String, where w: String) async -> (TVState.Order?, String?) {
        let body: [String: Any] = ["items": items.filter { $0.value > 0 }.map { ["id": $0.key, "qty": $0.value] }, "extras": extras, "date": date, "time": time, "where": w]
        do {
            let (d, _) = try await URLSession.shared.data(for: request("tv-order", method: "POST", body: body))
            let r = try JSONDecoder().decode(OrderReply.self, from: d)
            if let o = r.order { refreshSoon(); return (o, nil) }
            return (nil, r.error ?? "Fout")
        } catch { return (nil, L.t("offline", lang)) }
    }

    func checkPin(_ pin: String) async -> Bool {
        guard let (_, resp) = try? await URLSession.shared.data(for: request("tv-pin", method: "POST", body: ["pin": pin])) else { return false }
        return (resp as? HTTPURLResponse)?.statusCode == 200
    }
    func resetDone() async {
        _ = try? await URLSession.shared.data(for: request("tv-reset-done", method: "POST", body: ["mode": "apple-guided", "n": state?.apps?.count ?? 0]))
        start()
    }
}

/// Het tv-geheim staat in de Keychain.
enum Keychain {
    static func q(_ k: String) -> [String: Any] { [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "be.villaamano.tv", kSecAttrAccount as String: k] }
    static func get(_ k: String) -> String? {
        var q = q(k); q[kSecReturnData as String] = true; q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?; guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }
    static func set(_ k: String, _ v: String) { delete(k); var q = q(k); q[kSecValueData as String] = Data(v.utf8); SecItemAdd(q as CFDictionary, nil) }
    static func delete(_ k: String) { SecItemDelete(q(k) as CFDictionary) }
}
