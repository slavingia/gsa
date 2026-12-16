import Foundation
import PassKit

enum DigitalID {
  @available(iOS 26.0, *)
  static func request(nonce: Data, merchantIdentifier: String) -> PKIdentityRequest {
    let descriptor = PKIdentityPhotoIDDescriptor()
    descriptor.addElements([.givenName, .familyName, .dateOfBirth, .documentNumber, .documentExpirationDate], intentToStore: .willNotStore)
    let request = PKIdentityRequest()
    request.descriptor = descriptor
    request.nonce = nonce
    request.merchantIdentifier = merchantIdentifier
    return request
  }

  static func available(merchantIdentifier: String) async -> Bool {
    guard #available(iOS 26.0, *) else { return false }
    let descriptor = PKIdentityPhotoIDDescriptor()
    descriptor.addElements([.givenName, .familyName, .dateOfBirth, .documentNumber, .documentExpirationDate], intentToStore: .willNotStore)
    return await PKIdentityAuthorizationController().canRequestDocument(descriptor)
  }

  static func present(nonce: Data, merchantIdentifier: String) async throws -> Data {
    guard #available(iOS 26.0, *) else { throw DeviceKeyError.unavailable("This iPhone cannot present a Digital ID to an app.") }
    let document = try await PKIdentityAuthorizationController().requestDocument(request(nonce: nonce, merchantIdentifier: merchantIdentifier))
    return document.encryptedData
  }
}
