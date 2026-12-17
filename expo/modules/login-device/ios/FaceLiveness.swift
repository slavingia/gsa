import ExpoModulesCore
import Foundation

#if canImport(FaceLiveness)
import Amplify
import AWSPluginsCore
import FaceLiveness
import SwiftUI
import UIKit

struct StreamingCredentials: AWSTemporaryCredentials {
  let accessKeyId: String
  let secretAccessKey: String
  let sessionToken: String
  let expiration: Date
}

struct StreamingCredentialsProvider: AWSCredentialsProvider {
  let held: StreamingCredentials

  func fetchAWSCredentials() async throws -> AWSCredentials {
    held
  }
}

enum FaceLivenessCheck {
  static let supported = true

  @MainActor
  static func run(sessionId: String, region: String, accessKeyId: String, secretAccessKey: String, sessionToken: String, expiresAt: String) async -> String {
    guard let expiration = ISO8601DateFormatter().date(from: expiresAt), expiration > Date() else { return "failed" }
    guard let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first(where: { $0.activationState == .foregroundActive }),
          var top = scene.windows.first(where: { $0.isKeyWindow })?.rootViewController
    else { return "failed" }
    while let next = top.presentedViewController { top = next }
    let provider = StreamingCredentialsProvider(held: StreamingCredentials(accessKeyId: accessKeyId, secretAccessKey: secretAccessKey, sessionToken: sessionToken, expiration: expiration))
    return await withCheckedContinuation { (continuation: CheckedContinuation<String, Never>) in
      var answered = false
      var host: UIViewController?
      let finish: (String) -> Void = { end in
        DispatchQueue.main.async {
          guard !answered else { return }
          answered = true
          if let host { host.dismiss(animated: true) { continuation.resume(returning: end) } } else { continuation.resume(returning: end) }
        }
      }
      let view = FaceLivenessDetectorView(
        sessionID: sessionId,
        credentialsProvider: provider,
        region: region,
        isPresented: Binding(get: { !answered }, set: { shown in if !shown { finish("cancelled") } }),
        onCompletion: { result in
          switch result {
          case .success: finish("finished")
          case .failure(let error):
            if error == .userCancelled { finish("cancelled") }
            else if error == .cameraPermissionDenied { finish("camera") }
            else { finish("failed") }
          }
        }
      )
      let controller = UIHostingController(rootView: view)
      controller.modalPresentationStyle = .fullScreen
      host = controller
      top.present(controller, animated: true)
    }
  }
}
#else
enum FaceLivenessCheck {
  static let supported = false

  static func run(sessionId: String, region: String, accessKeyId: String, secretAccessKey: String, sessionToken: String, expiresAt: String) async -> String {
    "failed"
  }
}
#endif
