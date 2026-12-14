// TEMPORARY remote dev diagnostic. Not a production endpoint. Read only, no parse requests, no Steam secrets.
import {getMetadata,validMetadataId} from '../backend/metadata.mjs';
const redact=s=>String(s||'').replace(/https?:\/\/[^\s"'<>]+/gi,'[URL]').replace(/\b\d{6,}\b/g,'[ID]').slice(0,240);
export default {async fetch(request){
 const respond=x=>new Response(JSON.stringify(x,null,2),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 if(request.method!=='POST'||new URL(request.url).pathname!=='/diagnostic')return new Response('Diagnostic only. POST /diagnostic',{status:405});
 let body;try{body=await request.json()}catch{return respond({status:'invalid-request'})}
 const {account,matchId}=body||{};
 if(typeof account!=='string'||!/^[1-9]\d{0,9}$/.test(account)||!validMetadataId(matchId))return respond({status:'invalid-request'});
 const trace=[];const diagnostic=(stage,e)=>trace.push({stage,error:e?.name||'Error',message:redact(e?.message)});
 const fetchImpl=async(url,opts)=>{
  const host=new URL(url).hostname,protocol=new URL(url).protocol;
  if(opts.method==='POST')throw Error('diagnostic-read-only');
  trace.push({step:'fetch-start',host,protocol});
  try{const r=await globalThis.fetch(url,opts);trace.push({step:'fetch-response',host,status:r.status,encoding:r.headers.get('content-encoding'),length:r.headers.get('content-length')});return r}
  catch(e){diagnostic('fetch-'+host,e);throw e}
 };
 try{const r=await getMetadata({account,matchId,base:request.url,cache:null,fetchImpl,diagnostic});return respond({status:r.status,reason:r.reason,stats:r.run?.stats,transport:r.run?.metadataTransport,trace})}
 catch(e){return respond({status:'diagnostic-failed',reason:redact(e.message),trace})}
}};
