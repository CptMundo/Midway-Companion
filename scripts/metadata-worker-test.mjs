import assert from 'node:assert/strict';
import {metadataLocator,getMetadata,decodeMetadata} from '../backend/metadata.mjs';
import {handle} from '../backend/history-worker.mjs';
const match={match_id:12345,game_mode:19,lobby_type:12,players:[123,124,125,126].map(account_id=>({account_id}))};
const id='12345',account='123',base='https://worker.example/api/steam-sync';
const good={...match,replay_url:'http://replay193.valve.net/570/12345_456.dem.bz2'};
assert.equal(metadataLocator(good,id),'http://replay193.valve.net/570/12345_456.meta.bz2');
assert.equal(metadataLocator({...good,replay_url:good.replay_url.replace('http:','https:')},id),'https://replay193.valve.net/570/12345_456.meta.bz2');
for(const replay_url of ['http://evil.example/570/12345_456.dem.bz2','http://replay193.valve.net/570/98765_456.dem.bz2','http://replay193.valve.net/570/12345_456.dem.bz2?x=1'])assert.throws(()=>metadataLocator({...match,replay_url},id));
assert.equal(metadataLocator({...match,cluster:193,replay_salt:456},id),'https://replay193.valve.net/570/12345_456.meta.bz2');
assert.equal(metadataLocator({...match,cluster:193,replay_salt:0},id),null);
assert.equal(metadataLocator({...match,cluster:'evil.example',replay_salt:456},id),null);
assert.equal(metadataLocator({...match,cluster:193,replay_salt:4294967296},id),null);
const m=new Map(),cache={match:async k=>m.get(k.url)?.clone(),put:async(k,v)=>m.set(k.url,v.clone())};
let posts=0;const fetchImpl=async(url,opts)=>{assert.equal(opts.redirect,'manual');if(opts.method==='POST'){posts++;return new Response(JSON.stringify({job:{jobId:'1'}}))}return new Response(JSON.stringify(match))};
assert.equal((await getMetadata({account,matchId:id,base,cache,fetchImpl})).status,'locator-requested');
assert.equal((await getMetadata({account,matchId:id,base,cache,fetchImpl})).status,'locator-pending');
assert.equal(posts,1);
assert.equal((await getMetadata({account:'999',matchId:id,base,cache,fetchImpl})).status,'public-account-unavailable');assert.equal(posts,1);
await assert.rejects(()=>decodeMetadata(Buffer.from('invalid')),/unknown-compression/);
const packed=Buffer.from('QlpoOTFBWSZTWehEjNoAAAmRgAACPyZW4CAAIp6mjRozRChppgACVFlmfbEnpwYyQzJVEwvxdyRThQkOhEjNoA==','base64');
assert.equal((await decodeMetadata(packed)).toString(),'midway-public-metadata-fixture');
let downloads=0;const successFetch=async(url,opts)=>{if(url.startsWith('http://replay193')){downloads++;return new Response(packed)}return new Response(JSON.stringify(good))};
const parsed=await getMetadata({account,matchId:id,base,cache,fetchImpl:successFetch,parse:(bytes,m,a)=>{assert.equal(bytes.toString(),'midway-public-metadata-fixture');assert.equal(a,account);return {matchId:id,source:'midway-public-metadata',stats:{damage:123,healing:456}}}});
assert.equal(parsed.run.metadataTransport,'http');assert.equal(parsed.run.metadataIntegrity,'provisional');assert.equal(parsed.run.stats.healing,456);
assert.equal((await getMetadata({account,matchId:id,base,cache,fetchImpl:successFetch})).cached,true);assert.equal(downloads,1);
// A rejected POST is not a queued job. A shared six-hour marker suppresses repeat POSTs
// while still permitting a later GET to find the actual replay locator.
{
 const entries=new Map(),negativeCache={match:async k=>entries.get(k.url)?.clone(),put:async(k,v)=>entries.set(k.url,v.clone()),delete:async k=>entries.delete(k.url)};
 let requests=0,lookups=0,available=false;
 const rejectedFetch=async(url,opts)=>{
  if(opts.method==='POST'){requests++;return new Response('{"error":"match ID not found"}',{status:400})}
  if(url.startsWith('http://replay193'))return new Response(packed);
  lookups++;return new Response(JSON.stringify(available?good:match));
 };
 const args={account,matchId:id,base,cache:negativeCache,fetchImpl:rejectedFetch,parseRejectionDiagnostic:()=> 'match-not-found',parse:()=>({matchId:id,source:'midway-public-metadata'})};
 const rejected=await getMetadata(args);
 assert.equal(rejected.status,'metadata-unavailable');
 assert.equal(rejected.reason,'parse-request-upstream-http-400');
 assert.equal(rejected.providerDiagnostic,'match-not-found');
 assert.ok(rejected.retryAt>Date.now()+5*3600000);
 const repeat=await getMetadata(args);
 assert.deepEqual(repeat,rejected);assert.equal(requests,1);assert.equal(lookups,2);
 const marker=[...entries.values()][0];assert.match(marker.headers.get('cache-control'),/max-age=21600/);
 const early=await getMetadata({...args,lookupOnly:true});assert.equal(early.status,'locator-not-ready');assert.equal(early.providerDiagnostic,'match-not-found');assert.equal(requests,1);assert.equal(lookups,3);assert.equal((await [...entries.values()][0].clone().json()).retryAt,rejected.retryAt);
 available=true;
 assert.equal((await getMetadata({...args,lookupOnly:true})).status,'decoded');assert.equal(requests,1);
 // Authentication rejection is not cached as a missing replay: a corrected key may work.
 entries.clear();available=false;
 await assert.rejects(()=>getMetadata({...args,parseRejectionDiagnostic:()=> 'invalid-key-format'}),/parse-request-upstream-http-400/);
 assert.equal(entries.size,0);
 // Unknown provider content must never become a diagnostic or leak into cache.
 const unknown=await getMetadata({...args,parseRejectionDiagnostic:()=> 'secret arbitrary provider body'});
 assert.equal(unknown.providerDiagnostic,'unclassified-http-400');
 assert.ok(!JSON.stringify(unknown).includes('secret'));
}
// A validated cluster and salt can avoid the rejected parse POST entirely.
{
 let calls=0;
 const direct=await getMetadata({account,matchId:id,base,cache:null,fetchImpl:async(url,opts)=>{calls++;assert.notEqual(opts.method,'POST');if(url.startsWith('https://replay193'))return new Response(packed);return new Response(JSON.stringify({...match,cluster:193,replay_salt:456}));},parse:()=>({matchId:id,source:'midway-public-metadata'})});
 assert.equal(direct.status,'decoded');assert.equal(calls,2);
}
const allow={limit:async()=>({success:true})},env={STEAM_API_KEY:'test',SYNC_LIMITER:allow,GLOBAL_LIMITER:allow,METADATA_LIMITER:allow,METADATA_BETA:'1'};
const req=body=>new Request(base,{method:'POST',headers:{Origin:'https://cptmundo.github.io','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify(body)});
const unused=()=>{throw Error('Unexpected Steam call')};
const result=await handle(req({account,metadataMatch:id}),env,unused,unused,async args=>{assert.equal(args.account,account);assert.equal(args.matchId,id);return {status:'locator-pending'}});
assert.equal(result.status,200);assert.deepEqual(await result.json(),{status:'locator-pending',accountId:account,matchId:id});
assert.equal((await handle(req({account,metadataMatch:id,known:[]}),env,unused)).status,400);
assert.equal((await handle(req({account,metadataMatch:id}),{...env,METADATA_BETA:'0'},unused)).status,503);
assert.equal((await handle(req({account,metadataMatch:id}),env,unused)).status,503); // No free coordinator, no direct upstream fallback.
assert.equal((await handle(req({account,metadataMatch:id}),{...env,METADATA_LIMITER:{limit:async()=>({success:false})}},unused,unused,unused)).status,429);
console.log('Metadata beta worker: strict locator, bounded request, cache cooldown, opt-in capability and rate limit tests passed.');

// Metadata and Steam have separate per-IP/account budgets; global cap remains shared.
const metaKeys=[],globalKeys=[];let steamCalls=0;
const separated={...env,SYNC_LIMITER:{limit:async()=>{steamCalls++;return {success:false}}},METADATA_LIMITER:{limit:async({key})=>{metaKeys.push(key);return {success:true}}},GLOBAL_LIMITER:{limit:async({key})=>{globalKeys.push(key);return {success:true}}}};
assert.equal((await handle(req({account,metadataMatch:id}),separated,unused,unused,async()=>({status:'locator-pending'}))).status,200);
assert.equal(steamCalls,0);assert.deepEqual(metaKeys.sort(),['account:123','all','ip:192.0.2.1']);assert.deepEqual(globalKeys,['all']);
assert.equal((await handle(req({account,metadataMatch:id}),{...separated,GLOBAL_LIMITER:{limit:async()=>({success:false})}},unused,unused,unused)).status,429);
assert.equal((await handle(req({account}),separated,unused)).status,429);assert.equal(steamCalls,2);

// HTTPS negotiation failure for a validated public Valve locator: retry only that same host/path over HTTP.
const tlsMatch={...good,match_id:12346,replay_url:'https://replay193.valve.net/570/12346_456.dem.bz2'};
const seen=[];
const tlsFetch=async(url,opts)=>{seen.push(url);if(url.startsWith('https://replay193'))throw new TypeError('fetch failed');if(url.startsWith('http://replay193'))return new Response(packed);return new Response(JSON.stringify(tlsMatch))};
const tlsResult=await getMetadata({account,matchId:'12346',base,cache,fetchImpl:tlsFetch,parse:()=>({matchId:'12346',source:'midway-public-metadata',stats:{damage:123}})});
assert.equal(tlsResult.run.metadataTransport,'http');assert.deepEqual(seen.slice(1),['https://replay193.valve.net/570/12346_456.meta.bz2','http://replay193.valve.net/570/12346_456.meta.bz2']);
await assert.rejects(()=>getMetadata({account,matchId:'12347',base,cache,fetchImpl:async()=>{throw new TypeError('secret upstream error')}}),/^Error: opendota-type-error$/);
const badMatch={...good,match_id:12348,replay_url:'http://replay193.valve.net/570/12348_456.dem.bz2'};
await assert.rejects(()=>getMetadata({account,matchId:'12348',base,cache,fetchImpl:async(url)=>url.startsWith('http://replay')?new Response('bad'):new Response(JSON.stringify(badMatch))}),/decompress-unknown-compression/);
const diag=await handle(req({account,metadataMatch:id}),env,unused,unused,async()=>{throw Error('valve-download-type-error')});
assert.equal((await diag.json()).reason,'valve-download-type-error');
const privateError=await handle(req({account,metadataMatch:id}),env,unused,unused,async()=>{throw Error('private-token-value')});
assert.equal((await privateError.json()).reason,'download-or-decode-failed');

// Emulate the actual Worker runtime: reject unsupported redirect mode and unbound fetch.
const originalFetch=globalThis.fetch;
let runtimeCalls=0;
try{
 globalThis.fetch=async function(url,opts){
  assert.equal(this,globalThis,'fetch receiver must be preserved');
  if(opts.redirect==='error')throw new TypeError('unsupported redirect mode');
  assert.equal(opts.redirect,'manual');runtimeCalls++;
  if(url.startsWith('http://replay193'))return new Response(packed);
  assert.ok(url.startsWith('https://api.opendota.com/'));
  return new Response(JSON.stringify({...good,match_id:12349,replay_url:'http://replay193.valve.net/570/12349_456.dem.bz2'}));
 };
 const compatible=await getMetadata({account,matchId:'12349',base,cache,parse:()=>({matchId:'12349',source:'midway-public-metadata',stats:{damage:344907,healing:87951}})});
 assert.equal(compatible.status,'decoded');assert.equal(runtimeCalls,2);
}finally{globalThis.fetch=originalFetch}
let redirectCalls=0;
await assert.rejects(()=>getMetadata({account,matchId:'12350',base,cache,fetchImpl:async(url,opts)=>{assert.equal(opts.redirect,'manual');redirectCalls++;return new Response(null,{status:302,headers:{Location:'https://example.com/never-follow'}})}}),/opendota-upstream-http-302/);
assert.equal(redirectCalls,1);
const redirectMatch={...good,match_id:12351,replay_url:'https://replay193.valve.net/570/12351_456.dem.bz2'};
let valveCalls=0;
await assert.rejects(()=>getMetadata({account,matchId:'12351',base,cache,fetchImpl:async(url,opts)=>{assert.equal(opts.redirect,'manual');if(url.includes('replay193')){valveCalls++;return new Response(null,{status:302,headers:{Location:'https://example.com/never-follow'}})}return new Response(JSON.stringify(redirectMatch))}}),/valve-http-302/);
assert.equal(valveCalls,1);
console.log('Worker fetch compatibility and no-redirect regression passed.');

 // Scheduled recovery: a verified locator is reusable without another paid API lookup.
 {
  const entries=new Map(),recoveryCache={match:async k=>entries.get(k.url)?.clone(),put:async(k,v)=>entries.set(k.url,v.clone()),delete:async k=>entries.delete(k.url)};
  let api=0,cdn=0,observed;
  const recoveryFetch=async(url,opts)=>{assert.notEqual(opts.method,'POST');if(url.includes('api.opendota.com')){api++;return new Response(JSON.stringify(good))}cdn++;return new Response(packed)};
  const args={account,matchId:id,base,cache:recoveryCache,sharedCache:true,reuseLocator:true,authorizedAccounts:['124'],fetchImpl:recoveryFetch,observeGroup:g=>{observed=g},parse:(bytes,m,a)=>{if(a==='123')throw Error('invalid requested player');return {matchId:id,source:'midway-public-metadata',stats:{goldEarned:Number(a)}}}};
  const first=await getMetadata({...args,retainRaw:true});
  assert.equal(first.status,'public-account-unavailable');assert.equal(first.peerRecovered,true);assert.equal(observed.runs['124'].stats.goldEarned,124);assert.equal(observed.runs['123'],undefined);
  assert.equal(api,1);assert.equal(cdn,1);
  const offline=await getMetadata({...args,cacheOnly:true,redecode:true,fetchImpl:()=>{throw Error('network forbidden')},parse:(bytes,m,a)=>({matchId:id,source:'midway-public-metadata',stats:{goldEarned:Number(a)}})});
  assert.equal(offline.rawCache,true);assert.equal(offline.run.stats.goldEarned,123);assert.equal(api,1);assert.equal(cdn,1);
  const deniedOffline=await getMetadata({...args,account:'999',authorizedAccounts:[],cacheOnly:true,redecode:true,fetchImpl:()=>{throw Error('network forbidden')}});assert.equal(deniedOffline.status,'raw-cache-unavailable');
  // Bypass only the incomplete group scorecard; the verified locator remains reusable.
  for(const key of entries.keys())if(key.endsWith('/match/'+id))entries.delete(key);
  const second=await getMetadata({...args,parse:(bytes,m,a)=>({matchId:id,source:'midway-public-metadata',stats:{goldEarned:Number(a)}})});
  assert.equal(second.run.stats.goldEarned,123);assert.equal(api,1);assert.equal(cdn,2);
  // An unrelated requesting account cannot use the locator or recover any other player's data.
  for(const key of entries.keys())if(key.endsWith('/match/'+id))entries.delete(key);
  const denied=await getMetadata({...args,account:'999',authorizedAccounts:[]});
  assert.equal(denied.status,'public-account-unavailable');assert.equal(cdn,2);
 }

{
 const publicMatch={...match,players:[{},{},{},{}],start_time:1796674494,duration:2488,od_data:{has_gcdata:false}};
 const observed=[];let calls=0;
 const query=m=>getMetadata({account,matchId:id,base,cache:null,observeDuration:v=>observed.push(v),fetchImpl:async()=>{calls++;return Response.json(m)}});
 const result=await query(publicMatch);
 assert.equal(result.reason,'no-public-ids-no-gcdata');assert.equal(calls,1);
 assert.deepEqual(observed,[{matchId:id,start:1796674494,duration:2488,sequence:null}]);
 await assert.rejects(query({...publicMatch,match_id:12346}));assert.equal(observed.length,1);
}

{
 const {publicMatch:m,account:self,custom}=await import('./replay-test.mjs');
 const mid=String(m.match_id),encoded=Buffer.from(custom).toString('base64');
 const data={match_id:mid,metadata:{event_game_custom_table:encoded}};
 let calls=0,group;
 const read=(d,changes={})=>getMetadata({account:String(self),matchId:mid,base,cache:null,sharedCache:true,lookupOnly:true,authorizedAccounts:['12'],observeGroup:g=>group=g,fetchImpl:async(url,opts)=>{
   calls++;assert.ok(url.includes('api.opendota.com'));assert.notEqual(opts.method,'POST');
   return Response.json({...m,metadata:{data:d},...changes});
 }});
 const ok=await read(data);assert.equal(ok.status,'decoded');assert.equal(ok.run.metadataOrigin,'opendota-event-table');
 assert.equal(ok.run.stats.goldEarned,1000);assert.equal(ok.run.stats.damage,1234);assert.equal(group.runs['12'].stats.damage,2222);assert.equal(calls,1);
 assert.equal((await read({...data,match_id:'99'})).status,'locator-not-ready');
 assert.equal((await read(data,{duration:1201})).status,'locator-not-ready');
 assert.equal((await read({...data,metadata:{event_game_custom_table:'VkJLVxxx'}})).status,'locator-not-ready');
 const hidden=await read(data,{players:m.players.map((p,i)=>i?p:{...p,account_id:null})});
 assert.equal(hidden.peerRecovered,true);assert.equal(hidden.run,undefined);assert.equal(group.runs[String(self)],undefined);
 assert.equal(group.runs['12'].stats.damage,2222);
}
