import assert from 'node:assert/strict';
import '../replay-parser.js';
const enc=new TextEncoder(),cat=(...a)=>Uint8Array.from(a.flatMap(b=>Array.from(b)));
function vi(x){let n=BigInt(x),r=[];do{let c=Number(n&127n);n>>=7n;r.push(c|(n?128:0))}while(n);return Uint8Array.from(r)}
const bytes=(f,b)=>cat(vi((f<<3)|2),vi(b.length),b);
const str=(f,s)=>bytes(f,enc.encode(s));
const integer=(f,v)=>cat(vi(f<<3),vi(v));
function fixed(f,n){const b=new Uint8Array(4);new DataView(b.buffer).setUint32(0,n,true);return cat(vi((f<<3)|5),b)}
function cstr(s){return cat(enc.encode(s),[0])}
function kv(o){const out=[];for(const [k,v] of Object.entries(o)){if(typeof v==='object')out.push(cat([0],cstr(k),kv(v)));else if(typeof v==='string')out.push(cat([1],cstr(k),cstr(v)));else if(typeof v==='bigint'){const b=new Uint8Array(8);new DataView(b.buffer).setBigUint64(0,v,true);out.push(cat([7],cstr(k),b))}else{const b=new Uint8Array(4);new DataView(b.buffer).setInt32(0,v,true);out.push(cat([2],cstr(k),b))}}return cat(...out,[11])}
function bitMessages(messages){let out=[],i=0;function put(v,n){for(let j=0;j<n;j++,i++){if(!out[i>>3])out[i>>3]=0;out[i>>3]|=((v>>>j)&1)<<(i&7)}}for(const [type,b] of messages){put((type&15)|32,6);put(type>>>4,8);for(const x of vi(b.length))put(x,8);for(const x of b)put(x,8)}return Uint8Array.from(out)}
function frame(type,tick,payload){return cat(vi(type),vi(tick),vi(payload.length),payload)}
function snappyLiteral(b){const n=b.length-1;const tag=n<60?[n<<2]:n<256?[240,n]:[244,n&255,n>>>8];return cat(vi(b.length),tag,b)}
const matchId=1234567890,steamBase=76561197960265728n,account=12345;
const header=str(10,'dark_carnival');
const players=[account,12,13,14].map((id,i)=>cat(integer(1,id),integer(2,i),integer(3,135),integer(15,3),integer(81,i)));
const details=cat(integer(3,1200),fixed(4,1797000000),...players.map(p=>bytes(5,p)),integer(6,matchId),integer(16,12),integer(31,19));
const data={event_name:'dark_carnival',won_game:1,first_form_victory:1,reached_aghanim:0,ascension_level:1,rounds_played:14,game_time:1200,player_list:{0:{deaths:3,hero_damage:1234,healing:567,boss_damage:100,damage_taken:789,gold_earned:1000,creep_kills:4,captain_kills:2,elite_kills:1,item_list:{1:{name:'item_dark_carnival_relic_example',level:1,souvenir:1,slot:-1,affix_list:{1:{name:'example_affix',level:2,bonus_pct:25}}}},ability_list:{1:{name:'example_skill',level:4}}}},round_list:{1:{round:1,encounter_name:'example_round',stars_earned:3,max_stars:3,gold_earned:100}}};
data.player_list[1]={...data.player_list[0],hero_damage:2222,healing:888};
const custom=cat(enc.encode('VBKV'),[0,0,0,0],kv({dark_carnival_event_metadata:data}));
const metadata=cat(integer(2,matchId),bytes(3,bytes(5,custom)));
const packet=bytes(3,bitMessages([[557,metadata],[558,details]]));
const footer=bytes(4,bytes(4,cat(integer(1,matchId),integer(2,19),integer(3,2),bytes(4,integer(4,steamBase+BigInt(account))))));
const file=cat(enc.encode('PBDEMS2\0'),new Uint8Array(8),frame(1,0,header),frame(71,10,snappyLiteral(packet)),frame(0,11,new Uint8Array()),frame(2,11,footer));
const result=await globalThis.MidwayReplay.parse(file,String(account));const r=result.runs[0];
assert.equal(r.matchId,String(matchId));assert.equal(r.hero,'Dawnbreaker');assert.equal(r.difficulty,2);assert.equal(r.duration,1200);assert.equal(r.stats.damage,1234);assert.equal(r.stats.healing,567);assert.equal(r.stats.kills,7);assert.equal(r.stats.deaths,3);assert.equal(r.augments.length,1);assert.equal(r.augments[0].bonusPct,25);assert.equal(r.result,'win');
await assert.rejects(()=>globalThis.MidwayReplay.parse(file,'777'),/did not play/);
await assert.rejects(()=>globalThis.MidwayReplay.parse(file.subarray(0,20),String(account)));
console.log('Replay parser tests passed (synthetic fixtures, no real account data).');

