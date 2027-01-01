// QuranEnc content is immutable, independently attributed, and separate from
// Quran Foundation's verified Arabic corpus. An invalid optional bundle never
// replaces the core reader or silently displays a different source.
export const ROWWAD = Object.freeze({
  key:'english_rwwad', title:'English Translation - Rowwad Translation Center',
  publisher:'Rowwad Translation Center', version:'1.0.22', language:'en', direction:'ltr',
  source:'QuranEnc.com', url:'https://quranenc.com/en/browse/english_rwwad'
});
export const JUNAGARHI = Object.freeze({
  key:'urdu_junagarhi', title:'Urdu Translation - Muhammad Junagarhi',
  publisher:'Muhammad Ibrahim Junagarhi; developed under the supervision of Rowwad Translation Center',
  version:'1.1.3',language:'ur',direction:'rtl',source:'QuranEnc.com',url:'https://quranenc.com/en/browse/urdu_junagarhi'
});
export const PICKTHALL = Object.freeze({
  key:'pickthall',title:'English · Marmaduke Pickthall (1930)',
  publisher:'Marmaduke Pickthall',language:'en',direction:'ltr'
});

export function verifyEdition(bundle, arabic, meta) {
  if(!bundle || bundle.edition?.version!==meta.version || bundle.edition?.title!==meta.title ||
     bundle.edition?.source!==meta.source || bundle.edition?.publisher!==meta.publisher ||
     bundle.edition?.language!==meta.language || bundle.edition?.direction!==meta.direction ||
     bundle.edition?.url!==meta.url || !bundle.verses) throw new Error('Edition identity mismatch');
  let count=0; const ids=new Set();
  if(Object.keys(bundle.verses).length!==114) throw new Error('Incomplete edition');
  for(let s=1;s<=114;s++){
    const rows=bundle.verses[s];
    if(!Array.isArray(rows)||rows.length!==arabic[s]?.length) throw new Error('Surah count mismatch');
    for(let v=1;v<=rows.length;v++){
      const r=rows[v-1];
      if(r.chapter!==s||r.verse!==v||!Number.isInteger(r.id)||ids.has(r.id)||
         typeof r.text!=='string'||!r.text.trim()||
         !(r.footnotes===null||typeof r.footnotes==='string'))throw new Error('Invalid edition record');
      ids.add(r.id);count++;
    }
  }
  if(count!==6236)throw new Error('Ayah count mismatch');
  return bundle.verses;
}
