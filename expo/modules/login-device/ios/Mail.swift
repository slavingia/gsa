import CryptoKit
import Foundation
import Security

enum MailError: Error, LocalizedError {
  case input
  case noKey
  case keychain(OSStatus)

  var errorDescription: String? {
    switch self {
    case .input: return "The message could not be read."
    case .noKey: return "This phone holds no message key."
    case .keychain(let status): return "The keychain refused (\(status))."
    }
  }
}

enum Mail {
  static let service = "login.mail"

  static func query(_ name: String) -> [String: Any] {
    [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: service,
      kSecAttrAccount as String: name,
      kSecAttrSynchronizable as String: false,
    ]
  }

  static func put(_ name: String, _ data: Data?) throws {
    SecItemDelete(query(name) as CFDictionary)
    guard let data else { return }
    var item = query(name)
    item[kSecValueData as String] = data
    item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
    let status = SecItemAdd(item as CFDictionary, nil)
    guard status == errSecSuccess else { throw MailError.keychain(status) }
  }

  static func get(_ name: String) -> Data? {
    var find = query(name)
    find[kSecReturnData as String] = true
    find[kSecMatchLimit as String] = kSecMatchLimitOne
    var item: CFTypeRef?
    guard SecItemCopyMatching(find as CFDictionary, &item) == errSecSuccess else { return nil }
    return item as? Data
  }

  static func bytes(_ text: String) throws -> Data {
    guard let data = Data(base64Encoded: text) else { throw MailError.input }
    return data
  }

  static func box(_ scalar: String?) throws -> P256.KeyAgreement.PrivateKey {
    if let scalar { return try P256.KeyAgreement.PrivateKey(rawRepresentation: bytes(scalar)) }
    guard let kept = get("box") else { throw MailError.noKey }
    return try P256.KeyAgreement.PrivateKey(rawRepresentation: kept)
  }

  static func pen(_ scalar: String?) throws -> P256.Signing.PrivateKey {
    if let scalar { return try P256.Signing.PrivateKey(rawRepresentation: bytes(scalar)) }
    guard let kept = get("pen") else { throw MailError.noKey }
    return try P256.Signing.PrivateKey(rawRepresentation: kept)
  }

  static func make() throws -> [String: String] {
    let box = P256.KeyAgreement.PrivateKey()
    let pen = P256.Signing.PrivateKey()
    try put("box", box.rawRepresentation)
    try put("pen", pen.rawRepresentation)
    return ["box": box.publicKey.x963Representation.base64EncodedString(), "pen": pen.publicKey.x963Representation.base64EncodedString()]
  }

  static func forget() {
    for name in ["box", "pen", "state"] { SecItemDelete(query(name) as CFDictionary) }
  }

  static func agree(scalar: String?, peer: String) throws -> String {
    let secret = try box(scalar).sharedSecretFromKeyAgreement(with: P256.KeyAgreement.PublicKey(x963Representation: bytes(peer)))
    return secret.withUnsafeBytes { Data($0) }.base64EncodedString()
  }

  static func once(peer: String, scalar: String?) throws -> [String: String] {
    let mine = try scalar.map { try P256.KeyAgreement.PrivateKey(rawRepresentation: bytes($0)) } ?? P256.KeyAgreement.PrivateKey()
    let secret = try mine.sharedSecretFromKeyAgreement(with: P256.KeyAgreement.PublicKey(x963Representation: bytes(peer)))
    return ["epk": mine.publicKey.x963Representation.base64EncodedString(), "secret": secret.withUnsafeBytes { Data($0) }.base64EncodedString()]
  }

  static func sign(scalar: String?, data: String) throws -> String {
    try pen(scalar).signature(for: bytes(data)).rawRepresentation.base64EncodedString()
  }

  static func verify(point: String, signature: String, data: String) -> Bool {
    guard let key = try? P256.Signing.PublicKey(x963Representation: bytes(point)), let mark = try? P256.Signing.ECDSASignature(rawRepresentation: bytes(signature)), let message = try? bytes(data) else { return false }
    return key.isValidSignature(mark, for: message)
  }

  static func derive(secret: String, salt: String, info: String) throws -> String {
    let key = HKDF<SHA256>.deriveKey(inputKeyMaterial: SymmetricKey(data: try bytes(secret)), salt: try bytes(salt), info: try bytes(info), outputByteCount: 32)
    return key.withUnsafeBytes { Data($0) }.base64EncodedString()
  }

  static func lock(key: String, iv: String, aad: String?, plain: String) throws -> String {
    let nonce = try AES.GCM.Nonce(data: bytes(iv))
    let held = SymmetricKey(data: try bytes(key))
    let sealed = try aad.map { try AES.GCM.seal(bytes(plain), using: held, nonce: nonce, authenticating: bytes($0)) } ?? AES.GCM.seal(bytes(plain), using: held, nonce: nonce)
    return (sealed.ciphertext + sealed.tag).base64EncodedString()
  }

  static func unlock(key: String, iv: String, aad: String?, sealed: String) throws -> String {
    let all = try bytes(sealed)
    guard all.count >= 16 else { throw MailError.input }
    let box = try AES.GCM.SealedBox(nonce: AES.GCM.Nonce(data: bytes(iv)), ciphertext: all.dropLast(16), tag: all.suffix(16))
    let held = SymmetricKey(data: try bytes(key))
    let plain = try aad.map { try AES.GCM.open(box, using: held, authenticating: bytes($0)) } ?? AES.GCM.open(box, using: held)
    return plain.base64EncodedString()
  }

  static func sha256(_ data: String) throws -> String {
    Data(SHA256.hash(data: try bytes(data))).base64EncodedString()
  }

  static func random(_ length: Int) -> String {
    var bytes = [UInt8](repeating: 0, count: max(0, min(length, 1024)))
    _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
    return Data(bytes).base64EncodedString()
  }
}
