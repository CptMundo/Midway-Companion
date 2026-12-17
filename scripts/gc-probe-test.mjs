import assert from 'node:assert/strict';
import {GC,varint,matchRequest,helloPayload,inspectMatchResponse} from './gc-probe-core.mjs';
const field=(tag,n)=>Buffer.concat([varint(tag*8),varint(n)]);
const bytes=(tag,b)=>Buffer.concat([varint(tag*8+2),varint(b.length),b]);
const fixed=(tag,n)=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return Buffer.concat([varint(tag*8+5),b]);};
const match=(state=0,mode=19,lobby=12,count=4)=>Buffer.concat([field(6,12345),field(31,mode),field(16,lobby),field(10,123),fixed(13,456),field(34,state),...Array.from({length:count},()=>bytes(5,Buffer.alloc(0)))]);
const response=(m,result=1)=>Buffer.concat([field(1,result),bytes(2,m)]);
assert.equal(GC.request,7095);
assert.equal(matchRequest('12345').toString('hex'),'08b960');
assert.equal(helloPayload().toString('hex'),'3801');
assert.throws(()=>matchRequest('0'));
assert.throws(()=>matchRequest('18446744073709551616'));
assert.equal(inspectMatchResponse(response(match()),'12345').status,'locator-found');
assert.equal(inspectMatchResponse(response(match(2)),'12345').status,'locator-unavailable');
assert.equal(inspectMatchResponse(response(match(0,22)),'12345').status,'not-event');
assert.equal(inspectMatchResponse(response(match(0,19,12,3)),'12345').status,'not-event');
assert.equal(inspectMatchResponse(response(match()),'12346').status,'identity-mismatch');
assert.equal(inspectMatchResponse(response(match(),2),'12345').status,'unavailable');
assert.throws(()=>inspectMatchResponse(Buffer.from([0x12,0xff]),'12345'));
assert.ok(!('salt' in inspectMatchResponse(response(match()),'12345')));
console.log('GC public replay locator fixture tests passed; no network or authentication used.');

assert.equal(inspectMatchResponse(response(match(1)),'12345').reason,'not-recorded');
assert.equal(inspectMatchResponse(response(match(2)),'12345').reason,'expired');
assert.equal(inspectMatchResponse(response(match(3)),'12345').reason,'unknown-state');
{
 const {metadata,publicMatch:m,account}=await import('./replay-test.mjs');
 const {validateEventFile}=await import('./gc-replay-validation.mjs');
 const {execFileSync}=await import('node:child_process');
 const id=String(m.match_id);
 const raw=Buffer.concat([field(6,m.match_id),field(31,19),field(16,12),field(10,193),fixed(13,4294967295),
  field(3,m.duration),fixed(4,m.start_time),fixed(47,98765),
  ...m.players.map(p=>bytes(5,Buffer.concat([field(1,p.account_id),field(2,p.player_slot),field(3,p.hero_id),field(15,p.deaths)])))]);
 let locator,publicMatch;
 const report=inspectMatchResponse(response(raw),id,(l,v)=>{locator=l;publicMatch=v});
 assert.equal(report.reason,'available');
 assert.ok(!JSON.stringify(report).includes('4294967295'));
 assert.ok(!JSON.stringify(publicMatch).includes('98765'));
 let requests=0;
 const fetchImpl=async(url,opts)=>{
  requests++;assert.equal(url,'https://replay193.valve.net/570/'+id+'_4294967295.meta.bz2');
  assert.equal(opts.redirect,'manual');assert.equal(opts.headers,undefined);
  return new Response(execFileSync('bzip2',['-c'],{input:Buffer.from(metadata)}));
 };
 const own=String(account);
 await assert.rejects(validateEventFile(locator,publicMatch,'999',{fetchImpl}),/unverified/);
 await assert.rejects(validateEventFile(locator,{...publicMatch,players:m.players.map(p=>({...p,player_slot:0}))},own,{fetchImpl}),/unverified/);
 assert.equal(requests,0);
 const score=await validateEventFile(locator,publicMatch,own,{fetchImpl});
 assert.equal(requests,1);assert.equal(score.status,'public-event-metadata-verified');
 assert.equal(score.difficulty,2);assert.equal(score.stats.damage,1234);assert.equal(score.stats.healing,567);assert.equal(score.stats.bossDamage,100);
 assert.equal(score.stats.damageTaken,789);assert.equal(score.stats.goldEarned,1000);
 for(const k of ['matchId','account_id','players','salt','cluster'])assert.ok(!(k in score));
 await assert.rejects(validateEventFile(locator,{...publicMatch,duration:1},own,{fetchImpl}),/duration/i);
 await assert.rejects(validateEventFile(locator,publicMatch,own,{fetchImpl:async()=>new Response(null,{status:302})}),/metadata-http-302/);
 console.log('GC public metadata fixture passed. No Steam login or external request.');
}

