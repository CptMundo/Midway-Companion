// One globally named SQLite Durable Object coordinates free-only OpenDota requests.
// No paid key, no IP rotation, no alternate provider without an explicit adapter.
import {getMetadata,validMetadataId} from './metadata.mjs';
const MINUTE=60000,HOUR=3600000,DAY=86400000;
export const FREE_LIMITS=Object.freeze({minute:20,day:1000,month:15000});
export function reserveBudget(previous,now,weight){
 const minute=Math.floor(now/MINUTE),day=Math.floor(now/DAY),month=new Date(now).toISOString().slice(0,7);
 const next={minute,day,month,minuteUsed:previous?.minute===minute?previous.minuteUsed:0,dayUsed:previous?.day===day?previous.dayUsed:0,monthUsed:previous?.month===month?previous.monthUsed:0,until:Number(previous?.until)||0};
 if(next.until>now)return {allowed:false,retryAt:next.until,state:next};
 const later=new Date(now);later.setUTCDate(1);later.setUTCHours(0,0,0,0);later.setUTCMonth(later.getUTCMonth()+1);
 const retryAt=Math.max(next.minuteUsed+weight>FREE_LIMITS.minute?(minute+1)*MINUTE:0,next.dayUsed+weight>FREE_LIMITS.day?(day+1)*DAY:0,next.monthUsed+weight>FREE_LIMITS.month?later.getTime():0);
 if(retryAt)return {allowed:false,retryAt,state:next};
 next.minuteUsed+=weight;next.dayUsed+=weight;next.monthUsed+=weight;return {allowed:true,state:next};
}
export function rateLimitUntil(headers,now){
 const raw=headers.get('retry-after'),seconds=raw&&/^\d+$/.test(raw)?Number(raw):NaN,date=raw?Date.parse(raw):NaN;
 let until=Number.isFinite(seconds)?now+seconds*1000:Number.isFinite(date)?date:now+HOUR;
 if(headers.get('x-rate-limit-remaining-day')==='0')until=Math.max(until,(Math.floor(now/DAY)+1)*DAY+MINUTE);
 if(headers.get('x-rate-limit-remaining-month')==='0'){const d=new Date(now);d.setUTCDate(1);d.setUTCHours(0,0,0,0);d.setUTCMonth(d.getUTCMonth()+1);until=Math.max(until,d.getTime()+MINUTE)}
 return Math.max(now+15*MINUTE,until);
}
const pause=retryAt=>({status:'metadata-paused',reason:'free-budget-paused',retryAt});
const CACHE_MAX=512*1024,CACHE_ROWS=1000;
export class FreeMetadataEngine{
 constructor(ctx){
  this.ctx=ctx;this.sql=ctx.storage.sql;this.inflight=new Set();
  this.sql.exec('CREATE TABLE IF NOT EXISTS budget (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, expires INTEGER NOT NULL, payload TEXT NOT NULL)');
  this.sql.exec('CREATE INDEX IF NOT EXISTS cache_expiry ON cache(expires)');
 }
 state(){const row=this.sql.exec('SELECT payload FROM budget WHERE id=1').toArray()[0];return row?JSON.parse(row.payload):{}}
 saveState(s){this.sql.exec('INSERT INTO budget(id,payload) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',JSON.stringify(s))}
 reserve(weight){return this.ctx.storage.transactionSync(()=>{const r=reserveBudget(this.state(),Date.now(),weight);if(r.allowed)this.saveState(r.state);return r})}
 cooldown(until){this.ctx.storage.transactionSync(()=>{const s=this.state();this.saveState({...s,until:Math.max(Number(s.until)||0,until)})})}
 cache(){
  return {match:async key=>{const row=this.sql.exec('SELECT payload FROM cache WHERE key=? AND expires>?',new URL(key.url).pathname,Date.now()).toArray()[0];return row?new Response(row.payload):undefined},
   put:async(key,response)=>{const payload=await response.text(),size=new TextEncoder().encode(payload).byteLength;if(size>CACHE_MAX)throw Error('cache-size');const ttl=Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1]);if(!Number.isInteger(ttl)||ttl<1||ttl>86400)throw Error('cache-ttl');
    this.ctx.storage.transactionSync(()=>{const now=Date.now();this.sql.exec('DELETE FROM cache WHERE expires<=?',now);this.sql.exec('INSERT INTO cache(key,expires,payload) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET expires=excluded.expires,payload=excluded.payload',new URL(key.url).pathname,now+ttl*1000,payload);const excess=this.sql.exec('SELECT COUNT(*) AS n FROM cache').one().n-CACHE_ROWS;if(excess>0)this.sql.exec('DELETE FROM cache WHERE key IN (SELECT key FROM cache ORDER BY expires ASC LIMIT ?)',excess)})}
  };
 }
 async fetch(request){
  const send=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  const {account,matchId}=await request.json();
  if(!validMetadataId(matchId)||typeof account!=='string'||!/^[1-9]\d{0,9}$/.test(account)||Number(account)>=4294967295)return send({status:'metadata-unavailable',reason:'invalid-request'});
  if(this.inflight.has(matchId))return send({status:'locator-pending'});
  this.inflight.add(matchId);
  let retryAt=0;
  try{
   const result=await getMetadata({account,matchId,base:'https://metadata.internal',cache:this.cache(),sharedCache:true,fetchImpl:async(url,opts)=>{
    const u=new URL(url);
    if(u.hostname==='api.opendota.com'){
     if(u.protocol!=='https:'||u.username||u.password||u.searchParams.has('api_key'))throw Error('invalid-request');
     const r=this.reserve(opts.method==='POST'?10:1);
     if(!r.allowed){retryAt=r.retryAt;throw Error('free-budget-paused')}
     const response=await globalThis.fetch(url,opts);
     if(response.status===429){retryAt=rateLimitUntil(response.headers,Date.now());this.cooldown(retryAt)}
     return response;
    }
    return globalThis.fetch(url,opts);
   }});
   return send(result);
  }catch(e){
   if(['free-budget-paused','upstream-rate-limit'].includes(e?.message))return send(pause(retryAt||Date.now()+HOUR));
   // Stable diagnostic code only, no raw exception messages or URLs.
   const reason=/^(?:(?:opendota|locator|parse-request|valve-download|valve-body|decompress|scorecard)-(?:failed|type-error|timeout|size-limit|empty-response|unknown-compression|zstd-unavailable|match-identity-or-mode|invalid-locator|parse-job-not-returned|upstream-http-\d{3}|metadata-http-\d{3})|valve-http-\d{3}|parse-job-not-returned|decoded-identity-mismatch|scorecard-too-large|invalid-request)$/.test(e?.message||'')?e.message:'download-or-decode-failed';
   return send({status:'metadata-unavailable',reason});
  }finally{this.inflight.delete(matchId)}
 }
}
export async function freeMetadataProvider(env,args){
 const stub=env.FREE_METADATA.get(env.FREE_METADATA.idFromName('free-metadata-v1'));
 const r=await stub.fetch('https://metadata.internal/score',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:args.account,matchId:args.matchId})});
 if(!r.ok)throw Error('free-storage-unavailable');return r.json();
}
