// Generates the app icon layers, the Top Shelf images and the bundled logo from the
// website's own images. Run from native/appletv:
//
//     swift tools/make-assets.swift
//
// Sources: ../../img/logo_full.png (transparent logo) and ../../img/villa-avond.jpg.
// Replace villa-avond.jpg with a larger photo and run again for a sharper Top Shelf.

import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let img = root.appendingPathComponent("../../img").standardizedFileURL
let assets = root.appendingPathComponent("VillaAmanoTV/Assets.xcassets")
let brand = assets.appendingPathComponent("App Icon & Top Shelf Image.brandassets")

func load(_ url: URL) -> CGImage {
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
        fatalError("Cannot read \(url.path)")
    }
    return image
}

func write(_ image: CGImage, _ url: URL) {
    try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    let jpeg = url.pathExtension == "jpg"
    guard let dst = CGImageDestinationCreateWithURL(url as CFURL, (jpeg ? UTType.jpeg : UTType.png).identifier as CFString, 1, nil) else {
        fatalError("Cannot write \(url.path)")
    }
    CGImageDestinationAddImage(dst, image, jpeg ? [kCGImageDestinationLossyCompressionQuality: 0.86] as CFDictionary : nil)
    CGImageDestinationFinalize(dst)
    print("wrote", url.path.replacingOccurrences(of: root.path + "/", with: ""))
}

func json(_ object: Any, _ url: URL) {
    try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    let data = try! JSONSerialization.data(withJSONObject: object, options: [.prettyPrinted, .sortedKeys])
    try! data.write(to: url)
}

func canvas(_ w: Int, _ h: Int, alpha: Bool, _ draw: (CGContext, CGRect) -> Void) -> CGImage {
    let info = alpha ? CGImageAlphaInfo.premultipliedLast.rawValue : CGImageAlphaInfo.noneSkipLast.rawValue
    let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                        space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: info)!
    ctx.interpolationQuality = .high
    draw(ctx, CGRect(x: 0, y: 0, width: w, height: h))
    return ctx.makeImage()!
}

func color(_ hex: UInt32, _ a: CGFloat = 1) -> CGColor {
    CGColor(srgbRed: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255,
            blue: CGFloat(hex & 0xff) / 255, alpha: a)
}

func fit(_ image: CGImage, in box: CGRect) -> CGRect {
    let s = min(box.width / CGFloat(image.width), box.height / CGFloat(image.height))
    let w = CGFloat(image.width) * s, h = CGFloat(image.height) * s
    return CGRect(x: box.midX - w / 2, y: box.midY - h / 2, width: w, height: h)
}

func fill(_ image: CGImage, in box: CGRect) -> CGRect {
    let s = max(box.width / CGFloat(image.width), box.height / CGFloat(image.height))
    let w = CGFloat(image.width) * s, h = CGFloat(image.height) * s
    return CGRect(x: box.midX - w / 2, y: box.midY - h / 2, width: w, height: h)
}

let logoFull = load(img.appendingPathComponent("logo_full.png"))
// The mark and "VILLA AMANO", without the two small lines underneath (unreadable at icon size).
let logoMark = logoFull.cropping(to: CGRect(x: 0, y: 0, width: logoFull.width, height: Int(Double(logoFull.height) * 0.815)))!
let villa = load(img.appendingPathComponent("villa-avond.jpg"))

// MARK: App icon (layered: Back = background, Front = logo)

func iconBack(_ w: Int, _ h: Int) -> CGImage {
    canvas(w, h, alpha: false) { ctx, r in
        let g = CGGradient(colorsSpace: nil, colors: [color(0x241e19), color(0x100d0b)] as CFArray, locations: [0, 1])!
        ctx.drawRadialGradient(g, startCenter: CGPoint(x: r.midX, y: r.midY), startRadius: 0,
                               endCenter: CGPoint(x: r.midX, y: r.midY), endRadius: r.width * 0.62,
                               options: [.drawsAfterEndLocation])
    }
}

func iconFront(_ w: Int, _ h: Int) -> CGImage {
    canvas(w, h, alpha: true) { ctx, r in
        ctx.draw(logoMark, in: fit(logoMark, in: r.insetBy(dx: r.width * 0.2, dy: r.height * 0.13)))
    }
}

