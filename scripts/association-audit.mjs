// Read-only requests. Never include access tokens or signing keys in responses or logs.
import {sign} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const app='com.drusmanbuttar.projectquran';
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function jwt(header,claims,key) {
  const body=enc(header)+'.'+enc(claims);
  return body+'.'+sign('sha256',Buffer.from(body),{key,dsaEncoding:'ieee-p1363'}).toString('base64url');
}
const env=process.env;
async function request(url,options={}) {
  const res=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(25000)});
  if (!res.ok) throw Error('HTTP '+res.status);
  return res.json();
}
const bearer=token=>({headers:{Authorization:'Bearer '+token}});
const now=()=>Math.floor(Date.now()/1000);
export function appleFile(prefix) {
  if(!/^[A-Z0-9]{10}$/.test(prefix)) throw Error('Invalid application prefix');
  return {applinks:{details:[{appIDs:[prefix+'.'+app],components:['/apps/pockett-quran/','/apps/pockett-quran/surah/*/'].map(p=>({'/':p,'#':'ayah-*'}))}]}};
}
export function androidFile(fingerprints) {
  const hashes=[...new Set(fingerprints.map(x=>x.replaceAll(':','').toUpperCase()))];
  if(!hashes.length || hashes.some(x=>!/^[0-9A-F]{64}$/.test(x))) throw Error('Invalid certificate fingerprint');
  return [{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',
    package_name:app,sha256_cert_fingerprints:hashes.map(x=>x.match(/../g).join(':'))}}];
}
async function apple(requireDomains=false) {
  if(!requireDomains&&env.APPLE_APP_ID_PREFIX)return appleFile(env.APPLE_APP_ID_PREFIX);
  const {APP_STORE_CONNECT_API_KEY_P8:key,APP_STORE_CONNECT_KEY_ID:kid,APP_STORE_CONNECT_ISSUER_ID:iss}=env;
  if(!key||!kid||!iss) throw Error('Credentials unavailable');
  const iat=now(),token=jwt({alg:'ES256',kid,typ:'JWT'},{iss,iat,exp:iat+300,aud:'appstoreconnect-v1'},key);
  const url='https://api.appstoreconnect.apple.com/v1/bundleIds?filter[identifier]='+app+'&fields[bundleIds]=identifier,seedId';
  const {data}=await request(url,bearer(token));
  const ids=data.filter(x=>x.attributes.identifier===app);
  if(ids.length!==1)throw Error('No unique bundle identifier');
  let enabled=false;
  try {
    const caps=await request('https://api.appstoreconnect.apple.com/v1/bundleIds/'+encodeURIComponent(ids[0].id)+'/bundleIdCapabilities',bearer(token));
    enabled=caps.data.some(x=>x.attributes.capabilityType==='ASSOCIATED_DOMAINS');
  } catch {
    const caps=await request('https://api.appstoreconnect.apple.com/v1/bundleIds?filter%5Bidentifier%5D='+app+'&include=bundleIdCapabilities',bearer(token));
    enabled=caps.included?.some(x=>x.attributes.capabilityType==='ASSOCIATED_DOMAINS');
  }
  console.log('Registered Associated Domains capability:',enabled?'enabled':'absent');
  if(requireDomains&&!enabled)throw Error('Associated Domains not registered');
  return appleFile(ids[0].attributes.seedId);
}
async function android() {
  if(env.PLAY_SIGNING_SHA256)return androidFile(env.PLAY_SIGNING_SHA256.split(','));
  if(!env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) throw Error('Credentials unavailable');
  const {private_key,client_email}=JSON.parse(env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON);
  const url='https://oauth2.googleapis.com/token',iat=now();
  const assertion=jwt({alg:'RS256',typ:'JWT'},{iss:client_email,iat,exp:iat+600,aud:url,scope:'https://www.googleapis.com/auth/androidpublisher'},private_key);
  const {access_token}=await request(url,{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})});
  if(!access_token)throw Error('No token');
  for (const code of [...new Set([env.PLAY_VERSION_CODE,'210003','210002','210001','200013'].filter(Boolean))]){
    if(!/^\d+$/.test(code))throw Error('Invalid version code');
    try {
      const rows=await request('https://androidpublisher.googleapis.com/androidpublisher/v3/applications/'+app+'/generatedApks/'+code,bearer(access_token));
      if(rows.generatedApks?.length) return androidFile(rows.generatedApks.map(x=>x.certificateSha256Hash));
    } catch(e) {if(e.message!=='HTTP 404') throw e;}
  }
  throw Error('No generated APK for known builds');
}
export async function stage(dir) {
  await mkdir(dir,{recursive:true});
  let complete=true;
  for(const [filename,get] of [['apple-app-site-association',apple],['assetlinks.json',android]]) {
    try {
      const payload=await get();
      await writeFile(dir+'/'+filename,JSON.stringify(payload,null,2)+'\n',{flag:'wx'});
      console.log(filename,'staged for review');
    } catch(e) {
      complete=false;
      console.error(filename,/^(HTTP \d+|Credentials unavailable|No unique bundle identifier|No generated APK for known builds|Invalid application prefix|Invalid certificate fingerprint)$/.test(e.message)?e.message:'Check input, authorization or existing file');
    }
  }
  return complete;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  if(process.argv[2]==='--require-domains'){
    try{await apple(true);}
    catch{console.error('Could not confirm registered Associated Domains. Signing was not started.');process.exitCode=2;}
  } else if(!await stage(process.argv[2]||'association-review/.well-known'))process.exitCode=2;
}
