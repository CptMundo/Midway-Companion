import assert from 'node:assert/strict';
import {accountId,normalizeMatch,syncSteam,EVENT_START,validateDetailRequests} from './steam-core.mjs';
assert.equal(accountId('76561197960265851'),'123');
assert.equal(accountId('https://steamcommunity.com/profiles/76561197960265851/'),'123');
assert.throws(()=>accountId('https://steamcommunity.com/id/name'));
const match={match_id:999,match_seq_num:1001,game_mode:19,lobby_type:12,start_time:EVENT_START+1,duration:2400,radiant_win:true,players:[{account_id:123,hero_id:104,player_slot:0,deaths:2,item_0:30},{account_id:124,hero_id:2},{account_id:125,hero_id:25},{account_id:126,hero_id:35}]};
assert.equal(normalizeMatch(match,'123').result,'win');
assert.equal(normalizeMatch(match,'123').difficulty,null);
assert.deepEqual(normalizeMatch(match,'123').teammates.map(x=>x.id),['124','125','126']);
assert.equal(normalizeMatch({...match,players:[match.players[0],{account_id:0,hero_id:2},{account_id:4294967295,hero_id:25},match.players[3]]},'123').teammates.length,1);
assert.deepEqual(normalizeMatch(match,'123').teamHeroes,['Legion Commander','Axe','Lina','Sniper']);
assert.equal(normalizeMatch({...match,game_mode:22},'123'),null);
assert.equal(normalizeMatch(match,'777'),null);
assert.equal(normalizeMatch({...match,radiant_win:undefined},'123').result,'unknown');
const fixture=async url=>({ok:true,json:async()=>({result:{status:1,matches:new URL(url).pathname.includes('BySequenceNum')?[match]:[{match_id:999,match_seq_num:1001,lobby_type:12,start_time:EVENT_START+1,players:match.players}],results_remaining:0}})});
const synced=await syncSteam({account:'123',apiKey:'fixture-key-not-real',fetchImpl:fixture});
assert.equal(synced.runs.length,1);assert.equal(synced.runs[0].matchId,'999');
const knownRefresh=await syncSteam({account:'123',apiKey:'fixture-key-not-real',known:['999'],fetchImpl:fixture});
assert.equal(knownRefresh.runs.length,0);
assert.equal(knownRefresh.calls,1);
assert.deepEqual(knownRefresh.teamUpdates,[{matchId:'999',hero:'Legion Commander',teamHeroes:['Legion Commander','Axe','Lina','Sniper'],teammates:[{id:'124',hero:'Axe'},{id:'125',hero:'Lina'},{id:'126',hero:'Sniper'}]}]);
assert.equal((await syncSteam({account:'123',apiKey:'fixture-key-not-real',fetchImpl:async()=>({ok:true,json:async()=>({result:{status:1,matches:[]}})})})).warnings.length,1);
console.log('Steam tracker fixture tests passed. Live API discovery not tested.');

const historyRow={match_id:999,match_seq_num:1001,lobby_type:12,start_time:EVENT_START+1,players:match.players};
const fallback=await syncSteam({account:'123',apiKey:'fixture-key-not-real',fetchImpl:async url=>new URL(url).pathname.includes('BySequenceNum')?{ok:false,status:403}:{ok:true,json:async()=>({result:{status:1,matches:[historyRow,{...historyRow,match_id:998,match_seq_num:1000},{...historyRow,match_id:997,start_time:EVENT_START-1}],results_remaining:101}})}});
assert.equal(fallback.runs.length,2);assert.equal(fallback.runs[0].source,'steam-history');assert.equal(fallback.runs[0].result,'unknown');assert.equal(fallback.runs[0].duration,null);assert.equal(fallback.nextCursor,null);assert.equal(fallback.calls,2);assert.equal(fallback.enriched,0);
const basic=await syncSteam({account:'123',apiKey:'fixture-key-not-real',maxLookups:0,fetchImpl:async()=>({ok:true,json:async()=>({result:{status:1,matches:[historyRow],results_remaining:1}})})});
assert.equal(basic.nextCursor,'998');assert.equal(basic.runs[0].hero,'Legion Commander');
console.log('History fallback and event cutoff fixtures passed.');

