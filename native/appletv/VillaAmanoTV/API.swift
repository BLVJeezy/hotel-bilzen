import Foundation
import Security

// MARK: - Configuration

enum Config {
    /// The one base URL. Override for testing with the launch argument
    /// `-VABaseURL http://localhost:3000` or the Info.plist key `VABaseURL`.
    static let defaultBaseURL = "https://www.villa-amano.be"

    static let baseURL: URL = {
        let candidates = [
            UserDefaults.standard.string(forKey: "VABaseURL"),
            Bundle.main.object(forInfoDictionaryKey: "VABaseURL") as? String,
            defaultBaseURL,
        ]
        for c in candidates {
            if let s = c?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty,
               let u = URL(string: s.hasSuffix("/") ? String(s.dropLast()) : s), u.scheme != nil {
                return u
            }
        }
        return URL(string: defaultBaseURL)!
    }()

    static let version: String =
        (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "1.0"

    static let platform = "appletv"

    /// `/img/logo_full.png` → absolute URL on the site.
    static func media(_ path: String) -> URL {
        URL(string: baseURL.absoluteString + (path.hasPrefix("/") ? path : "/" + path)) ?? baseURL
    }

    static func image(_ name: String) -> URL { media("/img/\(name).jpg") }

    static let logoURL = media("/img/logo_full.png")
    static let heroVideoURL = media("/vid/hero-1080.mp4")
    static let heroPosterURL = media("/vid/poster.jpg")
    static let idleVideoURL = media("/vid/film-1080.mp4")

    static let portalCalendarURL = "https://www.villa-amano.be/portaal/#kalender"
    static let surroundingsURL = "https://www.villa-amano.be/omgeving"
    static let weatherURL = URL(string:
        "https://api.open-meteo.com/v1/forecast?latitude=50.873&longitude=5.518&current=temperature_2m,weather_code")!
}

// MARK: - Lenient JSON

/// The server is the source of truth and may add or drop fields. Every field is optional,
/// unknown fields are ignored and numbers / strings are accepted for each other.
typealias JObj = [String: Any]

extension Dictionary where Key == String, Value == Any {
    func str(_ key: String) -> String? {
        switch self[key] {
        case let s as String: return s
        case let n as NSNumber: return n.stringValue
        default: return nil
        }
    }

    /// Non-empty trimmed string, else nil.
    func text(_ key: String) -> String? {
        guard let s = str(key)?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty else { return nil }
        return s
    }

    func num(_ key: String) -> Double? {
        switch self[key] {
        case let n as NSNumber: return n.doubleValue
        case let s as String: return Double(s.replacingOccurrences(of: ",", with: "."))
        default: return nil
        }
    }

    func int(_ key: String) -> Int? { num(key).map { Int($0) } }

    func bool(_ key: String) -> Bool? {
        switch self[key] {
        case let n as NSNumber: return n.boolValue
        case let s as String: return ["true", "1", "yes"].contains(s.lowercased())
        default: return nil
        }
    }

    func obj(_ key: String) -> JObj? { self[key] as? JObj }
    func objs(_ key: String) -> [JObj] { (self[key] as? [Any])?.compactMap { $0 as? JObj } ?? [] }

    func strs(_ key: String) -> [String] {
        ((self[key] as? [Any]) ?? []).compactMap { item -> String? in
            if let s = item as? String { return s.isEmpty ? nil : s }
            if let n = item as? NSNumber { return n.stringValue }
            return nil
        }
    }
}

// MARK: - Models

struct TVScreen: Equatable {
    var room = ""
    var roomName = ""
    var no: Int?
    var title = ""
    var sub = ""
    var bg = "villa-avond"
    var lines: [String] = []
    var personal = false
    var firstName = ""

