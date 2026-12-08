"""Independently reconstruct both offline scripts. No Quran Foundation API data is an input."""
import ast, hashlib, gzip, json, re, sys, unicodedata
from pathlib import Path
from urllib.request import urlopen
base='https://raw.githubusercontent.com/DigitalKhatt/digitalkhatt-js/be4e771fe0fd664042c11cc48c0b846e0e548a9b/apps/site-angular/src/'
def get(index,url):
    return Path(sys.argv[index]).read_bytes() if len(sys.argv)>index else urlopen(url,timeout=90).read()
def sha(b):return hashlib.sha256(b).hexdigest()
ipt=get(1,base+'app/services/quran_text_indopak_15.ts')
font=get(2,base+'assets/fonts/opentype/DigitalKhattIndoPak-VF.woff2')
assert sha(ipt)=='35310a914f08379e370592d5d28ecae6224bba570cda1e97bab093d23f4cd3df'
assert font==Path('dist/fonts/IndoPak.woff2').read_bytes()
pages=ast.literal_eval(ipt.decode().split('=',1)[1].split('export')[0].strip())
lines=[line for page in pages for line in page]
assert sum(line.startswith('سُورَةُ') for line in lines)==114
openings=[line[:-2] for line in lines if line.endswith(' ۝')]
assert len(openings)==113 and len(set(openings))==1
stream=' '.join(line for line in lines if not line.startswith('سُورَةُ') and not line.endswith(' ۝')).replace('\u034f','')
indopak={'1:1':openings[0]}
pos=0
s=1
last=0
for mark in re.finditer(r'[۝\u202e]([٠-٩]+)([^\s]*)',stream):
    n=int(mark[1])
    if n==1 and pos:
        s+=1
        last=0
    assert n==last+1
    last=n
    ref=f'{s}:{n if s>1 else min(7,n+1)}'
    line=unicodedata.normalize('NFC',' '.join(stream[pos:mark.start()].split())+mark[2])
    pos=mark.end()
    indopak[ref]=(indopak.get(ref,'')+' '+line).strip()
assert s==114 and not stream[pos:].strip() and len(indopak)==6236
edition=next(e for e in json.loads(Path('dist/study-pack.json').read_text())['editions'] if e['id']=='indopak')
assert indopak==edition['verses']
print('PASS: DigitalKhatt 15-line source, 610 pages, 114 headings, 6,236 references, byte-exact font.')
# Output encoding for Uthmanic Hafs v18. Never apply these mappings to user text,
# other sources or new revisions without explicit review of the source differences.
raw=get(3,'https://api.quranpedia.net/dumps/mushafs-2.json.gz')
src=json.loads(gzip.decompress(raw))
assert src['data']['id']==2 and src['license']['version']=='2026-12-07', 'Review the new Quranpedia revision'
def hafs18(s,v,t):
    t=t.translate(str.maketrans('ࣰࣱࣲ','ٖٗٞ'))
    t=re.sub(r'(?<!\S)كَلَّا','كـَلَّا',t)
    if (s,v) in {(17,109),(19,58),(22,18),(22,77),(25,60),(32,15),(38,24),(41,38),(84,21)}:
        t=t.replace('۩',' ۩')
    if (s,v)==(15,7):t=t.replace('لَّوۡمَا','لَّوۡ مَا')
    if (s,v)==(11,41):t=t.replace('ٜ','۪')
    if (s,v)==(35,43):t=t.replace('يـُٔ','ئُ')
    if (s,v)==(52,37):t=t.replace('ۣ','ۜ')
    return t
records={}
for s,surah in enumerate(src['data']['surahs'],1):
    assert surah['id']==s
    for v,row in enumerate(surah['ayahs'],1):
        assert int(row['surah'])==s and row['number']==v and row['number_in_hafs']==[v]
        records[f'{s}:{v}']=hafs18(s,v,row['text'])
assert len(records)==6236 and len(src['data']['surahs'])==114
# Independent approved digest, checked BEFORE opening the installed reader file.
assert sha(json.dumps(records,ensure_ascii=False,separators=(',',':')).encode())=='b49b11a10fd0b24b79d3af2d89aa72a1427c79ccd46e98a86797b233390d5c0b'
bundle=json.loads(Path('dist/arabic.json').read_text())
assert records=={f'{s}:{r["verse"]}':r['text'] for s,rows in bundle.items() if s.isdigit() for r in rows}
print('PASS: independent Quranpedia.net Mushaf 2 source, 6,236 exact reader strings after documented v18 typography conversion.')
