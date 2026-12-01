import SwiftUI

// MARK: - Pairing

struct PairingView: View {
    @EnvironmentObject private var store: Store

    private var spaced: String {
        let c = store.code
        guard c.count == 6 else { return c }
        return c.prefix(3) + " " + c.suffix(3)
    }

    var body: some View {
        VStack(spacing: 30) {
            LogoView(height: 230)
            Text(store.t("pair.text"))
                .font(VAFont.text(34))
                .foregroundStyle(VA.text)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 1250)
                .fixedSize(horizontal: false, vertical: true)
            if store.code.isEmpty {
                Text(store.t("pair.wait"))
                    .font(VAFont.serif(60))
                    .foregroundStyle(VA.muted)
                    .frame(height: 230)
            } else {
                Text(spaced)
                    .font(VAFont.serif(200, light: false))
                    .tracking(14)
                    .monospacedDigit()
                    .foregroundStyle(VA.gold2)
                    .frame(height: 230)
            }
        }
        .padding(.horizontal, VA.marginX)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(VA.night)
        .ignoresSafeArea()
    }
}

// MARK: - Idle film

/// After 10 minutes without input: the film, full screen, with the logo. Any press goes back to Home
/// (the press is caught in `RemoteWindow`).
struct IdleView: View {
    @ObservedObject var film: LoopPlayer

    var body: some View {
        ZStack(alignment: .bottomLeading) {
            VA.night
            VideoLayer(player: film.player)
            LinearGradient(stops: [.init(color: VA.shade.opacity(0), location: 0.6),
                                   .init(color: VA.shade.opacity(0.75), location: 1)],
                           startPoint: .top, endPoint: .bottom)
            LogoView(height: 150)
                .padding(.leading, VA.marginX)
                .padding(.bottom, VA.marginY)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .clipped()
        .ignoresSafeArea()
    }
}

// MARK: - Small overlays

struct OfflineBadge: View {
    @EnvironmentObject private var store: Store

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: "wifi.slash")
            Text(store.t("offline"))
        }
        .font(VAFont.text(28))
        .foregroundStyle(VA.muted)
        .padding(.horizontal, 22)
        .padding(.vertical, 10)
        .background(Capsule().fill(VA.night.opacity(0.85)))
        .overlay(Capsule().stroke(VA.line, lineWidth: 1))
    }
}

/// A message from the staff (`msg`), shown for 60 seconds.
struct BannerView: View {
    let text: String

    var body: some View {
        HStack(spacing: 18) {
            Image(systemName: "bell").font(.system(size: 30, weight: .light)).foregroundStyle(VA.gold)
            Text(text)
                .font(VAFont.text(32, medium: true))
                .foregroundStyle(VA.text)
                .lineLimit(2)
                .multilineTextAlignment(.leading)
        }
        .padding(.horizontal, 40)
        .padding(.vertical, 22)
        .frame(maxWidth: 1400)
        .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(VA.panel2))
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(VA.gold, lineWidth: 2))
        .shadow(color: .black.opacity(0.5), radius: 30, y: 10)
    }
}

/// "Open <name> via het Apple TV-beginscherm".
struct AppHintCard: View {
    let app: TVApp
    @EnvironmentObject private var store: Store
    @FocusState private var focused: Bool

    var body: some View {
        ZStack {
            VA.night.opacity(0.82).ignoresSafeArea()
            VStack(spacing: 30) {
                AppTileLabel(app: app, width: 320, height: 180)
                Text(store.t("apps.open", app.name))
                    .font(VAFont.serif(56))
                    .foregroundStyle(VA.text)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                Text(store.t("apps.open.hint"))
                    .font(VAFont.text(30))
                    .foregroundStyle(VA.muted)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                GoldButton(title: store.t("ok")) { store.appHint = nil }
                    .focused($focused)
            }
            .frame(width: 1000)
            .panel(padding: 60)
        }
        .onAppear { DispatchQueue.main.async { focused = true } }
        .onExitCommand { store.appHint = nil }
    }
}

// MARK: - Guided reset (staff)