    init(_ j: JObj) {
        room = j.text("room") ?? ""
        roomName = j.text("roomName") ?? ""
        no = j.int("no")
        title = j.text("title") ?? ""
        sub = j.text("sub") ?? ""
        bg = j.text("bg") ?? "villa-avond"
        lines = j.strs("lines")
        personal = j.bool("personal") ?? false
        firstName = j.text("firstName") ?? ""
    }
}

struct TVStay: Equatable {
    var key = ""
    var from = ""
    var to = ""
    var guests = 0
    var breakfast = false

    init(_ j: JObj) {
        key = j.text("key") ?? ""
        from = j.text("from") ?? ""
        to = j.text("to") ?? ""
        guests = j.int("guests") ?? 0
        breakfast = j.bool("breakfast") ?? false
    }
}

struct TVApp: Equatable, Identifiable {
    var id = ""
    var name = ""
    var icon = ""
    var color = ""
    var scheme = ""
    var web = ""

    init(_ j: JObj) {
        name = j.text("name") ?? ""
        id = j.text("id") ?? name
        icon = j.text("icon") ?? ""
        color = j.text("color") ?? ""
        scheme = j.text("scheme") ?? ""
        web = j.text("web") ?? ""
    }
}

struct TVMenu: Equatable, Identifiable {
    var id = ""
    var names: [String: String] = [:]   // "" = default, "fr", "en", "de"
    var tags: [String: String] = [:]
    var items: [String: [String]] = [:]
    var price: Double = 0
    var img = ""

    init(_ j: JObj) {
        id = j.text("id") ?? j.text("name") ?? ""
        price = j.num("price") ?? 0
        img = j.text("img") ?? ""
        for suffix in ["", "nl", "fr", "en", "de"] {
            let s = suffix.isEmpty ? "" : "_" + suffix
            if let n = j.text("name" + s) { names[suffix] = n }
            if let t = j.text("tag" + s) { tags[suffix] = t }
            let it = j.strs("items" + s)
            if !it.isEmpty { items[suffix] = it }
        }
    }

    func name(_ lang: Lang) -> String { names[lang.rawValue] ?? names[""] ?? "" }
    func tag(_ lang: Lang) -> String { tags[lang.rawValue] ?? tags[""] ?? "" }
    func items(_ lang: Lang) -> [String] { items[lang.rawValue] ?? items[""] ?? [] }
}

struct TVExtra: Equatable, Identifiable {
    var id = ""
    var names: [String: String] = [:]
    var price: Double = 0

    init(_ j: JObj) {
        id = j.text("id") ?? j.text("name") ?? ""
        price = j.num("price") ?? 0
        for suffix in ["", "nl", "fr", "en", "de"] {
            if let n = j.text("name" + (suffix.isEmpty ? "" : "_" + suffix)) { names[suffix] = n }
        }
    }

    func name(_ lang: Lang) -> String { names[lang.rawValue] ?? names[""] ?? "" }
}

struct TVOrderItem: Equatable {
    var name = ""
    var qty = 1
}

struct TVOrder: Equatable {
    var id = ""
    var date = ""
    var time = ""
    var place = ""          // "kamer" | "terras"
    var status = "nieuw"    // nieuw | bereiding | geleverd | geannuleerd
    var items: [TVOrderItem] = []
    var extras: [String] = []
    var total: Double?
    var included: Int?

    init() {}

    init(_ j: JObj) {
        id = j.text("id") ?? ""
        date = j.text("date") ?? ""
        time = j.text("time") ?? ""
        place = j.text("where") ?? ""
        status = j.text("status") ?? "nieuw"
        items = j.objs("items").map { TVOrderItem(name: $0.text("name") ?? "", qty: $0.int("qty") ?? 1) }
        // extras: names, or objects with a name
        extras = j.strs("extras") + j.objs("extras").compactMap { $0.text("name") }
        total = j.num("total")
        included = j.int("included")
    }
}

struct TVInfo: Equatable {
    var wifiName = ""
    var wifiPass = ""
    var whatsapp = ""
    var review = ""
    var video = true
    var email = "info@villa-amano.com"