{
 const {retrieve,queue}=await import('./replay-watch.mjs');
 const id='9149937537',account='42',data={at:1,account,ids:[id,id,'../a',123]};
 assert.deepEqual(queue(data,2),[id]);
 assert.deepEqual(queue(data,130000),[]);
 const m={match_id:Number(id),game_mode:19,lobby_type:12,players:[{},{},{},{}],cluster:189,duration:60,start_time:1234};
 const request=async()=>Response.json(m);
 await assert.rejects(retrieve(id,account,{request}),/no-locator/);
 m.replay_url='http://replay189.valve.net/570/'+id+'_5.dem.bz2';
 const parse=async()=>({matchId:id,start:1234,duration:60,players:[{account}]});
 const download=async(loc,options)=>{
  if(!options)throw TypeError('fetch failed');
  return options.fetchImpl('',{});
 };
 const req=async(url,opts)=>{
  if(url.startsWith('https:'))return request();
  assert.equal(url,m.replay_url);assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');
  return 'bytes';
 };
 const options={request:req,download,parse};
 await assert.rejects(retrieve(id,account,options),/fetch failed/);
 assert.deepEqual(await retrieve(id,account,{...options,allowHttp:true}),{transport:'http',bytes:'bytes'});
 await assert.rejects(retrieve(id,'43',{...options,download:async()=>1}),/identity-mismatch/);
 m.replay_url='https://example.org/570/'+id+'_5.dem.bz2';
 await assert.rejects(retrieve(id,account,options),/invalid-locator/);
}

{
 const {retrieve}=await import('./replay-watch.mjs');
 const players=[0,1,2,3].map(i=>({hero_id:10+i,player_slot:i,account_id:42+i}));
 const m={match_id:12345,game_mode:19,lobby_type:12,cluster:189,start_time:1234,duration:60,players};
 const alt={id:12345,gameMode:'EVENT',startDateTime:1234,durationSeconds:60,clusterId:189,replaySalt:'555',players:players.map(p=>({heroId:p.hero_id,playerSlot:p.player_slot,steamAccountId:p.account_id}))};
 const request=async(url,opts)=>{
  if(url.startsWith('https://api.opendota.com/')){assert.equal(opts.headers,undefined);return Response.json(m)}
  assert.equal(url,'https://api.stratz.com/graphql');
  assert.equal(opts.headers.Authorization,'Bearer fixture');
  return Response.json({data:{match:alt}});
 };
 const opts={request,stratzToken:'fixture',download:async loc=>{assert.equal(loc.salt,555);return 'ok'},parse:async()=>({matchId:'12345',start:1234,duration:60,players:[{account:'42'}]})};
 assert.equal((await retrieve('12345','42',opts)).bytes,'ok');
 alt.clusterId=190;
 await assert.rejects(retrieve('12345','42',opts),/stratz-conflict/);
 alt.clusterId=189;alt.replaySalt=null;
 await assert.rejects(retrieve('12345','42',opts),/stratz-no-locator/);
}
