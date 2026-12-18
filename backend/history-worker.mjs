// Public-history proxy: no player authentication or private Steam data access.
// No persistence, no arbitrary upstream URLs, no API keys in responses.
import {accountId,syncSteam,safeSteamError,validateDetailRequests} from '../scripts/steam-core.mjs';
import {validMetadataId} from './metadata.mjs';
import {freeMetadataProvider,FreeMetadataEngine} from './free-metadata.mjs';
import {privateRoute,privateOrigin,privateRPC,sessionToken} from './private-routes.mjs';
export {FreeMetadataEngine};
const origin='https://cptmundo.github.io';
const maxBody=64000;
const validPeerId=id=>typeof id==='string'&&/^\d{1,10}$/.test(id)&&Number(id)>0&&Number(id)<4294967295&&String(Number(id))===id;
const safeAvatar=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&['avatars.steamstatic.com','avatars.akamai.steamstatic.com','avatars.cloudflare.steamstatic.com','steamcdn-a.akamaihd.net'].includes(u.hostname)&&/^\/(?:steamcommunity\/public\/images\/avatars\/[a-f0-9]{2}\/)?[a-f0-9]{40}(?:_medium|_full)?\.jpg$/i.test(u.pathname)?u.href:null}catch{return null}};
export async function lookupPublicProfiles(ids,apiKey,fetchImpl=(url,options)=>globalThis.fetch(url,options)){
 const wanted=[...new Set(ids.filter(validPeerId))].slice(0,100);
 if(!wanted.length)return [];
 const steamIds=new Map(wanted.map(id=>[String(76561197960265728n+BigInt(id)),id]));
 const url=new URL('https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/');
 url.searchParams.set('key',apiKey);url.searchParams.set('steamids',[...steamIds.keys()].join(','));
 const response=await fetchImpl(url.href,{signal:AbortSignal.timeout(5000),redirect:'manual'});
 if(!response.ok)throw Error('profile-http-'+response.status);
 const players=(await response.json())?.response?.players;
 if(!Array.isArray(players))throw Error('Invalid profile response');
 const publicData=new Map();
 for(const p of players){const id=steamIds.get(p?.steamid);if(!id||typeof p.personaname!=='string'||!p.personaname.trim())continue;publicData.set(id,{id,name:p.personaname.trim().slice(0,128),avatar:safeAvatar(p.avatarmedium)||safeAvatar(p.avatarfull)||safeAvatar(p.avatar)});}
 return wanted.map(id=>publicData.get(id)||{id,name:null,avatar:null});
}
export async function handle(request,env,provider=syncSteam,profileProvider=lookupPublicProfiles,metadataProvider){
 const isPrivate=env.PRIVATE_BETA==='1',ownOrigin=privateOrigin(env),u=new URL(request.url);
 if(isPrivate&&u.pathname!=='/api/steam-sync')return privateRoute(request,env,profileProvider);
 const allowed=isPrivate?!!ownOrigin&&u.origin===ownOrigin&&request.headers.get('Origin')===ownOrigin:request.headers.get('Origin')===origin;
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin',...(allowed?{'Access-Control-Allow-Origin':isPrivate?ownOrigin:origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, X-Midway-Run','Access-Control-Max-Age':'600'}:{})};
 const send=(code,data)=>new Response(JSON.stringify(data),{status:code,headers});
 if(!allowed)return send(403,{error:'Origin not allowed'});
 if(new URL(request.url).pathname!=='/api/steam-sync')return send(404,{error:'Not found'});
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(request.method!=='POST'||!(request.headers.get('Content-Type')||'').startsWith('application/json'))return send(405,{error:'Use JSON POST'});
 if(!env.STEAM_API_KEY||!env.SYNC_LIMITER||!env.GLOBAL_LIMITER)return send(503,{error:'Steam history provider is not configured'});
 let body;
 try{
  const reader=request.body?.getReader();if(!reader)throw Error('Missing body');
  let size=0;const parts=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBody){await reader.cancel();return send(413,{error:'Request too large'})}parts.push(value)}
  const b=new Uint8Array(size);let i=0;for(const p of parts){b.set(p,i);i+=p.length}
  body=JSON.parse(new TextDecoder().decode(b));
  if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Invalid request');
  body.account=accountId(body.account);
  if(body.cursor!=null&&!(typeof body.cursor==='string'&&/^\d{1,20}$/.test(body.cursor)))throw Error('Invalid cursor');
  if(body.known!=null&&(!Array.isArray(body.known)||body.known.length>2000||!body.known.every(x=>typeof x==='string'&&/^\d{1,20}$/.test(x))))throw Error('Invalid match IDs');
  if(body.details!=null){body.details=validateDetailRequests(body.details);if(body.cursor!=null)throw Error('Conflicting request modes');}
  if(body.recovery!=null&&(body.recovery!==true||!isPrivate||body.metadataMatch==null))throw Error('Invalid recovery request');
  if(body.metadataMatch!=null&&(!validMetadataId(body.metadataMatch)||body.details!=null||body.cursor!=null||body.known!=null))throw Error('Invalid metadata request');
  if(body.metadataMatches!=null&&(!isPrivate||!Array.isArray(body.metadataMatches)||body.metadataMatches.length<1||body.metadataMatches.length>3||!body.metadataMatches.every(validMetadataId)||new Set(body.metadataMatches).size!==body.metadataMatches.length||body.metadataMatch!=null||body.details!=null||body.cursor!=null||body.known!=null))throw Error('Invalid metadata batch');
 }catch{return send(400,{error:'Invalid player ID or request data'})}
 // Origin is not authentication. Rate limits are approximate and per Cloudflare location.
 const ip=request.headers.get('CF-Connecting-IP');if(!ip)return send(403,{error:'Untrusted connection'});
 try{
  let grant=null;const run=request.headers.get('X-Midway-Run');
  const claim=()=>privateRPC(env,'grant',{token:sessionToken(request),run,account:body.account});
  const metadataBeta=env.METADATA_BETA==='1'&&!!env.METADATA_LIMITER&&!!(env.FREE_METADATA||metadataProvider);
  const batch=body.metadataMatches!=null,metadata=body.metadataMatch!=null||batch;
  // Reject invalid identities before applying per-account rate limits. A rejected
  // history request must not spend a daily sync or start its five-minute cooldown.
  if(isPrivate&&!metadata){
   const {member}=await privateRPC(env,'info',{token:sessionToken(request)});
   if(!member)return send(401,{error:'Sign in again'});
   if(member.account!==body.account)return send(403,{error:'Account not authorized'});
  }
  if(isPrivate&&metadata){grant=await claim();if(!grant.ok)return send(grant.code||403,{error:grant.reason||'Access denied'});}
  if(metadata&&!metadataBeta)return send(503,{error:'Metadata beta unavailable'});
  // Separate budgets: metadata makes no Steam API calls. The shared global limit still applies.
  const paidFast=isPrivate&&grant?.metadataMode==='paid'&&!!env.PAID_METADATA_LIMITER;
  if(batch&&!paidFast)return send(409,{error:'Turbo unavailable; reload the portal to use normal sync'});
  const limiter=metadata?(paidFast?env.PAID_METADATA_LIMITER:env.METADATA_LIMITER):env.SYNC_LIMITER;
  const checks=await Promise.all([limiter.limit({key:'ip:'+ip}),limiter.limit({key:'account:'+body.account}),env.GLOBAL_LIMITER.limit({key:'all'}),...(metadata?[limiter.limit({key:'all'})]:[])]);
  if(checks.some(x=>!x.success)){
   headers['Retry-After']='60';
   return send(429,{error:metadata?'Metadata request limit':'Companion request limit',reason:'companion-rate-limit',retrySeconds:60});
  }
  if(isPrivate&&!metadata){grant=await claim();if(!grant.ok)return send(grant.code||403,{error:grant.reason||'Access denied'});}
  if(batch){
   // A transport batch is bounded to three. Each score still reserves its own paid call atomically in the Durable Object.
   const results=await Promise.all(body.metadataMatches.map(async matchId=>{try{const result=await (metadataProvider||((args)=>freeMetadataProvider(env,args)))({account:body.account,matchId,base:request.url,session:grant.session,run,requirePaid:true,turbo:true});return {...result,accountId:body.account,matchId}}catch{return {status:'metadata-busy',reason:'free-storage-unavailable',accountId:body.account,matchId}}}));
   return send(200,{accountId:body.account,results,privateSync:{used:grant.used,limit:grant.limit,metadataMode:grant.metadataMode,metadataIntervalMs:6000,metadataBatchSize:3}});
  }
  if(body.metadataMatch!=null){
   try{const result=await (metadataProvider||((args)=>freeMetadataProvider(env,args)))({account:body.account,matchId:body.metadataMatch,base:request.url,session:grant?.session,run,recovery:body.recovery===true});return send(200,{...result,accountId:body.account,matchId:body.metadataMatch,...(grant?{privateSync:{used:grant.used,limit:grant.limit,metadataMode:grant.metadataMode,metadataIntervalMs:paidFast?6000:16000,metadataBatchSize:paidFast?3:1}}:{})});}catch(e){return send(e?.message==='upstream-rate-limit'?429:200,{accountId:body.account,matchId:body.metadataMatch,status:'metadata-unavailable',reason:/^(?:(?:opendota|locator|parse-request|valve-download|valve-body|decompress|scorecard)-(?:failed|type-error|timeout|size-limit|empty-response|unknown-compression|zstd-unavailable|match-identity-or-mode|invalid-locator|parse-job-not-returned|upstream-http-\d{3}|metadata-http-\d{3})|valve-http-\d{3}|upstream-rate-limit|parse-job-not-returned|decoded-identity-mismatch|scorecard-too-large|invalid-request|free-storage-unavailable)$/.test(e?.message||'')?e.message:'download-or-decode-failed'});}
  }
  const result={...await provider({account:body.account,apiKey:env.STEAM_API_KEY,cursor:body.cursor??null,known:body.known??[],details:body.details??null,maxLookups:body.details!=null?10:4}),teammateRecovery:1,metadataBeta:metadataBeta?1:0,syncPace:2,...(grant?{privateSync:{used:grant.used,limit:grant.limit,metadataMode:grant.metadataMode,metadataIntervalMs:paidFast?6000:16000,metadataBatchSize:paidFast?3:1}}:{})};
  // Archive trusted public Steam runs without issuing additional upstream calls. A storage failure must not discard the provider response.
  if(isPrivate&&Array.isArray(result.runs)&&result.runs.length)try{for(let i=0;i<result.runs.length;i+=100)await privateRPC(env,'observe-steam',{token:sessionToken(request),runs:result.runs.slice(i,i+100)})}catch{result.warnings=[...(result.warnings||[]),'Shared activity storage temporarily unavailable'];}
  // Enrich only IDs the match provider actually returned. Never accept arbitrary profile lists.
  const ids=new Set();
  for(const run of [...(result.runs||[]),...(result.teamUpdates||[])])for(const peer of Array.isArray(run.teammates)?run.teammates:[])if(validPeerId(peer?.id)&&peer.id!==body.account)ids.add(peer.id);
  if(ids.size){try{const profiles=await profileProvider([...ids].slice(0,100),env.STEAM_API_KEY);return send(200,{...result,teammateProfiles:profiles,profileLookup:{status:'ok',requested:Math.min(ids.size,100),resolved:profiles.filter(p=>p.name).length}});}catch(e){const reason=/^profile-http-\d{3}$/.test(e?.message)?e.message:'unavailable';return send(200,{...result,profileLookup:{status:'failed',reason,requested:Math.min(ids.size,100)}});}}
  return send(200,result);
 }catch(e){const detail=safeSteamError(e);return send(502,{error:detail?'Steam '+detail.stage+' request failed ('+detail.reason+').':'History service request failed.',...(detail||{})})}
}
export async function scheduled(controller,env){
 if(env.PRIVATE_BETA!=='1'||!env.FREE_METADATA)return;
 const stub=env.FREE_METADATA.get(env.FREE_METADATA.idFromName('free-metadata-v1'));
 const route=new Date(controller.scheduledTime).getUTCMinutes()===0?'auto-tick':'history-recovery-tick';
 const response=await stub.fetch('https://metadata.internal/internal/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scheduledAt:controller.scheduledTime})});
 if(!response.ok)throw Error('automatic-sync-unavailable');
}
export default {fetch(request,env){return handle(request,env)},scheduled};
