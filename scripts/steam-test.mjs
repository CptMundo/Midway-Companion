import assert from 'node:assert/strict';
import {accountId,normalizeMatch,syncSteam,EVENT_START} from './steam-core.mjs';
assert.equal(accountId('76561197960265851'),'123');
assert.equal(accountId('https://steamcommunity.com/profiles/76561197960265851/'),'123');
assert.throws(()=>accountId('https://steamcommunity.com/id/name'));
const match={match_id:999,match_seq_num:1001,game_mode:19,lobby_type:12,start_time:EVENT_START+1,duration:2400,radiant_win:true,players:[{account_id:123,hero_id:104,player_slot:0,deaths:2,item_0:30},{account_id:124},{account_id:125},{account_id:126}]};
assert.equal(normalizeMatch(match,'123').result,'win');
assert.equal(normalizeMatch(match,'123').difficulty,null);
assert.equal(normalizeMatch({...match,game_mode:22},'123'),null);
assert.equal(normalizeMatch(match,'777'),null);
assert.equal(normalizeMatch({...match,radiant_win:undefined},'123').result,'unknown');
const fixture=async url=>({ok:true,json:async()=>({result:{status:1,matches:new URL(url).pathname.includes('BySequenceNum')?[match]:[{match_id:999,match_seq_num:1001,lobby_type:12,start_time:EVENT_START+1,players:match.players}],results_remaining:0}})});
const synced=await syncSteam({account:'123',apiKey:'fixture-key-not-real',fetchImpl:fixture});
assert.equal(synced.runs.length,1);assert.equal(synced.runs[0].matchId,'999');
assert.equal((await syncSteam({account:'123',apiKey:'fixture-key-not-real',known:['999'],fetchImpl:fixture})).runs.length,0);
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
