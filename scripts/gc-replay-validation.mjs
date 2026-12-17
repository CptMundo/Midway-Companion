// Operator-only replay retrieval. No web endpoint and no Steam credentials in HTTP requests.
import {Readable,Writable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createRequire} from 'node:module';
import * as zlib from 'node:zlib';
import '../replay-parser.js';
const require=createRequire(import.meta.url);
const MAX=256*1024*1024;
export function replayUrl(locator){
 const {matchId,cluster,salt}=locator;
 if(typeof matchId!=='string'||!/^\d{1,20}$/.test(matchId)||BigInt(matchId)<1n||BigInt(matchId)>18446744073709551615n||!Number.isInteger(cluster)||cluster<1||cluster>9999||!Number.isInteger(salt)||salt<1||salt>4294967295)throw Error('invalid-locator');
 // Prefer HTTPS and never follow redirects. No arbitrary input URLs.
 const domain=[413,415,417].includes(cluster)?'dota2.com.cn':'valve.net';
 return 'https://replay'+cluster+'.'+domain+'/570/'+matchId+'_'+salt+'.dem.bz2';
}
async function collect(stream,limit,signal,decoder=null){
 const chunks=[];let size=0;
 const sink=new Writable({write(chunk,encoding,callback){size+=chunk.length;if(size>limit){callback(Error('size-limit'));return;}chunks.push(Buffer.from(chunk));callback();}});
 if(decoder)await pipeline(stream,decoder,sink,{signal});else await pipeline(stream,sink,{signal});
 return Buffer.concat(chunks,size);
}
export async function fetchReplay(locator,{fetchImpl=globalThis.fetch,limit=MAX,signal=AbortSignal.timeout(90000),bzipFactory=null}={}){
 if(!Number.isSafeInteger(limit)||limit<16||limit>MAX)throw Error('invalid-limit');
 const r=await fetchImpl(replayUrl(locator),{redirect:'manual',signal});
 if(!r.ok||!r.body)throw Error('replay-http-'+r.status);
 if(Number(r.headers?.get('content-length'))>limit){await r.body.cancel();throw Error('size-limit');}
 const packed=await collect(Readable.fromWeb(r.body),limit,signal);
 if(packed.subarray(0,8).equals(Buffer.from('PBDEMS2\0')))return packed;
 let decoder;
 if(packed.subarray(0,4).equals(Buffer.from([0x28,0xb5,0x2f,0xfd]))){
  if(typeof zlib.createZstdDecompress!=='function')throw Error('node-zstd-unavailable');
  decoder=zlib.createZstdDecompress({params:{[zlib.constants.ZSTD_d_windowLogMax]:28}});
 }else if(packed.subarray(0,3).toString()==='BZh'){
  decoder=(bzipFactory||require('unbzip2-stream'))();
 }else throw Error('unknown-compression');
 const unpacked=await collect(Readable.from([packed]),limit,signal,decoder);
 if(!unpacked.subarray(0,8).equals(Buffer.from('PBDEMS2\0')))throw Error('not-source2-replay');
 return unpacked;
}
export async function validateReplay(locator,account,options={}){
 const data=await fetchReplay(locator,options);
 const parse=options.parse||globalThis.MidwayReplay.parse;
 const result=await parse(data,account);
 if(result?.runs?.length!==1||result.runs[0].matchId!==locator.matchId||result.runs[0].source!=='midway-replay')throw Error('replay-identity-mismatch');
 return summary(result.runs[0]);
}
function summary(r){
 // Sanitized own-player scorecard for comparison. No IDs, names of teammates, URLs or credentials.
 return {status:'event-data-verified',hero:r.hero,result:r.result,difficulty:r.difficulty,duration:r.duration,stats:r.stats,items:r.items?.length??null,souvenirs:r.souvenirs?.length??null,augments:r.augments?.length??null,rounds:r.rounds?.length??null};
}

// The public event file is much smaller than a full Source 2 demo. Require an
// exact player identity before requesting it and keep every credential off CDN calls.
export async function validateEventFile(locator,match,account,{fetchImpl=globalThis.fetch}={}){
 if(match?.match_id!==locator.matchId||match.game_mode!==19||match.lobby_type!==12||
    !Number.isSafeInteger(match.start_time)||match.start_time<=0||!Number.isSafeInteger(match.duration)||match.duration<=0||
    match.players?.length!==4||new Set(match.players.map(p=>p.player_slot)).size!==4||
    !match.players.every(p=>Number.isInteger(p.player_slot)&&p.player_slot>=0&&p.player_slot<=3)||
    !/^[1-9]\d{0,9}$/.test(account)||Number(account)>=4294967295||
    match.players.filter(p=>p.account_id===Number(account)).length!==1)throw Error('unverified-player-or-match');
 const signal=AbortSignal.timeout(15000),limit=4*1024*1024;
 const url=replayUrl(locator).replace(/\.dem\.bz2$/,'.meta.bz2');
 const res=await fetchImpl(url,{redirect:'manual',signal});
 if(!res.ok||!res.body){await res.body?.cancel();throw Error('metadata-http-'+res.status)}
 if(Number(res.headers.get('content-length'))>limit){await res.body.cancel();throw Error('size-limit')}
 const packed=await collect(Readable.fromWeb(res.body),limit,signal);
 const {decodeMetadata}=await import('../backend/metadata.mjs');
 const bytes=await decodeMetadata(packed,signal);
 const run=globalThis.MidwayReplay.parsePublicMetadata(bytes,match,String(account));
 if(run.matchId!==locator.matchId||run.source!=='midway-public-metadata')throw Error('metadata-identity-mismatch');
 return {...summary(run),status:'public-event-metadata-verified'};
}
