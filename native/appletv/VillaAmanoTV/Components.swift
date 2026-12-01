import SwiftUI
import UIKit
import AVFoundation
import CoreImage
import CoreImage.CIFilterBuiltins

// MARK: - Focus styles

/// Focused: scale 1.06, 3 pt gold ring and a soft glow. No system platter.
struct FocusRingStyle: ButtonStyle {
    var radius: CGFloat = 22
    /// Negative values draw the ring outside the label (used on the gold button).
    var ringInset: CGFloat = 0

    func makeBody(configuration: Configuration) -> some View {
        Content(configuration: configuration, radius: radius, ringInset: ringInset)
    }

    private struct Content: View {
        let configuration: ButtonStyleConfiguration
        let radius: CGFloat
        let ringInset: CGFloat
        @Environment(\.isFocused) private var focused
        @Environment(\.isEnabled) private var enabled

        var body: some View {
            configuration.label
                .overlay(
                    RoundedRectangle(cornerRadius: radius - ringInset, style: .continuous)
                        .inset(by: ringInset)
                        .stroke(ringInset < 0 ? VA.gold2 : VA.gold, lineWidth: 3)
                        .opacity(focused ? 1 : 0)
                )
                .shadow(color: VA.gold.opacity(focused ? 0.45 : 0), radius: focused ? 26 : 0)
                .scaleEffect(focused ? 1.06 : 1)
                .brightness(configuration.isPressed ? -0.08 : 0)
                .opacity(enabled ? 1 : 0.4)
                .animation(.easeOut(duration: 0.18), value: focused)
        }
    }
}

/// The main button: gold gradient with dark text.
struct GoldButton: View {
    let title: String
    var big = false
    var busy = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 16) {
                if busy { ProgressView().tint(VA.ink) }
                Text(title)
                    .font(VAFont.text(big ? 40 : 32, medium: true))
                    .foregroundStyle(VA.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            .padding(.horizontal, big ? 72 : 48)
            .frame(minWidth: big ? 420 : 240, minHeight: big ? 110 : 80)
            .background(VA.goldGradient)
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        }
        .buttonStyle(FocusRingStyle(radius: 18, ringInset: -7))
    }
}

/// A quiet button on a panel background.
struct PlainButton: View {
    let title: String
    var icon: String?
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 14) {
                if let icon { Image(systemName: icon).font(.system(size: 26, weight: .medium)) }
                Text(title).font(VAFont.text(30, medium: true)).lineLimit(1)
            }
            .foregroundStyle(VA.text)
            .padding(.horizontal, 36)
            .frame(minHeight: 76)
            .background(VA.panel2)
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(VA.line, lineWidth: 1))
        }
        .buttonStyle(FocusRingStyle(radius: 18))
    }
}

/// A choice tile (time, place, language, extra): gold when selected.
struct ChoiceLabel: View {
    let title: String
    var sub: String?
    var selected: Bool
    var titleSize: CGFloat = 32

    var body: some View {
        VStack(spacing: 4) {
            Text(title)
                .font(VAFont.text(titleSize, medium: true))
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            if let sub, !sub.isEmpty {
                Text(sub).font(VAFont.text(28)).lineLimit(1).minimumScaleFactor(0.7)
                    .opacity(0.8)
            }
        }
        .foregroundStyle(selected ? VA.ink : VA.text)
        .padding(.horizontal, 20)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(selected ? AnyShapeStyle(VA.goldGradient) : AnyShapeStyle(VA.panel2))
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(VA.line, lineWidth: selected ? 0 : 1))
    }
}

extension View {
    func panel(padding: CGFloat = 36) -> some View {
        self.padding(padding)
            .background(VA.panel)
            .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).stroke(VA.line, lineWidth: 1))
    }
}

// MARK: - Screen scaffold

/// Sub-screen layout: title, Back button, logo, content. Menu/Back runs `onBack`.
struct Screen<Content: View>: View {
    let title: String
    var kicker: String?
    var onBack: () -> Void
    @ViewBuilder var content: () -> Content
    @EnvironmentObject private var store: Store

