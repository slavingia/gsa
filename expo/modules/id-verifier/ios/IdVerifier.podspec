Pod::Spec.new do |s|
  s.name           = 'IdVerifier'
  s.version        = '1.0.0'
  s.summary        = 'Checks a mobile ID with ProximityReader, Display Only'
  s.description    = 'Starts a ProximityReader mobile document display request and reports only the outcome.'
  s.author         = ''
  s.homepage       = 'https://github.com/slavingia/gsa'
  s.license        = 'MIT'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.weak_frameworks = 'ProximityReader'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.{h,m,mm,swift}'
end