    init() {}

    init(_ j: JObj) {
        wifiName = j.text("wifiName") ?? ""
        wifiPass = j.str("wifiPass") ?? ""
        whatsapp = j.text("whatsapp") ?? ""
        review = j.text("review") ?? ""
        video = j.bool("video") ?? true
        email = j.text("email") ?? "info@villa-amano.com"
    }
}

struct TVEvent: Equatable, Identifiable {
    var id: String { date + time + title }
    var date = ""
    var time = ""
    var title = ""
    var text = ""
    var price = ""

    init(_ j: JObj) {
        date = j.text("date") ?? ""
        time = j.text("time") ?? ""
        title = j.text("title") ?? ""
        text = j.text("text") ?? ""
        price = j.text("price") ?? ""
    }
}

struct TVMessage: Equatable {
    var text = ""
    var t = ""
}

/// One answer of `tv-state`: not paired, "same" or the full state.
struct TVState: Equatable {
    var paired = false
    var code = ""
    var expired = false
    var same = false
    var v: String?
    var date = ""
    var time = ""
    var lang = ""
    var screen = TVScreen([:])
    var stay: TVStay?
    var apps: [TVApp] = []
    var menus: [TVMenu] = []
    var extras: [TVExtra] = []
    var order: TVOrder?
    var info = TVInfo()
    var today: [TVEvent] = []
    var reset = false
    var msg: TVMessage?

    init(_ j: JObj) {
        paired = j.bool("paired") ?? false
        code = j.text("code") ?? ""
        expired = j.bool("expired") ?? false
        same = j.bool("same") ?? false
        v = j.text("v")
        date = j.text("date") ?? ""
        time = j.text("time") ?? ""
        lang = (j.text("lang") ?? "").lowercased()
        screen = TVScreen(j.obj("screen") ?? [:])
        stay = j.obj("stay").map(TVStay.init)
        apps = j.objs("apps").map(TVApp.init).filter { !$0.name.isEmpty }
        menus = j.objs("menus").map(TVMenu.init).filter { !$0.id.isEmpty }
        extras = j.objs("extras").map(TVExtra.init).filter { !$0.id.isEmpty }
        order = j.obj("order").map(TVOrder.init)
        info = TVInfo(j.obj("info") ?? [:])
        today = j.objs("today").map(TVEvent.init).filter { !$0.title.isEmpty }
        reset = j.bool("reset") ?? false
        if let m = j.obj("msg"), let text = m.text("text") {
            msg = TVMessage(text: text, t: m.str("t") ?? text)
        }
    }
}

struct OrderRequest {
    var date: String
    var time: String
    var place: String                       // "kamer" | "terras"
    var items: [(id: String, qty: Int)]
    var extras: [String]

    var json: JObj {
        ["date": date, "time": time, "where": place,
         "items": items.map { ["id": $0.id, "qty": $0.qty] as JObj },
         "extras": extras]
    }
}

struct OrderReceipt: Equatable {
    var id = ""
    var total: Double?
    var included: Int?
}

// MARK: - Client

struct APIError: Error {
    var status: Int
    var message: String?    // the server's `error` text, when it sent one
}

/// `/api/ops?a=…` with the TV headers of the contract.
final class API {
    var secret: String?
    private let session: URLSession

    init() {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 12
        c.timeoutIntervalForResource = 20
        c.requestCachePolicy = .reloadIgnoringLocalCacheData
        c.waitsForConnectivity = false
        session = URLSession(configuration: c)
        secret = Keychain.get()
    }

