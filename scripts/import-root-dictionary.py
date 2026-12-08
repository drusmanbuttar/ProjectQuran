"""Extract standalone, editable GPL dictionary data at a verified revision. No executable upstream code."""
from pathlib import Path
import hashlib,json,sys,subprocess,re
repo=Path(sys.argv[1])
rev='699102a7faa3d8938331d3630763a5f3202211a8'
assert subprocess.check_output(['git','-C',str(repo),'rev-parse','HEAD'],text=True).strip()==rev
checks=(repo/'data/checksums.sha256').read_bytes()
assert hashlib.sha256(checks).hexdigest()=='2681142f88a5ed7c09ebd9606df2a0c094b55710ed6bed021b782eb42cb9300e'
out=Path('dist')
roots={}
for line in checks.decode().splitlines():
    sha,name=line.split('  ',1)
    if not name.startswith('data/roots/'):continue
    assert Path(name).parent==Path('data/roots')
    raw=(repo/name).read_bytes()
    assert hashlib.sha256(raw).hexdigest()==sha
    row=json.loads(raw)
    code=row['root']
    idea=row['root_idea']
    assert code not in roots and idea['summary'].strip()
    # Do not imply a root-wide derivation where the source does not establish one.
    summary=idea['summary'] if idea['source_refs'] else ''
    forms=[]
    for form in row['quranic_forms']:
        for sense in form['senses']:
            if not sense['source_refs']: continue
            forms.append([form['headword_arabic'],sense['definition'],sense['source_refs']])
    roots[code]=dict(ar=row['arabic'],summary=summary,refs=idea['source_refs'],forms=forms,file=Path(name).name)
assert len(roots)==1642
assert set(roots)==set(re.findall(r'ROOT:([^|\s]+)',(out/'quranic-corpus-morphology-0.4.txt').read_text()))
result=json.dumps(roots,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
(out/'root-dictionary.json').write_text(result)
notice='''Pocket Quran · Quran Roots Dictionary · 8 December 2026
Quran Roots Dictionary Project v0.1.0 (9 September 2026)
https://github.com/kwanite/quran-roots-dictionary/tree/'''+rev+'''
Dictionary data only. GPL-3.0-only for project-owned text. No warranty.
Pocket Quran selected the source-backed summaries and form definitions, with their
evidence identifiers, and indexed them by exact Corpus root code. No definition
was rewritten. Unestablished derivations are omitted. Quranics glosses appear
separately. The complete editable extract and this notice ship with the reader.
The source revision and conversion script are available at
https://github.com/drusmanbuttar/ProjectQuran/blob/feature/pocket-quran-v2/scripts/import-root-dictionary.py
'''
for file in ['NOTICE','THIRD_PARTY_NOTICES.md','data/DATA_LICENSE.md','LICENSE_SCOPE.md','LICENSE']:
    notice+='\n\n'+file+'\n'+(repo/file).read_text()
(out/'ROOT-LICENSE.txt').write_text(notice)
print('Entries',len(roots),'named forms and senses',sum(len(x['forms']) for x in roots.values()),'gloss only',[k for k,v in roots.items() if not v['summary'] and not v['forms']])
