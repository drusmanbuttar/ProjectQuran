// Server only. Never cache Foundation responses or send app user data.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export async function check(env=process.env,send=fetch,audit){
  const {QF_CLIENT_ID:client,QF_CLIENT_SECRET:secret,QF_ENVIRONMENT:stage='production'}=env;
  if(!client || !secret)throw Error('Production Content credentials are missing. Configure QF_CLIENT_ID and QF_CLIENT_SECRET.');
  if(!['prelive','production'].includes(stage))throw Error('Invalid environment');
  const prod=stage==='production';
  const origin=prod?'https://apis.quran.foundation':'https://apis-prelive.quran.foundation';
  const auth=prod?'https://oauth2.quran.foundation/oauth2/token':'https://prelive-oauth2.quran.foundation/oauth2/token';
  const scopes=env.QF_SCOPES||('content.quran.read content.translations.read content.tafsirs.read'+(prod?' content.sync.read':''));
  async function call(url,opts) {
    let response;
    try{ response=await send(url,{...opts,redirect:'error',signal:AbortSignal.timeout(90000)}); }
    catch {throw Error('Transport failed at '+new URL(url).pathname);}
    if(!response.ok)throw Error('HTTP '+response.status+' at '+new URL(url).pathname);
    try{return await response.json();}catch{throw Error('Invalid Foundation response');}
  }
  const token=await call(auth,{method:'POST',headers:{Authorization:'Basic '+Buffer.from(client+':'+secret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',scope:scopes})});
  if(typeof token.access_token!=='string'||!token.access_token)throw Error('Missing token');
  const get=path=>call(origin+'/content/api/v4/'+path,{headers:{'x-auth-token':token.access_token,'x-client-id':client}});
  for(const path of ['chapters','resources/translations','resources/tafsirs']){
    const name=path.split('/').pop(),items=(await get(path))[name];
    if(!Array.isArray(items)||!items.length)throw Error('Empty '+name+' catalog');
    console.log(stage,name,items.length);
  }
  if(!prod)return;
  // Audit only. Do not persist synchronized records or checkpoint tokens.
  const path='resources/snapshots/quran_core/1';
  async function scan(query){
    let next='resources/sync?'+new URLSearchParams({...query,resources:'quran_core:1',per_page:'100'});
    const visited=new Set(), changes=[];
    let sequence;
    for(;;){
      if (visited.has(next)||visited.size>=100) throw Error('Invalid Content Sync pagination');
      visited.add(next);
      const {sync}=await get(next);
      if(!Array.isArray(sync?.mutations)||typeof sync.has_more!=='boolean'||!Number.isSafeInteger(sync.sync_until_sequence))
        throw Error('Invalid Content Sync response');
      sequence??=sync.sync_until_sequence;
      if(sequence!==sync.sync_until_sequence)throw Error('Content Sync boundary changed');
      for(const change of sync.mutations){
        if(change.resource_group!=='quran_core'||String(change.resource_id)!=='1')throw Error('Unexpected synced resource');
        if(change.snapshot_url!=null && change.snapshot_url!=='/api/v4/'+path)throw Error('Invalid snapshot path');
        changes.push(change);
      }
      if(!sync.has_more){
        if(typeof sync.next_sync_token!=='string'||!sync.next_sync_token.trim())throw Error('Missing final sync token');
        return {changes,token:sync.next_sync_token};
      }
      if(typeof sync.next_page_url!=='string'||!/^\/api\/v4\/resources\/sync\?[^#\s]+$/.test(sync.next_page_url))
        throw Error('Invalid next page path');
      next=sync.next_page_url.slice('/api/v4/'.length);
    }
  }
  const initial=await scan({bootstrap:'true'});
  if(!initial.changes.some(m=>m.type==='RESOURCE_CREATE' && m.snapshot_url==='/api/v4/'+path))throw Error('Missing official core snapshot path');
  const payload=await get(path),records=payload.records??payload.snapshot?.records;
  if(!Array.isArray(records))throw Error('No snapshot records');
  const {chapters}=JSON.parse(readFileSync(new URL('../dist/metadata.json',import.meta.url)));
  const refs=new Set(chapters.flatMap(c=>Array.from({length:c.total_verses},(_,i)=>c.id+':'+(i+1))));
  let totals={};
  for(const row of records){
    totals[row.record_type]=(totals[row.record_type]||0)+1;
    if(row.record_type==='verse'&&(!refs.delete(row.verse_key)||!row.text_uthmani?.trim()))throw Error('Unexpected verse key or empty verse');
  }
  if(refs.size||totals.chapter!==114||totals.verse!==6236||totals.word!==83665||totals.juz!==30||totals.hizb!==60||totals.rub_el_hizb!==240)throw Error('Incomplete Quran core');
  if(audit)await audit(get);
  const delta=await scan({sync_token:initial.token});
  if(delta.changes.length)throw Error('Core changed during the audit. Repeat with a fresh snapshot.');
  console.log('All 6,236 verse keys validated in memory. No Foundation content retained.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)check(process.env,fetch,(await import("./compare-hafs.mjs")).compare).catch(e=>{console.error(e.message);process.exitCode=1;});
