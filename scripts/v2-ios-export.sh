#!/bin/bash
set -euo pipefail
umask 077
: "${RUNNER_TEMP:?}" "${KEY_DATA:?}" "${API_KEY_ID:?}" "${API_ISSUER_ID:?}" "${APPLE_TEAM_ID:?}"
key="$RUNNER_TEMP/AuthKey_$API_KEY_ID.p8"
trap 'rm -f "$key"' EXIT
printf '%s' "$KEY_DATA" > "$key"
unset KEY_DATA
xcodebuild -version
xcodebuild -quiet -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$RUNNER_TEMP/Quran.xcarchive" \
  DEVELOPMENT_TEAM="$APPLE_TEAM_ID" CODE_SIGN_STYLE=Automatic \
  -allowProvisioningUpdates -authenticationKeyPath "$key" \
  -authenticationKeyID "$API_KEY_ID" -authenticationKeyIssuerID "$API_ISSUER_ID" clean archive
codesign -d --entitlements :- "$RUNNER_TEMP/Quran.xcarchive/Products/Applications/App.app" > "$RUNNER_TEMP/archive-entitlements.plist"
python3 - "$RUNNER_TEMP/archive-entitlements.plist" <<'PYEND'
import sys,plistlib
ent=plistlib.load(open(sys.argv[1],'rb'))
assert 'applinks:usmanbuttar.com' in ent.get('com.apple.developer.associated-domains',[]), 'Missing Associated Domains in archive'
PYEND
python3 - <<'PY'
import os,plistlib
opts=dict(method='app-store-connect',destination='export',signingStyle='automatic',teamID=os.environ['APPLE_TEAM_ID'],uploadSymbols=False,manageAppVersionAndBuildNumber=False)
with open(os.environ['RUNNER_TEMP']+'/Export.plist','wb') as f: plistlib.dump(opts,f)
PY
xcodebuild -exportArchive -archivePath "$RUNNER_TEMP/Quran.xcarchive" -exportPath "$RUNNER_TEMP/export" -exportOptionsPlist "$RUNNER_TEMP/Export.plist" -allowProvisioningUpdates -authenticationKeyPath "$key" -authenticationKeyID "$API_KEY_ID" -authenticationKeyIssuerID "$API_ISSUER_ID"
ipa=("$RUNNER_TEMP"/export/*.ipa)
test "${#ipa[@]}" = 1
python3 scripts/verify-store-package.py "${ipa[0]}"
ditto -x -k "${ipa[0]}" "$RUNNER_TEMP/verify"
app=("$RUNNER_TEMP"/verify/Payload/*.app)
codesign --verify --deep --strict "${app[0]}"
codesign -d --entitlements :- "${app[0]}" > "$RUNNER_TEMP/entitlements.plist"
python3 - "$RUNNER_TEMP/entitlements.plist" "${app[0]}/Info.plist" <<'PY'
import sys,plistlib,json
ent,info=[plistlib.load(open(p,'rb')) for p in sys.argv[1:]]
ids=json.load(open('signing-review/apple-app-site-association'))['applinks']['details'][0]['appIDs']
assert ent['application-identifier'] in ids
assert 'applinks:usmanbuttar.com' in ent['com.apple.developer.associated-domains']
assert not ent.get('get-task-allow',False)
assert info['CFBundleShortVersionString']=='2.0.0' and str(info['CFBundleVersion'])=='29'
print('Verified signed application identifier, associated domain, production entitlement and build.')
PY
"$(brew --prefix openssl@3)/bin/openssl" cms -encrypt -binary -aes-256-cbc -in "${ipa[0]}" -outform DER -out "$RUNNER_TEMP/PocketQuran.ipa.enc" signing-review/build-recipient.pem
