import CryptoKit
import ExpoModulesCore

public class WalletDemoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WalletDemo")

    #if targetEnvironment(simulator) || WALLET_DEMO_DEVICE
    Function("issuer") { () -> [String: String]? in
      guard let pair = try? DemoPair() else { return nil }
      let point = pair.issuer.x963Representation
      return [
        "kty": "EC", "crv": "P-256",
        "x": urlSafe(point[1...32]), "y": urlSafe(point[33...64])
      ]
    }

    Function("nonce") { urlSafe(P256.Signing.PrivateKey().rawRepresentation) }

    Function("sign") { (message: String) -> String in
      let pair = try DemoPair()
      return try urlSafe(pair.wallet.signature(for: Data(message.utf8)).rawRepresentation)
    }

    Function("verify") { (message: String, raw: String) -> Bool in
      let encoded = raw.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
      guard let pair = try? DemoPair(),
            let bytes = Data(base64Encoded: encoded + "=="), urlSafe(bytes) == raw,
            let signature = try? P256.Signing.ECDSASignature(rawRepresentation: bytes) else { return false }
      return pair.issuer.isValidSignature(signature, for: Data(message.utf8))
    }

    Function("take") { (nonce: String, expires: Int) -> Bool in
      let defaults = UserDefaults.standard
      let now = Int(Date().timeIntervalSince1970)
      var recent = (defaults.dictionary(forKey: "demoSignInRequests") as? [String: Int] ?? [:])
        .filter { $0.value > now }
      guard expires > now, recent[nonce] == nil else { return false }
      recent[nonce] = expires
      defaults.set(recent, forKey: "demoSignInRequests")
      return true
    }
    #endif
  }
}

#if targetEnvironment(simulator) || WALLET_DEMO_DEVICE
private func urlSafe(_ data: Data) -> String {
  data.base64EncodedString()
    .replacingOccurrences(of: "+", with: "-")
    .replacingOccurrences(of: "/", with: "_")
    .replacingOccurrences(of: "=", with: "")
}

private struct DemoPair {
  let wallet: P256.Signing.PrivateKey
  let issuer: P256.Signing.PublicKey

  init() throws {
    let file = URL.applicationSupportDirectory.appendingPathComponent("wallet-simulator-demo.pair")
    let data = try Data(contentsOf: file)
    wallet = try P256.Signing.PrivateKey(rawRepresentation: data.prefix(32))
    issuer = try P256.Signing.PublicKey(x963Representation: data.dropFirst(32))
  }
}
#endif
