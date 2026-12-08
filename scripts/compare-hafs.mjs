// Read-only audit. Reuse the authenticated client and keep only digest pairs.
import {createHash} from 'node:crypto';
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const hash=value=>createHash('sha256').update(value).digest('hex');
export function extract(verse,key){
  const words=verse.words;
  assert.equal(verse.verse_key,key);
  assert.equal(verse.verse_number,Number(key.split(':')[1]));
  if(!Array.isArray(words)||words.length<2||words.at(-1).char_type_name!=='end'||
    words.some((w,i)=>w.position!==i+1))throw Error('Malformed positions at '+key);
  const text=words.slice(0,-1).map(w=>{
    if(w.char_type_name!=='word'||!w.text_qpc_hafs||w.text_qpc_hafs.trim()!==w.text_qpc_hafs)throw Error('Invalid word at '+key);
    return w.text_qpc_hafs;
  });
  if(key==='2:38'&&text[6]!=='مِّنِّي')throw Error('Unexpected seventh word at 2:38');
  return text.join(' ');
}
export async function compare(get){
  const ref=JSON.parse(readFileSync(new URL('../dist/arabic.json',import.meta.url)));
  const params='words=true&word_fields=text_qpc_hafs&per_page=50';
  const sample=extract((await get('verses/by_key/2:38?'+params)).verse,'2:38');
  const rows=['verse_key,app_sha256,qurancom_sha256,exact_match'],different=[];
  for(let s=1;s<=114;s++){
    let n=0;
    for(let page=1;page<=Math.ceil(ref[s].length/50);page++){
      const {verses}=await get('verses/by_chapter/'+s+'?'+params+'&page='+page);
      for(const v of verses){
        const key=s+':'+(++n), text=extract(v,key), local=ref[s][n-1].text;
        if(key==='2:38'&&sample!==text)throw Error('Inconsistent 2:38');
        if(text!==local)different.push(key);
        rows.push([key,hash(local),hash(text),Number(local===text)].join(','));
      }
    }
    assert.equal(n,ref[s].length);
  }
  assert.equal(rows.length,6237);
  mkdirSync('edition-audit',{recursive:true});
  writeFileSync('edition-audit/comparison.csv',rows.join('\n')+'\n');
  if(different.length)throw Error('Exact Hafs differences: '+different.length+' including '+different.slice(0,12).join(', '));
  console.log('All 6,236 QPC Hafs verse strings match exactly, including 2:38.');
  const font=await fetch('https://verses.quran.foundation/fonts/quran/hafs/uthmanic_hafs/UthmanicHafs1Ver18.woff2',{redirect:'error',signal:AbortSignal.timeout(45000)});
  if(!font.ok)throw Error('Font HTTP '+font.status);
  const bytes=Buffer.from(await font.arrayBuffer());
  if(!bytes.equals(readFileSync(new URL('../dist/fonts/UthmanicHafs1Ver18.woff2',import.meta.url))))throw Error('Hafs font mismatch');
  console.log('Hafs font byte match',hash(bytes));
}
