import {check} from './check-quran-foundation.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const local=JSON.parse(readFileSync('dist/metadata.json'));
const env={QF_CLIENT_ID:'test',QF_CLIENT_SECRET:'fixture=/+'};
let invalid=false,missing=false;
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
  if(url.includes('/resources/sync?'))return Response.json({sync:{mutations:[{type:'RESOURCE_CREATE',snapshot_url:invalid?'https://wrong.example':'/api/v4/resources/snapshots/quran_core/1'}]}});
  if(url.endsWith('snapshots/quran_core/1')){
    const verses=local.chapters.flatMap(c=>Array.from({length:c.total_verses},(_,i)=>({record_type:'verse',verse_key:c.id+':'+(i+1),text_uthmani:'fixture'})));
    if(missing)verses.pop();
    return Response.json({records:[...verses,...Array(114).fill({record_type:'chapter'}),...Array(83665).fill({record_type:'word'}),...Array(30).fill({record_type:'juz'})]});
  }
  return Response.json({[url.split('/').pop()]:[{}]});
}
console.log('Simulated API test only');
await assert.rejects(check({},mock),/credentials are missing/);
await check(env,mock);
invalid=true;
await assert.rejects(check(env,mock),/snapshot path/);
invalid=false;missing=true;
await assert.rejects(check(env,mock),/Incomplete/);
await assert.rejects(check(env,async()=>new Response('',{status:401})),/HTTP 401/);
console.log('PASS: offline contract tests');
