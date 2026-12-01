import SwiftUI

/// Ontbijt bestellen in 4 stappen: kiezen, extra's, wanneer en waar, bevestigen. Zelfde regels als /cast.
struct BreakfastView: View {
    @EnvironmentObject var store: Store
    let close: () -> Void
    @State private var step = 1
    @State private var q: [String: Int] = [:]
    @State private var x: Set<String> = []
    @State private var date = ""
    @State private var time = "08:30"
    @State private var place = "kamer"
    @State private var busy = false
    @State private var err: String?
    @State private var status = false
    @State private var just = false

    var s: TVState { store.state! }
    var l: String { store.lang }
    static let photos = ["classic": "ontbijt-classic", "green": "ontbijt-green", "med": "ontbijt-med"]
    static let times: [String] = stride(from: 450, through: 630, by: 15).map { String(format: "%02d:%02d", $0 / 60, $0 % 60) }

    func timesFor(_ d: String) -> [String] { d == s.today ? Self.times.filter { mins($0) >= mins(nowHM()) + 45 } : Self.times }
    var dates: [String] {
        guard let st = s.stay, let td = s.today else { return [] }
        var o: [String] = []; let tm = addDays(td, 1)
        if td > st.from && td <= st.to && nowHM() < "09:30" && !timesFor(td).isEmpty { o.append(td) }
        if tm > st.from && tm <= st.to { o.append(tm) }
        return o
    }
    var calc: (lines: [(String, Double)], total: Double, n: Int) {
        guard let st = s.stay else { return ([], 0, 0) }
        var left = st.breakfast ? st.guests : 0, lines: [(String, Double)] = [], total = 0.0, n = 0
        for m in s.menus ?? [] { let c = q[m.id] ?? 0; if c == 0 { continue }; let f = min(left, c); left -= f; n += c; let a = Double(c - f) * m.price; total += a; lines.append(("\(c)× \(m.title(l))", a)) }
        for e in s.extras ?? [] where x.contains(e.id) { total += e.price; lines.append((e.title(l), e.price)) }
        return (lines, total, n)
    }
    func dayName(_ d: String) -> String { d == s.today ? L.t("today", l) : L.t("tomorrow", l) }

    var body: some View {
        VStack(alignment: .leading, spacing: 36) {
            HStack {
                Button("← " + L.t("back", l), action: back).font(.sans(28))
                Text(status ? L.t("tBreakfast", l) : [L.t("step1", l), L.t("step2", l), L.t("step3", l), L.t("step4", l)][step - 1]).font(.serif(72))
                Spacer()
                if !status { Text(L.t("stepOf", l, ["i": "\(step)"])).font(.sans(28)).foregroundStyle(Color.muted) }
            }
            content
        }
        .onExitCommand(perform: back)
        .onAppear(perform: setup)
    }

    @ViewBuilder var content: some View {
        if status, let o = s.order { statusView(o) }
        else if dates.isEmpty { Text(L.t("noDate", l)).font(.serif(60)); Spacer() }
        else if step == 1 { step1 }
        else if step == 2 { step2 }
        else if step == 3 { step3 }
        else { step4 }
    }

    func setup() {
        if s.order != nil { status = true }
        date = dates.contains(addDays(s.today ?? "", 1)) ? addDays(s.today ?? "", 1) : (dates.first ?? "")
        if !timesFor(date).contains(time) { time = timesFor(date).first ?? "08:30" }
    }
    func back() { if status || step == 1 { close() } else { step -= 1; err = nil } }

