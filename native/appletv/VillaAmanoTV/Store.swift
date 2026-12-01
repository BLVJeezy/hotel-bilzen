import SwiftUI
import UIKit

enum Route: Equatable {
    case home, breakfast, apps, villa, today, contact
}

enum PinResult {
    case ok
    case wrong(String?)     // the server's text when it sent one (wrong PIN, too many tries)
    case failed
}

/// App state and the poller. One instance, main actor only.
@MainActor
final class Store: ObservableObject {
    static let shared = Store()

    enum Phase { case starting, pairing, paired }

    // Timing rules of the brief.
    private let pollNormal: TimeInterval = 15
    private let pollFast: TimeInterval = 5          // for 2 minutes after an order, and while pairing
    private let pollOffline: TimeInterval = 30
    private let fastWindow: TimeInterval = 120
    private let fullEvery: TimeInterval = 600
    private let idleAfter: TimeInterval = 600
    private let bannerFor: TimeInterval = 60
    private let weatherEvery: TimeInterval = 1800

    @Published private(set) var phase: Phase = .starting
    @Published private(set) var code = ""
    @Published private(set) var state: TVState?         // last full state
    @Published private(set) var offline = false
    @Published private(set) var resetPending = false
    @Published private(set) var banner: String?
    @Published private(set) var weather: Weather?
    @Published private(set) var now = Date()            // advances once a minute
    @Published private(set) var idle = false
    @Published private(set) var langOverride: Lang?
    @Published private(set) var homeEpoch = 0           // bumps when Home must pick its starting focus again
    @Published var route: Route = .home
    @Published var appHint: TVApp?
    /// The Home tile that opened the current sub-screen: it gets the focus back.
    var homeReturn: HomeTarget?

    private let api = API()
    private let defaults = UserDefaults.standard
    private var pollTask: Task<Void, Never>?
    private var heartbeat: Timer?
    private var lastFull = Date.distantPast
    private var lastFullDay = ""
    private var forceFull = true
    private var fastUntil = Date.distantPast
    private var lastPairStart = Date.distantPast
    private var lastInput = Date()
    private var bannerUntil = Date.distantPast
    private var weatherNext = Date.distantPast
    private var started = false
    private var startedAt = Date()

    private init() {
        if let raw = defaults.string(forKey: "va.lang") { langOverride = Lang(rawValue: raw) }
    }

    // MARK: Language

    var lang: Lang { langOverride ?? Lang(rawValue: state?.lang ?? "") ?? .nl }

    func t(_ key: String) -> String { L10n.t(key, lang) }

    func t(_ key: String, _ arg: String) -> String {
        L10n.t(key, lang).replacingOccurrences(of: "%@", with: arg)
    }

    /// The switch on the Villa Amano screen. Remembered until `stay.key` changes.
    func setLang(_ l: Lang) {
        langOverride = l
        defaults.set(l.rawValue, forKey: "va.lang")
        defaults.set(state?.stay?.key ?? "", forKey: "va.langStay")
    }

    // MARK: Derived

    var today: String { BE.ymd(now) }

    /// Departure day after 07:00: Home says thank you.
    var isFarewell: Bool {
        guard let stay = state?.stay else { return false }
        return stay.to == today && BE.minutes(now) >= 7 * 60
    }

    /// 06:00–10:30, and the evening (after 17:00) before departure.
    var breakfastHasFocus: Bool {
        guard let stay = state?.stay else { return false }
        let m = BE.minutes(now)
        if m >= 6 * 60 && m <= 10 * 60 + 30 { return true }
        return m >= 17 * 60 && BE.addDays(today, 1) == stay.to
    }

    // MARK: Lifecycle

