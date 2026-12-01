import SwiftUI

@main
struct VillaAmanoTVApp: App {
    @StateObject private var store = Store()
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup {
            RootView().environmentObject(store)
                .onAppear { store.start() }
                .onChange(of: phase) { _, p in if p == .active { store.start() } }
                .preferredColorScheme(.dark)
        }
    }
}

enum Screen { case home, breakfast, apps, villa, today, contact }

struct RootView: View {
    @EnvironmentObject var store: Store
    @State private var screen: Screen = .home
    @State private var lastInput = Date()
    @State private var idle = false
    private let tick = Timer.publish(every: 15, on: .main, in: .common).autoconnect()

    var body: some View {
        ZStack {
            Color.night.ignoresSafeArea()
            if let s = store.state, store.pairCode == nil {
                Background(state: s, dim: screen != .home).ignoresSafeArea()
                Group {
                    switch screen {
                    case .home: HomeView(go: { screen = $0 })
                    case .breakfast: BreakfastView(close: { screen = .home })
                    case .apps: AppsView(close: { screen = .home })
                    case .villa: VillaView(close: { screen = .home })
                    case .today: TodayView(close: { screen = .home })
                    case .contact: ContactView(close: { screen = .home })
                    }
                }
                .padding(.horizontal, 96).padding(.vertical, 54)
                // Menu-knop: terug naar Home. Op Home laat tvOS de gast naar het Apple TV-beginscherm gaan.
                .onExitCommand(perform: screen == .home ? nil : { screen = .home })
            } else {
                PairingView(code: store.pairCode)
            }
            if store.offline { VStack { Spacer(); HStack { Spacer(); Text(L.t("offline", store.lang)).font(.sans(28)).foregroundStyle(Color.muted) } }.padding(40) }
            if let t = store.toast { VStack { Text(t).font(.sans(30)).padding(.horizontal, 40).padding(.vertical, 20).background(Color.panel2).overlay(Capsule().stroke(Color.gold, lineWidth: 1.5)).clipShape(Capsule()); Spacer() }.padding(.top, 120) }
            if idle { IdleView { idle = false; screen = .home; lastInput = Date() } }
        }
        .onChange(of: screen) { _, _ in lastInput = Date() }
        .onReceive(tick) { _ in if Date().timeIntervalSince(lastInput) > 600 && store.state != nil && !idle { idle = true } }
        .onMoveCommand { _ in lastInput = Date() }
        .onPlayPauseCommand { lastInput = Date() }
    }
}

struct Background: View {
    let state: TVState; let dim: Bool
    var body: some View {
        ZStack {
            if state.info?.video != false {
                VideoBackground(url: URL(string: "/vid/hero-1080.mp4", relativeTo: Store.base)!)
            } else {
                AsyncImage(url: imgURL(state.screen?.bg ?? "villa-avond")) { $0.resizable().scaledToFill() } placeholder: { Color.night }
            }
            LinearGradient(colors: [Color.night.opacity(0.9), Color.night.opacity(0.55), Color.night.opacity(0.2)], startPoint: .leading, endPoint: .trailing)
            LinearGradient(colors: [Color.night.opacity(0.95), Color.night.opacity(0.3)], startPoint: .bottom, endPoint: .center)
            if dim { Color.night.opacity(0.75) }
        }
    }
}

struct PairingView: View {
    let code: String?
    var body: some View {
        VStack(spacing: 50) {
            AsyncImage(url: URL(string: "/img/logo_full.png", relativeTo: Store.base)) { $0.resizable().scaledToFit() } placeholder: { Color.clear }.frame(height: 190)
            Text("Koppel deze tv in het Operations Center:\nMeer → Smart TV → kies de kamer → Koppel tv").font(.sans(34)).multilineTextAlignment(.center).foregroundStyle(Color(hex: "#d9cdb8"))
            Text(code ?? "······").font(.serif(180)).kerning(20).foregroundStyle(Color.gold2)
            Text("De code blijft 15 minuten geldig en vernieuwt daarna vanzelf.").font(.sans(28)).foregroundStyle(Color.muted)
        }
    }
}

struct IdleView: View {
    let wake: () -> Void
    var body: some View {
        ZStack(alignment: .bottomLeading) {
            VideoBackground(url: URL(string: "/vid/film-1080.mp4", relativeTo: Store.base)!).ignoresSafeArea()
            AsyncImage(url: URL(string: "/img/logo_full.png", relativeTo: Store.base)) { $0.resizable().scaledToFit() } placeholder: { Color.clear }.frame(height: 90).padding(50)
            Button(action: wake) { Color.clear }.buttonStyle(.plain).ignoresSafeArea()
        }
        .onMoveCommand { _ in wake() }
        .onExitCommand { wake() }
        .onPlayPauseCommand { wake() }
    }
}
