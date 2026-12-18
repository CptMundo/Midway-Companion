import assert from 'node:assert/strict';
import {handle,lookupPublicProfiles} from '../backend/history-worker.mjs';
const allow={limit:async()=>({success:true})};
const env={STEAM_API_KEY:'fixture-secret-not-real',SYNC_LIMITER:allow,GLOBAL_LIMITER:allow};
const req=(data,origin='https://cptmundo.github.io')=>new Request('https://example.test/api/steam-sync',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify(data)});
let called=0;const provider=async params=>{called++;assert.equal(params.account,'12345');assert.equal(params.maxLookups,4);return {schema:'midway-steam-runs-v1',accountId:params.account,runs:[],warnings:['fixture only']};};
const ok=await handle(req({account:'12345',known:[]}),env,provider);
assert.equal(ok.status,200);assert.equal(ok.headers.get('Access-Control-Allow-Origin'),'https://cptmundo.github.io');const okBody=await ok.json();assert.equal(okBody.accountId,'12345');assert.equal(okBody.teammateRecovery,1);assert.equal(okBody.syncPace,2);
assert.equal((await handle(req({account:'bad'}),env,provider)).status,400);
assert.equal((await handle(req({account:'12345'},'https://wrong.test'),env,provider)).status,403);
assert.equal((await handle(req({account:'12345'}),{},provider)).status,503);
assert.equal((await handle(req({account:'12345'}),{...env,SYNC_LIMITER:{limit:async()=>({success:false})}},provider)).status,429);
assert.equal(called,1);
assert.equal((await handle(req({account:'12345',details:[{matchId:'1',sequence:'bad'}]}),env,provider)).status,400);
assert.equal((await handle(req({account:'12345',details:[{matchId:'1',sequence:'2'}],cursor:'99'}),env,provider)).status,400);
assert.equal((await handle(req({account:'12345',details:Array.from({length:11},(_,i)=>({matchId:String(i+1),sequence:'2'}))}),env,provider)).status,400);
const detailResponse=await handle(req({account:'12345',details:[{matchId:'1',sequence:'2'}]}),env,async params=>{
 assert.deepEqual(params.details,[{matchId:'1',sequence:'2'}]);assert.equal(params.maxLookups,10);return {mode:'details',runs:[]};
});
assert.equal(detailResponse.status,200);assert.equal((await detailResponse.json()).mode,'details');
console.log('Hosted history endpoint fixture checks passed. Steam live data not tested.');

const summaries=await lookupPublicProfiles(['12','13','14','4294967295','0','12'],'fixture-secret',async(url,options)=>{
 const u=new URL(url);assert.equal(u.hostname,'api.steampowered.com');assert.equal(u.pathname,'/ISteamUser/GetPlayerSummaries/v2/');assert.equal(u.searchParams.get('steamids'),'76561197960265740,76561197960265741,76561197960265742');assert.equal(options.redirect,'manual');
 return new Response(JSON.stringify({response:{players:[
 {steamid:'76561197960265740',communityvisibilitystate:3,personaname:'Public name',avatarmedium:'https://avatars.steamstatic.com/0123456789abcdef0123456789abcdef01234567_medium.jpg',realname:'discard'},
 {steamid:'76561197960265741',communityvisibilitystate:1,personaname:'Private'},
 {steamid:'76561197960265742',communityvisibilitystate:3,personaname:'Other',avatar:'https://evil.test/a.jpg'},
 {steamid:'76561197960265743',communityvisibilitystate:3,personaname:'Not requested'}]}}));
});
assert.deepEqual(summaries,[{id:'12',name:'Public name',avatar:'https://avatars.steamstatic.com/0123456789abcdef0123456789abcdef01234567_medium.jpg'},{id:'13',name:'Private',avatar:null},{id:'14',name:'Other',avatar:null}]);
const matchProvider=async()=>({runs:[{teammates:[{id:'12'},{id:'12'},{id:'0'},{id:'12345'}]}],teamUpdates:[{teammates:[{id:'13'}]}]});
const named=await handle(req({account:'12345',teammateIds:['99']}),env,matchProvider,async ids=>{assert.deepEqual(ids,['12','13']);return summaries.slice(0,2)});
assert.equal(named.status,200);const namedBody=await named.json();assert.equal(namedBody.teammateProfiles.length,2);assert.deepEqual(namedBody.profileLookup,{status:'ok',requested:2,resolved:2});
const fallback=await handle(req({account:'12345'}),env,matchProvider,async()=>{throw Error('network')});
assert.equal(fallback.status,200);const fallbackBody=await fallback.json();assert.equal(fallbackBody.runs.length,1);assert.equal(fallbackBody.profileLookup.status,'failed');assert.equal(fallbackBody.profileLookup.reason,'unavailable');
console.log('Public profile lookup: public-only fields, bounded IDs, fallback verified.');

