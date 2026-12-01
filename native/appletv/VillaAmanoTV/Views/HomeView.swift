import SwiftUI

struct HomeView: View {
    @EnvironmentObject var store: Store
    let go: (Screen) -> Void
    @State private var now = Date()
    @State private var appCard: TVState.TVApp?
    @State private var resetSheet = false
    @FocusState private var focus: String?
    private let clock = Timer.publish(every: 10, on: .main, in: .common).autoconnect()

    var s: TVState { store.state! }
    var l: String { store.lang }

    var departing: Bool { (s.stay?.depart ?? false) && nowHM() >= "07:00" }
    var title: String {
        let first = s.screen?.first ?? ""
        if departing { return first.isEmpty ? L.t("thanksAnon", l) : L.t("thanks", l, ["n": first]) }
        if s.screen?.custom == true { return s.screen?.title ?? "" }
        if !first.isEmpty { return l == "nl" ? (s.screen?.title ?? "") : L.t("welcomeName", l, ["n": first]) }
        return l == "nl" ? (s.screen?.title ?? L.t("welcome", l)) : L.t("welcome", l)
    }
    var lines: [String] {
        var out: [String] = []
        if let st = s.stay, let td = s.today { if st.to == td { out.append(L.t("coToday", l)) } else if st.to == addDays(td, 1) { out.append(L.t("coTomorrow", l)) } }
        out += (l == "nl" && !(s.screen?.lines ?? []).isEmpty) ? s.screen!.lines! : [L.t("lineBreakfast", l), L.t("linePottery", l)]
        return Array(out.prefix(3))
    }
    var orderLine: String? {
        guard let o = s.order else { return nil }
        if o.date == s.today && mins(nowHM()) > mins(o.time) + 60 { return nil }
        let day = o.date == s.today ? L.t("today", l) : L.t("tomorrow", l)
        return "\(L.t("ordered", l)) · \(day) \(o.time) · \(L.t(statusKey(o.status), l))"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                AsyncImage(url: URL(string: "/img/logo_full.png", relativeTo: Store.base)) { $0.resizable().scaledToFit() } placeholder: { Color.clear }.frame(height: 90)
                Spacer()
                VStack(alignment: .trailing, spacing: 6) {
                    Text(now, format: .dateTime.hour(.twoDigits(amPM: .omitted)).minute()).font(.serif(72))
                    Text(now, format: .dateTime.weekday(.wide).day().month(.wide)).font(.sans(28)).foregroundStyle(Color(hex: "#d9cdb8"))
                }.environment(\.locale, Locale(identifier: L.t("loc", l)))
            }
            Spacer()
            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 12) {
                    Text("\(L.t("room", l)) \(String(format: "%02d", s.screen?.no ?? 0)) · \(s.screen?.roomName ?? "")".uppercased()).font(.sans(28)).kerning(9).foregroundStyle(Color.gold)
                    Text(title).font(.serif(110)).lineLimit(1).minimumScaleFactor(0.6)
                    Text(s.screen?.sub ?? "Rest · Create · Be").font(.serif(36)).foregroundStyle(Color(hex: "#d9cdb8"))
                    HStack(spacing: 48) { ForEach(lines, id: \.self) { x in Label { Text(x) } icon: { Circle().fill(Color.gold).frame(width: 10) }.font(.sans(28)).foregroundStyle(Color(hex: "#d9cdb8")) } }.padding(.top, 8)
                }
                Spacer()
                if departing, let r = s.info?.review, !r.isEmpty { VStack { QRView(text: r).frame(width: 220, height: 220); Text(L.t("review", l)).font(.sans(28)).foregroundStyle(Color.muted) } }
            }
            Text(L.t("watch", l).uppercased()).font(.sans(28)).kerning(8).foregroundStyle(Color.muted).padding(.top, 24).padding(.bottom, 12)
            HStack(spacing: 24) {
                ForEach((s.apps ?? []).prefix(6)) { a in AppTile(app: a) { open(a) }.focused($focus, equals: "app-" + a.id) }
                Button { go(.apps) } label: { VStack { Text(L.t("allApps", l)).font(.serif(36)); Text("\(s.apps?.count ?? 0)").font(.sans(28)).foregroundStyle(Color.muted) }.frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.panel) }
                    .buttonStyle(TileStyle()).frame(height: 136)
            }
            Text(L.t("villa", l).uppercased()).font(.sans(28)).kerning(8).foregroundStyle(Color.muted).padding(.top, 24).padding(.bottom, 12)
            HStack(spacing: 24) {
                BigTile(img: "ontbijt-classic", title: L.t("tBreakfast", l), sub: s.stay == nil ? L.t("bfEmpty", l) : (orderLine ?? L.t("sBreakfast", l)), dim: s.stay == nil) { if s.stay != nil { go(.breakfast) } else { store.show(L.t("bfEmpty", l)) } }
                    .focused($focus, equals: "bf")
                BigTile(img: "villa-poort", title: L.t("tVilla", l), sub: L.t("sVilla", l)) { go(.villa) }
                BigTile(img: "terras", title: L.t("tToday", l), sub: L.t("sToday", l)) { go(.today) }
                BigTile(img: "lounge", title: L.t("tContact", l), sub: L.t("sContact", l)) { go(.contact) }
            }
        }
        .overlay(alignment: .top) { if s.reset == true { Button(L.t("staffReset", l)) { resetSheet = true }.font(.sans(28)) } }
        .onReceive(clock) { now = $0 }
        .onAppear { focus = startFocus() }
        .alert(appCard.map { L.t("appleCard", l, ["n": $0.name]) } ?? "", isPresented: Binding(get: { appCard != nil }, set: { if !$0 { appCard = nil } })) { Button("OK") {} }
        .fullScreenCover(isPresented: $resetSheet) { ResetView(done: { resetSheet = false }) }
    }

    func startFocus() -> String {
        let h = nowHM(); let tm = s.today.map { addDays($0, 1) }
        if let st = s.stay, (h >= "06:00" && h < "10:30") || (h >= "18:00" && st.to == tm) { return "bf" }
        return s.apps?.first.map { "app-" + $0.id } ?? "bf"
    }

    /// tvOS kan andere apps niet zomaar openen: alleen via het URL-schema dat de beheerder invulde.
    func open(_ a: TVState.TVApp) {
        if !a.scheme.isEmpty, let u = URL(string: a.scheme), UIApplication.shared.canOpenURL(u) { UIApplication.shared.open(u); return }
        appCard = a
    }
}

