import AVFoundation
import CoreImage
import ExpoModulesCore
import UIKit

final class CaptureView: ExpoView, AVCaptureVideoDataOutputSampleBufferDelegate {
  let onText = EventDispatcher()
  let onFace = EventDispatcher()
  let onState = EventDispatcher()

  var mode = "text" { didSet { if mode != oldValue { configured = false; refresh() } } }
  var active = false { didSet { if active != oldValue { refresh() } } }

  private let session = AVCaptureSession()
  private let queue = DispatchQueue(label: "login.capture")
  private let preview = AVCaptureVideoPreviewLayer()
  private let pictures = CIContext()
  private let lock = NSLock()
  private var configured = false
  private var busy = false
  private var latest: CVPixelBuffer?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    preview.session = session
    preview.videoGravity = .resizeAspectFill
    layer.addSublayer(preview)
    NotificationCenter.default.addObserver(self, selector: #selector(left), name: UIApplication.willResignActiveNotification, object: nil)
  }

  deinit {
    NotificationCenter.default.removeObserver(self)
    let session = session
    queue.async { if session.isRunning { session.stopRunning() } }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    preview.frame = bounds
  }

  @objc private func left() {
    forget()
  }

  private func forget() {
    lock.lock()
    latest = nil
    lock.unlock()
  }

  private func refresh() {
    guard active else {
      queue.async { [session] in if session.isRunning { session.stopRunning() } }
      forget()
      return
    }
    switch AVCaptureDevice.authorizationStatus(for: .video) {
    case .authorized: begin()
    case .notDetermined:
      AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
        DispatchQueue.main.async { granted ? self?.begin() : self?.onState(["state": "denied"]) }
      }
    default: onState(["state": "denied"])
    }
  }

  private func begin() {
    let face = mode == "face"
    let again = configured
    configured = true
    queue.async { [weak self] in
      guard let self else { return }
      if !again {
        self.session.beginConfiguration()
        self.session.inputs.forEach { self.session.removeInput($0) }
        self.session.outputs.forEach { self.session.removeOutput($0) }
        self.session.sessionPreset = face ? .high : .hd1920x1080
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: face ? .front : .back), let input = try? AVCaptureDeviceInput(device: device), self.session.canAddInput(input) else {
          self.session.commitConfiguration()
          DispatchQueue.main.async { self.onState(["state": "none"]) }
          return
        }
        self.session.addInput(input)
        let output = AVCaptureVideoDataOutput()
        output.alwaysDiscardsLateVideoFrames = true
        output.setSampleBufferDelegate(self, queue: self.queue)
        if self.session.canAddOutput(output) { self.session.addOutput(output) }
        if let connection = output.connection(with: .video) {
          if #available(iOS 17.0, *) {
            if connection.isVideoRotationAngleSupported(90) { connection.videoRotationAngle = 90 }
          } else if connection.isVideoOrientationSupported {
            connection.videoOrientation = .portrait
          }
          if face, connection.isVideoMirroringSupported { connection.isVideoMirrored = true }
        }
        self.session.commitConfiguration()
      }
      if !self.session.isRunning { self.session.startRunning() }
      DispatchQueue.main.async { self.onState(["state": "ready"]) }
    }
  }

  func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
    guard let buffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    lock.lock()
    latest = buffer
    let skip = busy
    busy = true
    lock.unlock()
    if skip { return }
    if mode == "face" {
      let pose = TextReader.pose(in: buffer, orientation: .up)
      DispatchQueue.main.async { [weak self] in
        self?.onFace(["count": pose.count, "yaw": pose.yaw, "roll": pose.roll, "pitch": pose.pitch, "width": pose.width, "x": pose.x, "y": pose.y])
      }
    } else {
      let lines = TextReader.lines(in: buffer, orientation: .up)
      DispatchQueue.main.async { [weak self] in self?.onText(["lines": lines]) }
    }
    lock.lock()
    busy = false
    lock.unlock()
  }

  func capture() throws -> String {
    lock.lock()
    let buffer = latest
    lock.unlock()
    guard let buffer else { throw DeviceKeyError.failed("The camera has no picture yet.") }
    let image = CIImage(cvPixelBuffer: buffer)
    let scale = min(1, 1280 / max(image.extent.width, image.extent.height))
    let sized = image.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
    guard let space = CGColorSpace(name: CGColorSpace.sRGB), let jpeg = pictures.jpegRepresentation(of: sized, colorSpace: space, options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.85]) else {
      throw DeviceKeyError.failed("The picture could not be made.")
    }
    return jpeg.base64EncodedString()
  }
}
