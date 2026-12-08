"""Check the authenticated QPC Hafs edition. Keep only digests."""
import base64,os
import csv
import hashlib
import json
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request,build_opener,HTTPRedirectHandler
from urllib.parse import urlencode

OUT = Path('edition-audit')
OUT.mkdir(exist_ok=True)
FONT = 'https://verses.quran.foundation/fonts/quran/hafs/uthmanic_hafs/UthmanicHafs1Ver18.woff2'
BASE='https://apis.quran.foundation/content/api/v4'
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

def authenticate():
    client,secret=os.getenv('QF_CLIENT_ID'),os.getenv('QF_CLIENT_SECRET')
    if not client or not secret:
        raise SystemExit('Missing production Quran Foundation credentials.')
    basic=base64.b64encode((client+':'+secret).encode()).decode()
    body=urlencode(dict(grant_type='client_credentials',scope=os.getenv('QF_SCOPES') or 'content.quran.read')).encode()
    req=Request('https://oauth2.quran.foundation/oauth2/token',data=body,headers={'Authorization':'Basic '+basic,'Content-Type':'application/x-www-form-urlencoded'})
    with build_opener(NoRedirect()).open(req,timeout=30) as r:
        token=json.load(r)['access_token']
    if not token: raise ValueError('No token')
    return {'x-client-id':client,'x-auth-token':token}
PARAMS = 'words=true&word_fields=text_qpc_hafs&per_page=50'
def get(url,auth=None):
    if auth and not url.startswith(BASE+"/"): raise ValueError("Invalid origin")
    for attempt in range(4):
        try:
            with build_opener(NoRedirect()).open(Request(url,headers=auth or {}),timeout=40) as r:
                return r.read()
        except (HTTPError, URLError) as e:
            if (isinstance(e, HTTPError) and e.code not in [429,500,502,503,504]) or attempt==3:
                raise
            time.sleep(min(25, int(e.headers.get('Retry-After', 2**attempt))) if isinstance(e, HTTPError) else 2**attempt)
def hashtext(t):
    return hashlib.sha256(t.encode('utf8')).hexdigest()
def bychapter(base, s, p, auth):
    return json.loads(get(f'{base}/verses/by_chapter/{s}?{PARAMS}&page={p}',auth))
def word_text(word):
    return word.get('text_qpc_hafs')
def extract(v):
    words=v['words']
    assert [w['position'] for w in words]==list(range(1,len(words)+1))
    assert words[-1]['char_type_name']=='end'
    assert all(w['char_type_name']=='word' and word_text(w) and word_text(w)==word_text(w).strip() for w in words[:-1])
    return ' '.join(word_text(w) for w in words[:-1])
def main():
    legacy=json.loads(Path('dist/arabic.json').read_text())
    base,auth=BASE,authenticate()
    sample=json.loads(get(f'{base}/verses/by_key/2:38?{PARAMS}',auth))['verse']
    assert sample['verse_key']=='2:38' and word_text(sample['words'][6])=='مِّنِّي'
    def chapter(s):
        n=len(legacy[str(s)])
        result={}
        for p in range(1,(n+49)//50+1):
            response=bychapter(base,s,p,auth)
            for v in response['verses']:
                key=f'{s}:{len(result)+1}'
                assert v['verse_key']==key and v['verse_number']==len(result)+1, (key,v['verse_key'])
                result[key]=extract(v)
        assert len(result)==n, (s,len(result),n)
        return result
    with ThreadPoolExecutor(max_workers=3) as pool:
        chapters=list(pool.map(chapter,range(1,115)))
    ref={k:t for ch in chapters for k,t in ch.items()}
    assert len(ref)==6236 and ref['2:38']==extract(sample)
    with (OUT/'comparison.csv').open('w',newline='') as out:
        rows=csv.writer(out)
        rows.writerow(['verse_key','app_sha256','qurancom_sha256','exact_match'])
        for k,t in ref.items():
            s,i=k.split(':')
            old=legacy[s][int(i)-1]['text']
            rows.writerow([k,hashtext(old),hashtext(t),int(old==t)])
    font=get(FONT)
    assert font[:4]==b'wOF2'
    metadata={'source':base,'fields':PARAMS,'font':FONT,'font_sha256':hashlib.sha256(font).hexdigest(),'references':len(ref),'qurancom_2_38_sha256':hashtext(ref['2:38'])}
    (OUT/'provenance.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2))
    print(metadata)
    assert all(legacy[k.split(':')[0]][int(k.split(':')[1])-1]['text']==t for k,t in ref.items()), 'QPC comparison failed'
    assert font==Path('dist/fonts/UthmanicHafs1Ver18.woff2').read_bytes(), 'Font mismatch'
if __name__=='__main__':
    main()