    var body: some View {
        ZStack {
            VA.bg.ignoresSafeArea()
            VStack(alignment: .leading, spacing: 24) {
                HStack(alignment: .center, spacing: 32) {
                    VStack(alignment: .leading, spacing: 4) {
                        if let kicker, !kicker.isEmpty { Text(kicker).capsStyle(28) }
                        Text(title)
                            .font(VAFont.serif(68))
                            .foregroundStyle(VA.text)
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                    }
                    Spacer(minLength: 20)
                    PlainButton(title: store.t("back"), icon: "chevron.left", action: onBack)
                    LogoView(height: 96)
                }
                .focusSection()
                content()
                Spacer(minLength: 0)
            }
            .padding(.horizontal, VA.marginX)
            .padding(.vertical, VA.marginY)
        }
        .ignoresSafeArea()
        .onExitCommand(perform: onBack)
    }
}

// MARK: - Remote images

/// Loads an image from the site, keeps it in memory and retries every 30 s while offline.
@MainActor
final class ImageLoader: ObservableObject {
    @Published private(set) var image: UIImage?
    private static let cache = NSCache<NSURL, UIImage>()
    private var task: Task<Void, Never>?
    private var loaded: URL?

    func load(_ url: URL) {
        if loaded == url, image != nil { return }
        task?.cancel()
        loaded = url
        if let hit = Self.cache.object(forKey: url as NSURL) {
            image = hit
            return
        }
        image = nil
        task = Task { [weak self] in
            while !Task.isCancelled {
                if let (data, response) = try? await URLSession.shared.data(from: url) {
                    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                    if status == 200, let img = UIImage(data: data) {
                        Self.cache.setObject(img, forKey: url as NSURL)
                        if !Task.isCancelled { self?.image = img }
                        return
                    }
                    if (400..<500).contains(status) { return }      // not there: do not keep asking
                }
                try? await Task.sleep(nanoseconds: 30_000_000_000)
            }
        }
    }

    deinit { task?.cancel() }
}

struct RemoteImage: View {
    let url: URL
    var fill = true
    @StateObject private var loader = ImageLoader()

    var body: some View {
        ZStack {
            if let img = loader.image {
                Image(uiImage: img)
                    .resizable()
                    .aspectRatio(contentMode: fill ? .fill : .fit)
                    .transition(.opacity)
            } else {
                Color.clear
            }
        }
        .animation(.easeIn(duration: 0.3), value: loader.image != nil)
        .onAppear { loader.load(url) }
        .onChange(of: url) { _, new in loader.load(new) }
    }
}

/// The logo from the site, with the bundled copy while it loads or when offline.
struct LogoView: View {
    var height: CGFloat = 110
    @StateObject private var loader = ImageLoader()

    var body: some View {
        Group {
            if let img = loader.image {
                Image(uiImage: img).resizable().scaledToFit()
            } else {
                Image("Logo").resizable().scaledToFit()
            }
        }
        .frame(height: height)
        .onAppear { loader.load(Config.logoURL) }
        .accessibilityLabel("Villa Amano")
    }
}

// MARK: - QR codes

enum QR {
    private static let context = CIContext()
    private static let cache = NSCache<NSString, UIImage>()

    static func image(_ text: String) -> UIImage? {
        if let hit = cache.object(forKey: text as NSString) { return hit }
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        filter.correctionLevel = "M"
        guard let out = filter.outputImage?.transformed(by: CGAffineTransform(scaleX: 12, y: 12)),
              let cg = context.createCGImage(out, from: out.extent) else { return nil }
        let img = UIImage(cgImage: cg)
        cache.setObject(img, forKey: text as NSString)
        return img
    }

    /// `WIFI:T:WPA;S:<name>;P:<pass>;;` with the special characters escaped.
    static func wifi(name: String, password: String) -> String {
        func esc(_ s: String) -> String {
            var out = ""
            for ch in s {
                if "\\;,:\"".contains(ch) { out.append("\\") }
                out.append(ch)
            }
            return out
        }
        return "WIFI:T:WPA;S:\(esc(name));P:\(esc(password));;"
    }

    /// `https://wa.me/<digits>`; nil when the number has no digits.
    static func whatsapp(_ number: String) -> String? {
        let digits = number.filter { $0.isASCII && $0.isNumber }
        return digits.isEmpty ? nil : "https://wa.me/\(digits)"
    }
}

struct QRView: View {
    let text: String
    var size: CGFloat = 220

