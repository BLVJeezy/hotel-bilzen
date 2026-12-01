import SwiftUI
import CoreImage.CIFilterBuiltins
import AVKit

/// Merkkleuren uit css/site.css.
extension Color {
    init(hex: String) {
        var v: UInt64 = 0; Scanner(string: hex.replacingOccurrences(of: "#", with: "")).scanHexInt64(&v)
        self.init(red: Double((v >> 16) & 0xff) / 255, green: Double((v >> 8) & 0xff) / 255, blue: Double(v & 0xff) / 255)
    }
    static let night = Color(hex: "#100d0b"), panel = Color(hex: "#1d1814"), panel2 = Color(hex: "#241e19"), line = Color(hex: "#3a3029")
    static let text = Color(hex: "#efe6d6"), muted = Color(hex: "#a99b88"), beige = Color(hex: "#E8D8B8")
    static let gold = Color(hex: "#e6b866"), gold2 = Color(hex: "#f6dfa4"), green = Color(hex: "#9fc7a8")
    static let goldGradient = LinearGradient(colors: [Color(hex: "#f6dfa4"), Color(hex: "#e6b866"), Color(hex: "#c98d3e")], startPoint: .topLeading, endPoint: .bottomTrailing)
}

/// Lettertypes: Cormorant Garamond en Jost (TTF in de app, zie README); valt terug op systeemletters.
extension Font {
    static func serif(_ s: CGFloat) -> Font { .custom("Cormorant Garamond", size: s).weight(.light) }
    static func sans(_ s: CGFloat) -> Font { .custom("Jost", size: s).weight(.light) }
}

/// Afbeeldingen komen van de website (dezelfde bestanden als /img).
func imgURL(_ name: String) -> URL { URL(string: "/img/\(name).jpg", relativeTo: Store.base)! }

/// QR-code via CoreImage.
struct QRView: View {
    let text: String
    var body: some View {
        let f = CIFilter.qrCodeGenerator(); f.message = Data(text.utf8); f.correctionLevel = "M"
        let ctx = CIContext()
        if let out = f.outputImage?.transformed(by: CGAffineTransform(scaleX: 12, y: 12)), let cg = ctx.createCGImage(out, from: out.extent) {
            Image(decorative: cg, scale: 1).interpolation(.none).resizable().scaledToFit()
                .padding(18).background(Color(hex: "#f6efe2")).clipShape(RoundedRectangle(cornerRadius: 18))
        } else { Color.clear }
    }
}

/// Stille, herhalende achtergrondvideo (1080p, nooit 4K op tv-boxen).
struct VideoBackground: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> AVPlayerViewController {
        let item = AVPlayerItem(url: url), p = AVQueuePlayer(playerItem: item)
        context.coordinator.looper = AVPlayerLooper(player: p, templateItem: item)
        p.isMuted = true; p.play()
        let vc = AVPlayerViewController(); vc.player = p; vc.showsPlaybackControls = false; vc.videoGravity = .resizeAspectFill
        vc.view.isUserInteractionEnabled = false
        return vc
    }
    func updateUIViewController(_ vc: AVPlayerViewController, context: Context) {}
    func makeCoordinator() -> C { C() }
    final class C { var looper: AVPlayerLooper? }
}

/// Tegelstijl: focus schaalt naar 1.06 met gouden rand en gloed.
struct TileStyle: ButtonStyle {
    var radius: CGFloat = 18
    func makeBody(configuration: Configuration) -> some View { TileBody(configuration: configuration, radius: radius) }
    struct TileBody: View {
        let configuration: Configuration; let radius: CGFloat
        @Environment(\.isFocused) var focused
        var body: some View {
            configuration.label
                .clipShape(RoundedRectangle(cornerRadius: radius))
                .overlay(RoundedRectangle(cornerRadius: radius).stroke(focused ? Color.gold : Color.line, lineWidth: focused ? 4 : 1.5))
                .shadow(color: focused ? Color.gold.opacity(0.45) : .clear, radius: 24)
                .scaleEffect(focused ? 1.06 : (configuration.isPressed ? 0.98 : 1))
                .animation(.easeOut(duration: 0.18), value: focused)
        }
    }
}

func euro(_ v: Double) -> String {
    let r = (v * 100).rounded() / 100
    return "€ " + (r == r.rounded() ? String(Int(r)) : String(format: "%.2f", r).replacingOccurrences(of: ".", with: ","))
}
func addDays(_ d: String, _ n: Int) -> String {
    let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.timeZone = TimeZone(identifier: "UTC")
    guard let x = f.date(from: d) else { return d }
    return f.string(from: x.addingTimeInterval(Double(n) * 86400))
}
func nowHM() -> String { let f = DateFormatter(); f.dateFormat = "HH:mm"; f.timeZone = TimeZone(identifier: "Europe/Brussels"); return f.string(from: Date()) }
func mins(_ s: String) -> Int { let p = s.split(separator: ":").compactMap { Int($0) }; return p.count == 2 ? p[0] * 60 + p[1] : 0 }
