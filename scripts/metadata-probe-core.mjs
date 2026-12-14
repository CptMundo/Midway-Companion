// Read-only public locator lookup + bounded public metadata retrieval. No private keys or GC login.
import {Readable,Writable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createRequire} from 'node:module';
import * as zlib from 'node:zlib';
import '../replay-parser.js';
const require=createRequire(import.meta.url);
const API='https://api.opendota.com/api',MAX=16*1024*1024;
const validId=s=>typeof s==='string'&&/^[1-9]\d{0,15}$/.test(s)&&Number.isSafeInteger(Number(s));
export function locatorFromMatch(match,id){
 if(!validId(id)||String(match?.match_id)!==id||match.game_mode!==19||match.lobby_type!==12||!Array.isArray(match.players)||match.players.length!==4)throw Error('match-identity-or-mode');
 if(typeof match.replay_url!=='string'||!match.replay_url)return null;
 const u=new URL(match.replay_url),h=u.hostname.match(/^replay([1-9]\d{0,3})\.(valve\.net|dota2\.com\.cn)$/);
 const m=u.pathname.match(/^\/570\/([1-9]\d{0,15})_([1-9]\d{0,9})\.dem\.bz2$/);
 if(!['https:','http:'].includes(u.protocol)||!h||!m||m[1]!==id||u.port||u.username||u.password||u.search||u.hash||Number(m[2])>4294967295)throw Error('invalid-public-locator');
 return 'https://'+u.hostname+'/570/'+id+'_'+m[2]+'.meta.bz2';
}
async function collect(stream,signal,decoder=null){let size=0;const chunks=[];const sink=new Writable({write(c,e,cb){size+=c.length;if(size>MAX)return cb(Error('size-limit'));chunks.push(Buffer.from(c));cb();}});if(decoder)await pipeline(stream,decoder,sink,{signal});else await pipeline(stream,sink,{signal});return Buffer.concat(chunks,size)}
export async function getPublicMatch(id,fetchImpl=fetch){
 if(!validId(id))throw Error('invalid-match-id');
 const r=await fetchImpl(API+'/matches/'+id+'?meta=true',{redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('opendota-http-'+r.status);
 return JSON.parse((await collect(Readable.fromWeb(r.body),AbortSignal.timeout(20000))).toString());
}
export async function requestPublicParse(id,fetchImpl=fetch){
 if(!validId(id))throw Error('invalid-match-id');
 const r=await fetchImpl(API+'/request/'+id,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('parse-request-http-'+r.status);
 const j=JSON.parse((await collect(Readable.fromWeb(r.body),AbortSignal.timeout(20000))).toString());
 if(!j?.job?.jobId)throw Error('parse-job-not-returned');return true;
}
export async function fetchPublicMetadata(match,id,{fetchImpl=fetch,bzipFactory=null}={}){
 const url=locatorFromMatch(match,id);if(!url)return null;
 const signal=AbortSignal.timeout(30000),r=await fetchImpl(url,{redirect:'error',signal});
 if(!r.ok||!r.body)throw Error('metadata-http-'+r.status);
 if(Number(r.headers.get('content-length'))>MAX){await r.body.cancel();throw Error('size-limit')}
 const packed=await collect(Readable.fromWeb(r.body),signal);let decoder;
 if(packed.subarray(0,3).toString()==='BZh')decoder=(bzipFactory||require('unbzip2-stream'))();
 else if(packed.subarray(0,4).equals(Buffer.from([0x28,0xb5,0x2f,0xfd]))){if(typeof zlib.createZstdDecompress!=='function')throw Error('node-zstd-unavailable');decoder=zlib.createZstdDecompress({params:{[zlib.constants.ZSTD_d_windowLogMax]:24}})}
 else throw Error('unknown-metadata-compression');
 return collect(Readable.from([packed]),signal,decoder);
}
export async function probe(id,account,{request=false,fetchImpl=fetch,pause=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 if(!/^\d{1,20}$/.test(account))throw Error('invalid-account');
 let match=await getPublicMatch(id,fetchImpl),url=locatorFromMatch(match,id);
 const base=76561197960265728n;let n=BigInt(account);if(n>=base)n-=base;if(n<1n||n>=4294967295n)throw Error('invalid-account');
 if(match.players.filter(p=>String(p.account_id)===n.toString()).length!==1)throw Error('public-account-not-found');
 if(!url&&request){await requestPublicParse(id,fetchImpl);for(let i=0;i<4&&!url;i++){await pause(15000);match=await getPublicMatch(id,fetchImpl);url=locatorFromMatch(match,id)}}
 if(!url)return {status:request?'locator-not-yet-available':'locator-unavailable',parseRequested:request,hasApi:match.od_data?.has_api??match.has_api??null,hasGcData:match.od_data?.has_gcdata??match.has_gcdata??null,hasParsed:match.od_data?.has_parsed??match.has_parsed??null};
 const bytes=await fetchPublicMetadata(match,id,{fetchImpl});
 const r=globalThis.MidwayReplay.parsePublicMetadata(bytes,match,account);
 return {status:'public-event-metadata-decoded',hero:r.hero,result:r.result,difficulty:r.difficulty,duration:r.duration,stats:r.stats,items:r.items.length,souvenirs:r.souvenirs.length,augments:r.augments.length,rounds:r.rounds.length};
}
