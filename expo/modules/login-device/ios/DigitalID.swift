import Foundation
import PassKit

enum DigitalID {
  static let elements: [PKIdentityElement] = [.givenName, .familyName, .dateOfBirth, .documentNumber, .documentExpirationDate]

  /// Either ID Wallet can hold: a Digital ID made from a passport, or a state's driver's license or state ID. The
  /// person picks one in Apple's sheet; the server checks whichever comes back against the issuers it trusts for
  /// that document type, and refuses one it does not.
  @available(iOS 26.0, *)
  static func descriptor() -> PKIdentityDocumentDescriptor {
    let photoID = PKIdentityPhotoIDDescriptor()
    photoID.addElements(elements, intentToStore: .willNotStore)
    let license = PKIdentityDriversLicenseDescriptor()
    license.addElements(elements, intentToStore: .willNotStore)
    return PKIdentityAnyOfDescriptor(descriptors: [photoID, license])
  }

  @available(iOS 26.0, *)
  static func request(nonce: Data, merchantIdentifier: String) -> PKIdentityRequest {
    let request = PKIdentityRequest()
    request.descriptor = descriptor()
    request.nonce = nonce
    request.merchantIdentifier = merchantIdentifier
    return request
  }

  static var supported: Bool {
    if #available(iOS 26.0, *) { return true }
    return false
  }

  static func available(merchantIdentifier: String) async -> Bool {
    guard #available(iOS 26.0, *) else { return false }
    return await PKIdentityAuthorizationController().canRequestDocument(descriptor())
  }

  static func present(nonce: Data, merchantIdentifier: String) async throws -> Data {
    guard #available(iOS 26.0, *) else { throw DeviceKeyError.unavailable("This iPhone cannot present a Digital ID to an app.") }
    do {
      let document = try await PKIdentityAuthorizationController().requestDocument(request(nonce: nonce, merchantIdentifier: merchantIdentifier))
      return document.encryptedData
    } catch let error as PKIdentityError {
      switch error.code {
      case .cancelled: throw DeviceKeyError.cancelled
      case .notSupported: throw DeviceKeyError.noID
      default: throw DeviceKeyError.failed("Wallet could not share an ID.")
      }
    }
  }
}