    var step1: some View {
        VStack(alignment: .leading, spacing: 30) {
            HStack(spacing: 32) {
                ForEach(s.menus ?? []) { m in
                    VStack(spacing: 16) {
                        Button { q[m.id] = min(6, (q[m.id] ?? 0) + 1) } label: {
                            VStack(alignment: .leading, spacing: 0) {
                                ZStack(alignment: .topTrailing) {
                                    AsyncImage(url: imgURL(Self.photos[m.id] ?? "ontbijt-classic")) { $0.resizable().scaledToFill() } placeholder: { Color.panel2 }.frame(height: 240).clipped()
                                    if let c = q[m.id], c > 0 { Text("\(c)").font(.sans(36)).foregroundStyle(Color(hex: "#24180e")).frame(minWidth: 72, minHeight: 72).background(Color.goldGradient).clipShape(Capsule()).padding(20) }
                                }
                                VStack(alignment: .leading, spacing: 10) {
                                    HStack { Text(m.title(l)).font(.serif(48)); Spacer(); Text(s.stay?.breakfast == true ? L.t("included", l) : euro(m.price)).font(.sans(34)).foregroundStyle(Color.gold) }
                                    ForEach(m.list(l).prefix(5), id: \.self) { Text($0).font(.sans(28)).foregroundStyle(Color(hex: "#d9cdb8")).lineLimit(1) }
                                }.padding(24)
                                Spacer(minLength: 0)
                            }.frame(maxWidth: .infinity).background(Color.panel)
                        }.buttonStyle(TileStyle())
                        HStack(spacing: 16) {
                            Button("−") { q[m.id] = max(0, (q[m.id] ?? 0) - 1) }.font(.sans(44))
                            Button("+") { q[m.id] = min(6, (q[m.id] ?? 0) + 1) }.font(.sans(44))
                        }
                    }
                }
            }
            footer(left: (s.stay?.breakfast == true ? L.t("includedUpTo", l, ["n": "\(s.stay!.guests)"]) + " · " : "") + (calc.n > 0 ? "\(calc.n)× · " + (calc.total > 0 ? euro(calc.total) : L.t("freeIncl", l)) : L.t("addHint", l)),
                   button: L.t("next", l) + " →", enabled: calc.n > 0) { step = 2 }
        }
    }
    var step2: some View {
        VStack(alignment: .leading) {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 24), count: 4), spacing: 24) {
                ForEach(s.extras ?? []) { e in
                    Button { if x.contains(e.id) { x.remove(e.id) } else { x.insert(e.id) } } label: {
                        VStack(alignment: .leading) { Text(e.title(l)).font(.serif(42)); Spacer(); Text("+ " + euro(e.price)).font(.sans(32)).foregroundStyle(Color.gold) }
                            .padding(26).frame(maxWidth: .infinity, minHeight: 200, alignment: .leading)
                            .background(x.contains(e.id) ? Color(hex: "#3a2d1f") : Color.panel)
                            .overlay(alignment: .topTrailing) { if x.contains(e.id) { Image(systemName: "checkmark.circle.fill").font(.system(size: 50)).foregroundStyle(Color.gold).padding(20) } }
                    }.buttonStyle(TileStyle())
                }
            }
            Spacer()
            footer(left: calc.total > 0 ? L.t("total", l) + " " + euro(calc.total) : L.t("freeIncl", l), button: L.t("next", l) + " →", enabled: true) { step = 3 }
        }
    }
    var step3: some View {
        VStack(alignment: .leading, spacing: 24) {
            Text(L.t("date", l).uppercased()).font(.sans(28)).kerning(8).foregroundStyle(Color.muted)
            HStack(spacing: 16) { ForEach(dates, id: \.self) { d in chip(dayName(d), on: d == date) { date = d; if !timesFor(d).contains(time) { time = timesFor(d).first ?? time } } } }
            Text(L.t("time", l).uppercased()).font(.sans(28)).kerning(8).foregroundStyle(Color.muted)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 16), count: 10), spacing: 16) { ForEach(timesFor(date), id: \.self) { t in chip(t, on: t == time) { time = t } } }
            Text(L.t("place", l).uppercased()).font(.sans(28)).kerning(8).foregroundStyle(Color.muted)
            HStack(spacing: 16) { chip(L.t("onRoom", l), on: place == "kamer") { place = "kamer" }; chip(L.t("onTerrace", l), on: place == "terras") { place = "terras" } }
            Spacer()
            footer(left: "\(dayName(date)) · \(time) · \(place == "terras" ? L.t("onTerrace", l) : L.t("onRoom", l))", button: L.t("next", l) + " →", enabled: true) { step = 4 }
        }
    }
    var step4: some View {
        VStack(alignment: .leading, spacing: 30) {
            HStack(alignment: .top, spacing: 40) {
                VStack(spacing: 14) {
                    ForEach(Array(calc.lines.enumerated()), id: \.offset) { _, ln in HStack { Text(ln.0); Spacer(); Text(ln.1 > 0 ? euro(ln.1) : L.t("included", l)).foregroundStyle(Color.gold) }.font(.sans(32)) }
                    Divider().background(Color.line)
                    HStack { Text(L.t("total", l)); Spacer(); Text(calc.total > 0 ? euro(calc.total) : L.t("freeIncl", l)) }.font(.serif(56))
                }.padding(28).background(Color.panel).clipShape(RoundedRectangle(cornerRadius: 18))
                VStack(spacing: 14) {
                    HStack { Text(L.t("date", l)); Spacer(); Text(dayName(date)).foregroundStyle(Color.gold) }
                    HStack { Text(L.t("time", l)); Spacer(); Text(time).foregroundStyle(Color.gold) }
                    HStack { Text(L.t("place", l)); Spacer(); Text(place == "terras" ? L.t("onTerrace", l) : L.t("onRoom", l)).foregroundStyle(Color.gold) }
                }.font(.sans(32)).padding(28).background(Color.panel).clipShape(RoundedRectangle(cornerRadius: 18))
            }
            Spacer()
            footer(left: busy ? L.t("sending", l) : (err ?? ""), button: L.t("order", l), enabled: !busy) {
                busy = true; err = nil
                Task {
                    let (o, e) = await store.order(items: q, extras: Array(x), date: date, time: time, where: place)
                    busy = false
                    if o != nil { status = true; just = true } else { err = e }
                }
            }
        }
    }
    func statusView(_ o: TVState.Order) -> some View {
        let idx = ["nieuw": 0, "bereiding": 1, "geleverd": 2][o.status] ?? -1
        return VStack(spacing: 30) {
            Spacer()
            Text(just ? L.t("received", l) : L.t("ordered", l)).font(.serif(90))
            Text("\(dayName(o.date)) \(L.t("at", l)) \(o.time) · \(o.where == "terras" ? L.t("onTerrace", l) : L.t("onRoom", l))").font(.serif(44)).foregroundStyle(Color(hex: "#d9cdb8"))
            HStack(spacing: 16) {
                if o.status == "geannuleerd" { Text(L.t("stGeannuleerd", l)).padding(.horizontal, 30).padding(.vertical, 14).background(Color.green).foregroundStyle(Color.night).clipShape(Capsule()) }
                else { ForEach(0..<3) { i in
                    Text(L.t(["stNieuw", "stBereiding", "stGeleverd"][i], l)).padding(.horizontal, 30).padding(.vertical, 14)
                        .background(i == idx ? Color.green : Color.clear).foregroundStyle(i == idx ? Color.night : (i < idx ? Color.green : Color.muted))
                        .overlay(Capsule().stroke(i <= idx ? Color.green : Color.line, lineWidth: 1.5)).clipShape(Capsule())
                } }
            }.font(.sans(30))
            Text(o.total > 0 ? L.t("onBill", l) + " · " + euro(o.total) : L.t("freeIncl", l)).font(.sans(28)).foregroundStyle(Color.muted)
            HStack(spacing: 24) {
                Button(L.t("back", l), action: close)
                if o.status == "nieuw" { Button(L.t("change", l)) { for i in o.items ?? [] { q[i.id] = i.qty }; x = Set(o.extras ?? []); if dates.contains(o.date) { date = o.date }; time = o.time; place = o.where; status = false; just = false; step = 1 } }
            }.font(.sans(34))
            Spacer()
        }.frame(maxWidth: .infinity)
    }

    func chip(_ t: String, on: Bool, _ a: @escaping () -> Void) -> some View {
        Button(action: a) { Text(t).font(.sans(32)).padding(.horizontal, 28).padding(.vertical, 18).frame(minWidth: 140).background(Color.panel).foregroundStyle(on ? Color.gold2 : Color.text).overlay(Capsule().stroke(on ? Color.gold : Color.line, lineWidth: 1.5)) }
            .buttonStyle(TileStyle(radius: 60))
    }
    func footer(left: String, button: String, enabled: Bool, _ a: @escaping () -> Void) -> some View {
        HStack {
            Text(left).font(.sans(28)).foregroundStyle(err != nil && left == err ? Color(hex: "#e8a598") : Color(hex: "#d9cdb8"))
            Spacer()
            Button(action: a) { Text(button).font(.sans(36)).foregroundStyle(Color(hex: "#24180e")).padding(.horizontal, 64).frame(height: 90).background(Color.goldGradient) }
                .buttonStyle(TileStyle(radius: 45)).disabled(!enabled).opacity(enabled ? 1 : 0.4)
        }
    }
}
