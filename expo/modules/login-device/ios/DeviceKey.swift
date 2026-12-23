import CryptoKit
import DeviceCheck
import Foundation
import LocalAuthentication
import Security

enum DeviceKeyError: Error, LocalizedError {
  case unavailable(String)
  case notFound
  case failed(String)
  case cancelled
  case noID

  var errorDescription: String? {
    switch self {
    case .unavailable(let why): return why
    case .notFound: return "This phone holds no sign-in key for this account."
    case .failed(let why): return why
    case .cancelled: return "Nothing was shared."
    case .noID: return "There is no ID in Wallet to share."
    }
  }
}

enum DeviceKey {
  static func tag(_ id: String) -> Data {
    Data("login.device-key.\(id)".utf8)
  }

  static func create(id: String) throws -> Data {
    var error: Unmanaged<CFError>?
    guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, [.privateKeyUsage, .biometryCurrentSet], &error) else {
      throw DeviceKeyError.unavailable("Set a passcode and Face ID or Touch ID to keep a sign-in key on this phone.")
    }
    remove(id: id)
    let attributes: [String: Any] = [
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
      kSecAttrKeySizeInBits as String: 256,
      kSecAttrTokenID as String: kSecAttrTokenIDSecureEnclave,
      kSecPrivateKeyAttrs as String: [
        kSecAttrIsPermanent as String: true,
        kSecAttrApplicationTag as String: tag(id),
        kSecAttrAccessControl as String: access,
      ] as [String: Any],
    ]
    guard let key = SecKeyCreateRandomKey(attributes as CFDictionary, &error) else {
      throw DeviceKeyError.unavailable("This phone could not make a key in its Secure Enclave.")
    }
    guard let publicKey = SecKeyCopyPublicKey(key), let point = SecKeyCopyExternalRepresentation(publicKey, &error) as Data? else {
      throw DeviceKeyError.failed("The new key could not be read back.")
    }
    return point
  }

  static func find(id: String, context: LAContext?) -> SecKey? {
    var query: [String: Any] = [
      kSecClass as String: kSecClassKey,
      kSecAttrApplicationTag as String: tag(id),
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
      kSecReturnRef as String: true,
    ]
    if let context { query[kSecUseAuthenticationContext as String] = context }
    var item: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let found = item else { return nil }
    return (found as! SecKey)
  }

  static func exists(id: String) -> Bool {
    let context = LAContext()
    context.interactionNotAllowed = true
    return find(id: id, context: context) != nil
  }

  static func sign(id: String, data: Data, reason: String) throws -> Data {
    let context = LAContext()
    context.localizedReason = reason
    guard let key = find(id: id, context: context) else { throw DeviceKeyError.notFound }
    var error: Unmanaged<CFError>?
    guard let signature = SecKeyCreateSignature(key, .ecdsaSignatureMessageX962SHA256, data as CFData, &error) as Data? else {
      throw DeviceKeyError.failed("Face ID or Touch ID did not finish, so nothing was signed.")
    }
    return signature
  }

  static func remove(id: String) {
    let query: [String: Any] = [
      kSecClass as String: kSecClassKey,
      kSecAttrApplicationTag as String: tag(id),
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
    ]
    SecItemDelete(query as CFDictionary)
  }
}

enum AppAttest {
  static var supported: Bool {
    DCAppAttestService.shared.isSupported
  }

  static func enrol(clientDataHash: Data) async throws -> (keyId: String, attestation: Data) {
    guard supported else { throw DeviceKeyError.unavailable("App Attest is not available on this device.") }
    let keyId = try await DCAppAttestService.shared.generateKey()
    let attestation = try await DCAppAttestService.shared.attestKey(keyId, clientDataHash: clientDataHash)
    return (keyId, attestation)
  }

  static func assert(keyId: String, clientData: Data) async throws -> Data {
    let hash = Data(SHA256.hash(data: clientData))
    return try await DCAppAttestService.shared.generateAssertion(keyId, clientDataHash: hash)
  }
}
