import SwiftUI

// MARK: - Alle apps

struct AppsView: View {
    @EnvironmentObject private var store: Store

    var body: some View {
        let apps = store.state?.apps ?? []
        Screen(title: store.t("apps.title"), kicker: store.t("home.watch"), onBack: store.goHome) {
            if apps.isEmpty {
                Text(store.t("apps.none"))
                    .font(VAFont.serif(48))
                    .foregroundStyle(VA.muted)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                ScrollView(.vertical, showsIndicators: false) {
                    LazyVGrid(columns: Array(repeating: GridItem(.fixed(264), spacing: 30), count: 6), alignment: .leading, spacing: 30) {
                        ForEach(apps) { app in
                            Button { store.open(app) } label: {
                                AppTileLabel(app: app, width: 264, height: 148)
                            }
                            .buttonStyle(FocusRingStyle(radius: 22))
                        }
                    }
                    .padding(.horizontal, 34)
                    .padding(.vertical, 30)
                }
                .padding(.horizontal, -34)
                .focusSection()
            }
        }
    }
}

// MARK: - Villa Amano

struct VillaView: View {
    @EnvironmentObject private var store: Store

    private var info: TVInfo { store.state?.info ?? TVInfo() }

    private var hours: [(String, String)] {
        ["checkin", "checkout", "late", "wellness", "pottery", "parking", "ev"].map {
            (store.t("villa.\($0)"), store.t("villa.\($0).v"))
        }
    }

    var body: some View {
        Screen(title: store.t("villa.title"), kicker: store.state?.screen.sub, onBack: store.goHome) {
            HStack(alignment: .top, spacing: 30) {
                if !info.wifiName.isEmpty { wifi }
                good
                book
            }
            HStack(alignment: .center, spacing: 24) {
                Image(systemName: "lock.shield").font(.system(size: 30, weight: .light)).foregroundStyle(VA.gold)
                Text(store.t("villa.logins")).font(VAFont.text(28)).foregroundStyle(VA.muted).lineLimit(2)
                Spacer(minLength: 20)
                Text(store.t("villa.lang")).capsStyle(28)
                HStack(spacing: 16) {
                    ForEach(Lang.allCases) { l in
                        Button { store.setLang(l) } label: {
                            ChoiceLabel(title: l.label, selected: l == store.lang)
                                .frame(width: 110, height: 76)
                        }
                        .buttonStyle(FocusRingStyle(radius: 16))
                    }
                }
                .focusSection()
            }
            .padding(.top, 8)
        }
    }

    private var wifi: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(store.t("villa.wifi")).capsStyle(28)
            VStack(alignment: .leading, spacing: 0) {
                Text(store.t("villa.network")).font(VAFont.text(28)).foregroundStyle(VA.muted)
                Text(info.wifiName).font(VAFont.serif(44, light: false)).foregroundStyle(VA.text).lineLimit(1).minimumScaleFactor(0.5)
            }
            if !info.wifiPass.isEmpty {
                VStack(alignment: .leading, spacing: 0) {
                    Text(store.t("villa.password")).font(VAFont.text(28)).foregroundStyle(VA.muted)
                    Text(info.wifiPass).font(VAFont.text(40, medium: true)).foregroundStyle(VA.gold2).lineLimit(1).minimumScaleFactor(0.4)
                }
            }
            Spacer(minLength: 8)
            HStack(alignment: .bottom, spacing: 22) {
                QRView(text: QR.wifi(name: info.wifiName, password: info.wifiPass), size: 210)
                Text(store.t("villa.wifi.scan")).font(VAFont.text(28)).foregroundStyle(VA.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(width: 470, height: 520, alignment: .topLeading)
        .panel()
    }

    private var good: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(store.t("villa.hours")).capsStyle(28)
            ForEach(Array(hours.enumerated()), id: \.offset) { i, row in
                HStack(alignment: .firstTextBaseline) {
                    Text(row.0).font(VAFont.text(30)).foregroundStyle(VA.text).lineLimit(1)
                    Spacer(minLength: 16)
                    Text(row.1).font(VAFont.text(30, medium: true)).foregroundStyle(VA.gold2).lineLimit(1)
                }
                .minimumScaleFactor(0.7)
                if i < hours.count - 1 { Rectangle().fill(VA.line).frame(height: 1) }
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity)
        .frame(height: 520, alignment: .topLeading)
        .panel()
    }

    private var book: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text(store.t("villa.book")).capsStyle(28).lineLimit(2).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            QRView(text: Config.portalCalendarURL, size: 250)
            Text(store.t("villa.book.scan")).font(VAFont.text(28)).foregroundStyle(VA.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(width: 380, height: 520, alignment: .topLeading)
        .panel()
    }
}

// MARK: - Vandaag & omgeving

struct TodayView: View {
    @EnvironmentObject private var store: Store

    private var tips: [(String, String, String)] {
        [("alden", "5 km"), ("tongeren", "10 km"), ("hasselt", "15 km"), ("maastricht", "20 km"), ("cycling", "")].map {
            (store.t("tip.\($0.0)"), store.t("tip.\($0.0).sub"), $0.1)
        }
    }

