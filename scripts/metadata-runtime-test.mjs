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
 const limited=await requestMatch('1234567891');assert.equal(limited.status,'metadata-paused');assert.equal(limited.reason,'provider-rate-limit');assert.ok(limited.retryAt>Date.now());assert.equal(calls.length,3);
 const paused=await requestMatch('1234567892');assert.equal(paused.status,'metadata-paused');assert.equal(paused.retryAt,limited.retryAt);assert.equal(calls.length,3);
 assert.equal((await requestMatch(String(publicMatch.match_id))).cached,true);assert.equal(calls.length,3);
 console.log('Actual workerd runtime: HTTP body, bzip2, scorecard and production handler passed with synthetic upstream responses.');
}finally{await mf.dispose()}

// Private beta integration: real workerd and SQLite, synthetic Steam assertions and OpenDota.
// No real identity, API key or paid request is used.
const origin='https://private-test.workers.dev',owner=String(account),member='12',outsider='777',fakeKey='fixture-not-a-real-key';
const nonceCounter={value:0};let requests=[],verifiedCalls=0,identityCalls=0;
const pm=new Miniflare(convertV4MiniflareOptions({modules:[{type:'ESModule',path:resolve(out,bundle)}],modulesRoot:out,compatibilityDate:date,cf:false,bindings:{PRIVATE_BETA:'1',PRIVATE_ORIGIN:origin,PRIVATE_ADMIN_ID:owner,PRIVATE_ASSET_REF:'a'.repeat(40),OPENDOTA_API_KEY:fakeKey},durableObjects:{FREE_METADATA:{className:'FreeMetadataEngine',useSQLite:true}},outboundService:async request=>{
 const u=new URL(request.url);
 if(u.hostname==='api.steampowered.com'){identityCalls++;assert.equal(u.pathname,'/ISteamUser/GetPlayerSummaries/v2/');const steamid=u.searchParams.get('steamids');return new Response(JSON.stringify({response:{players:[{steamid,personaname:'Fixture '+steamid,avatarmedium:'https://avatars.steamstatic.com/'+ 'a'.repeat(40)+'_medium.jpg'}]}}))}
 if(u.hostname==='steamcommunity.com'){verifiedCalls++;const q=new URLSearchParams(await request.text());assert.equal(u.pathname,'/openid/login');assert.equal(q.get('openid.mode'),'check_authentication');assert.equal(request.headers.get('Authorization'),null);return new Response('ns:http://specs.openid.net/auth/2.0\nis_valid:true\n')}
 if(u.hostname==='api.opendota.com'){requests.push({host:u.hostname,auth:request.headers.get('Authorization')});assert.equal(u.searchParams.has('api_key'),false);if(u.pathname==='/api/matches/'+publicMatch.match_id)return new Response(JSON.stringify(match));return new Response('not found',{status:404})}
 if(u.hostname==='replay193.valve.net'){requests.push({host:u.hostname,auth:request.headers.get('Authorization')});assert.equal(request.headers.get('Authorization'),null);return new Response(packed)}
 if(u.hostname==='raw.githubusercontent.com'){assert.ok(u.pathname.includes('/'+'a'.repeat(40)+'/'));assert.equal(request.headers.get('Cookie'),null);return new Response('<!doctype html><script>window.fixture=1</script><script>window.fixture=2</script>')}
 return new Response('unexpected fixture',{status:500});
}}));
const cookies=r=>typeof r.headers.getSetCookie==='function'?r.headers.getSetCookie():[r.headers.get('Set-Cookie')||''];
const getCookie=(r,name)=>{const all=cookies(r).join(',');return all.match(new RegExp(name+'=([a-f0-9]{64})'))?.[1]};
const call=(path,opts={})=>pm.dispatchFetch(origin+path,{redirect:'manual',...opts});
const head=(token,extra={})=>({Origin:origin,'CF-Connecting-IP':'192.0.2.1',...(token?{Cookie:'__Host-midway_session='+token}:{}),...extra});
async function auth(id){
 const start=await call('/auth/start',{headers:head()});assert.equal(start.status,303);const loc=new URL(start.headers.get('Location'));assert.equal(loc.hostname,'steamcommunity.com');
 const state=getCookie(start,'__Host-midway_state');assert.ok(state);assert.ok(cookies(start).join(';').includes('HttpOnly'));assert.ok(cookies(start).join(';').includes('Secure'));
 const ret=loc.searchParams.get('openid.return_to'),claimed='https://steamcommunity.com/openid/id/'+String(76561197960265728n+BigInt(id));
 const q=new URLSearchParams({state,'openid.ns':'http://specs.openid.net/auth/2.0','openid.mode':'id_res','openid.op_endpoint':'https://steamcommunity.com/openid/login','openid.claimed_id':claimed,'openid.identity':claimed,'openid.return_to':ret,'openid.response_nonce':new Date().toISOString().slice(0,19)+'Zfixture'+(++nonceCounter.value),'openid.assoc_handle':'fixture','openid.signed':'op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle','openid.sig':'fixture'});
 const cb='/auth/callback?'+q;
 const without=await call(cb);assert.equal(without.status,400); // state cookie required
 const r=await call(cb,{headers:{Cookie:'__Host-midway_state='+state}});assert.equal(r.status,303);
 const replay=await call(cb,{headers:{Cookie:'__Host-midway_state='+state}});assert.equal(replay.status,400);
 return {token:getCookie(r,'__Host-midway_session'),response:r};
}
const admin=(token,data)=>call('/admin',{method:'POST',headers:head(token,{'Content-Type':'application/x-www-form-urlencoded'}),body:new URLSearchParams(data).toString()});
const score=(token,run,id=String(publicMatch.match_id),self=owner,extra={})=>call('/api/steam-sync',{method:'POST',headers:head(token,{'Content-Type':'application/json','X-Midway-Run':run,...extra}),body:JSON.stringify({account:self,metadataMatch:id})});
try{
 const unauth=await score(null,'1'.repeat(64));assert.equal(unauth.status,401);assert.equal(requests.length,0);
 assert.equal((await call('/admin')).status,303);
 const denied=await auth(outsider);assert.equal(denied.token,undefined);
 const {token:ownerToken,response:loginResponse}=await auth(owner);assert.ok(ownerToken);assert.equal(loginResponse.headers.get('Location'),'/app/');assert.ok(cookies(loginResponse).join(';').includes('SameSite=Lax'));assert.ok(cookies(loginResponse).join(';').includes('HttpOnly'));
 const me=(token,extra={})=>call('/api/me',{method:'POST',headers:head(token,extra)});
 assert.equal((await me(null)).status,401);
 assert.equal((await me(ownerToken,{Origin:'https://evil.example'})).status,403);
 assert.equal((await call('/api/me',{headers:head(ownerToken)})).status,405);
 const identity=await (await me(ownerToken)).json();assert.equal(identity.account,owner);assert.equal(identity.name,'Fixture '+String(76561197960265728n+BigInt(owner)));assert.ok(identity.avatar.endsWith('_medium.jpg'));assert.equal(identityCalls,1);assert.equal(requests.length,0);
 const app=await call('/app/',{headers:head(ownerToken)});assert.equal(app.status,200);assert.ok(app.headers.get('Content-Security-Policy').includes('sha256-'));assert.ok(!app.headers.get('Content-Security-Policy').split(';')[1].includes('unsafe-inline'));
 const cfg=await call('/app/history-config.js',{headers:head(ownerToken)});const configText=await cfg.text();assert.ok(configText.includes('MidwayPrivateMode=true'));assert.ok(!configText.includes(fakeKey));assert.ok(!configText.includes(ownerToken));
 assert.equal((await call('/app/../backend/free-metadata.mjs',{headers:head(ownerToken)})).status,404);
 assert.equal((await call('/admin',{headers:head(ownerToken)})).status,200);
 assert.equal((await admin(ownerToken,{action:'add',account:member,label:'Friend',daily:'15'})).status,303);
 const {token:memberToken}=await auth(member);assert.ok(memberToken);
 assert.equal((await (await me(memberToken)).json()).account,member);assert.equal(identityCalls,2);
 assert.equal((await call('/admin',{headers:head(memberToken)})).status,403);
 assert.equal((await admin(memberToken,{action:'settings',cap:'45000',enabled:'yes'})).status,403);
 assert.equal((await admin(memberToken,{action:'test',matchId:String(publicMatch.match_id)})).status,403);
 assert.equal((await admin(memberToken,{action:'history-recovery-start'})).status,403);
 assert.equal((await admin(ownerToken,{action:'history-recovery-start'})).status,303);
 assert.equal((await admin(ownerToken,{action:'history-recovery-pause'})).status,303);
 const disabledProbe=await admin(ownerToken,{action:'test',matchId:String(publicMatch.match_id)});assert.equal(disabledProbe.status,200);assert.ok((await disabledProbe.text()).includes('paid-disabled'));assert.equal(requests.length,0);
 assert.equal((await call('/admin',{method:'POST',headers:{...head(ownerToken,{'Content-Type':'application/x-www-form-urlencoded'}),Origin:'https://evil.example'},body:'action=settings&cap=45000&enabled=yes'})).status,403);
 assert.equal((await score(memberToken,'2'.repeat(64),String(publicMatch.match_id),owner)).status,403);
 assert.equal((await score(ownerToken,'3'.repeat(64),String(publicMatch.match_id),owner,{Origin:'https://cptmundo.github.io'})).status,403);
 assert.equal(requests.length,0);
 // Even with a configured secret, paid access stays OFF until the owner explicitly enables it.
 const first=await score(ownerToken,'4'.repeat(64));const firstBody=await first.json();assert.equal(firstBody.status,'decoded',JSON.stringify(firstBody));assert.deepEqual(requests,[{host:'api.opendota.com',auth:null},{host:'replay193.valve.net',auth:null}]);
 const same=await score(ownerToken,'4'.repeat(64));assert.equal((await same.json()).cached,true);assert.equal(requests.length,2);
 const compare=(token,players=[owner,member],matches=[String(publicMatch.match_id)],extra={},group=false)=>call('/api/party-compare',{method:'POST',headers:head(token,{'Content-Type':'application/json',...extra}),body:JSON.stringify({players,matches,group})});
 assert.equal((await compare(null)).status,401);
 assert.equal((await compare(ownerToken,[owner,owner])).status,400);
 assert.equal((await compare(ownerToken,[owner,member],Array.from({length:21},(_,i)=>String(i+1)))).status,400);
 assert.equal((await compare(ownerToken,[owner,member],[String(publicMatch.match_id)],{Origin:'https://evil.example'})).status,403);
 const comparison=await compare(ownerToken);assert.equal(comparison.status,200);
 const paired=(await comparison.json()).matches;assert.equal(paired.length,1);assert.deepEqual(paired[0].scores.map(s=>s.stats.damage),[1234,2222]);
 assert.equal((await (await compare(memberToken)).json()).matches.length,1);
 assert.deepEqual((await (await compare(ownerToken,[owner,'777'])).json()).matches,[]);
 assert.deepEqual((await (await compare(ownerToken,[owner,member],['999999'])).json()).matches,[]);
 const groupBoard=await compare(ownerToken,[owner,member,'777'],[String(publicMatch.match_id)],{},true);assert.equal(groupBoard.status,200);assert.deepEqual((await groupBoard.json()).matches[0].scores.map(s=>s.account),[owner,member]);
 assert.equal((await compare(ownerToken,[member,'777'],[String(publicMatch.match_id)],{},true)).status,400);
 assert.equal((await compare(ownerToken,[owner,...Array.from({length:10},(_,i)=>String(100+i))],[String(publicMatch.match_id)],{},true)).status,400);
 assert.equal(requests.length,2);
 assert.equal((await score(ownerToken,'5'.repeat(64))).status,429);
 assert.equal((await admin(ownerToken,{action:'settings',cap:'45001',enabled:'yes'})).status,503);
 assert.equal((await admin(ownerToken,{action:'settings',cap:'1',enabled:'yes'})).status,303);
 // One paid request is reserved before dispatch; next distinct match must not reach OpenDota.
 const paid=await score(ownerToken,'4'.repeat(64),'1234567893');assert.equal(paid.status,200);assert.equal(requests.length,3);assert.equal(requests[2].auth,'Bearer '+fakeKey);
 const cap=await score(ownerToken,'4'.repeat(64),'1234567894');const capBody=await cap.json();assert.equal(capBody.status,'metadata-paused',JSON.stringify(capBody));assert.equal(capBody.reason,'paid-protection');assert.equal(requests.length,3);
 // Three simultaneous score requests under the same grant cannot overspend even by one call.
 const batch=(ids)=>call('/api/steam-sync',{method:'POST',headers:head(ownerToken,{'Content-Type':'application/json','X-Midway-Run':'4'.repeat(64)}),body:JSON.stringify({account:owner,metadataMatches:ids})});
 assert.equal((await admin(ownerToken,{action:'settings',cap:'2',enabled:'yes'})).status,303);
 const turbo=await (await batch(['1234567896','1234567897','1234567898'])).json();assert.equal(turbo.privateSync.metadataBatchSize,3);assert.equal(turbo.results.filter(x=>x.reason==='paid-protection').length,2);assert.equal(requests.length,4);assert.equal(requests[3].auth,'Bearer '+fakeKey);
 assert.equal((await admin(ownerToken,{action:'settings',cap:'1',enabled:'yes'})).status,303);
 const dash=await call('/admin?tab=budget',{headers:head(ownerToken)});const text=await dash.text();assert.ok(text.includes('2 / 1 paid calls')&&text.includes('0 calls remaining')&&text.includes('200.0% used'));assert.ok(!text.includes(fakeKey));
 assert.equal((await admin(ownerToken,{action:'settings',cap:'1'})).status,303);
 const freeAgain=await score(ownerToken,'4'.repeat(64),'1234567895');assert.equal(freeAgain.status,200);assert.equal(requests.length,5);assert.equal(requests[4].auth,null);
 assert.equal((await admin(ownerToken,{action:'remove',account:member})).status,303);
 assert.equal((await score(memberToken,'6'.repeat(64),String(publicMatch.match_id),member)).status,403);
 assert.equal((await compare(memberToken)).status,401);
 const logout=await call('/auth/logout',{method:'POST',headers:head(ownerToken)});assert.equal(logout.status,303);
 assert.equal((await score(ownerToken,'4'.repeat(64))).status,403);assert.equal(verifiedCalls,3);
 console.log('Private workerd: state, verified login, role and account isolation, cooldown, cache, paid cap, kill switch and revocation passed.');
}finally{await pm.dispose()}
