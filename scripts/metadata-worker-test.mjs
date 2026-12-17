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
assert.deepEqual(await getMetadata({account,matchId:id,base,cache,fetchImpl}),{status:'metadata-unavailable',reason:'event-parse-unsupported'});
assert.equal((await getMetadata({account:'999',matchId:id,base,cache,fetchImpl})).status,'public-account-unavailable');
assert.equal(posts,0);assert.equal(m.size,0);
await assert.rejects(()=>decodeMetadata(Buffer.from('invalid')),/unknown-compression/);
const packed=Buffer.from('QlpoOTFBWSZTWehEjNoAAAmRgAACPyZW4CAAIp6mjRozRChppgACVFlmfbEnpwYyQzJVEwvxdyRThQkOhEjNoA==','base64');
assert.equal((await decodeMetadata(packed)).toString(),'midway-public-metadata-fixture');
let downloads=0;const successFetch=async(url,opts)=>{if(url.startsWith('http://replay193')){downloads++;return new Response(packed)}return new Response(JSON.stringify(good))};
const parsed=await getMetadata({account,matchId:id,base,cache,fetchImpl:successFetch,parse:(bytes,m,a)=>{assert.equal(bytes.toString(),'midway-public-metadata-fixture');assert.equal(a,account);return {matchId:id,source:'midway-public-metadata',stats:{damage:123,healing:456}}}});
assert.equal(parsed.run.metadataTransport,'http');assert.equal(parsed.run.metadataIntegrity,'provisional');assert.equal(parsed.run.stats.healing,456);
assert.equal((await getMetadata({account,matchId:id,base,cache,fetchImpl:successFetch})).cached,true);assert.equal(downloads,1);
// No event POST or false queue marker. A later read still recovers the match.
{
 let available=false;
 const args={account,matchId:id,base,cache:null,fetchImpl:async(url,opts)=>{
  assert.notEqual(opts.method,'POST');
  if(url.startsWith('http://replay193'))return new Response(packed);
  return Response.json(available?good:match);
 },parse:()=>({matchId:id,source:'midway-public-metadata'})};
 assert.equal((await getMetadata(args)).reason,'event-parse-unsupported');
 assert.equal((await getMetadata({...args,lookupOnly:true})).status,'locator-not-ready');
 available=true;
 assert.equal((await getMetadata({...args,lookupOnly:true})).status,'decoded');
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
 const legacy=Buffer.from(custom);
 const key=legacy.indexOf('gold_earned');assert.ok(key>0);legacy[key]=120;
 const old={...data,metadata:{event_game_custom_table:legacy.toString('base64')}};
 for(const replay_url of ['https://replay193.valve.net/570/'+mid+'_456.dem.bz2','https://evil.example/bad']){
  const result=await read(old,{replay_url});
  assert.equal(result.run.stats.goldEarned,null);
  assert.equal(result.run.difficulty,2);assert.equal(result.run.stats.damage,1234);
  assert.equal(result.run.stats.healing,567);assert.equal(result.run.stats.bossDamage,100);
 }
 await assert.rejects(read(old,{replay_url:'https://evil.example/bad',game_mode:1}));
 const hidden=await read(data,{players:m.players.map((p,i)=>i?p:{...p,account_id:null})});
 assert.equal(hidden.peerRecovered,true);assert.equal(hidden.run,undefined);assert.equal(group.runs[String(self)],undefined);
 assert.equal(group.runs['12'].stats.damage,2222);
}

