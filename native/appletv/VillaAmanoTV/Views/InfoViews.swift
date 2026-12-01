import SwiftUI

/// Een kaart in een lijst; als ze focus krijgt toont het paneel rechts haar QR-code.
struct InfoItem: Identifiable { let id: String; let icon: String; let title: String; let sub: String; var km: String? = nil; var qr: String? = nil; var cap: String? = nil; var big: String? = nil }

struct ListScreen<Extra: View>: View {
    @EnvironmentObject var store: Store
    let title: String; let items: [InfoItem]; let close: () -> Void
    @ViewBuilder var extra: () -> Extra
    @FocusState private var focus: String?
    @State private var shown: InfoItem?

    var body: some View {
        VStack(alignment: .leading, spacing: 36) {
            HStack { Button("← " + L.t("back", store.lang), action: close).font(.sans(28)); Text(title).font(.serif(72)); Spacer() }
            HStack(alignment: .top, spacing: 40) {
                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        ForEach(items) { it in
                            Button { shown = it } label: {
                                HStack(spacing: 24) {
                                    Text(it.icon).font(.system(size: 30)).foregroundStyle(Color.gold).frame(width: 64, height: 64).overlay(Circle().stroke(Color.gold, lineWidth: 1.5))
                                    VStack(alignment: .leading, spacing: 4) { Text(it.title).font(.sans(32)); Text(it.sub).font(.sans(28)).foregroundStyle(Color.muted) }
                                    Spacer()
                                    if let k = it.km { Text(k).font(.serif(44)).foregroundStyle(Color.gold) }
                                }.padding(.horizontal, 28).padding(.vertical, 22).frame(maxWidth: .infinity, alignment: .leading).background(Color.panel)
                            }.buttonStyle(TileStyle()).focused($focus, equals: it.id)
                        }
                        extra()
                    }.padding(24)
                }
                VStack(spacing: 22) {
                    if let it = shown ?? items.first {
                        if let q = it.qr { QRView(text: q).frame(width: 320, height: 320); Text(it.cap ?? it.title).font(.serif(44)).multilineTextAlignment(.center) }
                        else { Text(it.title).font(.serif(44)) }
                        if let b = it.big { Text(b).font(.serif(60)).foregroundStyle(Color.gold2) }
                        if it.qr == nil { Text(it.sub).font(.sans(28)).foregroundStyle(Color(hex: "#d9cdb8")).multilineTextAlignment(.center) }
                    }
                }.padding(36).frame(width: 520).frame(maxHeight: .infinity).background(Color.panel2).clipShape(RoundedRectangle(cornerRadius: 20))
            }
        }
        .onChange(of: focus) { _, f in if let f, let it = items.first(where: { $0.id == f }) { shown = it } }
        .onExitCommand(perform: close)
    }
}

struct VillaView: View {
    @EnvironmentObject var store: Store
    let close: () -> Void
    var body: some View {
        let l = store.lang, i = store.state?.info, portal = Store.base.absoluteString + "/portaal/#kalender"
        let esc = { (s: String) in s.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: ";", with: "\\;").replacingOccurrences(of: ",", with: "\\,").replacingOccurrences(of: ":", with: "\\:") }
        let wifi: InfoItem = (i?.wifiName ?? "").isEmpty ? InfoItem(id: "wifi", icon: "⌔", title: L.t("wifi", l), sub: L.t("wifiSoon", l))
            : InfoItem(id: "wifi", icon: "⌔", title: L.t("wifi", l), sub: "\(L.t("wifiNet", l)): \(i!.wifiName) · \(L.t("wifiPass", l)): \(i!.wifiPass)", qr: "WIFI:T:WPA;S:\(esc(i!.wifiName));P:\(esc(i!.wifiPass));;", cap: L.t("wifiScan", l), big: i!.wifiPass)
        ListScreen(title: L.t("tVilla", l), items: [
            wifi,
            InfoItem(id: "in", icon: "◷", title: L.t("checkin", l) + " · " + L.t("checkout", l), sub: L.t("checkinT", l) + " · " + L.t("checkoutT", l), big: "11:00"),
            InfoItem(id: "well", icon: "♨", title: L.t("wellness", l), sub: L.t("wellnessT", l), qr: portal, cap: L.t("book", l)),
            InfoItem(id: "pot", icon: "◍", title: L.t("pottery", l), sub: L.t("potteryT", l), qr: portal, cap: L.t("book", l)),
            InfoItem(id: "park", icon: "P", title: L.t("parking", l), sub: L.t("parkingT", l)),
        ], close: close) {
            VStack(alignment: .leading, spacing: 14) {
                Text(L.t("language", l).uppercased()).font(.sans(28)).kerning(8).foregroundStyle(Color.muted).padding(.top, 12)
                HStack(spacing: 18) {
                    ForEach(["nl", "fr", "en", "de"], id: \.self) { x in
                        Button { Task { await store.setLang(x) } } label: { Text(L.t("lang." + x, l)).font(.sans(28)).padding(.horizontal, 30).padding(.vertical, 16).foregroundStyle(l == x ? Color.gold2 : Color.text).background(Color.panel).overlay(Capsule().stroke(l == x ? Color.gold : Color.line, lineWidth: 1.5)) }
                            .buttonStyle(TileStyle(radius: 40))
                    }
                }
                Text("🔒 " + L.t("privacy", l)).font(.sans(28)).foregroundStyle(Color.muted)
            }
        }
    }
}

