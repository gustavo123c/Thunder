import AVFoundation
import ExpoModulesCore
import UIKit

/// Encodes the frames of the route video (JPEG files captured from the share card) into
/// an H.264 MP4. Repeated paths are decoded once and appended again.
public class RouteVideoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ThunderRouteVideo")

    AsyncFunction("encodeFrames") {
      (frames: [String], output: String, fps: Int, width: Int, height: Int) -> String in
      return try RouteVideoEncoder.encode(
        frames: frames, output: output, fps: fps, width: width, height: height)
    }
  }
}

final class RouteVideoException: GenericException<String> {
  override var reason: String {
    "Could not encode the route video: \(param)"
  }
}

enum RouteVideoEncoder {
  static func encode(frames: [String], output: String, fps: Int, width: Int, height: Int) throws
    -> String
  {
    guard !frames.isEmpty, fps > 0, width > 0, height > 0 else {
      throw RouteVideoException("invalid input")
    }
    let outputURL = fileURL(output)
    try? FileManager.default.removeItem(at: outputURL)

    let writer = try AVAssetWriter(outputURL: outputURL, fileType: .mp4)
    let settings: [String: Any] = [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: width,
      AVVideoHeightKey: height,
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: 8_000_000,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
      ],
    ]
    let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
    input.expectsMediaDataInRealTime = false
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(
      assetWriterInput: input,
      sourcePixelBufferAttributes: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB,
        kCVPixelBufferWidthKey as String: width,
        kCVPixelBufferHeightKey as String: height,
      ])
    guard writer.canAdd(input) else {
      throw RouteVideoException("cannot add the video input")
    }
    writer.add(input)
    guard writer.startWriting() else {
      throw RouteVideoException(writer.error?.localizedDescription ?? "cannot start writing")
    }
    writer.startSession(atSourceTime: .zero)

    var lastPath: String?
    var lastBuffer: CVPixelBuffer?
    for (index, path) in frames.enumerated() {
      if path != lastPath {
        lastBuffer = try autoreleasepool {
          guard let image = UIImage(contentsOfFile: fileURL(path).path)?.cgImage else {
            throw RouteVideoException("cannot read frame \(index)")
          }
          return try pixelBuffer(
            from: image, pool: adaptor.pixelBufferPool, width: width, height: height)
        }
        lastPath = path
      }
      while !input.isReadyForMoreMediaData {
        Thread.sleep(forTimeInterval: 0.005)
      }
      let time = CMTime(value: CMTimeValue(index), timescale: CMTimeScale(fps))
      guard let buffer = lastBuffer, adaptor.append(buffer, withPresentationTime: time) else {
        writer.cancelWriting()
        throw RouteVideoException(writer.error?.localizedDescription ?? "cannot append frame \(index)")
      }
    }

    input.markAsFinished()
    let done = DispatchSemaphore(value: 0)
    writer.finishWriting { done.signal() }
    done.wait()
    guard writer.status == .completed else {
      throw RouteVideoException(writer.error?.localizedDescription ?? "cannot finish the file")
    }
    return outputURL.absoluteString
  }

  private static func fileURL(_ path: String) -> URL {
    if path.hasPrefix("file://"), let url = URL(string: path) {
      return url
    }
    return URL(fileURLWithPath: path)
  }

  private static func pixelBuffer(
    from image: CGImage, pool: CVPixelBufferPool?, width: Int, height: Int
  ) throws -> CVPixelBuffer {
    var created: CVPixelBuffer?
    if let pool = pool {
      CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool, &created)
    }
    if created == nil {
      let attributes =
        [
          kCVPixelBufferCGImageCompatibilityKey: true,
          kCVPixelBufferCGBitmapContextCompatibilityKey: true,
        ] as CFDictionary
      CVPixelBufferCreate(
        kCFAllocatorDefault, width, height, kCVPixelFormatType_32ARGB, attributes, &created)
    }
    guard let buffer = created else {
      throw RouteVideoException("cannot allocate a frame")
    }
    CVPixelBufferLockBaseAddress(buffer, [])
    defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
    guard
      let context = CGContext(
        data: CVPixelBufferGetBaseAddress(buffer),
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
        space: CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)
    else {
      throw RouteVideoException("cannot draw a frame")
    }
    context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
    return buffer
  }
}