    var body: some View {
        let events = Array((store.state?.today ?? []).prefix(4))
        Screen(title: store.t("today.title"), kicker: BE.longDate(store.now, lang: store.lang), onBack: store.goHome) {
            HStack(alignment: .top, spacing: 30) {
                VStack(alignment: .leading, spacing: 12) {
                    Text(store.t("today.events")).capsStyle(28)
                    if events.isEmpty {
                        Text(store.t("today.none")).font(VAFont.serif(40)).foregroundStyle(VA.muted)
                    }
                    ForEach(Array(events.enumerated()), id: \.offset) { i, e in
                        VStack(alignment: .leading, spacing: 2) {
                            HStack(spacing: 14) {
                                Text([store.dayLabel(e.date), e.time].filter { !$0.isEmpty }.joined(separator: " · "))
                                    .foregroundStyle(VA.gold)
                                Spacer(minLength: 12)
                                if !e.price.isEmpty { Text(e.price).foregroundStyle(VA.green) }
                            }
                            .font(VAFont.text(28))
                            .lineLimit(1)
                            Text(e.title).font(VAFont.serif(40, light: false)).foregroundStyle(VA.text).lineLimit(1).minimumScaleFactor(0.6)
                            if !e.text.isEmpty {
                                Text(e.text).font(VAFont.text(28)).foregroundStyle(VA.muted).lineLimit(events.count > 3 ? 1 : 2)
                            }
                        }
                        if i < events.count - 1 { Rectangle().fill(VA.line).frame(height: 1) }
                    }
                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity)
                .frame(height: 660, alignment: .topLeading)
                .panel()

                VStack(alignment: .leading, spacing: 12) {
                    Text(store.t("today.tips")).capsStyle(28)
                    ForEach(Array(tips.enumerated()), id: \.offset) { _, tip in
                        HStack(alignment: .center) {
                            VStack(alignment: .leading, spacing: 0) {
                                Text(tip.0).font(VAFont.text(32, medium: true)).foregroundStyle(VA.text)
                                Text(tip.1).font(VAFont.text(28)).foregroundStyle(VA.muted)
                            }
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                            Spacer(minLength: 12)
                            Text(tip.2).font(VAFont.text(30, medium: true)).foregroundStyle(VA.gold2)
                        }
                    }
                    Spacer(minLength: 0)
                    HStack(alignment: .bottom, spacing: 22) {
                        QRView(text: Config.surroundingsURL, size: 170)
                        Text(store.t("today.more")).font(VAFont.text(28)).foregroundStyle(VA.muted)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .frame(width: 640, height: 660, alignment: .topLeading)
                .panel()
            }
        }
    }
}

// MARK: - Contact

struct ContactView: View {
    @EnvironmentObject private var store: Store

    var body: some View {
        let info = store.state?.info ?? TVInfo()
        let wa = QR.whatsapp(info.whatsapp)
        Screen(title: store.t("contact.title"), kicker: store.t("tile.contact.sub"), onBack: store.goHome) {
            HStack(alignment: .top, spacing: 30) {
                VStack(alignment: .leading, spacing: 18) {
                    Image(systemName: "envelope").font(.system(size: 44, weight: .light)).foregroundStyle(VA.gold)
                    Text(store.t("contact.email")).capsStyle(28)
                    Text(info.email)
                        .font(VAFont.serif(46, light: false))
                        .foregroundStyle(VA.text)
                        .lineLimit(1)
                        .minimumScaleFactor(0.5)
                    Spacer(minLength: 0)
                    Text(store.t("contact.reception"))
                        .font(VAFont.text(30))
                        .foregroundStyle(VA.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity)
                .frame(height: 520, alignment: .topLeading)
                .panel()

                if let wa {
                    VStack(alignment: .leading, spacing: 18) {
                        Text(store.t("contact.whatsapp")).capsStyle(28)
                        QRView(text: wa, size: 270)
                        Text(info.whatsapp).font(VAFont.text(32, medium: true)).foregroundStyle(VA.text).lineLimit(1).minimumScaleFactor(0.6)
                        Text(store.t("contact.whatsapp.scan")).font(VAFont.text(28)).foregroundStyle(VA.muted)
                            .fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: 0)
                    }
                    .frame(width: 440, height: 520, alignment: .topLeading)
                    .panel()
                }

                VStack(alignment: .leading, spacing: 18) {
                    Image(systemName: "cross.case").font(.system(size: 44, weight: .light)).foregroundStyle(VA.gold)
                    Text(store.t("contact.emergency")).capsStyle(28)
                    Text(store.t("contact.emergency.v"))
                        .font(VAFont.serif(72, light: false))
                        .foregroundStyle(VA.gold2)
                        .lineLimit(1)
                        .minimumScaleFactor(0.5)
                    Spacer(minLength: 0)
                }
                .frame(width: 440, height: 520, alignment: .topLeading)
                .panel()
            }
        }
    }
}
