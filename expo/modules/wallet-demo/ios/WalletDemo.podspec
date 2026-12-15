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
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '*.swift'
end
