import CoreGraphics
import CoreVideo
import Foundation
import ImageIO
import Vision

public struct FacePose {
  public let count: Int
  public let yaw: Double
  public let roll: Double
  public let pitch: Double
  public let width: Double
  public let x: Double
  public let y: Double
}

public enum TextReader {
  static func request() -> VNRecognizeTextRequest {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = false
    request.recognitionLanguages = ["en-US"]
    request.minimumTextHeight = 0.01
    return request
  }

  static func machineReadable(_ text: String) -> String? {
    let folded = text.uppercased().replacingOccurrences(of: " ", with: "").replacingOccurrences(of: "«", with: "<")
    guard folded.count >= 20, folded.count <= 92 else { return nil }
    let allowed = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<")
    guard folded.unicodeScalars.allSatisfy({ allowed.contains($0) }) else { return nil }
    guard folded.contains("<") || folded.filter({ $0.isNumber }).count >= 12 else { return nil }
    return folded
  }

  static func lines(_ handler: VNImageRequestHandler) -> [String] {
    let request = request()
    guard (try? handler.perform([request])) != nil, let found = request.results else { return [] }
    return found
      .sorted { $0.boundingBox.midY > $1.boundingBox.midY }
      .compactMap { $0.topCandidates(1).first?.string }
      .compactMap(machineReadable)
  }

  public static func lines(in buffer: CVPixelBuffer, orientation: CGImagePropertyOrientation) -> [String] {
    lines(VNImageRequestHandler(cvPixelBuffer: buffer, orientation: orientation, options: [:]))
  }

  public static func lines(in image: CGImage) -> [String] {
    lines(VNImageRequestHandler(cgImage: image, orientation: .up, options: [:]))
  }

  static func pose(_ handler: VNImageRequestHandler) -> FacePose {
    let request = VNDetectFaceRectanglesRequest()
    guard (try? handler.perform([request])) != nil, let faces = request.results, let face = faces.max(by: { $0.boundingBox.width < $1.boundingBox.width }) else {
      return FacePose(count: 0, yaw: 0, roll: 0, pitch: 0, width: 0, x: 0, y: 0)
    }
    let degrees = { (value: NSNumber?) in (value?.doubleValue ?? 0) * 180 / Double.pi }
    return FacePose(count: faces.count, yaw: degrees(face.yaw), roll: degrees(face.roll), pitch: degrees(face.pitch), width: Double(face.boundingBox.width), x: Double(face.boundingBox.midX), y: Double(face.boundingBox.midY))
  }

  public static func pose(in buffer: CVPixelBuffer, orientation: CGImagePropertyOrientation) -> FacePose {
    pose(VNImageRequestHandler(cvPixelBuffer: buffer, orientation: orientation, options: [:]))
  }

  public static func pose(in image: CGImage) -> FacePose {
    pose(VNImageRequestHandler(cgImage: image, orientation: .up, options: [:]))
  }
}
