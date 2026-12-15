import ExpoModulesCore
import ProximityReader

public class IdVerifierModule: Module {
  private var held: Any?

  public func definition() -> ModuleDefinition {
    Name("IdVerifier")

    AsyncFunction("isSupported") { () -> Bool in
      if #available(iOS 17.0, *) {
        return MobileDocumentReader.isSupported
      }
      return false
    }

    AsyncFunction("checkAge") { (age: Int) async -> [String: String] in
      guard #available(iOS 17.0, *) else {
        return ["outcome": "error", "error": "notSupported"]
      }
      guard MobileDocumentReader.isSupported else {
        return ["outcome": "error", "error": "notSupported"]
      }
      do {
        let session: MobileDocumentReaderSession
        if let existing = self.held as? MobileDocumentReaderSession {
          session = existing
        } else {
          session = try await MobileDocumentReader().prepare()
          self.held = session
        }
        let request = MobileDriversLicenseDisplayRequest(
          elements: [.ageAtLeast(age)],
          options: MobileDriversLicenseDisplayRequest.Options(validationMode: .confirm)
        )
        let response = try await session.requestDocument(request)
        return ["outcome": String(describing: response.validationOutcome)]
      } catch let error as MobileDocumentReaderError {
        if case .sessionExpired = error {
          self.held = nil
        }
        return ["outcome": "error", "error": String(describing: error)]
      } catch {
        return ["outcome": "error", "error": "unknown"]
      }
    }
  }
}
