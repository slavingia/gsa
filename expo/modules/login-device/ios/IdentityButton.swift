import PassKit
import UIKit

enum IdentityButton {
  static func label(_ name: String) -> PKIdentityButton.Label {
    switch name {
    case "verifyIdentity": return .verifyIdentity
    case "verifyAge": return .verifyAge
    case "continue": return .continue
    default: return .verify
    }
  }

  static func make(label name: String, outline: Bool, cornerRadius: CGFloat) -> PKIdentityButton {
    let button = PKIdentityButton(label: label(name), style: outline ? .blackOutline : .black)
    button.cornerRadius = cornerRadius
    return button
  }
}
