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
  DEVELOPMENT_TEAM="$APPLE_TEAM_ID" CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" clean archive
# Avoid requesting a development certificate on disposable CI hosts. Mark the
# intermediate archive with the requested domains so cloud export retains them.
# Only the verified Apple Distribution export may leave the runner.
archiveApp="$RUNNER_TEMP/Quran.xcarchive/Products/Applications/App.app"
codesign --force --sign - --timestamp=none --generate-entitlement-der \
  --entitlements ios/App/App/App.entitlements "$archiveApp"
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
# Retry Apple provisioning timeouts in a fresh output folder without rebuilding the archive.
for attempt in 1 2 3; do
  export_dir="$RUNNER_TEMP/export-$attempt"
  if xcodebuild -exportArchive -archivePath "$RUNNER_TEMP/Quran.xcarchive" -exportPath "$export_dir" -exportOptionsPlist "$RUNNER_TEMP/Export.plist" -allowProvisioningUpdates -authenticationKeyPath "$key" -authenticationKeyID "$API_KEY_ID" -authenticationKeyIssuerID "$API_ISSUER_ID" 2>&1 | tee "$RUNNER_TEMP/export-$attempt.log"; then
    break
  fi
  if [[ "$attempt" == 3 ]] || ! grep -Eiq 'timed out|temporarily unavailable|network connection was lost' "$RUNNER_TEMP/export-$attempt.log"; then
    exit 70
  fi
  sleep $((15 * attempt))
done
ipa=("$export_dir"/*.ipa)
test "${#ipa[@]}" = 1
python3 scripts/verify-store-package.py "${ipa[0]}"
ditto -x -k "${ipa[0]}" "$RUNNER_TEMP/verify"
app=("$RUNNER_TEMP"/verify/Payload/*.app)
codesign --verify --deep --strict "${app[0]}"
codesign -dvvv "${app[0]}" 2> "$RUNNER_TEMP/identity.txt"
grep -Eq "^Authority=(Apple Distribution|iPhone Distribution):" "$RUNNER_TEMP/identity.txt"
security cms -D -i "${app[0]}/embedded.mobileprovision" -o "$RUNNER_TEMP/profile.plist"
codesign -d --entitlements :- "${app[0]}" > "$RUNNER_TEMP/entitlements.plist"
python3 - "$RUNNER_TEMP/entitlements.plist" "${app[0]}/Info.plist" <<'PY'
import os,sys,plistlib,json
ent,info=[plistlib.load(open(p,'rb')) for p in sys.argv[1:]]
profile=plistlib.load(open(os.environ['RUNNER_TEMP']+'/profile.plist','rb'))
assert not profile.get('ProvisionedDevices') and not profile.get('ProvisionsAllDevices')
assert profile['Entitlements']['application-identifier']==ent['application-identifier']
assert profile['Entitlements'].get('com.apple.developer.associated-domains')
assert not profile['Entitlements'].get('get-task-allow')
print('Verified distribution identity and App Store profile with Associated Domains.')
ids=json.load(open('signing-review/apple-app-site-association'))['applinks']['details'][0]['appIDs']
assert ent['application-identifier'] in ids
assert 'applinks:usmanbuttar.com' in ent['com.apple.developer.associated-domains']
assert not ent.get('get-task-allow',False)
assert info['CFBundleShortVersionString']=='2.0.1' and str(info['CFBundleVersion'])=='36'
print('Verified signed application identifier, associated domain, production entitlement and build.')
PY
"$(brew --prefix openssl@3)/bin/openssl" cms -encrypt -binary -aes-256-cbc -in "${ipa[0]}" -outform DER -out "$RUNNER_TEMP/PocketQuran.ipa.enc" signing-review/build-recipient.pem
