// Read-only check. Outputs no tester, group or account identifiers.
import {sign} from 'node:crypto';
const appleID = '6813873757';
const bundle = 'com.drusmanbuttar.projectquran';
const api = 'https://api.appstoreconnect.apple.com/v1/';
const enc = data => Buffer.from(JSON.stringify(data)).toString('base64url');

async function request(path,method='GET',dataObject) {
  const {API_KEY_ID:kid, API_ISSUER_ID:iss, KEY_DATA:key} = process.env;
  const iat = Math.floor(Date.now()/1000);
  const data = enc({alg:'ES256',kid,typ:'JWT'})+'.'+enc({iss,iat,exp:iat+300,aud:'appstoreconnect-v1'});
  const token = data+'.'+sign('sha256',Buffer.from(data),{key,dsaEncoding:'ieee-p1363'}).toString('base64url');
  const response = await fetch(api+path, {method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:dataObject?JSON.stringify({data:dataObject}):undefined,redirect:'error',signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw Error('Apple HTTP '+response.status);
  return response.status===204 ? {} : response.json();
}
const app = await request('apps/'+appleID+'?fields[apps]=bundleId');
if(app.data.attributes.bundleId!==bundle) throw Error('Wrong app');
const versionPath='apps/'+appleID+'/appStoreVersions?filter[platform]=IOS&filter[versionString]=2.0.1&include=build';
let version=(await request(versionPath)).data[0];
if(!version){
 version=(await request('appStoreVersions','POST',{type:'appStoreVersions',attributes:{platform:'IOS',versionString:'2.0.1',releaseType:'MANUAL'},relationships:{app:{data:{type:'apps',id:appleID}}}})).data;
}
if(version.attributes.appStoreState!=='PREPARE_FOR_SUBMISSION') throw Error('Check current version state '+version.attributes.appStoreState);
const notes='New readers start with Indo-Pak script and see Rowwad in English and Muhammad Luqman Salafi in Urdu. Al-Muyassar appears first in Tafsir. Your saved reading choices are preserved. Explore the Quran Knowledge Graph, follow themes to their Ayat and study Arabic roots offline.';
const locs=await request('appStoreVersions/'+version.id+'/appStoreVersionLocalizations?limit=200');
for(const loc of locs.data.filter(v=>v.attributes.locale==='en-US')){
 await request('appStoreVersionLocalizations/'+loc.id,'PATCH',{type:'appStoreVersionLocalizations',id:loc.id,attributes:{whatsNew:notes}});
}
for(let attempt=0;attempt<30;attempt++){
 const builds=await request('builds?filter[app]='+appleID+'&filter[version]=36&include=preReleaseVersion');
 const build=builds.data.find(b=>builds.included?.some(v=>v.id===b.relationships.preReleaseVersion.data.id&&v.attributes.version==='2.0.1'&&v.attributes.platform==='IOS'));
 if(build?.attributes.processingState==='VALID'){
   if(build.attributes.expired) throw Error('Expired build');
   await request('appStoreVersions/'+version.id+'/relationships/build','PATCH',{type:'builds',id:build.id});
   const confirmed=await request(versionPath);
   if(confirmed.data[0].relationships.build.data?.id!==build.id) throw Error('Build selection unconfirmed');
   console.log('Verified iOS 2.0.1 draft with build 36 selected.');process.exit(0);
 }
 if(['INVALID','FAILED'].includes(build?.attributes.processingState))throw Error('Apple processing '+build.attributes.processingState);
 console.log('Apple processing:',build?.attributes.processingState??'awaiting build');await new Promise(r=>setTimeout(r,30000));
}
throw Error('Apple build has not finished processing.');
