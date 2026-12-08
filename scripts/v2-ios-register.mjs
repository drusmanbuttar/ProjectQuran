// One-time setup for this App ID. Do not alter existing capabilities or revoke assets.
import {sign} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const app='com.drusmanbuttar.projectquran';
const {APP_STORE_CONNECT_API_KEY_P8:key,APP_STORE_CONNECT_KEY_ID:kid,APP_STORE_CONNECT_ISSUER_ID:iss}=process.env;
if(!key||!kid||!iss)throw Error('Missing Apple credentials');
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const iat=Math.floor(Date.now()/1000);
const body=enc({alg:'ES256',kid,typ:'JWT'})+'.'+enc({iss,iat,exp:iat+300,aud:'appstoreconnect-v1'});
const token=body+'.'+sign('sha256',Buffer.from(body),{key,dsaEncoding:'ieee-p1363'}).toString('base64url');
async function api(path,data){
  const resp=await fetch('https://api.appstoreconnect.apple.com/v1/'+path,{
    method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:data?JSON.stringify({data}):undefined,redirect:'error',signal:AbortSignal.timeout(30000)
  });
  if(!resp.ok){
    const error=await resp.json().catch(()=>({}));
    const code=String(error.errors?.[0]?.code||'').replace(/[^A-Z0-9_.]/g,'');
    throw Error('Apple registration returned '+resp.status+' '+code);
  }
  return resp.json();
}
const response=await api('bundleIds?filter%5Bidentifier%5D='+app+'&fields%5BbundleIds%5D=identifier,seedId,platform');
const ids=response.data.filter(x=>x.attributes.identifier===app && x.attributes.seedId==='897KNU25PM' && (!x.attributes.platform||['IOS','UNIVERSAL'].includes(x.attributes.platform)));
if(ids.length!==1)throw Error('Cannot uniquely confirm the existing Pocket Quran ID');
const id=ids[0].id;
async function registered(){
  const caps=await api('bundleIds/'+encodeURIComponent(id)+'/bundleIdCapabilities');
  if(caps.links?.next)throw Error('Incomplete capability listing');
  return caps.data.some(x=>x.attributes.capabilityType==='ASSOCIATED_DOMAINS');
}
if(!await registered()){
  const result=await api('bundleIdCapabilities',{type:'bundleIdCapabilities',attributes:{capabilityType:'ASSOCIATED_DOMAINS'},relationships:{bundleId:{data:{type:'bundleIds',id}}}});
  if(result.data?.attributes?.capabilityType!=='ASSOCIATED_DOMAINS')throw Error('Unexpected capability response');
  console.log('Apple accepted Associated Domains for the existing Pocket Quran identifier.');
}
for(let n=0;n<8;n++){
  if(await registered()){console.log('Verified Associated Domains with Apple.');process.exit(0);}
  await sleep(4000);
}
throw Error('Apple did not confirm the capability.');