    func start() {
        guard !started else { return }
        started = true
        startedAt = Date()
        lastInput = Date()
        heartbeat = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.beat() }
        }
        NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.becameActive() }
        }
        NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.pollTask?.cancel() }
        }
        kick()
        beat()
    }

    private func becameActive() {
        lastInput = Date()
        now = Date()
        // The first activation comes right after start(): do not cancel that first request.
        if Date().timeIntervalSince(startedAt) > 3 {
            forceFull = true
            kick()
        }
    }

    /// Restart the poll loop so the next request goes out now.
    private func kick() {
        pollTask?.cancel()
        pollTask = Task { [weak self] in
            while !Task.isCancelled {
                guard let self else { return }
                let delay = await self.poll()
                if Task.isCancelled { return }
                try? await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000))
            }
        }
    }

    private func beat() {
        let d = Date()
        if BE.minutes(d) != BE.minutes(now) || BE.ymd(d) != BE.ymd(now) { now = d }
        if banner != nil && d >= bannerUntil { banner = nil }
        if !idle && phase == .paired && !resetPending && d.timeIntervalSince(lastInput) >= idleAfter {
            appHint = nil
            idle = true
        }
        if d >= weatherNext {
            weatherNext = d.addingTimeInterval(weatherEvery)
            Task { [weak self] in
                guard let self else { return }
                if let w = try? await self.api.weather() {
                    self.weather = w
                } else {
                    self.weatherNext = Date().addingTimeInterval(300)   // keep the old value, try again sooner
                }
            }
        }
    }

    // MARK: Input and idle

    /// Called for every remote event. Returns true when the event only woke the idle film
    /// (the caller then swallows it, so the press does not also click a tile).
    func noteInput() -> Bool {
        lastInput = Date()
        guard idle else { return false }
        idle = false
        homeReturn = nil
        route = .home
        homeEpoch += 1
        return true
    }

    func go(_ r: Route) {
        route = r
    }

    func goHome() {
        route = .home
    }

    // MARK: Polling

    /// One round. Returns the seconds to wait before the next one.
    private func poll() async -> TimeInterval {
        guard api.secret != nil else {
            await startPairing()
            return offline ? pollOffline : pollFast
        }
        let day = BE.ymd()
        let full = forceFull || state == nil || Date().timeIntervalSince(lastFull) >= fullEvery || day != lastFullDay
        do {
            let s = try await api.state(v: full ? nil : state?.v)
            if Task.isCancelled { return 0 }
            offline = false
            await apply(s, day: day)
        } catch {
            if Task.isCancelled { return 0 }
            offline = true
            return pollOffline
        }
        if offline { return pollOffline }
        if phase != .paired { return pollFast }
        if forceFull { return 1 }
        return Date() < fastUntil ? pollFast : pollNormal
    }

    private func apply(_ s: TVState, day: String) async {
        guard s.paired else {
            state = nil
            resetPending = false
            idle = false
            route = .home
            appHint = nil
            forceFull = true
            phase = .pairing
            if !s.code.isEmpty && !s.expired {
                code = s.code
            } else {
                // Unknown or expired secret: ask for a new code.
                code = ""
                await startPairing()
            }
            return
        }

        let wasPaired = phase == .paired
        phase = .paired
        code = ""
        resetPending = s.reset
        if s.reset { idle = false }     // the staff card must stay visible
        if !wasPaired {
            lastInput = Date()
            homeEpoch += 1
        }

        if s.same {
            // Nothing changed. Without a stored state we still need the full answer.
            if state == nil { forceFull = true }
            return
        }

        forceFull = false
        lastFull = Date()
        lastFullDay = day

        let key = s.stay?.key ?? ""
        if defaults.string(forKey: "va.langStay") != key {
            // New guest (or guest left): the language switch starts over.
            defaults.set(key, forKey: "va.langStay")
            defaults.removeObject(forKey: "va.lang")
            langOverride = nil
        }

        if let m = s.msg, !m.text.isEmpty, defaults.string(forKey: "va.msg") != m.t {
            defaults.set(m.t, forKey: "va.msg")
            banner = m.text
            bannerUntil = Date().addingTimeInterval(bannerFor)
        }

        if state != s { state = s }
    }

    private func startPairing() async {
        phase = .pairing
        // The server limits pairing starts per address: at most one a minute.
        guard Date().timeIntervalSince(lastPairStart) >= 60 else { return }
        lastPairStart = Date()
        do {
            let r = try await api.pairStart()
            Keychain.set(r.secret)
            api.secret = r.secret
            code = r.code
            offline = false
        } catch {
            if Task.isCancelled {
                lastPairStart = .distantPast
                return
            }
            offline = true
            lastPairStart = Date().addingTimeInterval(-30)   // retry with the 30 s offline rhythm
        }
    }

    // MARK: Actions

    /// Places the order. Returns the receipt, or the text to show (the server's `error` when it sent one).
    func placeOrder(_ r: OrderRequest) async -> (receipt: OrderReceipt?, error: String?) {
        do {
            let receipt = try await api.order(r)
            fastUntil = Date().addingTimeInterval(fastWindow)
            forceFull = true
            kick()
            return (receipt, nil)
        } catch let e as APIError {
            return (nil, e.message ?? t("bf.error"))
        } catch {
            return (nil, t("bf.error"))
        }
    }

    func checkPin(_ pin: String) async -> PinResult {
        do {
            try await api.pin(pin)
            return .ok
        } catch let e as APIError {
            // A server without the PIN action must not lock the TV on the reset card.
            if e.status == 404 { return .ok }
            return (e.message != nil || e.status == 200 || (400..<500).contains(e.status)) ? .wrong(e.message) : .failed
        } catch {
            return .failed
        }
    }

    func confirmReset() async -> Bool {
        do {
            try await api.resetDone()
            resetPending = false
            lastInput = Date()
            forceFull = true
            kick()
            return true
        } catch {
            return false
        }
    }
}