let redirectCalls=0;
await assert.rejects(()=>syncSteam({account:'123',apiKey:'fixture-key-not-real',fetchImpl:async(url,options)=>{
 redirectCalls++;assert.equal(typeof url,'string');assert.equal(options.redirect,'manual');
 return {ok:false,status:302,headers:{get:()=>{throw Error('Must not read Location')}}};
}}),/redirect-blocked/);
assert.equal(redirectCalls,1);
const originalFetch=globalThis.fetch;
try{
 globalThis.fetch=async function(url,options){
  assert.equal(this,globalThis,'Worker fetch requires global receiver');
  assert.equal(options.redirect,'manual');
  assert.ok(options.signal);
  return {ok:true,status:200,json:async()=>({result:{status:1,matches:[]}})};
 };
 const r=await syncSteam({account:'123',apiKey:'a'.repeat(32)});
 assert.equal(r.calls,1);
}finally{globalThis.fetch=originalFetch;}
await assert.rejects(()=>syncSteam({account:'123',apiKey:'fixture-key-not-real',fetchImpl:async()=>{throw new TypeError('private URL must not appear')}}),e=>e.message==='Steam history: fetch-type-error');
console.log('Worker-compatible request options and secret-safe redirect rejection passed.');

assert.throws(()=>validateDetailRequests([]));
assert.throws(()=>validateDetailRequests(Array.from({length:11},(_,i)=>({matchId:String(i+1),sequence:String(i+10)}))));
assert.throws(()=>validateDetailRequests([{matchId:'999',sequence:'1001'},{matchId:'999',sequence:'1002'}]));
let detailCalls=0;
const detailFixture=async url=>{
 detailCalls++;const u=new URL(url);assert.ok(u.pathname.includes('BySequenceNum'));assert.equal(u.searchParams.get('matches_requested'),'1');
 return {ok:true,json:async()=>({result:{status:1,matches:[match]}})};
};
const detailBatch=await syncSteam({account:'123',apiKey:'fixture-key-not-real',details:[{matchId:'999',sequence:'1001'},{matchId:'998',sequence:'1001'}],fetchImpl:detailFixture});
assert.equal(detailBatch.mode,'details');assert.equal(detailBatch.runs.length,1);assert.deepEqual(detailBatch.attempted,['999','998']);assert.equal(detailCalls,2);
const foreign=await syncSteam({account:'777',apiKey:'fixture-key-not-real',details:[{matchId:'999',sequence:'1001'}],fetchImpl:detailFixture});
assert.equal(foreign.runs.length,0);
const failedDetails=await syncSteam({account:'123',apiKey:'fixture-key-not-real',details:[{matchId:'999',sequence:'1001'},{matchId:'998',sequence:'1002'}],fetchImpl:async()=>({ok:false,status:429})});
assert.equal(failedDetails.runs.length,0);assert.deepEqual(failedDetails.attempted,['999']);assert.equal(failedDetails.calls,1);
console.log('Bounded detail backfill, exact identity, foreign account rejection and failure handling passed.');

const tenTargets=Array.from({length:10},(_,i)=>({matchId:String(2000+i),sequence:String(3000+i)}));
assert.equal(validateDetailRequests(tenTargets).length,10);
const ten=await syncSteam({account:'123',apiKey:'fixture-key-not-real',details:tenTargets,fetchImpl:async url=>{
 const seq=Number(new URL(url).searchParams.get('start_at_match_seq_num'));
 return {ok:true,json:async()=>({result:{status:1,matches:[{...match,match_id:seq-1000,match_seq_num:seq}]}})};
}});
assert.equal(ten.calls,10);assert.equal(ten.runs.length,10);assert.equal(ten.maxDetailBatch,10);
assert.equal(failedDetails.retryable,'999');
let now=100000;
const savedNow=Date.now;
try{
 Date.now=()=>now;
 const bounded=await syncSteam({account:'123',apiKey:'fixture-key-not-real',details:tenTargets,fetchImpl:async url=>{
  now+=6000;const seq=Number(new URL(url).searchParams.get('start_at_match_seq_num'));
  return {ok:true,json:async()=>({result:{status:1,matches:[{...match,match_id:seq-1000,match_seq_num:seq}]}})};
 }});
 assert.ok(bounded.calls<10);assert.equal(bounded.runs.length,bounded.calls);assert.equal(bounded.retryable,null);
}finally{Date.now=savedNow;}
console.log('Ten-match batch, retryable failures and time-budget checks passed.');
