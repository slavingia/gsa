import AuthenticationServices
import Foundation
import UIKit

final class Passkey: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
  private var done: ((Result<[String: String], Error>) -> Void)?
  private static var running: Passkey?

  static func decode(_ text: String) -> Data? {
    var padded = text.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
    while padded.count % 4 != 0 { padded += "=" }
    return Data(base64Encoded: padded)
  }

  static func encode(_ data: Data) -> String {
    data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
  }

  @MainActor
  static func create(relyingParty: String, challenge: String, userID: String, name: String, excluded: [String], verification: String, salt: String?) async throws -> [String: String] {
    guard let challenge = decode(challenge), let user = decode(userID) else { throw DeviceKeyError.failed("The request could not be read.") }
    let provider = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: relyingParty)
    let request = provider.createCredentialRegistrationRequest(challenge: challenge, name: name, userID: user)
    request.userVerificationPreference = ASAuthorizationPublicKeyCredentialUserVerificationPreference(rawValue: verification)
    if #available(iOS 18.0, *), let salt = salt.flatMap(decode) {
      request.prf = .inputValues(.init(saltInput1: salt))
    }
    if #available(iOS 17.4, *) {
      request.excludedCredentials = excluded.compactMap { decode($0) }.map { ASAuthorizationPlatformPublicKeyCredentialDescriptor(credentialID: $0) }
    }
    let controller = ASAuthorizationController(authorizationRequests: [request])
    let passkey = Passkey()
    running = passkey
    controller.delegate = passkey
    controller.presentationContextProvider = passkey
    defer { running = nil }
    return try await withCheckedThrowingContinuation { continuation in
      passkey.done = { continuation.resume(with: $0) }
      controller.performRequests()
    }
  }

  @MainActor
  static func assert(relyingParty: String, challenge: String, allowed: [String], verification: String, salt: String?) async throws -> [String: String] {
    guard let challenge = decode(challenge) else { throw DeviceKeyError.failed("The request could not be read.") }
    let provider = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: relyingParty)
    let request = provider.createCredentialAssertionRequest(challenge: challenge)
    request.allowedCredentials = allowed.compactMap { decode($0) }.map { ASAuthorizationPlatformPublicKeyCredentialDescriptor(credentialID: $0) }
    request.userVerificationPreference = ASAuthorizationPublicKeyCredentialUserVerificationPreference(rawValue: verification)
    if #available(iOS 18.0, *), let salt = salt.flatMap(decode) {
      request.prf = .inputValues(.init(saltInput1: salt))
    }
    let controller = ASAuthorizationController(authorizationRequests: [request])
    let passkey = Passkey()
    running = passkey
    controller.delegate = passkey
    controller.presentationContextProvider = passkey
    defer { running = nil }
    return try await withCheckedThrowingContinuation { continuation in
      passkey.done = { continuation.resume(with: $0) }
      controller.performRequests()
    }
  }

  func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    return scenes.flatMap { $0.windows }.first { $0.isKeyWindow } ?? ASPresentationAnchor()
  }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
    if let used = authorization.credential as? ASAuthorizationPlatformPublicKeyCredentialAssertion {
      var answer = ["id": Passkey.encode(used.credentialID), "clientDataJSON": Passkey.encode(used.rawClientDataJSON), "authenticatorData": Passkey.encode(used.rawAuthenticatorData), "signature": Passkey.encode(used.signature)]
      if #available(iOS 18.0, *), let secret = used.prf?.first { answer["prf"] = Passkey.encode(secret.withUnsafeBytes { Data($0) }) }
      done?(.success(answer))
      return
    }
    guard let made = authorization.credential as? ASAuthorizationPlatformPublicKeyCredentialRegistration, let attestation = made.rawAttestationObject else {
      done?(.failure(DeviceKeyError.failed("The passkey could not be made.")))
      return
    }
    var answer = ["id": Passkey.encode(made.credentialID), "clientDataJSON": Passkey.encode(made.rawClientDataJSON), "attestationObject": Passkey.encode(attestation)]
    if #available(iOS 18.0, *), let secret = made.prf?.first { answer["prf"] = Passkey.encode(secret.withUnsafeBytes { Data($0) }) }
    done?(.success(answer))
  }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
    if let known = error as? ASAuthorizationError, known.code == .canceled {
      done?(.failure(DeviceKeyError.cancelled))
    } else {
      done?(.failure(DeviceKeyError.failed("The passkey could not be made.")))
    }
  }
}
