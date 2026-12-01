import SwiftUI

extension Store {
    /// nieuw → ontvangen, bereiding → in bereiding, geleverd → geserveerd.
    func statusText(_ status: String) -> String {
        ["nieuw", "bereiding", "geleverd", "geannuleerd"].contains(status) ? t("bf.status.\(status)") : status
    }

    func dayLabel(_ ymd: String) -> String {
        if ymd == today { return t("today") }
        if ymd == BE.addDays(today, 1) { return t("tomorrow") }
        return BE.shortDate(ymd, lang: lang)
    }
}

/// The ordering rules of the contract, mirrored on the TV so the guest only sees valid choices.
/// The server checks again and has the last word.
enum BreakfastRules {
    static let slots: [Int] = Array(stride(from: 7 * 60 + 30, through: 10 * 60 + 30, by: 15))
    static let todayCutoff = 9 * 60 + 30
    static let leadTime = 45

    static func label(_ slot: Int) -> String { String(format: "%02d:%02d", slot / 60, slot % 60) }

    /// Dates after arrival, up to and including departure; today only before 09:30.
    static func dates(stay: TVStay, now: Date) -> [String] {
        let today = BE.ymd(now)
        let minutes = BE.minutes(now)
        var out: [String] = []
        var d = today
        for _ in 0..<21 {
            if d > stay.to { break }
            if d > stay.from && (d != today || minutes < todayCutoff) { out.append(d) }
            d = BE.addDays(d, 1)
        }
        return Array(out.prefix(5))
    }

    /// Today the time must be at least 45 minutes ahead.
    static func slotOpen(_ slot: Int, date: String, now: Date) -> Bool {
        date != BE.ymd(now) || slot >= BE.minutes(now) + leadTime
    }
}

struct BreakfastView: View {
    @EnvironmentObject private var store: Store

    enum Stage { case menus, extras, when, summary, status }
    enum Field: Hashable {
        case plus(String), minus(String), extra(String), day(String), slot(Int), place(String), next, order, done, new
    }

    @State private var stage: Stage = .menus
    @State private var qty: [String: Int] = [:]
    @State private var picked: Set<String> = []
    @State private var date = ""
    @State private var slot = 0
    @State private var place = "kamer"
    @State private var sending = false
    @State private var message: String?
    @State private var placed: TVOrder?
    @FocusState private var focus: Field?

    private var lang: Lang { store.lang }
    private var menus: [TVMenu] { store.state?.menus ?? [] }
    private var extras: [TVExtra] { store.state?.extras ?? [] }
    private var stay: TVStay? { store.state?.stay }
    private var dates: [String] { stay.map { BreakfastRules.dates(stay: $0, now: Date()) } ?? [] }

    /// The order to show: the one just placed until the poll brings it back, else the server's.
    private var order: TVOrder? {
        guard let placed else { return store.state?.order }
        if let o = store.state?.order, o.id == placed.id || placed.id.isEmpty { return o }
        return placed
    }

    // MARK: Pricing (estimate; the server's total is shown after ordering)

    private var totalQty: Int { menus.reduce(0) { $0 + (qty[$1.id] ?? 0) } }
    private var freeUnits: Int { (stay?.breakfast ?? false) ? max(0, stay?.guests ?? 0) : 0 }

    /// "Inbegrepen" goes to the first `stay.guests` menus, in menu order.
    private func includedUnits(_ menu: TVMenu) -> Int {
        var left = freeUnits
        for m in menus {
            let q = qty[m.id] ?? 0
            let inc = min(q, left)
            if m.id == menu.id { return inc }
            left -= inc
        }
        return 0
    }

    private var estimate: Double {
        let food = menus.reduce(0.0) { $0 + Double((qty[$1.id] ?? 0) - includedUnits($1)) * $1.price }
        let extra = extras.filter { picked.contains($0.id) }.reduce(0.0) { $0 + $1.price }
        return food + extra
    }

    private func totalText(_ total: Double, included: Int) -> String {
        total == 0 && included > 0 ? store.t("bf.total.included") : euro(total, lang: lang)
    }

    // MARK: Steps

    private var steps: [Stage] { extras.isEmpty ? [.menus, .when, .summary] : [.menus, .extras, .when, .summary] }