const publicMatch={match_id:matchId,game_mode:19,lobby_type:12,start_time:1797000000,duration:1200,players:[account,12,13,14].map((id,i)=>({account_id:id,player_slot:i,hero_id:135,deaths:3}))};
const standalone=globalThis.MidwayReplay.parsePublicMetadata(metadata,publicMatch,String(account));
assert.equal(standalone.source,'midway-public-metadata');assert.deepEqual(standalone.stats,r.stats);assert.deepEqual(standalone.items,r.items);assert.equal(standalone.result,r.result);assert.equal(standalone.difficulty,r.difficulty);
assert.throws(()=>globalThis.MidwayReplay.parsePublicMetadata(metadata,{...publicMatch,match_id:456},String(account)),/match ID/);
assert.throws(()=>globalThis.MidwayReplay.parsePublicMetadata(metadata,publicMatch,'777'),/not uniquely identified/);
assert.throws(()=>globalThis.MidwayReplay.parsePublicMetadata(metadata,{...publicMatch,duration:1201},String(account)),/duration differ/);
assert.throws(()=>globalThis.MidwayReplay.parsePublicMetadata(metadata,{...publicMatch,players:publicMatch.players.map((p,i)=>({...p,player_slot:0}))},String(account)),/slots/);
assert.throws(()=>globalThis.MidwayReplay.parsePublicMetadata(metadata,{...publicMatch,players:publicMatch.players.map((p,i)=>({...p,deaths:4}))},String(account)),/slot verification/);
assert.equal(standalone.stats.goldEarned,1000);assert.equal(standalone.stats.bossDamage,100);assert.equal(standalone.stats.damageTaken,789);
const missingLists={...data,player_list:{...data.player_list,0:{...data.player_list[0]}}};delete missingLists.player_list[0].item_list;delete missingLists.player_list[0].ability_list;delete missingLists.round_list;
const missingMetadata=cat(integer(2,matchId),bytes(3,bytes(5,cat(enc.encode('VBKV'),[0,0,0,0],kv({dark_carnival_event_metadata:missingLists})))));
const missing=globalThis.MidwayReplay.parsePublicMetadata(missingMetadata,publicMatch,String(account));assert.equal(missing.items,null);assert.equal(missing.souvenirs,null);assert.equal(missing.augments,null);assert.equal(missing.abilities,null);assert.equal(missing.rounds,null);
console.log('Public metadata scorecard fixture checks passed; real CDN data not verified.');


 // Exact official Gold field: exercise actual VBKV uint64 encoding, decimal text and invalid values.
 function goldFixture(value, present=true){
  const row={...data.player_list[0]};
  if(present)row.gold_earned=value;else delete row.gold_earned;
  const table={...data,player_list:{...data.player_list,0:row,1:{...data.player_list[1],gold_earned:9876}}};
  return cat(integer(2,matchId),bytes(3,bytes(5,cat(enc.encode('VBKV'),[0,0,0,0],kv({dark_carnival_event_metadata:table})))));
 }
 for(const [value,expected,evidence] of [[0,0,'present'],[0n,0,'present'],[4294967296n,4294967296,'present'],['123456',123456,'present'],[9007199254740991n,Number.MAX_SAFE_INTEGER,'present'],[9007199254740992n,null,'invalid'],['',null,'invalid'],['1.5',null,'invalid'],['-1',null,'invalid'],['1e3',null,'invalid'],[-1,null,'invalid']]){
  const fixture=goldFixture(value);
  const own=globalThis.MidwayReplay.parsePublicMetadata(fixture,publicMatch,String(account));
  assert.equal(own.stats.goldEarned,expected);assert.equal(own.goldEvidence,evidence);
  assert.equal(own.stats.damage,1234);assert.equal(own.stats.healing,567);assert.equal(own.difficulty,2);
  const peer=globalThis.MidwayReplay.parsePublicMetadata(fixture,publicMatch,'12');
  assert.equal(peer.stats.goldEarned,9876);assert.equal(peer.stats.damage,2222);
 }
 const absent=globalThis.MidwayReplay.parsePublicMetadata(goldFixture(0,false),publicMatch,String(account));
 assert.equal(absent.stats.goldEarned,null);assert.equal(absent.goldEvidence,'absent');
 const replayGold=goldFixture(4294967296n);
 const replayPacket=bytes(3,bitMessages([[557,replayGold],[558,details]]));
 const replayFile=cat(enc.encode('PBDEMS2\0'),new Uint8Array(8),frame(1,0,header),frame(71,10,snappyLiteral(replayPacket)),frame(0,11,new Uint8Array()),frame(2,11,footer));
 const replayResult=await globalThis.MidwayReplay.parse(replayFile,String(account));
 assert.equal(replayResult.runs[0].stats.goldEarned,4294967296);

export {metadata,publicMatch,account,custom};

export const partyFixture=await globalThis.MidwayReplay.parseParty(file,String(account));
assert.equal(partyFixture.players.length,1); // other slots lack footer proof
assert.equal(partyFixture.players[0].heroId,135);
assert.equal(partyFixture.table,Buffer.from(custom).toString('base64'));
await assert.rejects(()=>globalThis.MidwayReplay.parseParty(file,'777'),/did not play/);
