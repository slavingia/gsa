import ExpoModulesCore
import PassKit
import UIKit

final class WalletButtonView: ExpoView {
  let onPress = EventDispatcher()
  private var button: PKIdentityButton?
  var label = "verify" { didSet { rebuild() } }
  var outline = true { didSet { rebuild() } }
  var cornerRadius: CGFloat = 14 { didSet { button?.cornerRadius = cornerRadius } }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    rebuild()
  }

  private func rebuild() {
    button?.removeFromSuperview()
    let next = IdentityButton.make(label: label, outline: outline, cornerRadius: cornerRadius)
    next.addTarget(self, action: #selector(pressed), for: .touchUpInside)
    addSubview(next)
    button = next
    setNeedsLayout()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    button?.frame = bounds
  }

  @objc private func pressed() {
    onPress()
  }
}
