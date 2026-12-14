// Public-history proxy: no player authentication or private Steam data access.
// No persistence, no arbitrary upstream URLs, no API keys in responses.
import {accountId,syncSteam,safeSteamError,validateDetailRequests} from '../scripts/steam-core.mjs';
const origin='https://cptmundo.github.io';
const maxBody=64000;
export async function handle(request,env,provider=syncSteam){
 const allowed=request.headers.get('Origin')===origin;
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin',...(allowed?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'}:{})};
 const send=(code,data)=>new Response(JSON.stringify(data),{status:code,headers});
 if(!allowed)return send(403,{error:'Origin not allowed'});
 if(new URL(request.url).pathname!=='/api/steam-sync')return send(404,{error:'Not found'});
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(request.method!=='POST'||!(request.headers.get('Content-Type')||'').startsWith('application/json'))return send(405,{error:'Use JSON POST'});
 if(!env.STEAM_API_KEY||!env.SYNC_LIMITER||!env.GLOBAL_LIMITER)return send(503,{error:'Steam history provider is not configured'});
 let body;
 try{
  const reader=request.body?.getReader();if(!reader)throw Error('Missing body');
  let size=0;const parts=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBody){await reader.cancel();return send(413,{error:'Request too large'})}parts.push(value)}
  const b=new Uint8Array(size);let i=0;for(const p of parts){b.set(p,i);i+=p.length}
  body=JSON.parse(new TextDecoder().decode(b));
  if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Invalid request');
  body.account=accountId(body.account);
  if(body.cursor!=null&&!(typeof body.cursor==='string'&&/^\d{1,20}$/.test(body.cursor)))throw Error('Invalid cursor');
  if(body.known!=null&&(!Array.isArray(body.known)||body.known.length>2000||!body.known.every(x=>typeof x==='string'&&/^\d{1,20}$/.test(x))))throw Error('Invalid match IDs');
  if(body.details!=null){body.details=validateDetailRequests(body.details);if(body.cursor!=null)throw Error('Conflicting request modes');}
 }catch{return send(400,{error:'Invalid player ID or request data'})}
 // Origin is not authentication. Rate limits are approximate and per Cloudflare location.
 const ip=request.headers.get('CF-Connecting-IP');if(!ip)return send(403,{error:'Untrusted connection'});
 try{
  const checks=await Promise.all([env.SYNC_LIMITER.limit({key:'ip:'+ip}),env.SYNC_LIMITER.limit({key:'account:'+body.account}),env.GLOBAL_LIMITER.limit({key:'all'})]);
  if(checks.some(x=>!x.success))return send(429,{error:'Too many sync requests. Try again later.'});
  const result=await provider({account:body.account,apiKey:env.STEAM_API_KEY,cursor:body.cursor??null,known:body.known??[],details:body.details??null,maxLookups:body.details!=null?10:4});
  return send(200,result);
 }catch(e){const detail=safeSteamError(e);return send(502,{error:detail?'Steam '+detail.stage+' request failed ('+detail.reason+').':'History service request failed.',...(detail||{})})}
}
export default {fetch(request,env){return handle(request,env)}};
