// Bake the TVC stills for the tour stage.
//
//   swiftc scripts/tvc-analysis.swift scripts/bake-tvc.swift -o /tmp/bake-tvc
//   /tmp/bake-tvc analyze "/path/to/TVC LHR.mp4"
//   /tmp/bake-tvc bake    "/path/to/TVC LHR.mp4" public/assets/tvc
//
// No ffmpeg, no npm packages: AVFoundation ships with macOS and does the frame
// grabs. See docs/TVC-TOUR.md for how the shot list and re-bake work.

import AVFoundation
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

// MARK: - Arguments

let args = CommandLine.arguments
guard args.count >= 3 else {
    FileHandle.standardError.write(Data("usage: bake-tvc <analyze|bake> <video> [outDir]\n".utf8))
    exit(2)
}
let mode = args[1]
let videoURL = URL(fileURLWithPath: args[2])

// MARK: - Frame export

func exportFrame(from generator: AVAssetImageGenerator, at seconds: Double, maxWidth: Int) throws -> CGImage {
    let time = CMTime(seconds: seconds, preferredTimescale: 600)
    generator.requestedTimeToleranceBefore = .zero
    generator.requestedTimeToleranceAfter = .zero
    var actual = CMTime.zero
    let image = try generator.copyCGImage(at: time, actualTime: &actual)
    return resize(image, maxWidth: maxWidth) ?? image
}

/// High-quality downscale to an exact even width, preserving aspect ratio.
func resize(_ image: CGImage, maxWidth: Int) -> CGImage? {
    let srcW = image.width
    let srcH = image.height
    guard srcW > 0, srcH > 0 else { return nil }
    let scale = min(1.0, Double(maxWidth) / Double(srcW))
    let w = max(2, Int((Double(srcW) * scale).rounded()))
    let h = max(2, Int((Double(srcH) * scale).rounded()))
    let space = CGColorSpaceCreateDeviceRGB()
    guard
        let ctx = CGContext(
            data: nil,
            width: w,
            height: h,
            bitsPerComponent: 8,
            bytesPerRow: 0,
            space: space,
            bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
        )
    else { return nil }
    ctx.interpolationQuality = .high
    ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
    return ctx.makeImage()
}

func writeJPEG(_ image: CGImage, to url: URL, quality: Double) throws {
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else {
        throw BakeError.message("Could not open \(url.path) for writing.")
    }
    let options: [CFString: Any] = [
        kCGImageDestinationLossyCompressionQuality: quality,
        kCGImagePropertyJFIFDictionary: [kCGImagePropertyJFIFIsProgressive: false],
    ]
    CGImageDestinationAddImage(dest, image, options as CFDictionary)
    guard CGImageDestinationFinalize(dest) else {
        throw BakeError.message("Could not write \(url.path).")
    }
}

func makeGenerator(for url: URL) -> AVAssetImageGenerator {
    let asset = AVURLAsset(url: url)
    let generator = AVAssetImageGenerator(asset: asset)
    generator.appliesPreferredTrackTransform = true
    generator.requestedTimeToleranceBefore = CMTime(seconds: 0.03, preferredTimescale: 600)
    generator.requestedTimeToleranceAfter = CMTime(seconds: 0.03, preferredTimescale: 600)
    return generator
}

func format(_ seconds: Double) -> String {
    let m = Int(seconds) / 60
    let s = Int(seconds) % 60
    let ms = Int((seconds - floor(seconds)) * 100)
    return String(format: "%d:%02d.%02d", m, s, ms)
}

// MARK: - Modes

let asset = AVURLAsset(url: videoURL)
let duration = CMTimeGetSeconds(asset.duration)
guard duration > 0 else {
    FileHandle.standardError.write(Data("Could not read \(videoURL.path)\n".utf8))
    exit(1)
}

if mode == "analyze" {
    let fps = 5.0
    let samples = try SceneAnalysis.sample(url: videoURL, fps: fps)
    let diffs = samples.map { $0.diff }.sorted()
    let median = diffs.isEmpty ? 0 : diffs[diffs.count / 2]
    let p95 = diffs.isEmpty ? 0 : diffs[Int(Double(diffs.count) * 0.95)]
    print(String(format: "duration %.2fs · %d samples · median diff %.4f · p95 %.4f", duration, samples.count, median, p95))
    let threshold = max(0.09, median * 6.0)
    let cuts = SceneAnalysis.boundaries(in: samples, threshold: threshold, minGap: 1.2)
    print("threshold \(String(format: "%.3f", threshold)) · \(cuts.count) candidate cuts")
    for i in cuts {
        let s = samples[i]
        print(String(format: "  %7.2fs  %@  diff %.3f  luma %.2f", s.time, format(s.time), s.diff, SceneAnalysis.luma(s.signature)))
    }
    // Also report a coarse brightness profile so blank/black stretches are obvious.
    var line = ""
    for (i, s) in samples.enumerated() where i % Int(fps * 2) == 0 {
        line += String(format: "%4.0fs:%.2f  ", s.time, SceneAnalysis.luma(s.signature))
    }
    print(line)
    exit(0)
}

guard mode == "bake", args.count >= 4 else {
    FileHandle.standardError.write(Data("usage: bake-tvc bake <video> <outDir>\n".utf8))
    exit(2)
}
let outDir = URL(fileURLWithPath: args[3], isDirectory: true)
let framesDir = outDir.appendingPathComponent("frames", isDirectory: true)
try FileManager.default.createDirectory(at: framesDir, withIntermediateDirectories: true)

// The shot times live in scripts/tvc-shots.txt so the list is reviewable and
// editable without recompiling. One time (seconds) per line, `#` comments.
let shotsFile = URL(fileURLWithPath: "scripts/tvc-shots.txt")
guard let raw = try? String(contentsOf: shotsFile, encoding: .utf8) else {
    FileHandle.standardError.write(Data("Missing scripts/tvc-shots.txt\n".utf8))
    exit(1)
}
let times: [Double] = raw
    .split(whereSeparator: \.isNewline)
    .compactMap { line -> Double? in
        let text = line.split(separator: "#", maxSplits: 1).first.map(String.init) ?? ""
        let trimmed = text.trimmingCharacters(in: .whitespaces)
        return trimmed.isEmpty ? nil : Double(trimmed)
    }
print("Baking \(times.count) stills from \(format(duration)) cut → \(outDir.path)")

let generator = makeGenerator(for: videoURL)
var totalBytes = 0
var written: [String] = []

// Remove any frames from a previous, longer cut so stale stills do not linger.
if let existing = try? FileManager.default.contentsOfDirectory(atPath: framesDir.path) {
    for name in existing where name.hasSuffix(".jpg") {
        try? FileManager.default.removeItem(at: framesDir.appendingPathComponent(name))
    }
}

for (index, t) in times.enumerated() {
    let clamped = min(max(0, t), max(0, duration - 0.05))
    do {
        let cg = try exportFrame(from: generator, at: clamped, maxWidth: 1024)
        let name = String(format: "shot-%02d.jpg", index + 1)
        let url = framesDir.appendingPathComponent(name)
        try writeJPEG(cg, to: url, quality: 0.80)
        let size = (try? FileManager.default.attributesOfItem(atPath: url.path)[.size] as? Int) ?? 0
        totalBytes += size ?? 0
        written.append(name)
    } catch {
        FileHandle.standardError.write(Data("  ! shot \(index + 1) at \(format(clamped)) failed: \(error)\n".utf8))
    }
}

print(String(format: "Wrote %d stills, %.2f MB total", written.count, Double(totalBytes) / 1024 / 1024))
