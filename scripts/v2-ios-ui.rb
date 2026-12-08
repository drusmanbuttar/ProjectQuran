# Create a test-only scheme on the disposable simulator runner.
require 'xcodeproj'
project = Xcodeproj::Project.open('ios/App/App.xcodeproj')
app = project.targets.find { |t| t.name == 'App' }
tests = project.new_target(:ui_test_bundle, 'ReaderLinkTests', :ios, '17.0')
tests.add_dependency(app)
tests.build_configurations.each do |config|
  config.build_settings.update({
    'PRODUCT_NAME'=>'ReaderLinkTests', 'PRODUCT_MODULE_NAME'=>'ReaderLinkTests',
    'EXECUTABLE_NAME'=>'ReaderLinkTests', 'CODE_SIGN_STYLE'=>'Automatic',
    'PRODUCT_BUNDLE_IDENTIFIER'=>'com.drusmanbuttar.projectquran.linktests',
    'GENERATE_INFOPLIST_FILE'=>'YES', 'SWIFT_VERSION'=>'5.0',
    'TEST_TARGET_NAME'=>'App', 'TARGETED_DEVICE_FAMILY'=>'1,2'
  })
end
tests.add_file_references([project.main_group.new_file('ReaderLinkTests.swift')])
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(app)
scheme.add_test_target(tests)
scheme.set_launch_target(app)
scheme.save_as(project.path, 'ReaderLinkChecks', true)
