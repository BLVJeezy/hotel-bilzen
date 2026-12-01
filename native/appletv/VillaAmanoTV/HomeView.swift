import SwiftUI
import UIKit

enum HomeTarget: Hashable {
    case app(String), allApps, breakfast, villa, today, contact
}

struct HomeView: View {
    @EnvironmentObject private var store: Store
    @FocusState private var focus: HomeTarget?

    private var screen: TVScreen { store.state?.screen ?? TVScreen([:]) }
    private var apps: [TVApp] { Array((store.state?.apps ?? []).prefix(6)) }

    /// Ontbijt bestellen in the morning and on the evening before departure, else the first app.
    private var startTarget: HomeTarget {
        if store.breakfastHasFocus { return .breakfast }
        if let first = apps.first { return .app(first.id) }
        return .allApps
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            topBar
            Spacer(minLength: 16)
            headline
            Spacer(minLength: 24)
            watchRow
            villaRow.padding(.top, 26)
        }
        .padding(.horizontal, VA.marginX)
        .padding(.vertical, VA.marginY)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .defaultFocus($focus, store.homeReturn ?? startTarget)
        .onAppear { pickFocus(store.homeReturn ?? startTarget) }
        .onChange(of: store.homeEpoch) { _, _ in pickFocus(startTarget) }
    }

    private func pickFocus(_ target: HomeTarget) {
        store.homeReturn = nil
        DispatchQueue.main.async { focus = target }
    }

    private func open(_ target: HomeTarget, _ route: Route) {
        store.homeReturn = target
        store.go(route)
    }

    // MARK: Top bar

    private var topBar: some View {
        HStack(alignment: .top) {
            LogoView(height: 104)
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                Text(BE.clock(store.now))
                    .font(VAFont.serif(64))
                    .foregroundStyle(VA.text)
                    .monospacedDigit()
                HStack(spacing: 16) {
                    Text(BE.longDate(store.now, lang: store.lang))
                    if let w = store.weather {
                        Text("·").foregroundStyle(VA.muted)
                        Image(systemName: w.symbol)
                        Text("\(Int(w.temperature.rounded()))° Bilzen")
                    }
                }
                .font(VAFont.text(28))
                .foregroundStyle(VA.text.opacity(0.9))
            }
        }
    }

    // MARK: Headline

    private var roomLine: String {
        var parts: [String] = []
        if let no = screen.no { parts.append("\(store.t("room")) \(String(format: "%02d", no))") }
        if !screen.roomName.isEmpty { parts.append(screen.roomName) }
        return parts.joined(separator: " · ")
    }

    private var title: String {
        if store.isFarewell {
            return screen.firstName.isEmpty ? store.t("thanks") : store.t("thanks.name", screen.firstName)
        }
        return screen.title.isEmpty ? "Villa Amano" : screen.title
    }

    /// Up to three lines: the server's lines plus the check-out reminder.
    private var strip: [String] {
        var checkout: String?
        if let stay = store.state?.stay {
            if stay.to == store.today { checkout = store.t("checkout.today") }
            else if stay.to == BE.addDays(store.today, 1) { checkout = store.t("checkout.tomorrow") }
        }
        var lines = Array(screen.lines.prefix(checkout == nil ? 3 : 2))
        if let checkout { lines.append(checkout) }
        return lines
    }

    private var headline: some View {
        HStack(alignment: .bottom, spacing: 40) {
            VStack(alignment: .leading, spacing: 8) {
                if !roomLine.isEmpty { Text(roomLine).capsStyle(28) }
                Text(title)
                    .font(VAFont.serif(110))
                    .foregroundStyle(VA.text)
                    .lineLimit(1)
                    .minimumScaleFactor(0.5)
                if !screen.sub.isEmpty {
                    Text(screen.sub)
                        .font(VAFont.text(34))
                        .foregroundStyle(VA.text.opacity(0.85))
                        .lineLimit(1)
                }
                if !strip.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(Array(strip.enumerated()), id: \.offset) { _, line in
                            HStack(spacing: 14) {
                                Circle().fill(VA.gold).frame(width: 8, height: 8)
                                Text(line).font(VAFont.text(28)).foregroundStyle(VA.text).lineLimit(1)
                            }
                        }
                    }
                    .padding(.top, 10)
                }
            }
            Spacer(minLength: 0)
            if store.isFarewell, let review = store.state?.info.review, !review.isEmpty {
                VStack(spacing: 12) {
                    QRView(text: review, size: 190)
                    Text(store.t("review")).font(VAFont.text(28)).foregroundStyle(VA.text)
                }
            }
        }
    }

    // MARK: Rows

    private var watchRow: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(store.t("home.watch")).capsStyle(28)
            HStack(spacing: 24) {
                ForEach(apps) { app in
                    Button { store.open(app) } label: {
                        AppTileLabel(app: app, width: 222, height: 120)
                    }
                    .buttonStyle(FocusRingStyle(radius: 22))
                    .focused($focus, equals: .app(app.id))
                }
                Button { open(.allApps, .apps) } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "square.grid.2x2").font(.system(size: 28, weight: .medium))
                        Text(store.t("home.allapps"))
                            .font(VAFont.text(32, medium: true))
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                    }
                    .foregroundStyle(VA.text)
                    .padding(.horizontal, 14)
                    .frame(width: 222, height: 120)
                    .background(VA.panel2.opacity(0.92))
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(VA.line, lineWidth: 1))
                }
                .buttonStyle(FocusRingStyle(radius: 22))
                .focused($focus, equals: .allApps)
            }
        }
        .focusSection()
    }

    private var breakfastSub: String {
        guard store.state?.stay != nil else { return store.t("tile.breakfast.off") }
        guard let o = store.state?.order else { return store.t("tile.breakfast.sub") }
        let day: String
        if o.date == store.today { day = store.t("today") }
        else if o.date == BE.addDays(store.today, 1) { day = store.t("tomorrow") }
        else { day = BE.shortDate(o.date, lang: store.lang) }
        return [day, o.time, store.statusText(o.status)].filter { !$0.isEmpty }.joined(separator: " · ")
    }

    private var villaRow: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(store.t("home.villa")).capsStyle(28)
            HStack(spacing: 24) {
                bigTile(.breakfast, icon: "cup.and.saucer", title: store.t("tile.breakfast"), sub: breakfastSub,
                        highlight: store.state?.order != nil) { open(.breakfast, .breakfast) }
                    .disabled(store.state?.stay == nil)
                bigTile(.villa, icon: "wifi", title: store.t("tile.villa"), sub: store.t("tile.villa.sub")) { open(.villa, .villa) }
                bigTile(.today, icon: "calendar", title: store.t("tile.today"), sub: store.t("tile.today.sub")) { open(.today, .today) }
                bigTile(.contact, icon: "bubble.left.and.bubble.right", title: store.t("tile.contact"), sub: store.t("tile.contact.sub")) { open(.contact, .contact) }
            }
        }
        .focusSection()
    }

    private func bigTile(_ target: HomeTarget, icon: String, title: String, sub: String,
                         highlight: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(alignment: .center, spacing: 22) {
                Image(systemName: icon)
                    .font(.system(size: 38, weight: .light))
                    .foregroundStyle(VA.gold)
                    .frame(width: 56)
                VStack(alignment: .leading, spacing: 4) {
                    Text(title)
                        .font(VAFont.text(32, medium: true))
                        .foregroundStyle(VA.text)
                        .lineLimit(1)
                        .minimumScaleFactor(0.65)
                    Text(sub)
                        .font(VAFont.text(28))
                        .foregroundStyle(highlight ? VA.green : VA.muted)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 26)
            .frame(maxWidth: .infinity)
            .frame(height: 140)
            .background(VA.panel.opacity(0.94))
            .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 24, style: .continuous).stroke(VA.line, lineWidth: 1))
        }
        .buttonStyle(FocusRingStyle(radius: 24))
        .focused($focus, equals: target)
    }
}