    private var kicker: String? {
        guard let i = steps.firstIndex(of: stage) else { return store.t("tile.breakfast") }
        return "\(i + 1) / \(steps.count)"
    }

    private var title: String {
        switch stage {
        case .menus: return store.t("bf.step1")
        case .extras: return store.t("bf.step2")
        case .when: return store.t("bf.step3")
        case .summary: return store.t("bf.step4")
        case .status: return store.t("tile.breakfast")
        }
    }

    private func show(_ s: Stage) {
        message = nil
        stage = s
        let target: Field?
        switch s {
        case .menus: target = menus.first.map { .plus($0.id) }
        case .extras: target = extras.first.map { .extra($0.id) }
        case .when: target = slot > 0 ? .slot(slot) : .next
        case .summary: target = .order
        case .status: target = .done
        }
        DispatchQueue.main.async { focus = target }
    }

    private func forward() {
        switch stage {
        case .menus:
            guard totalQty > 0 else { message = store.t("bf.pick"); return }
            show(extras.isEmpty ? .when : .extras)
        case .extras:
            show(.when)
        case .when:
            guard !date.isEmpty, slot > 0, BreakfastRules.slotOpen(slot, date: date, now: Date()) else {
                message = store.t("bf.notime")
                return
            }
            show(.summary)
        default:
            break
        }
    }

    private func back() {
        guard !sending else { return }
        switch stage {
        case .menus, .status: store.goHome()
        case .extras: show(.menus)
        case .when: show(extras.isEmpty ? .menus : .extras)
        case .summary: show(.when)
        }
    }

    private func startWizard() {
        qty = [:]
        picked = []
        place = "kamer"
        pickDefaults()
        show(.menus)
    }

    /// Tomorrow by default; 08:30 when it is open.
    private func pickDefaults() {
        let ds = dates
        let tomorrow = BE.addDays(BE.ymd(), 1)
        if !ds.contains(date) { date = ds.contains(tomorrow) ? tomorrow : (ds.first ?? "") }
        fixSlot()
    }

    private func fixSlot() {
        let open = BreakfastRules.slots.filter { BreakfastRules.slotOpen($0, date: date, now: Date()) }
        if !open.contains(slot) { slot = open.contains(8 * 60 + 30) ? 8 * 60 + 30 : (open.first ?? 0) }
    }

    private func submit() {
        guard !sending else { return }
        sending = true
        message = nil
        let request = OrderRequest(
            date: date,
            time: BreakfastRules.label(slot),
            place: place,
            items: menus.compactMap { m in (qty[m.id] ?? 0) > 0 ? (id: m.id, qty: qty[m.id] ?? 0) : nil },
            extras: extras.filter { picked.contains($0.id) }.map(\.id))
        let estimateNow = estimate
        let includedNow = min(totalQty, freeUnits)
        Task {
            let result = await store.placeOrder(request)
            sending = false
            if let r = result.receipt {
                var o = TVOrder()
                o.id = r.id
                o.date = request.date
                o.time = request.time
                o.place = request.place
                o.status = "nieuw"
                o.items = menus.compactMap { m in
                    (qty[m.id] ?? 0) > 0 ? TVOrderItem(name: m.name(lang), qty: qty[m.id] ?? 0) : nil
                }
                o.extras = extras.filter { picked.contains($0.id) }.map { $0.name(lang) }
                o.total = r.total ?? estimateNow
                o.included = r.included ?? includedNow
                placed = o
                show(.status)
            } else {
                message = result.error
            }
        }
    }

    // MARK: Body

    var body: some View {
        Screen(title: title, kicker: kicker, onBack: back) {
            Group {
                if stay == nil {
                    notice(store.t("tile.breakfast.off"))
                } else if stage != .status && (dates.isEmpty || menus.isEmpty) {
                    notice(store.t("bf.nodates"))
                } else {
                    switch stage {
                    case .menus: menusStep
                    case .extras: extrasStep
                    case .when: whenStep
                    case .summary: summaryStep
                    case .status: statusStep
                    }
                }
            }
        }
        .onAppear {
            pickDefaults()
            show(store.state?.order != nil ? .status : .menus)
        }
    }

