import assert from 'node:assert/strict';
import {reserveBudget,rateLimitUntil,FREE_LIMITS,PAID_LIMITS} from '../backend/free-metadata.mjs';
import {getMetadata} from '../backend/metadata.mjs';
const now=Date.UTC(2026,11,14,10,0,0);
let s={};for(let i=0;i<2;i++){const r=reserveBudget(s,now,10);assert.equal(r.allowed,true);s=r.state}
assert.equal(reserveBudget(s,now,1).allowed,false);assert.equal(reserveBudget(s,now,1).retryScope,'minute');assert.equal(reserveBudget(s,now+60000,1).allowed,true);
assert.equal(reserveBudget({...s,dayUsed:FREE_LIMITS.day},now+60000,1).retryAt,Date.UTC(2026,11,15));assert.equal(reserveBudget({...s,dayUsed:FREE_LIMITS.day},now+60000,1).retryScope,'day');
assert.equal(reserveBudget({...s,monthUsed:FREE_LIMITS.month},now+60000,1).retryAt,Date.UTC(2027,0,1));assert.equal(reserveBudget({...s,monthUsed:FREE_LIMITS.month},now+60000,1).retryScope,'month');
assert.equal(reserveBudget({...s,until:now+3600000},now+60000,1).retryAt,now+3600000);
let paidState={};for(let i=0;i<30;i++){const r=reserveBudget(paidState,now,11,PAID_LIMITS);assert.equal(r.allowed,true);paidState=r.state}assert.equal(reserveBudget(paidState,now,11,PAID_LIMITS).retryScope,'minute');assert.equal(PAID_LIMITS.day,1500);assert.equal(PAID_LIMITS.month,45000);
assert.equal(rateLimitUntil(new Headers(),now),now+3600000);
assert.equal(rateLimitUntil(new Headers({'Retry-After':'7200'}),now),now+7200000);
assert.equal(rateLimitUntil(new Headers({'x-rate-limit-remaining-day':'0'}),now),Date.UTC(2026,11,15,0,1));
const match={match_id:12345,game_mode:19,lobby_type:12,replay_url:'http://replay193.valve.net/570/12345_456.dem.bz2',players:[123,124,125,4294967295].map(account_id=>({account_id}))};
const packed=Buffer.from('QlpoOTFBWSZTWehEjNoAAAmRgAACPyZW4CAAIp6mjRozRChppgACVFlmfbEnpwYyQzJVEwvxdyRThQkOhEjNoA==','base64');
const data=new Map();let calls=0,parses=0;
const options={matchId:'12345',base:'https://test.example',sharedCache:true,cache:{match:async k=>data.get(k.url)?.clone(),put:async(k,v)=>data.set(k.url,v.clone())},fetchImpl:async url=>{calls++;return url.includes('opendota')?new Response(JSON.stringify(match)):new Response(packed)},parse:(bytes,m,id)=>{parses++;return {matchId:'12345',source:'midway-public-metadata',stats:{damage:Number(id)}}}};
const first=await getMetadata({...options,account:'123'});assert.equal(first.run.stats.damage,123);
const second=await getMetadata({...options,account:'124'});assert.equal(second.run.stats.damage,124);assert.equal(second.cached,true);assert.equal(calls,2);assert.equal(parses,3);
assert.equal((await getMetadata({...options,account:'999'})).status,'public-account-unavailable');assert.equal(calls,2);
// Reservation denial must not leave a false queued marker; next attempt can dispatch the parse.
const pending=new Map();let posts=0,blocked=true;
const queueOptions={...options,account:'123',matchId:'12346',cache:{match:async k=>pending.get(k.url)?.clone(),put:async(k,v)=>pending.set(k.url,v.clone()),delete:async k=>pending.delete(k.url)},fetchImpl:async(url,opts)=>{if(opts.method==='POST'){if(blocked)throw Error('free-budget-paused');posts++;return new Response(JSON.stringify({job:{jobId:1}}))}return new Response(JSON.stringify({...match,match_id:12346,replay_url:null}))}};
await assert.rejects(()=>getMetadata(queueOptions),/free-budget-paused/);
assert.equal(pending.size,0);assert.equal(posts,0);blocked=false;
assert.equal((await getMetadata(queueOptions)).status,'locator-requested');assert.equal(posts,1);
assert.equal((await getMetadata(queueOptions)).status,'locator-pending');assert.equal(posts,1);
console.log('Free budget, cooldown, and shared per-match scorecard cache checks passed.');
