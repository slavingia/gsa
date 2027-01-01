import AVFoundation
import ExpoModulesCore
import Foundation

public class LoginDeviceModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LoginDevice")

    Constants([
      "platform": "ios",
      "attestationSupported": AppAttest.supported,
      "digitalIDSupported": DigitalID.supported,
      "cameraSupported": true,
      "passkeySupported": true,
      "faceLivenessSupported": FaceLivenessCheck.supported,
    ])

    AsyncFunction("cameraAccess") { () -> String in
      switch AVCaptureDevice.authorizationStatus(for: .video) {
      case .authorized: return "granted"
      case .notDetermined: return "ask"
      default: return "denied"
      }
    }

    // What the agency's device management (MDM) put in this app's managed configuration, or nil on any other phone.
    AsyncFunction("managedDevice") { () -> String? in
      UserDefaults.standard.dictionary(forKey: "com.apple.configuration.managed")?["deviceToken"] as? String
    }

    AsyncFunction("createKey") { (id: String, _: String) -> [String: Any] in
      let point = try DeviceKey.create(id: id)
      return ["publicKey": point.base64EncodedString(), "certificates": [String]()]
    }

    AsyncFunction("hasKey") { (id: String) -> Bool in
      DeviceKey.exists(id: id)
    }

    AsyncFunction("removeKey") { (id: String) in
      DeviceKey.remove(id: id)
    }

    AsyncFunction("sign") { (id: String, data: String, reason: String) -> String in
      guard let bytes = Data(base64Encoded: data) else { throw DeviceKeyError.failed("The request could not be read.") }
      return try DeviceKey.sign(id: id, data: bytes, reason: reason).base64EncodedString()
    }

    AsyncFunction("digitalIDAvailable") { (merchantIdentifier: String) async -> Bool in
      await DigitalID.available(merchantIdentifier: merchantIdentifier)
    }

    AsyncFunction("presentDigitalID") { (nonce: String, merchantIdentifier: String) async throws -> String in
      guard let bytes = Data(base64Encoded: nonce) else { throw DeviceKeyError.failed("The request could not be read.") }
      do {
        return try await DigitalID.present(nonce: bytes, merchantIdentifier: merchantIdentifier).base64EncodedString()
      } catch DeviceKeyError.cancelled {
        throw Exception(name: "WalletCancelled", description: "Nothing was shared.", code: "ERR_WALLET_CANCELLED")
      } catch DeviceKeyError.noID {
        throw Exception(name: "WalletNoID", description: "There is no ID in Wallet to share.", code: "ERR_WALLET_NO_ID")
      }
    }

    View(WalletButtonView.self) {
      Events("onPress")
      Prop("label") { (view: WalletButtonView, value: String) in view.label = value }
      Prop("outline") { (view: WalletButtonView, value: Bool) in view.outline = value }
      Prop("cornerRadius") { (view: WalletButtonView, value: Double) in view.cornerRadius = value }
    }

    View(CaptureView.self) {
      Events("onText", "onFace", "onState")
      Prop("mode") { (view: CaptureView, value: String) in view.mode = value }
      Prop("active") { (view: CaptureView, value: Bool) in view.active = value }
      AsyncFunction("capture") { (view: CaptureView) -> String in
        try view.capture()
      }
    }

    AsyncFunction("faceLiveness") { (sessionId: String, region: String, accessKeyId: String, secretAccessKey: String, sessionToken: String, expiresAt: String) async -> String in
      await FaceLivenessCheck.run(sessionId: sessionId, region: region, accessKeyId: accessKeyId, secretAccessKey: secretAccessKey, sessionToken: sessionToken, expiresAt: expiresAt)
    }

    AsyncFunction("assertPasskey") { (relyingParty: String, challenge: String, allowed: [String], verification: String, salt: String?) async throws -> [String: String] in
      do {
        return try await Passkey.assert(relyingParty: relyingParty, challenge: challenge, allowed: allowed, verification: verification, salt: salt)
      } catch DeviceKeyError.cancelled {
        throw Exception(name: "PasskeyCancelled", description: "No passkey was used.", code: "ERR_PASSKEY_CANCELLED")
      }
    }

    AsyncFunction("createPasskey") { (relyingParty: String, challenge: String, userID: String, name: String, excluded: [String], verification: String, salt: String?) async throws -> [String: String] in
      do {
        return try await Passkey.create(relyingParty: relyingParty, challenge: challenge, userID: userID, name: name, excluded: excluded, verification: verification, salt: salt)
      } catch DeviceKeyError.cancelled {
        throw Exception(name: "PasskeyCancelled", description: "No passkey was made.", code: "ERR_PASSKEY_CANCELLED")
      }
    }

    AsyncFunction("enrolAttestation") { (clientDataHash: String) async throws -> [String: Any] in
      guard let hash = Data(base64Encoded: clientDataHash) else { throw DeviceKeyError.failed("The request could not be read.") }
      let made = try await AppAttest.enrol(clientDataHash: hash)
      return ["keyId": made.keyId, "attestation": made.attestation.base64EncodedString()]
    }

    AsyncFunction("assertAttestation") { (keyId: String, clientData: String) async throws -> String in
      guard let bytes = Data(base64Encoded: clientData) else { throw DeviceKeyError.failed("The request could not be read.") }
      return try await AppAttest.assert(keyId: keyId, clientData: bytes).base64EncodedString()
    }
  }
}