    /// Returns the HTTP status and the decoded JSON object. Throws on transport errors
    /// and on answers that are not a JSON object.
    private func call(_ action: String, query: [String: String] = [:], body: JObj? = nil) async throws -> (Int, JObj) {
        var comps = URLComponents(string: Config.baseURL.absoluteString + "/api/ops")!
        comps.queryItems = [URLQueryItem(name: "a", value: action)] + query.map { URLQueryItem(name: $0.key, value: $0.value) }
        var req = URLRequest(url: comps.url!)
        req.httpMethod = body == nil ? "GET" : "POST"
        if let secret, !secret.isEmpty { req.setValue(secret, forHTTPHeaderField: "x-tv") }
        req.setValue(Config.platform, forHTTPHeaderField: "x-tv-platform")
        req.setValue(Config.version, forHTTPHeaderField: "x-tv-version")
        req.setValue("application/json", forHTTPHeaderField: "accept")
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "content-type")
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, response) = try await session.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard let json = (try? JSONSerialization.jsonObject(with: data)) as? JObj else {
            throw APIError(status: status, message: nil)
        }
        return (status, json)
    }

    /// For actions that answer `{ ok }` or `{ error }`.
    private func post(_ action: String, _ body: JObj) async throws -> JObj {
        let (status, json) = try await call(action, body: body)
        if let e = json.text("error") { throw APIError(status: status, message: e) }
        guard (200..<300).contains(status) else { throw APIError(status: status, message: nil) }
        return json
    }

    func pairStart() async throws -> (code: String, secret: String) {
        let json = try await post("tv-pair-start", [:])
        guard let code = json.text("code"), let secret = json.text("secret") else {
            throw APIError(status: 200, message: nil)
        }
        return (code, secret)
    }

    func state(v: String?) async throws -> TVState {
        let (status, json) = try await call("tv-state", query: v.map { ["v": $0] } ?? [:])
        guard (200..<300).contains(status), json["paired"] != nil else {
            throw APIError(status: status, message: json.text("error"))
        }
        return TVState(json)
    }

    func order(_ r: OrderRequest) async throws -> OrderReceipt {
        let json = try await post("tv-order", r.json)
        return OrderReceipt(id: json.text("id") ?? "", total: json.num("total"), included: json.int("included"))
    }

    func pin(_ pin: String) async throws {
        let json = try await post("tv-pin", ["pin": pin])
        if json.bool("ok") == false { throw APIError(status: 200, message: nil) }
    }

    func resetDone() async throws {
        _ = try await post("tv-reset-done", ["cleared": [String](), "mode": "guided"])
    }

    func weather() async throws -> Weather {
        var req = URLRequest(url: Config.weatherURL)
        req.timeoutInterval = 12
        let (data, _) = try await session.data(for: req)
        guard let json = (try? JSONSerialization.jsonObject(with: data)) as? JObj,
              let cur = json.obj("current"), let t = cur.num("temperature_2m") else {
            throw APIError(status: 0, message: nil)
        }
        return Weather(temperature: t, code: cur.int("weather_code") ?? -1)
    }
}

struct Weather: Equatable {
    var temperature: Double
    var code: Int

    /// SF Symbol for the WMO weather code.
    var symbol: String {
        switch code {
        case 0: return "sun.max"
        case 1, 2: return "cloud.sun"
        case 3: return "cloud"
        case 45, 48: return "cloud.fog"
        case 51...57: return "cloud.drizzle"
        case 61...67, 80...82: return "cloud.rain"
        case 71...77, 85, 86: return "cloud.snow"
        case 95...99: return "cloud.bolt.rain"
        default: return "cloud"
        }
    }
}

// MARK: - Keychain

/// The pairing secret lives in the Keychain (generic password, this app only).
enum Keychain {
    private static let service = "be.villaamano.tv"
    private static let account = "tv-secret"

    private static var base: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: service,
         kSecAttrAccount as String: account]
    }

    static func get() -> String? {
        var q = base
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }

    @discardableResult
    static func set(_ value: String) -> Bool {
        SecItemDelete(base as CFDictionary)
        var q = base
        q[kSecValueData as String] = Data(value.utf8)
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }

    static func clear() { SecItemDelete(base as CFDictionary) }
}
