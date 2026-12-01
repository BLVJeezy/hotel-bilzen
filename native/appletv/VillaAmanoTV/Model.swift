import Foundation

/// Antwoord van /api/ops?a=tv-state (zelfde API als de web-app op /cast).
struct TVState: Decodable, Equatable {
    var paired: Bool
    var code: String?
    var expired: Bool?
    var v: Int?
    var today: String?
    var screen: Screen?
    var lang: String?
    var stay: Stay?
    var apps: [TVApp]?
    var menus: [Menu]?
    var extras: [Extra]?
    var order: Order?
    var info: Info?
    var events: [Event]?
    var reset: Bool?
    var msg: Msg?

    struct Screen: Decodable, Equatable { var room: String; var roomName: String; var no: Int; var title: String; var sub: String?; var bg: String?; var lines: [String]?; var first: String?; var custom: Bool? }
    struct Stay: Decodable, Equatable { var from: String; var to: String; var guests: Int; var breakfast: Bool; var depart: Bool }
    struct TVApp: Decodable, Equatable, Identifiable { var id: String; var name: String; var icon: String; var banner: String?; var color: String; var pkg: String?; var scheme: String; var web: String }
    struct Menu: Decodable, Equatable, Identifiable {
        var id: String; var name: String; var tag: String?; var price: Double; var items: [String]
        var name_fr: String?; var name_en: String?; var name_de: String?
        var items_fr: [String]?; var items_en: [String]?; var items_de: [String]?
        func title(_ l: String) -> String { let t = ["fr": name_fr, "en": name_en, "de": name_de][l] ?? nil; return (t?.isEmpty == false ? t! : name) }
        func list(_ l: String) -> [String] { let t = ["fr": items_fr, "en": items_en, "de": items_de][l] ?? nil; return (t?.isEmpty == false ? t! : items) }
    }
    struct Extra: Decodable, Equatable, Identifiable {
        var id: String; var name: String; var price: Double
        var name_fr: String?; var name_en: String?; var name_de: String?
        func title(_ l: String) -> String { let t = ["fr": name_fr, "en": name_en, "de": name_de][l] ?? nil; return (t?.isEmpty == false ? t! : name) }
    }
    struct OrderItem: Decodable, Equatable { var id: String; var qty: Int }
    struct Order: Decodable, Equatable { var id: String; var date: String; var time: String; var `where`: String; var status: String; var total: Double; var included: Int?; var items: [OrderItem]?; var extras: [String]? }
    struct Info: Decodable, Equatable { var wifiName: String; var wifiPass: String; var whatsapp: String; var review: String; var video: Bool; var sound: Bool; var pin: Bool }
    struct Event: Decodable, Equatable { var date: String; var time: String; var title: String; var price: String? }
    struct Msg: Decodable, Equatable { var text: String; var t: Double }
}

struct PairStart: Decodable { var code: String; var secret: String }
struct OrderReply: Decodable { var ok: Bool?; var error: String?; var why: String?; var order: TVState.Order? }
