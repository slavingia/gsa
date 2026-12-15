Pod::Spec.new do |s|
  s.name = 'WalletDemo'
  s.version = '1.0.0'
  s.summary = 'Local, paired sign-in and income proof for the wallet concept simulator'
  s.homepage = 'https://github.com/slavingia/gsa'
  s.author = 'Sahil Lavingia'
  s.source = { git: 'https://github.com/slavingia/gsa.git' }
  s.platform = :ios, '16.4'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  # The demo keys compile for a simulator. A phone build includes them only when asked for by name.
  device = ENV['WALLET_DEMO_DEVICE'] == '1'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }.merge(
    device ? { 'SWIFT_ACTIVE_COMPILATION_CONDITIONS' => '$(inherited) WALLET_DEMO_DEVICE' } : {}
  )
  s.source_files = '*.swift'
end
