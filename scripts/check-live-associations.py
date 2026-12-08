"""Read-only check of the two deployed association files and platform caches."""
from pathlib import Path
from urllib.parse import urlencode
import json, subprocess
host='https://usmanbuttar.com'
def fetch(url,require_json=False):
    result=subprocess.run(['curl','--silent','--show-error','--max-time','35','--fail',
        '-w','\\n%{http_code}\\n%{content_type}',url],capture_output=True,check=True)
    body,status,content_type=result.stdout.rsplit(b'\n',2)
    assert status==b'200',status
    mime=content_type.split(b';')[0].lower()
    if require_json:assert mime==b'application/json',mime
    elif mime!=b'application/json':
        print('WARNING: origin serves the Apple file as',mime.decode(),flush=True)
    return json.loads(body)
for filename in ['assetlinks.json','apple-app-site-association']:
    expected=json.loads(Path('signing-review',filename).read_text())
    actual=fetch(host+'/.well-known/'+filename,filename=='assetlinks.json')
    if filename=='assetlinks.json':
        assert expected[0] in actual
        target=expected[0]['target']
        query=urlencode({'source.web.site':host,'relation':'delegate_permission/common.handle_all_urls',
                         'target.androidApp.packageName':target['package_name'],
                         'target.androidApp.certificate.sha256Fingerprint':target['sha256_cert_fingerprints'][0]})
        assert fetch('https://digitalassetlinks.googleapis.com/v1/assetlinks:check?'+query,True)['linked'] is True
    else:
        assert expected==actual==fetch('https://app-site-association.cdn-apple.com/a/v1/usmanbuttar.com',True)
    print('PASS: origin and platform association',filename,flush=True)
