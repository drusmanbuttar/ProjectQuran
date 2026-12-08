"""Verify exact user-approved display names and unchanged platform identifiers."""
import json
import plistlib
from pathlib import Path
import xml.etree.ElementTree as ET
name='Pocket Quran : Read and Listen'
app='com.drusmanbuttar.projectquran'
android=Path('android/app/src/main')
strings={n.get('name'):n.text for n in ET.parse(android/'res/values/strings.xml').findall('string')}
assert strings['app_name']==strings['title_activity_main']==name
assert strings['package_name']==app
manifest=ET.parse(android/'AndroidManifest.xml')
for tag in ['application','application/activity']:
    assert manifest.find(tag).get('{http://schemas.android.com/apk/res/android}label')=='@string/app_name'
ios=plistlib.loads(Path('ios/App/App/Info.plist').read_bytes())
assert ios['CFBundleDisplayName']==name
assert Path('ios/App/App.xcodeproj/project.pbxproj').read_text().count('PRODUCT_BUNDLE_IDENTIFIER = '+app+';')==2
config=json.loads(Path('capacitor.config.json').read_text())
assert config['appId']==app and config['appName']==name
assert json.loads(Path('dist/manifest.webmanifest').read_text())['name']==name
assert json.loads(Path('APP_STORE_URLS.json').read_text())['app']==name
for doc in ['APP_STORE_SUBMISSION.md','GOOGLE_PLAY_SUBMISSION.md']:
    line=next(s for s in Path(doc).read_text().splitlines() if s.startswith('- App name:'))
    assert line.split(': ',1)[1].strip('*')==name
print('PASS: matching native display names, metadata and app IDs. '+name)
