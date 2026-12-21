// Scene-change analysis for the TVC bake.
//
// Compiled and run by scripts/bake-tvc.swift; kept separate so the maths is
// easy to read and re-tune without touching the export code.
//
// Approach: sample the cut at a fixed rate, downscale each sample to a tiny
// grid of average RGB values, and measure the mean absolute difference against
// the previous sample. Real cuts spike; camera moves and fades ramp. A local
// maximum above the threshold is a boundary.

import AVFoundation
import CoreGraphics
import Foundation

struct Sample {
    let time: Double
    let signature: [Double] // 8x8 grid * 3 channels
    let diff: Double
}

enum SceneAnalysis {
    /// Grey-level grid used for the signature. 8x8 is plenty for cut detection
    /// and cheap enough to sample several frames a second.
    static let grid = 8

    static func signature(of image: CGImage) -> [Double] {
        let w = grid
        let h = grid
        var pixels = [UInt8](repeating: 0, count: w * h * 4)
        let space = CGColorSpaceCreateDeviceRGB()
        guard
            let ctx = CGContext(
                data: &pixels,
                width: w,
                height: h,
                bitsPerComponent: 8,
                bytesPerRow: w * 4,
                space: space,
                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            )
        else { return [] }
        ctx.interpolationQuality = .medium
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))

        var out: [Double] = []
        out.reserveCapacity(w * h * 3)
        for i in 0..<(w * h) {
            let r = Double(pixels[i * 4]) / 255
            let g = Double(pixels[i * 4 + 1]) / 255
            let b = Double(pixels[i * 4 + 2]) / 255
            out.append(r)
            out.append(g)
            out.append(b)
        }
        return out
    }

    static func distance(_ a: [Double], _ b: [Double]) -> Double {
        guard a.count == b.count, !a.isEmpty else { return 0 }
        var sum = 0.0
        for i in 0..<a.count {
            sum += abs(a[i] - b[i])
        }
        return sum / Double(a.count)
    }

    /// Average frame brightness — used to reject black or blank samples.
    static func luma(_ signature: [Double]) -> Double {
        guard !signature.isEmpty else { return 0 }
        var sum = 0.0
        var i = 0
        while i < signature.count {
            sum += 0.2126 * signature[i] + 0.7152 * signature[i + 1] + 0.0722 * signature[i + 2]
            i += 3
        }
        return sum / Double(signature.count / 3)
    }

    static func sample(url: URL, fps: Double) throws -> [Sample] {
        let asset = AVURLAsset(url: url)
        let generator = AVAssetImageGenerator(asset: asset)
        generator.appliesPreferredTrackTransform = true
        generator.requestedTimeToleranceBefore = CMTime(seconds: 0.02, preferredTimescale: 600)
        generator.requestedTimeToleranceAfter = CMTime(seconds: 0.02, preferredTimescale: 600)
        generator.maximumSize = CGSize(width: 320, height: 180)

        let duration = CMTimeGetSeconds(asset.duration)
        guard duration > 0 else { throw BakeError.message("Video reports no duration.") }

        var samples: [Sample] = []
        var previous: [Double] = []
        var t = 0.0
        var firstError: String?
        while t < duration {
            let time = CMTime(seconds: t, preferredTimescale: 600)
            do {
                let cg = try generator.copyCGImage(at: time, actualTime: nil)
                let sig = signature(of: cg)
                let diff = previous.isEmpty ? 0 : distance(previous, sig)
                samples.append(Sample(time: t, signature: sig, diff: diff))
                previous = sig
            } catch {
                if firstError == nil { firstError = "\(error)" }
            }
            t += 1.0 / fps
        }
        if samples.isEmpty, let firstError {
            throw BakeError.message("Could not decode any frame: \(firstError)")
        }
        return samples
    }

    /// Indices of local maxima that clear `threshold`, thinned so two boundaries
    /// inside `minGap` seconds cannot both be a cut.
    static func boundaries(in samples: [Sample], threshold: Double, minGap: Double) -> [Int] {
        var hits: [Int] = []
        for i in 1..<max(1, samples.count - 1) {
            let prev = samples[i - 1].diff
            let here = samples[i].diff
            let next = samples[i + 1].diff
            guard here >= threshold, here >= prev, here > next else { continue }
            if let last = hits.last, samples[i].time - samples[last].time < minGap { continue }
            hits.append(i)
        }
        return hits
    }
}

enum BakeError: Error, CustomStringConvertible {
    case message(String)
    var description: String {
        switch self {
        case .message(let text): return text
        }
    }
}
