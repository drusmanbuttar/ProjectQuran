import {check} from './check-quran-foundation.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const local=JSON.parse(readFileSync('dist/metadata.json'));
const env={QF_CLIENT_ID:'test',QF_CLIENT_SECRET:'fixture=/+'};
let invalid=false,missing=false,mode="normal";
async function mock(url,opts){
  assert.equal(opts.redirect,'error');
  if(opts.method==='POST'){
    assert.equal(url,'https://oauth2.quran.foundation/oauth2/token');
    assert.equal(Buffer.from(opts.headers.Authorization.slice(6),'base64').toString(),'test:fixture=/+');
    return Response.json({access_token:'mock'});
  }
  assert.equal(opts.headers['x-auth-token'],'mock');
  assert.equal(opts.headers['x-client-id'],'test');
  assert.ok(url.startsWith('https://apis.quran.foundation/content/api/v4/'));
  if(url.includes('/resources/sync?')){
    const q=new URL(url).searchParams;
    const packet={sync_until_sequence:45,mutations:[],has_more:false,next_sync_token:'final/+&',next_page_url:null};
    if(q.has('sync_token')){
      assert.equal(q.get('sync_token'),'final/+&');
      assert.equal(q.get('resources'),'quran_core:1');
      if(mode==='changed') packet.mutations.push({type:'RESOURCE_INVALIDATE',resource_group:'quran_core',resource_id:1});
    }else if(!q.has('cursor') || mode==='loop'){
      packet.has_more=true;
      packet.next_sync_token=null;
      packet.next_page_url=mode==='foreign'?'https://wrong.example/':'/api/v4/resources/sync?cursor=456';
    }else{
      assert.equal(q.get('cursor'),'456');
      if(mode==='boundary')packet.sync_until_sequence++;
      if(mode==='empty')packet.next_sync_token=null;
      packet.mutations.push({resource_group:'quran_core',resource_id:1,type:'RESOURCE_CREATE',snapshot_url:invalid?'https://wrong.example':'/api/v4/resources/snapshots/quran_core/1'});
    }
    return Response.json({sync:packet});
  }
  if(url.endsWith('snapshots/quran_core/1')){
    const verses=local.chapters.flatMap(c=>Array.from({length:c.total_verses},(_,i)=>({record_type:'verse',verse_key:c.id+':'+(i+1),text_uthmani:'fixture'})));
    if(missing)verses.pop();
    return Response.json({records:[...verses,...Array(114).fill({record_type:'chapter'}),...Array(83665).fill({record_type:'word'}),...Array(30).fill({record_type:'juz'}),...Array(60).fill({record_type:'hizb'}),...Array(240).fill({record_type:'rub_el_hizb'})]});
  }
  return Response.json({[url.split('/').pop()]:[{}]});
}
console.log('Simulated API test only');
await assert.rejects(check({},mock),/credentials are missing/);
await check(env,mock);
for (const [kind,expect] of [['loop',/pagination/],['foreign',/next page/],['boundary',/boundary/],['empty',/final sync token/],['changed',/changed during/]]) {
  mode=kind;
  await assert.rejects(check(env,mock),expect);
}
mode='normal';
invalid=true;
await assert.rejects(check(env,mock),/snapshot path/);
invalid=false;missing=true;
await assert.rejects(check(env,mock),/Incomplete/);
await assert.rejects(check(env,async()=>new Response('',{status:401})),/HTTP 401/);
const {extract}=await import('./compare-hafs.mjs');
const v={verse_key:'1:1',verse_number:1,words:[{position:1,char_type_name:'word',text_qpc_hafs:'fixture'},{position:2,char_type_name:'end'}]};
assert.equal(extract(v,'1:1'),'fixture');
assert.throws(()=>extract({...v,verse_key:'2:38',verse_number:38},'2:38'),/seventh word/);
v.words[0].position=2;
assert.throws(()=>extract(v,'1:1'),/positions/);
console.log('PASS: offline contract tests');
