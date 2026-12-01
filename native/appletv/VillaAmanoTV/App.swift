import SwiftUI
import UIKit
import AVFoundation

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        // The videos are muted: never interrupt audio from elsewhere.
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        // The app shows its own idle film after 10 minutes; keep the system screen saver out of the way.
        application.isIdleTimerDisabled = true
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default", sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        let window = RemoteWindow(windowScene: windowScene)
        let host = UIHostingController(rootView: RootView().environmentObject(Store.shared))
        host.view.backgroundColor = UIColor(red: 0x10 / 255, green: 0x0d / 255, blue: 0x0b / 255, alpha: 1)
        window.rootViewController = host
        self.window = window
        window.makeKeyAndVisible()
        Store.shared.start()
    }
}

/// Sees every remote event before the focus engine does. It feeds the idle timer, and the
/// press (or touch) that wakes the idle film is swallowed so it does not also click a tile.
final class RemoteWindow: UIWindow {
    private var swallowPresses = false
    private var swallowTouches = false

    override func sendEvent(_ event: UIEvent) {
        let presses = event as? UIPressesEvent
        let isTouch = event.type == .touches

        if let presses, swallowPresses {
            if presses.allPresses.allSatisfy({ $0.phase == .ended || $0.phase == .cancelled }) { swallowPresses = false }
            return
        }
        if isTouch, swallowTouches {
            if (event.allTouches ?? []).allSatisfy({ $0.phase == .ended || $0.phase == .cancelled }) { swallowTouches = false }
            return
        }

        if presses != nil || isTouch {
            let woke = Store.shared.noteInput()
            if woke {
                if let presses {
                    swallowPresses = !presses.allPresses.allSatisfy { $0.phase == .ended || $0.phase == .cancelled }
                } else {
                    swallowTouches = !(event.allTouches ?? []).allSatisfy { $0.phase == .ended || $0.phase == .cancelled }
                }
                return
            }
        }
        super.sendEvent(event)
    }
}

// MARK: - Root

struct RootView: View {
    @EnvironmentObject private var store: Store
    @StateObject private var hero = LoopPlayer(url: Config.heroVideoURL)
    @StateObject private var film = LoopPlayer(url: Config.idleVideoURL)

    /// The hero video only runs while Home is on screen.
    private var heroActive: Bool {
        store.phase == .paired && store.route == .home && !store.idle && (store.state?.info.video ?? true)
    }

    var body: some View {
        ZStack {
            VA.night.ignoresSafeArea()

            content
                .disabled(store.resetPending || store.appHint != nil || store.idle)

            if store.idle {
                IdleView(film: film).transition(.opacity)
            }
            if let app = store.appHint {
                AppHintCard(app: app).transition(.opacity)
            }
            if store.resetPending && store.phase == .paired {
                ResetCard().transition(.opacity)
            }

            VStack {
                if let banner = store.banner {
                    BannerView(text: banner).transition(.move(edge: .top).combined(with: .opacity))
                }
                Spacer()
                HStack {
                    Spacer()
                    if store.offline { OfflineBadge().transition(.opacity) }
                }
            }
            .padding(.horizontal, VA.marginX)
            .padding(.vertical, 40)
            .allowsHitTesting(false)
        }
        .ignoresSafeArea()      // the screens set their own 90 / 60 pt margins
        .animation(.easeInOut(duration: 0.4), value: store.idle)
        .animation(.easeInOut(duration: 0.25), value: store.route)
        .animation(.easeInOut(duration: 0.25), value: store.appHint)
        .animation(.easeInOut(duration: 0.25), value: store.resetPending)
        .animation(.easeInOut(duration: 0.3), value: store.banner)
        .animation(.easeInOut(duration: 0.3), value: store.offline)
        .onChange(of: heroActive, initial: true) { _, on in hero.setPlaying(on) }
        .onChange(of: store.idle, initial: true) { _, on in
            if on { film.setPlaying(true) } else { film.unload() }
        }
    }

    @ViewBuilder
    private var content: some View {
        switch store.phase {
        case .starting:
            LogoView(height: 240)
        case .pairing:
            PairingView()
        case .paired:
            ZStack {
                HomeBackground(hero: hero)
                switch store.route {
                case .home: HomeView().transition(.opacity)
                case .breakfast: BreakfastView().transition(.opacity)
                case .apps: AppsView().transition(.opacity)
                case .villa: VillaView().transition(.opacity)
                case .today: TodayView().transition(.opacity)
                case .contact: ContactView().transition(.opacity)
                }
            }
        }
    }
}