    private func notice(_ text: String) -> some View {
        Text(text)
            .font(VAFont.serif(48))
            .foregroundStyle(VA.muted)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func footer(_ title: String, action: @escaping () -> Void) -> some View {
        HStack(spacing: 32) {
            if let message {
                Text(message).font(VAFont.text(30)).foregroundStyle(VA.gold2).lineLimit(2)
            }
            Spacer(minLength: 0)
            GoldButton(title: title, action: action)
                .focused($focus, equals: .next)
        }
        .focusSection()
    }

    // MARK: Step 1 — menus

    private var menusStep: some View {
        VStack(alignment: .leading, spacing: 16) {
            if freeUnits > 0 {
                Text(store.t("bf.included.for", "\(freeUnits)"))
                    .font(VAFont.text(30))
                    .foregroundStyle(VA.green)
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: 32) {
                    ForEach(menus) { menuCard($0) }
                }
                .padding(.vertical, 12)
            }
            .scrollClipDisabled()
            .focusSection()
            footer(store.t("bf.next"), action: forward)
        }
    }

    private func priceLabel(_ menu: TVMenu) -> (text: String, included: Bool) {
        let q = qty[menu.id] ?? 0
        let inc = includedUnits(menu)
        let room = freeUnits - totalQty
        if freeUnits > 0 && ((q > 0 && inc == q) || (q == 0 && room > 0)) { return (store.t("bf.included"), true) }
        if inc > 0 { return ("\(inc)× \(store.t("bf.included").lowercased()) · + \(euro(menu.price, lang: lang))", true) }
        return (euro(menu.price, lang: lang), false)
    }

