import Foundation

struct Failure: Error { let name: String }

func b64(_ url: String) -> String {
  var s = url.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
  while s.count % 4 != 0 { s += "=" }
  return s
}

func url(_ standard: String) -> String {
  standard.replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
}

func point(_ jwk: [String: Any]) -> String {
  (Data([4]) + Data(base64Encoded: b64(jwk["x"] as! String))! + Data(base64Encoded: b64(jwk["y"] as! String))!).base64EncodedString()
}

func text(_ value: String) -> String { Data(value.utf8).base64EncodedString() }

@main
enum MailVectors {
  static func main() throws {
    let path = CommandLine.arguments.dropFirst().first ?? "vectors.json"
    let v = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: path))) as! [String: Any]
    let keys = v["keys"] as! [String: [String: Any]]
    let envelope = v["envelope"] as! [String: Any]
    let sealed = envelope["sealed"] as! [String: Any]
    let context = envelope["context"] as! [String: Any]
    let note = v["note"] as! [String: Any]
    let signedNote = note["signed"] as! [String: Any]
    let file = v["file"] as! [String: Any]
    let digest = v["digest"] as! [String: Any]
    let about = ["login-notify/1", context["agency"], context["recipient"], context["category"], context["template"], context["device"]].map { $0 as! String }.joined(separator: "\n")
    let signedBytes = [about, sealed["epk"], sealed["salt"], sealed["iv"], sealed["ct"]].map { $0 as! String }.joined(separator: "\n")
    let signer = point(keys["signer"]!)
    let scalar = { (name: String) in b64(keys[name]!["d"] as! String) }
    var results: [(String, Bool)] = []
    func check(_ name: String, _ work: () throws -> Bool) { results.append((name, (try? work()) ?? false)) }

    check("SHA-256") { url(try Mail.sha256(text(digest["of"] as! String))) == digest["sha256"] as! String }
    check("a note signed by the service verifies") { Mail.verify(point: signer, signature: b64(signedNote["sig"] as! String), data: text("login-notify-note/1\n" + (note["canonical"] as! String))) }
    check("a changed note does not verify") { !Mail.verify(point: signer, signature: b64(signedNote["sig"] as! String), data: text("login-notify-note/1\n" + (note["canonical"] as! String) + " ")) }
    check("the envelope's signature verifies") { Mail.verify(point: signer, signature: b64(sealed["sig"] as! String), data: text(signedBytes)) }
    check("key agreement gives the same secret") { url(try Mail.agree(scalar: scalar("recipient"), peer: b64(sealed["epk"] as! String))) == envelope["secret"] as! String }
    check("the ephemeral key gives the same point and secret") {
      let once = try Mail.once(peer: point(keys["recipient"]!), scalar: scalar("once"))
      let same = url(once["epk"]!) == sealed["epk"] as! String
      return same && url(once["secret"]!) == envelope["secret"] as! String
    }
    check("HKDF gives the same content key") { url(try Mail.derive(secret: b64(envelope["secret"] as! String), salt: b64(envelope["salt"] as! String), info: text(about))) == envelope["key"] as! String }
    check("AES-GCM seals to the same bytes") {
      let plain = try Mail.unlock(key: b64(envelope["key"] as! String), iv: b64(envelope["iv"] as! String), aad: text(about), sealed: b64(sealed["ct"] as! String))
      return url(try Mail.lock(key: b64(envelope["key"] as! String), iv: b64(envelope["iv"] as! String), aad: text(about), plain: plain)) == sealed["ct"] as! String
    }
    check("the envelope opens to the signed note") {
      let plain = Data(base64Encoded: try Mail.unlock(key: b64(envelope["key"] as! String), iv: b64(envelope["iv"] as! String), aad: text(about), sealed: b64(sealed["ct"] as! String)))!
      let opened = try JSONSerialization.jsonObject(with: plain) as! [String: Any]
      return opened["sig"] as! String == signedNote["sig"] as! String
    }
    check("a changed envelope is refused") {
      var bytes = Data(base64Encoded: b64(sealed["ct"] as! String))!
      bytes[0] ^= 1
      return (try? Mail.unlock(key: b64(envelope["key"] as! String), iv: b64(envelope["iv"] as! String), aad: text(about), sealed: bytes.base64EncodedString())) == nil
    }
    check("another context is refused") { (try? Mail.unlock(key: b64(envelope["key"] as! String), iv: b64(envelope["iv"] as! String), aad: text(about + "x"), sealed: b64(sealed["ct"] as! String))) == nil }
    check("a file seals to the same bytes and hash") {
      let ct = try Mail.lock(key: b64(file["key"] as! String), iv: b64(file["iv"] as! String), aad: nil, plain: b64(file["plain"] as! String))
      let hash = try Mail.sha256(b64(file["plain"] as! String))
      return url(ct) == file["ct"] as! String && url(hash) == file["sha256"] as! String
    }
    check("a note signed here verifies, and not under another key") {
      let made = try Mail.sign(scalar: scalar("signer"), data: text("again"))
      return Mail.verify(point: signer, signature: made, data: text("again")) && !Mail.verify(point: point(keys["recipient"]!), signature: made, data: text("again"))
    }
    var keychain = "not run"
    do {
      let made = try Mail.make()
      let mark = try Mail.sign(scalar: nil, data: text("kept"))
      let once = try Mail.once(peer: made["box"]!, scalar: nil)
      let same = try Mail.agree(scalar: nil, peer: once["epk"]!) == once["secret"]!
      keychain = Mail.verify(point: made["pen"]!, signature: mark, data: text("kept")) && same ? "passed" : "FAILED"
      Mail.forget()
      if (try? Mail.sign(scalar: nil, data: text("kept"))) != nil { keychain = "FAILED: a forgotten key still signs" }
    } catch {
      keychain = "unavailable to a command-line program (\(error.localizedDescription))"
    }
    for (name, ok) in results { print("\(ok ? "Pass" : "FAIL"): \(name)") }
    print("Keychain round trip: \(keychain)")
    let failed = results.filter { !$0.1 }.count
    print("\(results.count - failed) passed, \(failed) failed")
    if failed > 0 || keychain.hasPrefix("FAILED") { exit(1) }
  }
}
