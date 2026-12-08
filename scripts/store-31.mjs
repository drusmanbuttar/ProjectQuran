// Only one permitted write: select an already processed build on an empty draft.
import {sign} from 'node:crypto';
import assert from 'node:assert/strict';
const app='6813873757',v='2.0.0',num='31',bundle='com.drusmanbuttar.projectquran';
const log=(...parts)=>console.log('PQ31', ...parts);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function api(path,body){
 const enc=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
 const {API_KEY_ID:kid,API_ISSUER_ID:iss,KEY_DATA:key}=process.env;
 const iat=Math.floor(Date.now()/1000);
 const msg=enc({alg:'ES256',kid,typ:'JWT'})+'.'+enc({iss,iat,exp:iat+240,aud:'appstoreconnect-v1'});
 const token=msg+'.'+sign('sha256',Buffer.from(msg),{key,dsaEncoding:'ieee-p1363'}).toString('base64url');
 if(body)assert(/^appStoreVersions\/[a-zA-Z0-9-]+\/relationships\/build$/.test(path)&&body.data.type==='builds'&&body.data.id);
 const response=await fetch('https://api.appstoreconnect.apple.com/v1/'+path,{method:body?'PATCH':'GET',redirect:'error',
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(30000)});
 if(response.status===204)return;
 const result=await response.json();
 if(!response.ok){
   log('Apple response',response.status,path.split('/')[0],result.errors?.map(e=>e.code+' '+e.title).join(' ').slice(0,180));
   throw Error('Apple request failed');
 }
 assert(!result.links?.next);
 return result.data;
}
async function draft(){
 const identity=await api('apps/'+app+'?fields[apps]=bundleId');
 assert.equal(identity.attributes.bundleId,bundle);
 const versions=await api('apps/'+app+'/appStoreVersions?filter[platform]=IOS&filter[versionString]='+v);
 assert.equal(versions.length,1);
 const {id,attributes:attrs}=versions[0];
 log('Draft',attrs.platform,attrs.versionString,attrs.appVersionState,attrs.releaseType);
 assert.equal(attrs.platform,'IOS');assert.equal(attrs.versionString,v);
 assert.equal(attrs.appVersionState,'PREPARE_FOR_SUBMISSION');assert.equal(attrs.releaseType,'MANUAL');
 const info=(await api('apps/'+app+'/appInfos')).filter(i=>i.attributes.state==='PREPARE_FOR_SUBMISSION');
 assert.equal(info.length,1);
 const locale=await api('appInfos/'+info[0].id+'/appInfoLocalizations?filter[locale]=en-GB');
 assert.equal(locale[0].attributes.name,'Pocket Quran: Read & Listen');
 log('English listing title verified');
 const path='appStoreVersions/'+id+'/relationships/build';
 const current=await api(path);
 log('Build selection',current?'occupied':'empty');
 return {path,current};
}
const candidates=()=>api('builds?filter[app]='+app+'&filter[version]='+num+'&filter[preReleaseVersion.platform]=IOS&filter[preReleaseVersion.version]='+v);
const uploads=()=>api('apps/'+app+'/buildUploads?filter[platform]=IOS&filter[cfBundleShortVersionString]='+v+'&filter[cfBundleVersion]='+num+'&limit=10');
async function main(){
 const mode=process.argv[2];
 const d=await draft();
 if(['before','after-export'].includes(mode)){
  assert.equal(d.current,null);
  assert.equal((await candidates()).length,0);
  const rows=await uploads();
  for(const {attributes:a} of rows){
   log('Apple upload record',a.platform,a.cfBundleShortVersionString,a.cfBundleVersion,a.state.state,a.createdDate, 'binary received',Boolean(a.uploadedDate));
   assert(a.platform==='IOS' && a.cfBundleVersion===num && a.cfBundleShortVersionString===v);
   assert(a.state.state==='AWAITING_UPLOAD' && !a.uploadedDate);
   const created=Date.parse(a.createdDate);
   const firstExport=created>=Date.parse('2026-12-08T07:22:04Z') && created<=Date.parse('2026-12-08T07:23:47Z');
   const thisExport=mode==='after-export' && created>=Number(process.env.STARTED_MS)-5000;
   assert(firstExport || thisExport);
  }
  log('No uploaded binary or competing builds. Manual draft is empty.');
  return;
 }
 assert(['select','verify'].includes(mode));
 for(let n=0;n<60;n++){
  const builds=await candidates();
  assert(builds.length<=1);
  const build=builds[0];
  if(!build || build.attributes.processingState==='PROCESSING'){
   const state=(await uploads()).map(x=>x.attributes.state.state);
   log('Apple processing',state.join(',')||'awaiting record');
   assert(!state.includes('FAILED'));
   if(mode==='verify')throw Error('Unavailable');
   await sleep(20000);continue;
  }
  const a=build.attributes;
  log('Apple build',a.version,a.processingState,a.buildAudienceType,'expired',a.expired);
  assert(a.version===num && a.processingState==='VALID' && a.buildAudienceType==='APP_STORE_ELIGIBLE' && a.expired===false);
  const latest=await draft();
  assert.equal(latest.path,d.path);
  if(!latest.current && mode==='select'){
   assert.equal(d.current,null);
   await api(d.path,{data:{type:'builds',id:build.id}});
   log('Saved the build relationship only.');
  } else assert.equal(latest.current?.id,build.id);
  for(let check=0;check<8;check++){
    const linked=await api(d.path);
    if(linked?.id===build.id && linked.type==='builds'){
     const verified=await draft();
     assert.equal(verified.current.id,build.id);
     log('Confirmed 2.0.0 has build 31, manual release, prepare for submission.');
     return;
    }
    await sleep(3000);
  }
  throw Error('Selection not verified');
 }
 throw Error('Processing timeout');
}
main().catch(err=>{log('Stopped',err.name,err.stack?.split('\n').filter(s=>s.includes('store-31.mjs:')).map(s=>s.split('store-31.mjs:').pop()).join(' '));process.exitCode=1});