    private func menuCard(_ menu: TVMenu) -> some View {
        let q = qty[menu.id] ?? 0
        let price = priceLabel(menu)
        let tag = menu.tag(lang)
        return VStack(alignment: .leading, spacing: 0) {
            ZStack {
                VA.panel2
                if !menu.img.isEmpty { RemoteImage(url: Config.image(menu.img)) }
            }
            .frame(width: 540, height: 220)
            .clipped()
            VStack(alignment: .leading, spacing: 8) {
                if !tag.isEmpty { Text(tag).capsStyle(28).lineLimit(1).minimumScaleFactor(0.6) }
                Text(menu.name(lang))
                    .font(VAFont.serif(48, light: false))
                    .foregroundStyle(VA.text)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                Text(menu.items(lang).joined(separator: " · "))
                    .font(VAFont.text(28))
                    .foregroundStyle(VA.muted)
                    .lineLimit(3)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                HStack(spacing: 18) {
                    Text(price.text)
                        .font(VAFont.text(30, medium: true))
                        .foregroundStyle(price.included ? VA.green : VA.gold)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                    Spacer(minLength: 0)
                    counterButton("minus") { qty[menu.id] = max(0, q - 1); message = nil }
                        .focused($focus, equals: .minus(menu.id))
                    Text("\(q)")
                        .font(VAFont.serif(52, light: false))
                        .foregroundStyle(q > 0 ? VA.gold2 : VA.muted)
                        .monospacedDigit()
                        .frame(width: 48)
                    counterButton("plus") { qty[menu.id] = min(6, q + 1); message = nil }
                        .focused($focus, equals: .plus(menu.id))
                }
            }
            .padding(26)
        }
        .frame(width: 540, height: 590)
        .background(VA.panel)
        .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).stroke(q > 0 ? VA.gold : VA.line, lineWidth: q > 0 ? 2 : 1))
    }

    private func counterButton(_ symbol: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 28, weight: .medium))
                .foregroundStyle(VA.text)
                .frame(width: 68, height: 68)
                .background(Circle().fill(VA.panel2))
                .overlay(Circle().stroke(VA.line, lineWidth: 1))
        }
        .buttonStyle(FocusRingStyle(radius: 34))
    }

    // MARK: Step 2 — extras

    private var extrasStep: some View {
        VStack(alignment: .leading, spacing: 24) {
            ScrollView(.vertical, showsIndicators: false) {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 24), count: 3), spacing: 24) {
                    ForEach(extras) { extra in
                        let on = picked.contains(extra.id)
                        Button {
                            if on { picked.remove(extra.id) } else { picked.insert(extra.id) }
                        } label: {
                            HStack(spacing: 20) {
                                Image(systemName: on ? "checkmark.circle.fill" : "circle")
                                    .font(.system(size: 36, weight: .light))
                                    .foregroundStyle(on ? VA.gold : VA.muted)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(extra.name(lang))
                                        .font(VAFont.text(32, medium: true))
                                        .foregroundStyle(VA.text)
                                        .lineLimit(1)
                                        .minimumScaleFactor(0.6)
                                    Text("+ " + euro(extra.price, lang: lang))
                                        .font(VAFont.text(28))
                                        .foregroundStyle(VA.gold)
                                }
                                Spacer(minLength: 0)
                            }
                            .padding(.horizontal, 28)
                            .frame(maxWidth: .infinity)
                            .frame(height: 120)
                            .background(on ? VA.panel2 : VA.panel)
                            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(on ? VA.gold : VA.line, lineWidth: on ? 2 : 1))
                        }
                        .buttonStyle(FocusRingStyle(radius: 22))
                        .focused($focus, equals: .extra(extra.id))
                    }
                }
                .padding(.horizontal, 34)
                .padding(.vertical, 26)
            }
            .padding(.horizontal, -34)
            .focusSection()
            footer(store.t("bf.next"), action: forward)
        }
    }

    // MARK: Step 3 — day, time, place

    private func rowLabel(_ text: String) -> some View {
        Text(text).capsStyle(28).frame(width: 250, alignment: .leading)
    }

    private var whenStep: some View {
        let ds = dates
        return VStack(alignment: .leading, spacing: 34) {
            Group {
                HStack(alignment: .center, spacing: 0) {
                    rowLabel(store.t("bf.day"))
                    HStack(spacing: 20) {
                        ForEach(ds, id: \.self) { d in
                            Button { date = d; fixSlot(); message = nil } label: {
                                ChoiceLabel(title: store.dayLabel(d),
                                            sub: BE.shortDate(d, lang: lang),
                                            selected: d == date)
                                    .frame(width: 260, height: 110)
                            }
                            .buttonStyle(FocusRingStyle(radius: 16))
                            .focused($focus, equals: .day(d))
                        }
                    }
                }
                .focusSection()

                HStack(alignment: .top, spacing: 0) {
                    rowLabel(store.t("bf.time")).padding(.top, 20)
                    LazyVGrid(columns: Array(repeating: GridItem(.fixed(186), spacing: 20), count: 7), alignment: .leading, spacing: 20) {
                        ForEach(BreakfastRules.slots, id: \.self) { s in
                            Button { slot = s; message = nil } label: {
                                ChoiceLabel(title: BreakfastRules.label(s), selected: s == slot, titleSize: 34)
                                    .frame(width: 186, height: 80)
                            }
                            .buttonStyle(FocusRingStyle(radius: 16))
                            .disabled(!BreakfastRules.slotOpen(s, date: date, now: Date()))
                            .focused($focus, equals: .slot(s))
                        }
                    }
                }
                .focusSection()

                HStack(alignment: .center, spacing: 0) {
                    rowLabel(store.t("bf.place"))
                    HStack(spacing: 20) {
                        ForEach(["kamer", "terras"], id: \.self) { p in
                            Button { place = p } label: {
                                ChoiceLabel(title: store.t(p == "kamer" ? "bf.room" : "bf.terrace"), selected: p == place)
                                    .frame(width: 400, height: 90)
                            }
                            .buttonStyle(FocusRingStyle(radius: 16))
                            .focused($focus, equals: .place(p))
                        }
                    }
                }
                .focusSection()

                Spacer(minLength: 0)
                footer(store.t("bf.next"), action: forward)
            }
        }
    }

    // MARK: Step 4 — summary

    private func line(_ left: String, _ right: String, strong: Bool = false) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(left).font(VAFont.text(strong ? 34 : 32, medium: strong)).foregroundStyle(VA.text).lineLimit(1).minimumScaleFactor(0.6)
            Spacer(minLength: 24)
            Text(right).font(VAFont.text(strong ? 34 : 32, medium: strong)).foregroundStyle(strong ? VA.gold2 : VA.muted).lineLimit(1)
        }
    }

    private var summaryStep: some View {
        HStack(alignment: .top, spacing: 40) {
            VStack(alignment: .leading, spacing: 18) {
                Text("\(store.dayLabel(date)) · \(BreakfastRules.label(slot)) · \(store.t(place == "kamer" ? "bf.room" : "bf.terrace"))")
                    .font(VAFont.serif(46, light: false))
                    .foregroundStyle(VA.text)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                Rectangle().fill(VA.line).frame(height: 1)
                ForEach(menus.filter { (qty[$0.id] ?? 0) > 0 }) { m in
                    let q = qty[m.id] ?? 0
                    let inc = includedUnits(m)
                    let cost = Double(q - inc) * m.price
                    line("\(q) × \(m.name(lang))", cost == 0 ? store.t("bf.included") : euro(cost, lang: lang))
                }
                ForEach(extras.filter { picked.contains($0.id) }) { e in
                    line(e.name(lang), euro(e.price, lang: lang))
                }
                Rectangle().fill(VA.line).frame(height: 1)
                line(store.t("bf.total"), totalText(estimate, included: min(totalQty, freeUnits)), strong: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .panel(padding: 44)

            VStack(spacing: 28) {
                GoldButton(title: store.t(sending ? "bf.sending" : "bf.order"), big: true, busy: sending, action: submit)
                    .focused($focus, equals: .order)
                if let message {
                    Text(message)
                        .font(VAFont.text(30))
                        .foregroundStyle(VA.gold2)
                        .multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .frame(width: 560)
            .padding(.top, 40)
        }
    }

    // MARK: After ordering

    private var statusStep: some View {
        VStack(alignment: .leading, spacing: 30) {
            if let o = order {
                let cancelled = o.status == "geannuleerd"
                Text(store.t(cancelled ? "bf.cancelled" : "bf.received"))
                    .font(VAFont.serif(84))
                    .foregroundStyle(cancelled ? VA.muted : VA.green)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                HStack(alignment: .top, spacing: 40) {
                    VStack(alignment: .leading, spacing: 16) {
                        Text([store.dayLabel(o.date), o.time,
                              o.place == "terras" ? store.t("bf.terrace") : (o.place == "kamer" ? store.t("bf.room") : "")]
                                .filter { !$0.isEmpty }.joined(separator: " · "))
                            .font(VAFont.serif(44, light: false))
                            .foregroundStyle(VA.text)
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                        ForEach(Array(o.items.enumerated()), id: \.offset) { _, item in
                            Text("\(item.qty) × \(item.name)").font(VAFont.text(32)).foregroundStyle(VA.text).lineLimit(1)
                        }
                        if !o.extras.isEmpty {
                            Text(o.extras.joined(separator: " · ")).font(VAFont.text(30)).foregroundStyle(VA.muted).lineLimit(2)
                        }
                        if let total = o.total {
                            Rectangle().fill(VA.line).frame(height: 1)
                            line(store.t("bf.total"), totalText(total, included: o.included ?? 0), strong: true)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .panel(padding: 40)

                    if !cancelled {
                        VStack(alignment: .leading, spacing: 22) {
                            ForEach(Array(["nieuw", "bereiding", "geleverd"].enumerated()), id: \.offset) { i, s in
                                let current = ["nieuw", "bereiding", "geleverd"].firstIndex(of: o.status) ?? 0
                                HStack(spacing: 18) {
                                    Image(systemName: i < current ? "checkmark.circle.fill" : (i == current ? "largecircle.fill.circle" : "circle"))
                                        .font(.system(size: 34, weight: .light))
                                        .foregroundStyle(i <= current ? VA.gold : VA.line)
                                    Text(store.statusText(s))
                                        .font(VAFont.text(34, medium: i == current))
                                        .foregroundStyle(i == current ? VA.gold2 : (i < current ? VA.text : VA.muted))
                                }
                            }
                        }
                        .frame(width: 440, alignment: .leading)
                        .panel(padding: 40)
                    }
                }
            } else {
                notice(store.t("tile.breakfast.sub"))
            }
            Spacer(minLength: 0)
            HStack(spacing: 28) {
                GoldButton(title: store.t("bf.done")) { store.goHome() }
                    .focused($focus, equals: .done)
                if !dates.isEmpty && !menus.isEmpty {
                    PlainButton(title: store.t("bf.new"), action: startWizard)
                        .focused($focus, equals: .new)
                }
                Spacer(minLength: 0)
            }
            .focusSection()
        }
    }
}
