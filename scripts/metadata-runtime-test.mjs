import assert from 'node:assert/strict';
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare';
import {readdirSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {metadata,publicMatch,account} from './replay-test.mjs';
const out=resolve('.runtime-test');
const bundle=readdirSync(out).find(n=>/^metadata-runtime-entry\.(?:js|mjs)$/.test(n));
assert.ok(bundle,'Wrangler test bundle missing');
const config=readFileSync('backend/wrangler.toml','utf8');
const date=config.match(/compatibility_date\s*=\s*"([^"]+)"/)[1];
const packed=execFileSync('bzip2',['-c'],{input:Buffer.from(metadata)});
const match={...publicMatch,replay_url:'http://replay193.valve.net/570/'+publicMatch.match_id+'_456.dem.bz2'};
let calls=[];
const mf=new Miniflare(convertV4MiniflareOptions({modules:[{type:'ESModule',path:resolve(out,bundle)}],modulesRoot:out,compatibilityDate:date,cf:false,durableObjects:{FREE_METADATA:{className:'FreeMetadataEngine',useSQLite:true}},outboundService:async request=>{
 const u=new URL(request.url);calls.push(u.hostname);
 if(u.hostname==='api.opendota.com'&&u.pathname==='/api/matches/1234567891')return new Response('rate limited',{status:429,headers:{'Retry-After':'3600'}});
 if(u.hostname==='api.opendota.com'&&u.pathname==='/api/matches/'+publicMatch.match_id)return new Response(JSON.stringify(match),{headers:{'Content-Type':'application/json'}});
 if(u.hostname==='replay193.valve.net'&&u.pathname==='/570/'+publicMatch.match_id+'_456.meta.bz2')return new Response(packed,{headers:{'Content-Type':'application/octet-stream'}});
 return new Response('unexpected fixture request',{status:500});
}}));
try{
 const res=await mf.dispatchFetch('https://worker.example/api/steam-sync',{method:'POST',headers:{Origin:'https://cptmundo.github.io','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify({account:String(account),metadataMatch:String(publicMatch.match_id)})});
 const result=await res.json();console.log('workerd response:',JSON.stringify({status:result.status,reason:result.reason,code:res.status,upstreams:calls}));
 assert.equal(res.status,200);assert.equal(result.status,'decoded',JSON.stringify(result));assert.equal(result.run.stats.damage,1234);assert.equal(result.run.stats.healing,567);assert.equal(result.run.metadataTransport,'http');
 assert.deepEqual(calls,['api.opendota.com','replay193.valve.net']);
 const again=await mf.dispatchFetch('https://worker.example/api/steam-sync',{method:'POST',headers:{Origin:'https://cptmundo.github.io','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify({account:String(account),metadataMatch:String(publicMatch.match_id)})});
 assert.equal((await again.json()).cached,true);assert.equal(calls.length,2);
 const requestMatch=async id=>(await (await mf.dispatchFetch('https://worker.example/api/steam-sync',{method:'POST',headers:{Origin:'https://cptmundo.github.io','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify({account:String(account),metadataMatch:id})})).json());
 const limited=await requestMatch('1234567891');assert.equal(limited.status,'metadata-paused');assert.equal(limited.reason,'free-budget-paused');assert.ok(limited.retryAt>Date.now());assert.equal(calls.length,3);
 const paused=await requestMatch('1234567892');assert.equal(paused.status,'metadata-paused');assert.equal(paused.retryAt,limited.retryAt);assert.equal(calls.length,3);
 assert.equal((await requestMatch(String(publicMatch.match_id))).cached,true);assert.equal(calls.length,3);
 console.log('Actual workerd runtime: HTTP body, bzip2, scorecard and production handler passed with synthetic upstream responses.');
}finally{await mf.dispose()}
