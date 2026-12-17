// Experimental public Midway scorecards. HTTP CDN data is explicitly provisional.
import {Buffer} from 'node:buffer';
import {Readable,Writable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import * as zlib from 'node:zlib';
import unbzip from 'unbzip2-stream';
import '../replay-parser.js';
const MAX=4*1024*1024, API='https://api.opendota.com/api';
export const validMetadataId=s=>typeof s==='string'&&/^[1-9]\d{0,15}$/.test(s)&&Number.isSafeInteger(Number(s));
const publicId=s=>Number.isInteger(s)&&s>0&&s<4294967295;
const fail=s=>{throw Error(s)};
async function collect(stream,signal,decoder){const chunks=[];let size=0;const sink=new Writable({write(c,e,cb){size+=c.length;if(size>MAX)return cb(Error('size-limit'));chunks.push(Buffer.from(c));cb()}});if(decoder)await pipeline(stream,decoder,sink,{signal});else await pipeline(stream,sink,{signal});return Buffer.concat(chunks,size)}
// Use native Web Streams for HTTP bodies; avoid Node/Web adapters in the Worker.
async function readResponse(r,signal){
 if(!r.body)fail('empty-response');
 if(Number(r.headers.get('content-length'))>MAX){await r.body.cancel();fail('size-limit')}
 const reader=r.body.getReader(),chunks=[];let size=0;
 const abort=()=>{void reader.cancel().catch(()=>{})};signal.addEventListener('abort',abort,{once:true});
 try{for(;;){signal.throwIfAborted();const {done,value}=await reader.read();signal.throwIfAborted();if(done)break;size+=value.byteLength;if(size>MAX)fail('size-limit');chunks.push(Buffer.from(value))}return Buffer.concat(chunks,size)}
 finally{signal.removeEventListener('abort',abort);try{await reader.cancel()}catch{}reader.releaseLock()}
}
// Stable, sanitized stage codes. Never return exception strings, upstream URLs or tokens.
async function stage(name,fn,diagnostic){try{return await fn()}catch(e){try{diagnostic?.(name,e)}catch{}const message=e?.message||'';if(['upstream-rate-limit','free-budget-paused'].includes(message))throw e;const safe=/^(size-limit|empty-response|unknown-compression|zstd-unavailable|match-identity-or-mode|invalid-locator|parse-job-not-returned|upstream-http-\d{3}|metadata-http-\d{3})$/.test(message)?message:e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':e?.name==='TypeError'?'type-error':'failed';throw Error(name+'-'+safe)}}
// manual works on our Worker compatibility date. Non-2xx responses are rejected below;
// redirects are never followed, including from a validated Valve host.
async function download(url,fetchImpl,signal){
 let r;
 try{r=await fetchImpl(url,{redirect:'manual',signal})}
 catch(e){
  // Known public Valve host/path was validated by metadataLocator. Only retry HTTPS transport failure over HTTP, never send credentials or follow redirects.
  if(new URL(url).protocol!=='https:'||signal.aborted)throw e;
  const alternate=new URL(url);alternate.protocol='http:';url=alternate.href;r=await fetchImpl(url,{redirect:'manual',signal});
 }
 return {r,url};
}
export async function decodeMetadata(packed,signal=AbortSignal.timeout(8000)){if(packed.length>MAX)fail('size-limit');let decoder;if(packed.subarray(0,3).toString()==='BZh')decoder=unbzip();else if(packed.subarray(0,4).equals(Buffer.from([0x28,0xb5,0x2f,0xfd]))){if(typeof zlib.createZstdDecompress!=='function')fail('zstd-unavailable');decoder=zlib.createZstdDecompress({params:{[zlib.constants.ZSTD_d_windowLogMax]:23}})}else fail('unknown-compression');return collect(Readable.from([packed]),signal,decoder)}
export function metadataLocator(match,id){if(!validMetadataId(id)||String(match?.match_id)!==id||match.game_mode!==19||match.lobby_type!==12||!Array.isArray(match.players)||match.players.length!==4)fail('match-identity-or-mode');if(!match.replay_url){if(Number.isSafeInteger(match.cluster)&&match.cluster>=1&&match.cluster<=9999&&Number.isSafeInteger(match.replay_salt)&&match.replay_salt>=1&&match.replay_salt<=4294967295)return 'https://replay'+match.cluster+'.valve.net/570/'+id+'_'+match.replay_salt+'.meta.bz2';return null;}const u=new URL(match.replay_url),m=u.pathname.match(/^\/570\/([1-9]\d{0,15})_([1-9]\d{0,9})\.dem\.bz2$/);if(!['http:','https:'].includes(u.protocol)||!/^replay[1-9]\d{0,3}\.(valve\.net|dota2\.com\.cn)$/.test(u.hostname)||!m||m[1]!==id||Number(m[2])>4294967295||u.username||u.password||u.port||u.search||u.hash)fail('invalid-locator');return u.protocol+'//'+u.hostname+'/570/'+id+'_'+m[2]+'.meta.bz2'}
const cacheRequest=(base,path)=>new Request(new URL('/__midway_metadata_beta/v1/'+path,base),{method:'GET'});
async function cached(cache,key){try{const r=await cache?.match(key);return r?await r.json():null}catch{return null}}
async function put(cache,key,value,ttl){try{await cache?.put(key,new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age='+ttl}}));return !!cache}catch{return false}}
async function jsonFetch(url,opts,fetchImpl,signal,diagnostic){const r=await fetchImpl(url,{...opts,redirect:'manual',signal});if(!r.ok){if(r.status===429)fail('upstream-rate-limit');fail('upstream-http-'+r.status)}try{return JSON.parse((await readResponse(r,signal)).toString())}catch(e){try{diagnostic?.('json-body',e)}catch{}throw e}}
export async function getMetadata({account,matchId,base,cache=globalThis.caches?.default,fetchImpl=(url,options)=>globalThis.fetch(url,options),parse=globalThis.MidwayReplay.parsePublicMetadata,diagnostic,sharedCache=false,observeDuration,observeGroup,parseRejectionDiagnostic,authorizedAccounts=[],reuseLocator=false,cacheOnly=false,redecode=false,retainRaw=false,lookupOnly=false,locatorOnly=false}){
 if(!validMetadataId(matchId)||!/^[1-9]\d{0,9}$/.test(account)||!publicId(Number(account)))fail('invalid-request');
 const key=cacheRequest(base,'score/'+matchId+'/'+account),queued=cacheRequest(base,'request/'+matchId);
 const matchKey=cacheRequest(base,'match/'+matchId),locatorKey=cacheRequest(base,'locator/'+matchId),rawKey=cacheRequest(base,'raw/'+matchId);
 const allowed=new Set([account,...(Array.isArray(authorizedAccounts)?authorizedAccounts.filter(a=>typeof a==='string'&&publicId(Number(a))):[])]);
 const eligible=m=>m.players.filter(p=>allowed.has(String(p.account_id))&&publicId(p.account_id)&&m.players.filter(q=>q.account_id===p.account_id).length===1);
 if(sharedCache&&!redecode){const group=await cached(cache,matchKey);if(group?.matchId===matchId&&group.runs&&typeof group.runs==='object'){const run=group.runs[account];if(observeGroup&&(run?.matchId===matchId||Object.keys(group.runs).some(a=>allowed.has(a))))await observeGroup(group);return run?.matchId===matchId&&run.source==='midway-public-metadata'?{status:'decoded',run,cached:true}:{status:'public-account-unavailable'};}}
 const hit=sharedCache?null:await cached(cache,key);
 if(hit?.status==='decoded'&&hit.run?.matchId===matchId&&hit.run.source==='midway-public-metadata')return {...hit,cached:true};
 const signal=AbortSignal.timeout(24000);
 let raw=redecode?await cached(cache,rawKey):null,match=null,url=null,fromLocatorCache=false,packed=null,downloadUrl=null;
 if(raw?.match&&typeof raw.packed==='string'&&raw.packed.length<=450000&&['http','https'].includes(raw.transport)){try{const verified=metadataLocator(raw.match,matchId);if(verified&&eligible(raw.match).length){packed=Buffer.from(raw.packed,'base64');if(packed.length>0&&packed.length<=MAX){match=raw.match;url=verified;downloadUrl=new URL(verified);downloadUrl.protocol=raw.transport+':';downloadUrl=downloadUrl.href;fromLocatorCache=true}else packed=null;}}catch{packed=null;match=null;url=null;}}
 if(!match)match=reuseLocator?await cached(cache,locatorKey):null;
 if(match&&!packed){try{url=metadataLocator(match,matchId);fromLocatorCache=!!url&&eligible(match).length>0;}catch{}if(!fromLocatorCache){match=null;url=null;}}
 if(cacheOnly&&!packed)return {status:'raw-cache-unavailable'};
 if(locatorOnly&&!match)return {status:'cached-locator-unavailable'};
 if(!match){match=await stage('opendota',()=>jsonFetch(API+'/matches/'+matchId+'?meta=true',{},fetchImpl,signal,diagnostic),diagnostic);url=await stage('locator',()=>metadataLocator(match,matchId),diagnostic);}
 // Duration belongs to the match. Never infer a player's identity from anonymous slots.
 if(observeDuration&&Number.isSafeInteger(match.duration)&&match.duration>0&&Number.isSafeInteger(match.start_time)&&match.start_time>0){
  observeDuration({matchId,start:match.start_time,duration:match.duration,sequence:match.match_seq_num==null?null:String(match.match_seq_num)});
 }
 if(!eligible(match).length)return {status:'public-account-unavailable',reason:match.players.some(p=>publicId(p.account_id))?'no-eligible-public-player':!url&&match.od_data?.has_gcdata===false?'no-public-ids-no-gcdata':'no-public-player-ids'};
 // Reuse only the validated public locator and fields needed for identity/decoding. No credentials or arbitrary upstream response are stored.
 const cleanLocator=()=>({match_id:match.match_id,game_mode:match.game_mode,lobby_type:match.lobby_type,start_time:match.start_time,duration:match.duration,replay_url:url.replace(/\.meta\.bz2$/,'.dem.bz2'),players:match.players.map(p=>({account_id:p.account_id,player_slot:p.player_slot,hero_id:p.hero_id,deaths:p.deaths,...Object.fromEntries(Array.from({length:6},(_,i)=>['item_'+i,p['item_'+i]]))}))});
 if(reuseLocator&&url&&!fromLocatorCache)await put(cache,locatorKey,cleanLocator(),86400);
 const finishRun=(run,id,transportUrl)=>{if(run.matchId!==matchId||run.source!=='midway-public-metadata')fail('decoded-identity-mismatch');const self=match.players.find(p=>String(p.account_id)===id);const itemIds=Array.from({length:6},(_,i)=>self['item_'+i]).filter(x=>Number.isSafeInteger(x)&&x>0);const out={...run,itemIds,metadataTransport:new URL(transportUrl).protocol==='http:'?'http':'https',metadataIntegrity:'provisional',metadataVersion:2};if(JSON.stringify(out).length>512000)fail('scorecard-too-large');return out};
 // OpenDota can include the actual VBKV event payload in the existing HTTPS GET.
 // A public slot is only decoded for its own unique ID. Never infer a hidden identity.
 const inline=match.metadata?.data,encoded=inline?.metadata?.event_game_custom_table;
 if(!packed&&String(inline?.match_id)===matchId&&typeof encoded==='string'&&encoded.length<=400000&&encoded.startsWith('VkJLV')&&encoded.length%4===0){
  const buf=Buffer.from(encoded,'base64');
  if(buf.toString('base64')===encoded){
   const runs=Object.create(null);
   for(const p of match.players){
    if(!publicId(p.account_id)||match.players.filter(q=>q.account_id===p.account_id).length!==1)continue;
    const id=String(p.account_id);
    if(!sharedCache&&id!==account)continue;
    try{
     const run=globalThis.MidwayReplay.parseEventTable(buf,match,id,inline.match_id);
     runs[id]={...finishRun(run,id,API),metadataOrigin:'opendota-event-table'};
    }catch{/* A missing or conflicting player row is not evidence for another account. */}
   }
   const own=runs[account],ids=Object.keys(runs);
   if(ids.some(id=>allowed.has(id))){
    if(sharedCache&&observeGroup)await observeGroup({matchId,runs});
    const complete=ids.filter(id=>allowed.has(id)).every(id=>{const r=runs[id];return Number.isInteger(r.difficulty)&&Array.isArray(r.items)&&['damage','healing','bossDamage','damageTaken','goldEarned','kills','deaths'].every(k=>Number.isSafeInteger(r.stats[k]))});
    if(!url||(complete&&ids.filter(id=>allowed.has(id)).length===(sharedCache?eligible(match).length:1))){
     if(!own)return {status:'public-account-unavailable',reason:'requested-player-not-decoded',peerRecovered:true};
     const result={status:'decoded',run:own};
     if(!sharedCache)await put(cache,key,result,3600);
     else if(ids.length===match.players.filter(p=>publicId(p.account_id)).length)await put(cache,matchKey,{matchId,runs},86400);
     return result;
    }
   }
  }
 }
 if(!url){
  // Best-effort per-location deduplication, not an atomic or worldwide quota.
  const previous=await cached(cache,queued);
  if(lookupOnly)return {status:'locator-not-ready',reason:'lookup-only-no-locator',...(previous?.rejected===true?{providerDiagnostic:previous.diagnostic,retryAt:previous.retryAt}:{})};
  if(previous?.rejected===true)return {status:'metadata-unavailable',reason:'parse-request-upstream-http-400',providerDiagnostic:previous.diagnostic,retryAt:previous.retryAt};
  if(previous)return {status:'locator-pending'};
  if(!await put(cache,queued,{pending:true},600))return {status:'locator-unavailable'};
  let job;try{job=await stage('parse-request',()=>jsonFetch(API+'/request/'+matchId,{method:'POST'},fetchImpl,signal,diagnostic),diagnostic)}catch(e){
   // A local reservation denial guarantees that the POST was never dispatched. Do not falsely mark it queued.
   if(e?.message==='free-budget-paused')try{await cache?.delete?.(queued)}catch{}
   if(e?.message==='parse-request-upstream-http-400'){
    const raw=parseRejectionDiagnostic?.(),diagnostic=['match-not-found','invalid-key-format','key-invalid-or-revoked'].includes(raw)?raw:'unclassified-http-400';
    // A definite rejection is not a queued job. Preserve a bounded shared cooldown against repeated POSTs; GET can still discover a locator.
    if(['invalid-key-format','key-invalid-or-revoked'].includes(diagnostic)){try{await cache?.delete?.(queued)}catch{}}
    else {const retryAt=Date.now()+6*3600000;await put(cache,queued,{rejected:true,diagnostic,retryAt},21600);return {status:'metadata-unavailable',reason:'parse-request-upstream-http-400',providerDiagnostic:diagnostic,retryAt};}
   }
   throw e;
  }
  if(!job?.job?.jobId)fail('parse-job-not-returned');
  return {status:'locator-requested'};
 }
 // The provider's original HTTP URL is allowed ONLY for this public file, never credentials or private metadata.
 if(!packed){const {r,url:resolved}=await stage('valve-download',()=>download(url,fetchImpl,signal),diagnostic);downloadUrl=resolved;if(!r.ok){if([403,404,410].includes(r.status)){if(reuseLocator)try{await cache?.delete?.(locatorKey)}catch{}return {status:'metadata-unavailable',reason:'valve-http-'+r.status};}fail('valve-http-'+r.status)}
 packed=await stage('valve-body',()=>readResponse(r,signal),diagnostic);}
 const bytes=await stage('decompress',()=>decodeMetadata(packed,signal),diagnostic);
 const makeRun=id=>finishRun(parse(bytes,match,id),id,downloadUrl);
 if(!sharedCache){const run=await stage('scorecard',()=>makeRun(account),diagnostic);const out={status:'decoded',run};await put(cache,key,out,3600);return out;}
 // Decode each public identity independently. A hidden/malformed requested participant must not block the others.
 const runs=Object.create(null);let requestedError;
 for(const peer of match.players){const id=String(peer.account_id);if(!publicId(peer.account_id)||match.players.filter(p=>p.account_id===peer.account_id).length!==1)continue;try{runs[id]=await stage('scorecard',()=>makeRun(id),diagnostic)}catch(e){if(id===account)requestedError=e;}}
 if(!Object.keys(runs).some(a=>allowed.has(a))){if(requestedError)throw requestedError;return {status:'public-account-unavailable'};}
 const group={matchId,runs};if(observeGroup)await observeGroup(group);await put(cache,matchKey,group,86400);
 // Only retain validated public metadata, bounded to fit existing cache limits. No private metadata access.
 if(retainRaw&&!cacheOnly&&!raw&&packed.length<=300000&&Object.keys(runs).some(a=>allowed.has(a)))await put(cache,rawKey,{match:cleanLocator(),packed:packed.toString('base64'),transport:new URL(downloadUrl).protocol.slice(0,-1)},86400);
 if(runs[account])return {status:'decoded',run:runs[account],...(cacheOnly?{cached:true,rawCache:true}:{})};
 return {status:'public-account-unavailable',reason:'requested-player-not-decoded',peerRecovered:true};
}