// A fast transport budget is granted only by the authenticated server-side paid state.
const privateOrigin='https://fixture.workers.dev';let mode='paid',paidChecks=0,freeChecks=0,globalChecks=0;
const privateEnv={...env,PRIVATE_BETA:'1',PRIVATE_ORIGIN:privateOrigin,METADATA_BETA:'1',METADATA_LIMITER:{limit:async()=>{freeChecks++;return {success:true}}},PAID_METADATA_LIMITER:{limit:async()=>{paidChecks++;return {success:true}}},GLOBAL_LIMITER:{limit:async()=>{globalChecks++;return {success:true}}},FREE_METADATA:{idFromName:()=>1,get:()=>({fetch:async()=>new Response(JSON.stringify({ok:true,session:'fixture',used:1,limit:15,metadataMode:mode}))})}};
const metadataRequest=()=>new Request(privateOrigin+'/api/steam-sync',{method:'POST',headers:{Origin:privateOrigin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1','X-Midway-Run':'a'.repeat(64)},body:JSON.stringify({account:'12345',metadataMatch:'123'})});
const mockMetadata=async()=>({status:'locator-pending'});
let response=await handle(metadataRequest(),privateEnv,provider,undefined,mockMetadata);assert.equal(response.status,200);assert.equal((await response.json()).privateSync.metadataIntervalMs,6000);assert.equal(paidChecks,3);assert.equal(freeChecks,0);
mode='free';response=await handle(metadataRequest(),privateEnv,provider,undefined,mockMetadata);assert.equal(response.status,200);assert.equal((await response.json()).privateSync.metadataIntervalMs,16000);assert.equal(paidChecks,3);assert.equal(freeChecks,3);assert.equal(globalChecks,2);
mode='paid';response=await handle(metadataRequest(),{...privateEnv,PAID_METADATA_LIMITER:undefined},provider,undefined,mockMetadata);assert.equal((await response.json()).privateSync.metadataIntervalMs,16000);assert.equal(freeChecks,6);
console.log('Paid transport capability and free fallback verified.');

// Turbo is server-authorized, bounded and concurrent; no public/free batch or duplicate IDs.
const batchReq=(ids,extra={})=>new Request(privateOrigin+'/api/steam-sync',{method:'POST',headers:{Origin:privateOrigin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1','X-Midway-Run':'a'.repeat(64)},body:JSON.stringify({account:'12345',metadataMatches:ids,...extra})});
let entered=0,release;const barrier=new Promise(r=>release=r);const batchProvider=async args=>{assert.equal(args.requirePaid,true);assert.equal(args.turbo,true);entered++;if(entered===3)release();await barrier;return {status:args.matchId==='124'?'metadata-paused':'locator-pending'}};
mode='paid';const out=await handle(batchReq(['123','124','125']),privateEnv,provider,undefined,batchProvider);assert.equal(out.status,200);const b=await out.json();assert.equal(entered,3);assert.equal(b.privateSync.metadataBatchSize,3);assert.deepEqual(b.results.map(x=>x.matchId),['123','124','125']);assert.equal(b.results[1].status,'metadata-paused');
for(const invalid of [['123','123'],[],['1','2','3','4'],['bad']])assert.equal((await handle(batchReq(invalid),privateEnv,provider,undefined,batchProvider)).status,400);
assert.equal((await handle(batchReq(['123'],{metadataMatch:'124'}),privateEnv,provider,undefined,batchProvider)).status,400);
mode='free';assert.equal((await handle(batchReq(['123']),privateEnv,provider,undefined,batchProvider)).status,409);assert.equal(entered,3);
assert.equal((await handle(req({account:'12345',metadataMatches:['123']}),env,provider,undefined,batchProvider)).status,400);
console.log('Turbo batch concurrent execution, bounded input, paid authorization and partial results verified.');

{
 const ops=[];
 const historyEnv={...privateEnv,FREE_METADATA:{idFromName:()=>1,get:()=>({fetch:async url=>{
  const op=url.split('/').at(-1);ops.push(op);
  return Response.json(op==='info'?{member:{account:'12345'}}:{ok:true,session:'fixture',used:1,limit:15});
 }})}};
 const historyReq=()=>new Request(privateOrigin+'/api/steam-sync',{method:'POST',headers:metadataRequest().headers,body:JSON.stringify({account:'12345',known:[]})});
 const limited=await handle(historyReq(),{...historyEnv,SYNC_LIMITER:{limit:async()=>({success:false})}},provider);
 assert.equal(limited.status,429);assert.equal(limited.headers.get('Retry-After'),'60');
 assert.equal((await limited.json()).reason,'companion-rate-limit');assert.deepEqual(ops,['info']);
 const accepted=await handle(historyReq(),historyEnv,provider);
 assert.equal(accepted.status,200);assert.deepEqual(ops,['info','info','grant']);
}