// MARK: - Background

/// Hero video (muted loop) over its poster, with the dark gradients of the design.
struct HomeBackground: View {
    @EnvironmentObject private var store: Store
    @ObservedObject var hero: LoopPlayer

    var body: some View {
        let info = store.state?.info ?? TVInfo()
        ZStack {
            VA.night
            if info.video {
                RemoteImage(url: Config.heroPosterURL)
                VideoLayer(player: hero.player)
            } else {
                RemoteImage(url: Config.image(store.state?.screen.bg ?? "villa-avond"))
            }
            LinearGradient(colors: [VA.shade.opacity(0.88), VA.shade.opacity(0.15)], startPoint: .leading, endPoint: .trailing)
            LinearGradient(stops: [.init(color: VA.shade.opacity(0), location: 0.35),
                                   .init(color: VA.shade.opacity(0.92), location: 1)],
                           startPoint: .top, endPoint: .bottom)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .clipped()
        .ignoresSafeArea()
    }
}

// MARK: - Opening apps

extension Store {
    /// tvOS cannot list or start other apps. With a URL scheme we can try; otherwise
    /// (or when it fails) the guest gets a card pointing to the Apple TV Home Screen.
    func open(_ app: TVApp) {
        var scheme = app.scheme.trimmingCharacters(in: .whitespaces)
        if !scheme.isEmpty && !scheme.contains(":") { scheme += "://" }
        guard !scheme.isEmpty, let url = URL(string: scheme) else {
            appHint = app
            return
        }
        UIApplication.shared.open(url, options: [:]) { [weak self] ok in
            Task { @MainActor in
                if !ok { self?.appHint = app }
            }
        }
    }
}