{
 const {readStratz,supplementMatch}=await import('../backend/stratz.mjs');
 const {publicMatch:m,account:self,metadata}=await import('./replay-test.mjs');
 const {execFileSync}=await import('node:child_process');
 const mid=String(m.match_id),allowed=new Set([String(self)]);
 const row={id:m.match_id,gameMode:'EVENT',startDateTime:m.start_time,durationSeconds:m.duration,clusterId:193,replaySalt:456,
 players:m.players.map(p=>({playerSlot:p.player_slot,heroId:p.hero_id,steamAccountId:p.account_id,deaths:p.deaths}))};
 const probe=changes=>readStratz(mid,'fixture',async()=>Response.json({data:{match:{...row,...changes}}}));
 for(const changes of [{gameMode:'TURBO'},{id:42},{players:row.players.slice(1)}])assert.equal((await probe(changes)).reason,'stratz-invalid');
 for(const replaySalt of [0,-1,4294967296,'00456','456x','1e3','-1','4294967296',null])assert.equal((await probe({replaySalt})).hasLocator,false);
 for(const status of [401,403,429])assert.equal((await readStratz(mid,'fixture',async()=>new Response('secret',{status}))).reason,status===429?'stratz-limit':'stratz-auth');
 assert.equal((await readStratz(mid,'fixture',async()=>Response.json({errors:[{message:'secret'}]}))).reason,'stratz-query-error');
 const decimal=await probe({clusterId:'193',replaySalt:'4294967295'});
 assert.equal(decimal.hasLocator,true);assert.equal(decimal.match.replaySalt,4294967295);
 assert.deepEqual(decimal.coordinates,{cluster:'decimal-text',salt:'decimal-text'});
 const missing=await probe({clusterId:null});
 assert.equal(missing.hasLocator,false);assert.equal(missing.coordinates.cluster,'missing');
 assert.equal(supplementMatch({...m,cluster:193},missing,allowed).match.replay_salt,456);
 assert.equal(supplementMatch({...m,cluster:193},await probe({replaySalt:null}),allowed).reason,'stratz-no-locator');
 assert.equal(supplementMatch({...m,cluster:193},await probe({clusterId:-1}),allowed).reason,'stratz-no-locator');
 const verified=await probe({});
 assert.equal(supplementMatch({...m,duration:1},verified,allowed).reason,'stratz-conflict');
 assert.equal(supplementMatch({...m,players:m.players.map(p=>({...p,account_id:42}))},verified,allowed).reason,'stratz-conflict');
 const anon={...m,players:m.players.map(p=>({...p,account_id:null}))};
 assert.deepEqual(supplementMatch(anon,verified,allowed).match.players.map(p=>p.account_id),[Number(self),null,null,null]);
 let calls=0;
 const result=await getMetadata({account:String(self),matchId:mid,base,cache:null,alternateLookup:(v,a)=>supplementMatch(v,verified,a),fetchImpl:async(url,opts)=>{
  calls++;if(url.includes('opendota.com'))return Response.json(anon);
  assert.equal(url,'https://replay193.valve.net/570/'+mid+'_456.meta.bz2');assert.equal(opts.headers,undefined);
  return new Response(execFileSync('bzip2',['-c'],{input:Buffer.from(metadata)}));
 }});
 assert.equal(calls,2);assert.equal(result.run.metadataOrigin,'stratz-valve');
 assert.equal(result.run.difficulty,2);assert.equal(result.run.stats.bossDamage,100);assert.equal(result.run.stats.healing,567);
}

{
 const {finalInventory}=await import('./steam-core.mjs');
 const {collectionItems}=globalThis.MidwayReplay;
 const slots={item_0:63,item_1:154,item_2:156,item_3:139,item_4:12299,item_5:2,backpack_0:12303,item_neutral:12422};
 assert.deepEqual(finalInventory(slots),[63,154,156,139,12299,2,12303]);
 assert.deepEqual(collectionItems({itemIds:finalInventory(slots)}),[{id:'item_dc_paladin_sword',souvenir:false}]);
 assert.deepEqual(collectionItems({itemIds:[12422,12324,12303,'12299',0]}),[]);
 assert.equal(collectionItems({itemIds:[940,12322,12322,13077]}).length,3);
 const observed=[];
 const result=await getMetadata({account,matchId:id,base,cache:null,observeInventory:v=>observed.push(v),fetchImpl:async()=>Response.json({...match,start_time:1797000000,players:match.players.map(p=>({...p,...slots,hero_id:95,hero_damage:3838}))})});
 assert.equal(result.reason,'event-parse-unsupported');assert.equal(observed.length,1);
 assert.equal(observed[0].account,account);assert.deepEqual(observed[0].itemIds,finalInventory(slots));assert.equal(observed[0].hero_damage,undefined);
}