func statusKey(_ s: String) -> String { ["nieuw": "stNieuw", "bereiding": "stBereiding", "geleverd": "stGeleverd", "geannuleerd": "stGeannuleerd"][s] ?? "stNieuw" }

/// Logo's die Villa Amano zelf aanleverde (zelfde bestanden als /cast/icons).
let LOGO_IDS: Set<String> = ["netflix", "youtube", "disney", "prime", "spotify"]

struct AppTile: View {
    let app: TVState.TVApp; let action: () -> Void
    var body: some View {
        if LOGO_IDS.contains(app.id), let u = URL(string: "/cast/icons/\(app.id).png", relativeTo: Store.base) {
            Button(action: action) {
                VStack(spacing: 10) {
                    AsyncImage(url: u) { $0.resizable().scaledToFill() } placeholder: { Color(hex: app.color.isEmpty ? "#2a221c" : app.color) }
                        .frame(width: 106, height: 106).clipShape(Circle())
                    Text(app.name).font(.sans(28)).foregroundStyle(Color(hex: "#d9cdb8")).lineLimit(1)
                }.frame(maxWidth: .infinity, maxHeight: .infinity)
            }.buttonStyle(TileStyle(radius: 60)).frame(height: 150)
        } else {
        Button(action: action) {
            if let b = app.banner, !b.isEmpty, let u = URL(string: b, relativeTo: Store.base) {
                AsyncImage(url: u) { $0.resizable().scaledToFill() } placeholder: { Color.panel }.frame(maxWidth: .infinity, maxHeight: .infinity).clipped()
            } else {
            VStack(spacing: 8) {
                if !app.icon.isEmpty, let u = URL(string: app.icon, relativeTo: Store.base) {
                    AsyncImage(url: u) { $0.resizable().scaledToFit() } placeholder: { Color.clear }.frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 14))
                }
                Text(app.name).font(.sans(30)).lineLimit(1).minimumScaleFactor(0.7)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(LinearGradient(colors: [Color(hex: app.color.isEmpty ? "#2a221c" : app.color), Color(hex: "#140f0c")], startPoint: .top, endPoint: .bottom))
            }
        }
        .buttonStyle(TileStyle()).frame(height: 136)
        }
    }
}

struct BigTile: View {
    let img: String, title: String, sub: String; var dim = false; let action: () -> Void
    var body: some View {
        Button(action: action) {
            ZStack(alignment: .bottomLeading) {
                AsyncImage(url: imgURL(img)) { $0.resizable().scaledToFill() } placeholder: { Color.panel }
                LinearGradient(colors: [Color.night.opacity(0.95), Color.night.opacity(0.2)], startPoint: .bottom, endPoint: .top)
                VStack(alignment: .leading, spacing: 4) { Text(title).font(.serif(40)); Text(sub).font(.sans(28)).foregroundStyle(dim ? Color.muted : Color(hex: "#d9cdb8")).lineLimit(2) }.padding(24)
            }
            .frame(maxWidth: .infinity).frame(height: 190).opacity(dim ? 0.6 : 1)
        }
        .buttonStyle(TileStyle())
    }
}
