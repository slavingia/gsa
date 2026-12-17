Pod::Spec.new do |s|
  s.name           = 'LoginDevice'
  s.version        = '1.0.0'
  s.summary        = 'A sign-in key kept in the Secure Enclave, and App Attest'
  s.description    = 'Makes and uses a P-256 key that cannot leave the phone and needs a face or fingerprint, and attests the app with App Attest.'
  s.author         = ''
  s.homepage       = 'https://github.com/slavingia/gsa'
  s.license        = 'MIT'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Security', 'LocalAuthentication', 'DeviceCheck', 'CryptoKit', 'PassKit', 'UIKit', 'AVFoundation', 'Vision', 'CoreImage', 'AuthenticationServices'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.{h,m,mm,swift}'
  s.exclude_files = 'Tests/**/*'
end
