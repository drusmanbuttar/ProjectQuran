"""Verify the four translations and both commentaries against publisher downloads.

Run from the repository root. An optional directory can supply pre-downloaded
source files. A fresh run holds remote responses in memory only.
"""
import gzip,html,json,re,sqlite3,subprocess,sys,zipfile
from io import BytesIO
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
source=Path(sys.argv[1]) if len(sys.argv)>1 else None
def get(name,url):
    if source:return (source/name).read_bytes()
    return subprocess.check_output(['curl','--fail','--silent','--show-error','--retry','2','--max-time','90',url])
def read(name):return json.loads(Path('dist',name+'.json').read_text())
def indexed(name):
    return {f'{s}:{r["verse"]}':r for s,rows in read(name).items() if s.isdigit() for r in rows}
pack={e['id']:e for e in read('study-pack')['editions']}
refs=set(indexed('arabic'))
assert len(refs)==6236
english=indexed('english')
pick=json.loads(get('pq-pick','https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/eng-mohammedmarmadu.json'))['quran']
assert len(pick)==6236 and {f'{r["chapter"]}:{r["verse"]}':r for r in pick}==english
print('PASS: Pickthall, 6,236 exact records')
urdu=indexed('urdu')
def verify(name,rows):
    seen=set()
    for s,a,text,note in rows:
        key=f'{s}:{a}'
        assert key in refs and key not in seen,key
        seen.add(key)
        if name=='urdu_junagarhi':
            app,foot=urdu[key]['text'],urdu[key].get('footnotes')
        else:
            edition=pack[name.replace('_','-')]
            app,foot=edition['verses'][key],edition['notes'].get(key)
        assert (text,note or '')==(app,foot or ''),(name,key)
    assert seen==refs
    print('PASS:',name,'6,236 exact texts and notes',flush=True)
for name in ('urdu_junagarhi','arabic_moyassar','english_rwwad'):
    archive=get(name+'.zip','https://quranenc.com/downloads/sqlite/'+name+'.zip')
    with zipfile.ZipFile(BytesIO(archive)) as z,sqlite3.connect(':memory:') as db:
        db.deserialize(z.read(name+'.sqlite'))
        db.execute('PRAGMA trusted_schema=OFF')
        db.execute('PRAGMA query_only=ON')
        verify(name,db.execute('SELECT sura,aya,translation,footnotes FROM translations'))
def chapter(s):
    return json.loads(get('pq-luqman-'+str(s),'https://quranenc.com/api/v1/translation/sura/urdu_luqman/'+str(s)))['result']
with ThreadPoolExecutor(4) as pool:
    verify('urdu_luqman',((a['sura'],a['aya'],a['translation'],a['footnotes']) for rows in pool.map(chapter,range(1,115)) for a in rows))
jalalayn=json.loads(gzip.decompress(get('qjal','https://api.quranpedia.net/dumps/tafsir-book-272.json.gz')))
def plain(a):
    text=' '.join(n['text'] for n in a['content'] if n.get('text'))
    return ' '.join(html.unescape(re.sub('<[^>]*>','',text)).split())
edition={f"{a['surah']}:{a['ayah']}":plain(a) for a in jalalayn['ayahs']}
assert len(edition)==6224 and set(edition)<=refs
assert edition=={key:' '.join(t.split()) for key,t in pack['jalalayn']['verses'].items()}
print('PASS: Jalalayn, 6,224 entries after markup removal and whitespace comparison')
print('Source lacks standalone entries at',', '.join(sorted(refs-set(edition))))
