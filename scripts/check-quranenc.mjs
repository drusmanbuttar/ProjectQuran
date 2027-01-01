import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {ROWWAD,verifyEdition} from '../dist/quranenc.js';
const read=name=>fs.readFileSync(new URL('../dist/'+name,import.meta.url));
const meta=JSON.parse(read('sources.json'));
const arabic=JSON.parse(read('arabic.json'));
const rowwad=JSON.parse(read('quranenc/english_rwwad.json'));
const verified=verifyEdition(rowwad,arabic,ROWWAD);
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
for(const source of meta.quranenc_verified_editions)assert.equal(digest(read(source.file)),source.bundle_sha256,source.key);
const ur=JSON.parse(read('urdu.json'));
assert.equal(Object.keys(verified).length,114);
let count=0,note1=0,note2=0;
for(let s=1;s<=114;s++){
 assert.equal(verified[s].length,arabic[s].length);
 for(let v=1;v<=verified[s].length;v++){
  const row=verified[s][v-1],u=ur[s][v-1];assert.equal(row.chapter,s);assert.equal(row.verse,v);
  assert.equal(u.chapter,s);assert.equal(u.verse,v);count++;
  if(row.footnotes)note1++;if(u.footnotes)note2++;
 }
}
assert.deepEqual([count,note1,note2],[6236,2217,4813]);
const missing=structuredClone(rowwad);missing.verses['2'].pop();assert.throws(()=>verifyEdition(missing,arabic,ROWWAD));
const wrong=structuredClone(rowwad);wrong.verses['2'][0].verse=2;assert.throws(()=>verifyEdition(wrong,arabic,ROWWAD));
const duplicate=structuredClone(rowwad);duplicate.verses['2'][0].id=duplicate.verses['1'][0].id;assert.throws(()=>verifyEdition(duplicate,arabic,ROWWAD));
const corrupt=structuredClone(rowwad);corrupt.verses['1'][0].footnotes={unexpected:true};assert.throws(()=>verifyEdition(corrupt,arabic,ROWWAD));
assert.ok(read('sw.js').toString().includes('quranenc/english_rwwad.json'));
console.log('PASS: 6,236 edition records and 7,030 nonempty footnotes, pinned byte digests, malformed/missing edition refusal, offline precache file.');
