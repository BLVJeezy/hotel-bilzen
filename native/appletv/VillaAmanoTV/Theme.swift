import SwiftUI
import UIKit

// MARK: - Colours

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xff) / 255,
                  green: Double((hex >> 8) & 0xff) / 255,
                  blue: Double(hex & 0xff) / 255,
                  opacity: opacity)
    }

    /// "#E50914", "E50914" or "#abc". Returns nil when the text is not a colour.
    init?(hexString: String?) {
        guard var s = hexString?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty else { return nil }
        if s.hasPrefix("#") { s.removeFirst() }
        if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
        guard s.count == 6, let v = UInt32(s, radix: 16) else { return nil }
        self.init(hex: v)
    }
}

enum VA {
    static let night = Color(hex: 0x100d0b)
    static let bg = Color(hex: 0x16120f)
    static let panel = Color(hex: 0x1d1814)
    static let panel2 = Color(hex: 0x241e19)
    static let line = Color(hex: 0x3a3029)
    static let text = Color(hex: 0xefe6d6)
    static let muted = Color(hex: 0xa99b88)
    static let gold = Color(hex: 0xe6b866)
    static let gold2 = Color(hex: 0xf6dfa4)
    static let gold3 = Color(hex: 0xc98d3e)
    static let green = Color(hex: 0x9fc7a8)
    static let shade = Color(hex: 0x0d0a08)
    static let ink = Color(hex: 0x1a130c)

    static let goldGradient = LinearGradient(colors: [gold2, gold, gold3], startPoint: .top, endPoint: .bottom)

    /// Outer margins of every screen (1920 x 1080 points).
    static let marginX: CGFloat = 90
    static let marginY: CGFloat = 60
}

// MARK: - Fonts

/// Cormorant Garamond (headlines), Jost (text) and Wittgenstein (spaced capitals).
/// The TTF files are optional: see Fonts/README.md. When a family is not in the bundle
/// the helper falls back to the system serif / system font, so the app always renders.
enum VAFont {
    private static let families = Set(UIFont.familyNames)
    private static let hasCormorant = families.contains("Cormorant Garamond")
    private static let hasJost = families.contains("Jost")
    private static let hasWittgenstein = families.contains("Wittgenstein")

    private static func custom(_ family: String, _ size: CGFloat, _ weight: UIFont.Weight) -> Font {
        let descriptor = UIFontDescriptor(fontAttributes: [
            .family: family,
            .traits: [UIFontDescriptor.TraitKey.weight: weight.rawValue],
        ])
        return Font(UIFont(descriptor: descriptor, size: size) as CTFont)
    }

    /// Headlines.
    static func serif(_ size: CGFloat, light: Bool = true) -> Font {
        if hasCormorant { return custom("Cormorant Garamond", size, light ? .light : .regular) }
        return .system(size: size, weight: light ? .light : .regular, design: .serif)
    }

    /// Body text.
    static func text(_ size: CGFloat, medium: Bool = false) -> Font {
        if hasJost { return custom("Jost", size, medium ? .medium : .regular) }
        return .system(size: size, weight: medium ? .medium : .regular)
    }

    /// Spaced capitals. Combine with `.capsStyle()`.
    static func caps(_ size: CGFloat) -> Font {
        if hasWittgenstein { return custom("Wittgenstein", size, .regular) }
        return .system(size: size, weight: .regular, design: .serif)
    }
}

extension View {
    /// Gold spaced capitals (room line, section labels).
    func capsStyle(_ size: CGFloat = 28, color: Color = VA.gold) -> some View {
        self.font(VAFont.caps(size))
            .textCase(.uppercase)
            .tracking(size * 0.16)
            .foregroundStyle(color)
    }
}

// MARK: - Brussels time

/// Everything the guest sees runs on hotel time, whatever the Apple TV is set to.
enum BE {
    static let tz = TimeZone(identifier: "Europe/Brussels") ?? .current
    static let cal: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = tz
        c.firstWeekday = 2
        return c
    }()

    private static let ymdFormatter: DateFormatter = {
        let f = DateFormatter()
        f.calendar = cal
        f.timeZone = tz
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f
    }()

    static func ymd(_ date: Date = Date()) -> String { ymdFormatter.string(from: date) }
    static func date(_ ymd: String) -> Date? { ymdFormatter.date(from: ymd) }

    static func addDays(_ ymd: String, _ n: Int) -> String {
        guard let d = date(ymd), let r = cal.date(byAdding: .day, value: n, to: d) else { return ymd }
        return self.ymd(r)
    }

    /// Minutes since midnight in Brussels.
    static func minutes(_ date: Date = Date()) -> Int {
        let c = cal.dateComponents([.hour, .minute], from: date)
        return (c.hour ?? 0) * 60 + (c.minute ?? 0)
    }

    static func clock(_ date: Date) -> String {
        let m = minutes(date)
        return String(format: "%02d:%02d", m / 60, m % 60)
    }

    /// "dinsdag 1 december" in the given language.
    static func longDate(_ date: Date, lang: Lang) -> String {
        let f = DateFormatter()
        f.calendar = cal
        f.timeZone = tz
        f.locale = lang.locale
        f.setLocalizedDateFormatFromTemplate("EEEEdMMMM")
        return f.string(from: date)
    }

    /// "wo 2 dec" in the given language.
    static func shortDate(_ ymd: String, lang: Lang) -> String {
        guard let d = date(ymd) else { return ymd }
        let f = DateFormatter()
        f.calendar = cal
        f.timeZone = tz
        f.locale = lang.locale
        f.setLocalizedDateFormatFromTemplate("EEEdMMM")
        return f.string(from: d)
    }
}

/// "€ 25" or "€ 6,50".
func euro(_ value: Double, lang: Lang) -> String {
    if value == value.rounded() { return "€ \(Int(value))" }
    let s = String(format: "%.2f", value)
    return "€ " + (lang == .en ? s : s.replacingOccurrences(of: ".", with: ","))
}