func imageStack(_ name: String, sizes: [(scale: String?, w: Int, h: Int)]) {
    let stack = brand.appendingPathComponent("\(name).imagestack")
    json(["info": ["author": "xcode", "version": 1],
          "layers": [["filename": "Front.imagestacklayer"], ["filename": "Back.imagestacklayer"]]],
         stack.appendingPathComponent("Contents.json"))
    for layer in ["Front", "Back"] {
        let dir = stack.appendingPathComponent("\(layer).imagestacklayer")
        json(["info": ["author": "xcode", "version": 1]], dir.appendingPathComponent("Contents.json"))
        let set = dir.appendingPathComponent("Content.imageset")
        var images: [[String: String]] = []
        for s in sizes {
            let file = "\(layer.lowercased())\(s.scale.map { "@" + $0 } ?? "").png"
            write(layer == "Front" ? iconFront(s.w, s.h) : iconBack(s.w, s.h), set.appendingPathComponent(file))
            var entry = ["idiom": "tv", "filename": file]
            if let scale = s.scale { entry["scale"] = scale }
            images.append(entry)
        }
        json(["info": ["author": "xcode", "version": 1], "images": images], set.appendingPathComponent("Contents.json"))
    }
}

imageStack("App Icon", sizes: [("1x", 400, 240), ("2x", 800, 480)])
imageStack("App Icon - App Store", sizes: [(nil, 1280, 768)])

// MARK: Top Shelf (static image)

func topShelf(_ w: Int, _ h: Int) -> CGImage {
    canvas(w, h, alpha: false) { ctx, r in
        ctx.draw(villa, in: fill(villa, in: r))
        let shade = CGGradient(colorsSpace: nil, colors: [color(0x0d0a08, 0.92), color(0x0d0a08, 0.25)] as CFArray, locations: [0, 1])!
        ctx.drawLinearGradient(shade, start: CGPoint(x: 0, y: 0), end: CGPoint(x: r.width * 0.75, y: 0),
                               options: [.drawsAfterEndLocation])
        let box = CGRect(x: r.width * 0.06, y: r.height * 0.18, width: r.width * 0.3, height: r.height * 0.64)
        ctx.draw(logoMark, in: fit(logoMark, in: box))
    }
}

func imageSet(_ name: String, _ w: Int, _ h: Int) {
    let set = brand.appendingPathComponent("\(name).imageset")
    write(topShelf(w, h), set.appendingPathComponent("shelf.jpg"))
    write(topShelf(w * 2, h * 2), set.appendingPathComponent("shelf@2x.jpg"))
    json(["info": ["author": "xcode", "version": 1],
          "images": [["idiom": "tv", "scale": "1x", "filename": "shelf.jpg"],
                     ["idiom": "tv", "scale": "2x", "filename": "shelf@2x.jpg"]]],
         set.appendingPathComponent("Contents.json"))
}

imageSet("Top Shelf Image", 1920, 720)
imageSet("Top Shelf Image Wide", 2320, 720)

json(["info": ["author": "xcode", "version": 1],
      "assets": [
        ["filename": "App Icon - App Store.imagestack", "idiom": "tv", "role": "primary-app-icon", "size": "1280x768"],
        ["filename": "App Icon.imagestack", "idiom": "tv", "role": "primary-app-icon", "size": "400x240"],
        ["filename": "Top Shelf Image Wide.imageset", "idiom": "tv", "role": "top-shelf-image-wide", "size": "2320x720"],
        ["filename": "Top Shelf Image.imageset", "idiom": "tv", "role": "top-shelf-image", "size": "1920x720"],
      ]],
     brand.appendingPathComponent("Contents.json"))

// MARK: Bundled logo (shown until the one from the site has loaded)

let logoSet = assets.appendingPathComponent("Logo.imageset")
write(logoFull, logoSet.appendingPathComponent("logo.png"))
json(["info": ["author": "xcode", "version": 1],
      "images": [["idiom": "universal", "filename": "logo.png"]]],
     logoSet.appendingPathComponent("Contents.json"))

json(["info": ["author": "xcode", "version": 1]], assets.appendingPathComponent("Contents.json"))
print("done")