struct TodayView: View {
    @EnvironmentObject var store: Store
    let close: () -> Void
    var body: some View {
        let l = store.lang, td = store.state?.today ?? ""
        let route = { (q: String) in "https://www.google.com/maps/dir/?api=1&origin=Wijsstraat%201%2C%203740%20Bilzen&destination=" + (q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? q) }
        let ev = (store.state?.events ?? []).enumerated().map { n, e in InfoItem(id: "ev\(n)", icon: "✦", title: e.title, sub: (e.date == td ? L.t("today", l) : L.t("tomorrow", l)) + " · " + e.time + (e.price.map { " · " + $0 } ?? ""), qr: Store.base.absoluteString + "/agenda", cap: L.t("scanEvent", l)) }
        let tips = [("biesen", "Alden Biesen", "5 km", "Landcommanderij Alden Biesen, Bilzen"), ("tongeren", "Tongeren", "10 km", "Tongeren"), ("hasselt", "Hasselt", "15 km", "Japanse Tuin Hasselt"), ("maastricht", "Maastricht", "20 km", "Vrijthof Maastricht"), ("fietsen", "Haspengouw", "🚲", "Fietsknooppunt Bilzen")]
            .map { InfoItem(id: "tip-" + $0.0, icon: "➚", title: $0.1, sub: L.t("tips." + $0.0, l), km: $0.2, qr: route($0.3), cap: L.t("scanRoute", l)) }
        ListScreen(title: L.t("tToday", l), items: ev + tips, close: close) {
            if ev.isEmpty { Text(L.t("eventsNone", l)).font(.sans(28)).foregroundStyle(Color.muted) }
        }
    }
}

struct ContactView: View {
    @EnvironmentObject var store: Store
    let close: () -> Void
    var items: [InfoItem] {
        let l = store.lang, wa = (store.state?.info?.whatsapp ?? "").filter(\.isNumber)
        var items = [InfoItem(id: "mail", icon: "✉", title: L.t("mail", l), sub: "info@villa-amano.com", qr: "mailto:info@villa-amano.com", cap: "info@villa-amano.com")]
        if !wa.isEmpty { items.append(InfoItem(id: "wa", icon: "✆", title: L.t("whatsapp", l), sub: "+" + wa, qr: "https://wa.me/" + wa, cap: L.t("whatsappScan", l))) }
        items.append(InfoItem(id: "sos", icon: "!", title: L.t("emergency", l), sub: "112", big: "112"))
        return items
    }
    var body: some View {
        ListScreen(title: L.t("tContact", store.lang), items: items, close: close) { Text(L.t("noReception", store.lang)).font(.sans(28)).foregroundStyle(Color.muted) }
    }
}

struct AppsView: View {
    @EnvironmentObject var store: Store
    let close: () -> Void
    @State private var card: TVState.TVApp?
    var body: some View {
        let l = store.lang
        VStack(alignment: .leading, spacing: 36) {
            HStack { Button("← " + L.t("back", l), action: close).font(.sans(28)); Text(L.t("allApps", l)).font(.serif(72)); Spacer() }
            ScrollView {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 24), count: 6), spacing: 24) {
                    ForEach(store.state?.apps ?? []) { a in
                        AppTile(app: a) {
                            if !a.scheme.isEmpty, let u = URL(string: a.scheme), UIApplication.shared.canOpenURL(u) { UIApplication.shared.open(u) } else { card = a }
                        }.frame(height: 170)
                    }
                }.padding(24)
            }
        }
        .onExitCommand(perform: close)
        .alert(card.map { L.t("appleCard", l, ["n": $0.name]) } ?? "", isPresented: Binding(get: { card != nil }, set: { if !$0 { card = nil } })) { Button("OK") {} }
    }
}

/// Begeleide reset op Apple TV (tvOS laat geen gegevens van andere apps wissen): pincode, dan per app afmelden.
struct ResetView: View {
    @EnvironmentObject var store: Store
    let done: () -> Void
    @State private var pin = ""
    @State private var ok = false
    @State private var wrong = false
    var body: some View {
        let l = store.lang
        VStack(spacing: 36) {
            Text(L.t(ok ? "resetTitle" : "pin", l)).font(.serif(64))
            if !ok && store.state?.info?.pin == true {
                Text(String(repeating: "•", count: pin.count)).font(.serif(90)).foregroundStyle(Color.gold2).frame(height: 110)
                LazyVGrid(columns: Array(repeating: GridItem(.fixed(150), spacing: 18), count: 5), spacing: 18) {
                    ForEach(["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"], id: \.self) { k in
                        Button(k) { guard pin.count < 4 else { return }; pin += k; if pin.count == 4 { Task { if await store.checkPin(pin) { ok = true } else { pin = ""; wrong = true } } } }.font(.sans(44))
                    }
                }
                if wrong { Text(L.t("wrongPin", l)).foregroundStyle(Color(hex: "#e8a598")) }
            } else {
                Text(L.t("resetApple", l)).font(.sans(32)).foregroundStyle(Color.muted)
                ForEach(store.state?.apps ?? []) { a in Text(a.name).font(.sans(34)) }
                Button(L.t("resetDone", l)) { Task { await store.resetDone(); done() } }.font(.sans(36))
            }
        }
        .padding(80).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.night)
        .onExitCommand(perform: done)
    }
}