    var body: some View {
        Group {
            if let img = QR.image(text) {
                Image(uiImage: img)
                    .interpolation(.none)
                    .resizable()
                    .scaledToFit()
                    .padding(size * 0.07)
            } else {
                Color.clear
            }
        }
        .frame(width: size, height: size)
        .background(Color.white)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

// MARK: - Video

/// A muted, endlessly looping video (AVQueuePlayer + AVPlayerLooper).
/// The player is built on first play and rebuilt when the stream failed (network drop).
@MainActor
final class LoopPlayer: ObservableObject {
    let url: URL
    @Published private(set) var player: AVQueuePlayer?
    private var looper: AVPlayerLooper?
    private var wantsPlay = false
    private var watchdog: Timer?
    private var observer: NSObjectProtocol?

    init(url: URL) {
        self.url = url
        observer = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.resume() }
        }
    }

    deinit {
        watchdog?.invalidate()
        if let observer { NotificationCenter.default.removeObserver(observer) }
    }

    func setPlaying(_ on: Bool) {
        wantsPlay = on
        if on {
            resume()
            if watchdog == nil {
                watchdog = Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in
                    Task { @MainActor in self?.check() }
                }
            }
        } else {
            player?.pause()
        }
    }

    /// Stop and free the decoder (the idle film is only needed while idle).
    func unload() {
        wantsPlay = false
        watchdog?.invalidate()
        watchdog = nil
        player?.pause()
        looper?.disableLooping()
        looper = nil
        player = nil
    }

    private func build() {
        looper?.disableLooping()
        let item = AVPlayerItem(url: url)
        let p = AVQueuePlayer()
        p.isMuted = true
        p.actionAtItemEnd = .advance
        looper = AVPlayerLooper(player: p, templateItem: item)
        player = p
    }

    private func resume() {
        guard wantsPlay else { return }
        if player == nil { build() }
        player?.play()
    }

    private func check() {
        guard wantsPlay else { return }
        let failed = looper?.status == .failed || player?.currentItem == nil || player?.currentItem?.status == .failed
        if failed { build() }
        player?.play()
    }
}

struct VideoLayer: UIViewRepresentable {
    let player: AVPlayer?

    final class PlayerView: UIView {
        override class var layerClass: AnyClass { AVPlayerLayer.self }
        var playerLayer: AVPlayerLayer { layer as! AVPlayerLayer }
    }

    func makeUIView(context: Context) -> PlayerView {
        let v = PlayerView()
        v.isUserInteractionEnabled = false
        v.backgroundColor = .clear
        v.playerLayer.videoGravity = .resizeAspectFill
        v.playerLayer.player = player
        return v
    }

    func updateUIView(_ v: PlayerView, context: Context) {
        if v.playerLayer.player !== player { v.playerLayer.player = player }
    }
}

// MARK: - App tiles

/// App icons arrive as PNG data URLs. Decoded once and kept.
enum IconCache {
    private static let cache = NSCache<NSString, UIImage>()

    static func image(for app: TVApp) -> UIImage? {
        guard !app.icon.isEmpty else { return nil }
        let key = "\(app.id)#\(app.icon.count)#\(app.icon.suffix(24))" as NSString
        if let hit = cache.object(forKey: key) { return hit }
        guard let comma = app.icon.firstIndex(of: ","),
              let data = Data(base64Encoded: String(app.icon[app.icon.index(after: comma)...]), options: .ignoreUnknownCharacters),
              let img = UIImage(data: data) else { return nil }
        cache.setObject(img, forKey: key)
        return img
    }
}

struct AppTileLabel: View {
    let app: TVApp
    var width: CGFloat
    var height: CGFloat

    private var tint: Color { Color(hexString: app.color) ?? VA.panel2 }

    /// Dark text on light brand colours.
    private var lightTint: Bool {
        var s = app.color.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        guard s.count == 6, let v = UInt32(s, radix: 16) else { return false }
        let r = Double((v >> 16) & 0xff), g = Double((v >> 8) & 0xff), b = Double(v & 0xff)
        return (0.299 * r + 0.587 * g + 0.114 * b) > 170
    }

    var body: some View {
        ZStack {
            if let img = IconCache.image(for: app) {
                if img.size.width > img.size.height * 1.4 {
                    // A banner: fills the tile.
                    Image(uiImage: img).resizable().scaledToFill()
                } else {
                    VA.panel2
                    Image(uiImage: img).resizable().scaledToFit().padding(height * 0.14)
                }
            } else {
                tint
                Text(app.name)
                    .font(VAFont.text(32, medium: true))
                    .foregroundStyle(lightTint ? VA.ink : Color.white)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.6)
                    .padding(.horizontal, 14)
            }
        }
        .frame(width: width, height: height)
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(Color.white.opacity(0.08), lineWidth: 1))
        .accessibilityLabel(app.name)
    }
}
