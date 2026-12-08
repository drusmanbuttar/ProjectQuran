import {sign} from 'node:crypto';
import assert from 'node:assert/strict';
const id='6813873757', bundle='com.drusmanbuttar.projectquran';
const title='Pocket Quran: Read & Listen';
const log=(...args)=>console.log('TITLE-CHECK',...args);
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const {API_KEY_ID:kid,API_ISSUER_ID:iss,KEY_DATA:key}=process.env;
const iat=Math.floor(Date.now()/1000);
const data=enc({alg:'ES256',kid,typ:'JWT'})+'.'+enc({iss,iat,exp:iat+240,aud:'appstoreconnect-v1'});
const token=data+'.'+sign('sha256',Buffer.from(data),{key,dsaEncoding:'ieee-p1363'}).toString('base64url');
async function api(path,method='GET',payload) {
  const res=await fetch('https://api.appstoreconnect.apple.com/v1/'+path,{
    method,redirect:'error',signal:AbortSignal.timeout(25000),
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:payload?JSON.stringify({data:payload}):undefined
  });
  const body=await res.json();
  if (!res.ok) {
    log('Apple error',method,path.split('/')[0],res.status,body.errors?.map(e=>[e.code,e.title,e.detail?.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi,'[id]').slice(0,200)]));
    throw Error('Request rejected');
  }
  assert(!body.links?.next);
  return body.data;
}
const versions=()=>api('apps/'+id+'/appStoreVersions?filter[platform]=IOS&fields[appStoreVersions]=platform,versionString,appVersionState,releaseType&limit=200');
const infos=()=>api('apps/'+id+'/appInfos?fields[appInfos]=state&limit=50');
const names=info=>api('appInfos/'+info.id+'/appInfoLocalizations?limit=50');
const editable=new Set(['PREPARE_FOR_SUBMISSION','DEVELOPER_REJECTED','REJECTED']);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
 const app=await api('apps/'+id+'?fields[apps]=bundleId,primaryLocale');
 assert.equal(app.attributes.bundleId,bundle);
 const primary=app.attributes.primaryLocale;
 log('Verified bundle. Primary locale',primary);
 const vs=await versions();
 log('Current iOS versions',vs.slice(0,4).map(v=>[v.attributes.versionString,v.attributes.appVersionState]));
 let records=await infos();
 log('App info states',records.map(x=>x.attributes.state));
 const live=records.find(x=>x.attributes.state==='READY_FOR_DISTRIBUTION');
 assert(live);
 const publicNames=await names(live);
 log('Public titles',publicNames.map(x=>[x.attributes.locale,x.attributes.name]));
 let drafts=records.filter(x=>editable.has(x.attributes.state));
 if(!drafts.length){
   assert(records.every(x=>['READY_FOR_DISTRIBUTION','REPLACED_WITH_NEW_INFO'].includes(x.attributes.state)));
   assert(!vs.some(v=>v.attributes.versionString==='2.0.0'||editable.has(v.attributes.appVersionState)));
   const draft=await api('appStoreVersions','POST',{type:'appStoreVersions',attributes:{platform:'IOS',versionString:'2.0.0',releaseType:'MANUAL'},relationships:{app:{data:{type:'apps',id}}}});
   log('Created unreleased iOS draft',draft.attributes.versionString,draft.attributes.appVersionState,draft.attributes.releaseType);
   for(let n=0;n<10&&!drafts.length;n++){
     await wait(2000);
     drafts=(await infos()).filter(x=>editable.has(x.attributes.state));
   }
 }
 assert.equal(drafts.length,1);
 const draft=drafts[0];
 const before=await names(draft);
 log('Draft before',before.map(x=>[x.attributes.locale,x.attributes.name]));
 const targets=before.filter(x=>x.attributes.locale===primary||x.attributes.locale.startsWith('en-')||x.attributes.name==='Pockett Quran');
 assert(targets.length>0 && targets.some(x=>x.attributes.locale===primary));
 for(const item of targets){
   if(item.attributes.name===title)continue;
   await api('appInfoLocalizations/'+item.id,'PATCH',{type:'appInfoLocalizations',id:item.id,attributes:{name:title}});
 }
 const after=await names(draft);
 assert.equal(before.length,after.length);
 for(const old of before){
   const expected={...old.attributes};
   if(targets.some(x=>x.id===old.id))expected.name=title;
   const saved=after.find(x=>x.id===old.id);
   assert.deepEqual(saved.attributes,expected);
   log('Verified saved name',saved.attributes.locale,saved.attributes.name);
 }
 const reread=await infos();
 assert(reread.some(x=>x.id===draft.id&&editable.has(x.attributes.state)));
 assert.deepEqual((await names(live)).map(x=>x.attributes).sort((a,b)=>a.locale.localeCompare(b.locale)),publicNames.map(x=>x.attributes).sort((a,b)=>a.locale.localeCompare(b.locale)));
 log('Draft only. Other localized fields, privacy and live metadata unchanged.');
}
main().catch(e=>{log('Stopped at',e.stack?.split('\n').filter(l=>l.includes('ios-draft-title.mjs:')).map(l=>l.split('ios-draft-title.mjs:').at(-1)).slice(0,3));process.exitCode=1;});
