// Read-only check. Outputs no tester, group or account identifiers.
import {sign} from 'node:crypto';
const appleID = '6813873757';
const bundle = 'com.drusmanbuttar.projectquran';
const api = 'https://api.appstoreconnect.apple.com/v1/';
const enc = data => Buffer.from(JSON.stringify(data)).toString('base64url');

async function get(path) {
  const {API_KEY_ID:kid, API_ISSUER_ID:iss, KEY_DATA:key} = process.env;
  const iat = Math.floor(Date.now()/1000);
  const data = enc({alg:'ES256',kid,typ:'JWT'})+'.'+enc({iss,iat,exp:iat+300,aud:'appstoreconnect-v1'});
  const token = data+'.'+sign('sha256',Buffer.from(data),{key,dsaEncoding:'ieee-p1363'}).toString('base64url');
  const response = await fetch(api+path, {headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw Error('Apple HTTP '+response.status);
  return response.json();
}
try {
  const app = await get('apps/'+appleID+'?fields[apps]=bundleId');
  if (app.data.attributes.bundleId !== bundle) throw Error('Unexpected app');
  console.log('Pocket Quran identity matched.');
  const builds = await get('builds?filter[app]='+appleID+'&filter[version]=30&include=preReleaseVersion&limit=100');
  const match = builds.data.filter(b=>builds.included?.some(v=>v.type==='preReleaseVersions' &&
    v.id===b.relationships.preReleaseVersion.data.id && v.attributes.version==='2.0.0' && v.attributes.platform==='IOS'));
  if (builds.data.length && !builds.included?.length) throw Error('Missing version data');
  console.log('iOS 2.0.0 build 30:',match.length?match[0].attributes.processingState:'absent');
  const groups = await get('apps/'+appleID+'/betaGroups?limit=200');
  if (groups.links?.next) throw Error('More groups than expected');
  if (groups.data.some(g=>typeof g.attributes.isInternalGroup!=='boolean')) throw Error('Unknown group type');
  console.log('Internal group configured:',groups.data.some(g=>g.attributes.isInternalGroup));
  console.log('Automatic internal distribution:',groups.data.some(g=>g.attributes.isInternalGroup && g.attributes.hasAccessToAllBuilds));
  if (match.length) {
    console.log('Build audience:',match[0].attributes.buildAudienceType);
    if (match.length!==1 || match[0].attributes.expired || match[0].attributes.buildAudienceType!=='INTERNAL_ONLY') {
      throw Error('Not an active internal-only build');
    }
    const beta = await get('builds/'+match[0].id+'/buildBetaDetail');
    console.log('Internal test state:',beta.data.attributes.internalBuildState);
    let assigned=false;
    for(const group of groups.data.filter(g=>g.attributes.isInternalGroup)) {
      const assignedBuilds=await get('betaGroups/'+group.id+'/builds?fields[builds]=version&limit=200');
      if (assignedBuilds.data.some(b=>b.id===match[0].id)) {assigned=true; break;}
      if (assignedBuilds.links?.next) throw Error('Build list incomplete');
    }
    console.log('Build assigned to internal group:',assigned);
  } else {
    const uploads=await get('apps/'+appleID+'/buildUploads?filter[platform]=IOS&filter[cfBundleShortVersionString]=2.0.0&filter[cfBundleVersion]=30&limit=10');
    console.log('Apple upload status:',uploads.data.map(u=>u.attributes.state.state).join(', ') || 'none');
  }
} catch(error) {
  console.error(/^Apple HTTP \d+$/.test(error.message)?error.message:'Could not verify the app and beta configuration.');
  process.exitCode=1;
}
