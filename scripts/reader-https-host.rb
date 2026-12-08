# Create a temporary hosted XCTest bundle only in the test runner checkout.
require 'xcodeproj'
project = Xcodeproj::Project.open('ios/App/App.xcodeproj')
app = project.targets.find { |t| t.name == 'App' }
tests = project.new_target(:unit_test_bundle, 'ReaderHTTPSChecks', :ios, '17.0')
tests.add_dependency(app)
tests.build_configurations.each do |config|
  config.build_settings.update({
    'PRODUCT_NAME'=>'ReaderHTTPSChecks', 'PRODUCT_MODULE_NAME'=>'ReaderHTTPSChecks',
    'EXECUTABLE_NAME'=>'ReaderHTTPSChecks', 'CODE_SIGN_STYLE'=>'Automatic',
    'PRODUCT_BUNDLE_IDENTIFIER'=>'com.drusmanbuttar.projectquran.httpstests',
    'GENERATE_INFOPLIST_FILE'=>'YES', 'SWIFT_VERSION'=>'5.0',
    'TEST_HOST'=>'$(BUILT_PRODUCTS_DIR)/App.app/App', 'BUNDLE_LOADER'=>'$(TEST_HOST)',
    'TARGETED_DEVICE_FAMILY'=>'1,2'
  })
end
tests.add_file_references([project.main_group.new_file('ReaderHTTPSChecks.swift')])
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(app)
scheme.add_test_target(tests)
scheme.set_launch_target(app)
scheme.save_as(project.path, 'ReaderHTTPSChecks', true)