/// `reset: true`: the staff signs out in each app, enters the PIN and confirms.
/// tvOS cannot clear other apps' data, so the reset is always "guided".
struct ResetCard: View {
    @EnvironmentObject private var store: Store
    @State private var pin = ""
    @State private var unlocked = false
    @State private var busy = false
    @State private var message: String?
    @FocusState private var focus: Key?

    enum Key: Hashable { case digit(Int), delete, check, done }

    var body: some View {
        let apps = Array((store.state?.apps ?? []).prefix(16))
        ZStack {
            VA.night.opacity(0.95).ignoresSafeArea()
            VStack(spacing: 26) {
                Text(store.t("reset.title"))
                    .font(VAFont.serif(60))
                    .foregroundStyle(VA.text)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                Text(store.t("reset.text"))
                    .font(VAFont.text(30))
                    .foregroundStyle(VA.muted)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                if !apps.isEmpty {
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 18), count: 4), spacing: 14) {
                        ForEach(apps) { app in
                            HStack(spacing: 14) {
                                Image(systemName: "rectangle.portrait.and.arrow.right")
                                    .font(.system(size: 24, weight: .regular))
                                    .foregroundStyle(VA.gold)
                                Text(app.name).font(VAFont.text(30)).foregroundStyle(VA.text).lineLimit(1).minimumScaleFactor(0.6)
                                Spacer(minLength: 0)
                            }
                            .padding(.horizontal, 20)
                            .frame(height: 60)
                            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(VA.panel2))
                        }
                    }
                }
                if unlocked {
                    GoldButton(title: store.t("reset.done"), big: true, busy: busy, action: confirm)
                        .focused($focus, equals: .done)
                        .padding(.top, 10)
                } else {
                    pinPad
                }
                if let message {
                    Text(message).font(VAFont.text(30)).foregroundStyle(VA.gold2)
                }
            }
            .frame(width: 1500)
            .panel(padding: 50)
        }
        .onAppear { DispatchQueue.main.async { focus = .digit(1) } }
    }

    private var pinPad: some View {
        VStack(spacing: 18) {
            HStack(spacing: 20) {
                Text(store.t("reset.pin")).capsStyle(28)
                Text(pin.isEmpty ? "– – – –" : String(repeating: "● ", count: pin.count))
                    .font(VAFont.text(34, medium: true))
                    .foregroundStyle(VA.gold2)
                    .frame(minWidth: 240, alignment: .leading)
            }
            HStack(spacing: 14) {
                ForEach([1, 2, 3, 4, 5, 6, 7, 8, 9, 0], id: \.self) { d in
                    Button {
                        if pin.count < 8 { pin.append(String(d)) }
                        message = nil
                    } label: {
                        ChoiceLabel(title: "\(d)", selected: false, titleSize: 36).frame(width: 84, height: 84)
                    }
                    .buttonStyle(FocusRingStyle(radius: 16))
                    .focused($focus, equals: .digit(d))
                }
                Button {
                    if !pin.isEmpty { pin.removeLast() }
                } label: {
                    Image(systemName: "delete.left")
                        .font(.system(size: 30, weight: .regular))
                        .foregroundStyle(VA.text)
                        .frame(width: 100, height: 84)
                        .background(VA.panel2)
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(VA.line, lineWidth: 1))
                }
                .buttonStyle(FocusRingStyle(radius: 16))
                .focused($focus, equals: .delete)
                GoldButton(title: store.t("reset.pin.check"), busy: busy, action: check)
                    .focused($focus, equals: .check)
                    .padding(.leading, 14)
            }
        }
        .padding(.top, 6)
    }

    private func check() {
        guard !busy, !pin.isEmpty else { return }
        busy = true
        message = nil
        let entered = pin
        Task {
            let result = await store.checkPin(entered)
            busy = false
            switch result {
            case .ok:
                unlocked = true
                DispatchQueue.main.async { focus = .done }
            case .wrong(let text):
                pin = ""
                // Dutch staff read the server's own text; other languages get the fixed one.
                message = (store.lang == .nl ? text : nil) ?? store.t("reset.pin.wrong")
            case .failed:
                message = store.t("reset.failed")
            }
        }
    }

    private func confirm() {
        guard !busy else { return }
        busy = true
        message = nil
        Task {
            let ok = await store.confirmReset()
            busy = false
            if !ok { message = store.t("reset.failed") }
        }
    }
}
