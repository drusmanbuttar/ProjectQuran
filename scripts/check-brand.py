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
# Store listing titles and installed labels have separate release paths.
store_title='Pocket Quran: Read & Listen'
listing=json.loads(Path('APP_STORE_URLS.json').read_text())
assert listing['app']==store_title and listing['installed_display_name']==name
assert Path('APP_STORE_URLS.md').read_text().startswith('# '+store_title+' —')
for doc in ['APP_STORE_SUBMISSION.md','GOOGLE_PLAY_SUBMISSION.md']:
    lines=Path(doc).read_text().splitlines()
    for field,expected in [('App name',store_title),('Installed display name',name)]:
        entries=[s.split(': ',1)[1].strip('*') for s in lines if s.startswith('- '+field+': ')]
        assert entries==[expected], (doc,field)
print('PASS: both store title records, both installed labels and unchanged app IDs.')

# Payment-free across all reader surfaces and native bridges.
import re
for root in (Path('dist'),Path('ios/App/App'),android,Path('android/app/build.gradle')):
    for f in ([root] if root.is_file() else root.rglob('*')):
        if f.suffix in {'.html','.js','.css','.swift','.java','.kt','.xml','.gradle'}:
            assert f.name not in ('tip.js','tip.css'), f
            assert not re.search(r'open-tip|QuranTip|support\.tip|tip-dialog|data-tip-buy|import StoreKit|billingclient|com\.android\.vending\.BILLING|\.purchase\(',f.read_text(),re.I), f
print('PASS: no known tip controls, purchase bridge or billing integrations')
