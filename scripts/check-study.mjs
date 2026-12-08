import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ayahLink,bindAyahLinks,incomingAyah,parseCorpus,validateStudyPack,wordEntries} from '../dist/study-content.js';
import {appleFile,androidFile} from './association-audit.mjs';
const read=name=>readFileSync('dist/'+name,'utf8');
const refs=new Set(JSON.parse(read('metadata.json')).chapters.flatMap(c=>Array.from({length:c.total_verses},(_,i)=>c.id+':'+(i+1))));
assert.equal(refs.size,6236);
const {editions}=validateStudyPack(JSON.parse(read('study-pack.json')),refs);
for(const id of ['indopak','english-rwwad','urdu-luqman','arabic-moyassar','jalalayn']){
 const ed=editions.find(x=>x.id===id);
 assert.equal(Object.keys(ed.verses).length,id==='jalalayn'?6224:6236);
 if(id==='english-rwwad')assert.equal(Object.keys(ed.notes).length,2216);
 if(id==='indopak'){
   assert.ok(ed.verses['1:1'].startsWith('بِسْمِ') && ed.verses['1:7'].includes('غَيْرِ'));
   assert.ok(ed.verses['2:38'].includes('مِّنِّيْ'));
 }
}
const corpus=parseCorpus(read('quranic-corpus-morphology-0.4.txt'),refs);
const glosses=JSON.parse(read('glosses.json'));
let count=0,grammar=0;
for(const ref of refs){
 const entries=wordEntries(corpus.words.get(ref),glosses[ref]);
 count+=entries.length;
 for(const e of entries){assert.ok(e.label.every(t=>t.trim())); if(e.grammatical)grammar++;}
 assert.equal(incomingAyah(ayahLink(ref),refs),ref);
 assert.equal(incomingAyah('pocketquran://ayah/'+ref.replace(':','/'),refs),ref);
}
assert.deepEqual([count,grammar,corpus.roots.size],[77429,857,1642]);
for(const url of ['pocketquran://ayah/2/287','pocketquran://ayah/1/0','https://wrong.example/#ayah-2',ayahLink('2:38')+'x',ayahLink('1:2').replace('https:','http:'),null])assert.equal(incomingAyah(url,refs),'');
let receive;
const opened=[];
await bindAyahLinks({addListener:async(event,callback)=>{assert.equal(event,'appUrlOpen');receive=callback;},getLaunchUrl:async()=>({url:ayahLink('2:38')})},refs,ref=>opened.push(ref));
receive({url:'pocketquran://ayah/114/6'});
receive({url:ayahLink('1:8')});
assert.deepEqual(opened,['2:38','114:6']);
await bindAyahLinks({addListener:async(event,callback)=>callback({url:ayahLink('2:1')}),getLaunchUrl:async()=>({url:ayahLink('2:38')})},refs,ref=>opened.push(ref));
assert.equal(opened.at(-1),'2:1');
assert.deepEqual(appleFile('897KNU25PM'),JSON.parse(readFileSync('signing-review/apple-app-site-association')));
assert.throws(()=>androidFile(['invalid']));
assert.throws(()=>appleFile('wrong'));
assert.equal(androidFile(['AB'.repeat(32)])[0].target.sha256_cert_fingerprints[0].split(':').length,32);
console.log('PASS: complete study data, word coverage, root count, 12,472 URL round trips, cold and warm routing, registered Apple identifier.');
const {buildLexicon}=await import('../dist/study-content.js');
const defs=JSON.parse(read('root-dictionary.json'));
const lex=buildLexicon(corpus,defs,glosses);
assert.equal(lex.size,1642);
assert.equal(lex.get('علم').key,'Elm');
assert.match(lex.get('رحم').summary,/compassion/i);
assert.equal(lex.get('فاي').examples[0].ref,'2:249');
let senses=0, contextual=0;
for (const [root,entry] of lex) {
  if(!entry.summary&&!entry.forms.length)contextual++;
  if(entry.summary)assert.ok(entry.refs.length);
  for(const [headword,definition,sources] of entry.forms){
    assert.ok(headword.trim() && definition.trim() && sources.length);
    senses++;
  }
  for(const ex of entry.examples) {
    assert.ok(corpus.roots.get(root).has(ex.ref));
    assert.deepEqual(glosses[ex.ref][ex.number-1],[ex.en,ex.ur]);
  }
}
assert.equal(senses,6264);assert.equal(contextual,7);
assert.throws(()=>buildLexicon(corpus,{},glosses));
assert.deepEqual(JSON.parse(readFileSync('signing-review/assetlinks.json')),androidFile(['07:F7:5D:29:B5:B2:98:8E:E8:AA:57:60:F4:F8:18:FF:46:64:6F:91:F3:AB:75:3B:3C:69:25:CD:D5:BB:02:F3']));
console.log('PASS: 1,642 exact dictionary joins, 6,264 form senses, all bilingual citations and Play signing association.');
const {usageNotes}=await import('../dist/study-content.js');
for (const entry of lex.values()) {
  if (!entry.summary&&!entry.forms.length) {
    const [ref,n,definition]=usageNotes[entry.key];
    assert.ok(definition.trim() && corpus.words.get(ref).some(p=>p.word===n && p.rootCode===entry.key));
  }
}

import {graphNodes} from '../dist/graph.js';
const graphCheck=graphNodes(JSON.parse(read('arabic.json')));
assert.equal(new Set(graphCheck.map(n=>n.id)).size,81);
assert.deepEqual([0,1,2,3].map(g=>graphCheck.filter(n=>n.group===g).length),[6,30,25,20]);
for(const n of graphCheck){
 assert.ok(n.names.length===3 && n.names.every(x=>x?.trim()),n.id);
 assert.ok(n.verses.length && n.verses.every(v=>refs.has(v)),n.id);
}
assert.deepEqual(graphCheck.slice(0,6).flatMap(n=>n.verses),['4:135','4:58','2:282','83:1','83:2','83:3','42:38','99:7','99:8']);
