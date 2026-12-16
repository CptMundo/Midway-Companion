import assert from 'node:assert/strict';
import {steamLogin,verifySteam,STEAM,NS,randomToken,hash,validToken,MAX_USERS,MAX_SYNCS,PAID_MAX} from '../backend/private-auth.mjs';
import {appCSP,privateOrigin,sessionToken,adminPage,privateRoute} from '../backend/private-routes.mjs';
const origin='https://test.example.workers.dev',state=randomToken(),now=Date.now(),id='76561197960265851';
assert.ok(validToken(state));assert.notEqual(state,randomToken());assert.ok(validToken(await hash(state)));
const login=new URL(steamLogin(origin,state));assert.equal(login.origin,'https://steamcommunity.com');assert.equal(login.searchParams.get('openid.return_to'),origin+'/auth/callback?state='+state);
const q=new URLSearchParams({state,'openid.ns':NS,'openid.mode':'id_res','openid.op_endpoint':STEAM,'openid.claimed_id':'https://steamcommunity.com/openid/id/'+id,'openid.identity':'https://steamcommunity.com/openid/id/'+id,'openid.return_to':origin+'/auth/callback?state='+state,'openid.response_nonce':new Date(now).toISOString().slice(0,19)+'Zfixture','openid.assoc_handle':'fixture','openid.signed':'op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle','openid.sig':'fixture'});
let calls=0;
const verify=async(url,opts)=>{calls++;assert.equal(url,STEAM);assert.equal(opts.redirect,'manual');assert.equal(new URLSearchParams(opts.body).get('openid.mode'),'check_authentication');return new Response('ns:'+NS+'\nis_valid:true\n')};
assert.equal((await verifySteam(q.toString(),origin,state,now,verify)).account,'123');assert.equal(calls,1);
for(const [key,value] of [['openid.op_endpoint','https://evil.example'],['openid.claimed_id','https://evil.example/openid/id/'+id],['openid.return_to','https://evil.example'],['openid.identity','https://steamcommunity.com/openid/id/76561197960265852'],['openid.signed','identity'],['openid.response_nonce','2000-01-01T00:00:00Zold']]){const bad=new URLSearchParams(q);bad.set(key,value);await assert.rejects(()=>verifySteam(bad.toString(),origin,state,now,verify))}
await assert.rejects(()=>verifySteam(q.toString()+'&openid.mode=id_res',origin,state,now,verify),/duplicate/);
await assert.rejects(()=>verifySteam(q.toString(),origin,state,now,async()=>new Response('is_valid:false\n')),/verification-invalid/);
await assert.rejects(()=>verifySteam(q.toString(),origin,state,now,async()=>new Response(null,{status:302,headers:{Location:'https://evil.example'}})),/verification-unavailable/);
assert.equal(calls,1);assert.equal(sessionToken(new Request(origin,{headers:{Cookie:'__Host-midway_session='+state}})),state);
assert.equal(sessionToken(new Request(origin,{headers:{Cookie:'__Host-midway_session='+state+'; __Host-midway_session='+state}})),'');
assert.equal(privateOrigin({PRIVATE_ORIGIN:'https://evil.example'}),null);
assert.equal(MAX_USERS,10);assert.equal(MAX_SYNCS,15);assert.equal(PAID_MAX,45000);
const csp=await appCSP('<script>one()</script><script>two()</script>');assert.ok(csp.includes("script-src 'self' 'unsafe-hashes' 'sha256-"));assert.ok(!csp.split(';')[1].includes("'unsafe-inline'"));
assert.equal((csp.match(/sha256-/g)||[]).length,5);await assert.rejects(()=>appCSP('<script>one()</script>'),/asset-script-mismatch/);
console.log('Steam signed assertions, fixed provider, nonce freshness, duplicate rejection and CSP tests passed.');

const fixture={members:[{account:'123',label:'Owner <test>',admin:true,syncs:2,daily:15,calls:262}],cap:15000,used:262,enabled:true,keyConfigured:true,cacheHits:39,paidDaily:[],auto:{enabled:true,players:[{account:'123',enabled:1,source:'admin-on'}],totals:{calls:3},limit:510,cycles:[],usage:[],recovery:{pending:9,recovered:4,unavailable:1}}};
for(const [tab,expected] of [['overview','Budget at a glance'],['players','Player management'],['access','Portal usage'],['sync','Match Recovery Engine'],['budget','Budget protection'],['system','Advanced diagnostics']]){
 const res=adminPage(null,fixture,null,tab),html=await res.text();assert.ok(html.includes('data-tab="'+tab+'"'));assert.ok(html.includes(expected));assert.ok(html.includes('href="/admin?tab='+tab+'" aria-current="page"'));assert.ok(res.headers.get('Content-Security-Policy').startsWith("default-src 'none'"));assert.ok(!html.includes('<script>'));assert.ok(!html.includes('Owner <test>'));
 if(tab==='overview'){assert.ok(html.includes('0.03 CHF'));assert.ok(!html.includes('name="action" value="settings"'))}
 if(tab==='sync'){assert.ok(html.includes('Full History Recovery'));assert.ok(html.includes('Incomplete match diagnostics'));assert.ok(html.includes('Auto Sync progress'));assert.ok(html.includes('Force Auto Sync'));assert.ok(html.includes('Missing fields by match'));assert.ok(html.includes('Active release'));}
 if(tab==='budget'){assert.ok(html.includes('name="cap"'));assert.ok(html.includes('value="15000"'));assert.ok(html.includes('Disable paid access now'))}
 if(tab==='players')assert.ok(html.includes('name="action" value="auto-player"'));
}
assert.ok((await adminPage(null,fixture,null,'<bad>').text()).includes('data-tab="overview"'));
assert.ok((await adminPage(null,fixture,{status:'decoded'},'overview').text()).includes('data-tab="system"'));
const adminRPCs=[];const adminEnv={PRIVATE_ORIGIN:origin,PRIVATE_BETA:'1',FREE_METADATA:{idFromName:x=>x,get:()=>({fetch:async(url,options)=>{const data=JSON.parse(options.body);adminRPCs.push(data);return Response.json(url.endsWith('/info')?{member:{admin:true,account:'123'}}:fixture)}})}};
const cookieHeader={'Cookie':'__Host-midway_session='+state};
const adminGet=await privateRoute(new Request(origin+'/admin?tab=budget',{headers:cookieHeader}),adminEnv);assert.ok((await adminGet.text()).includes('data-tab="budget"'));
const adminPost=await privateRoute(new Request(origin+'/admin',{method:'POST',headers:{...cookieHeader,Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},body:'action=settings&cap=15000&enabled=yes'}),adminEnv);assert.equal(adminPost.status,303);assert.equal(adminPost.headers.get('Location'),'/admin?tab=budget');assert.equal(adminRPCs.at(-1).data.cap,'15000');
const denied=await privateRoute(new Request(origin+'/admin',{method:'POST',headers:{...cookieHeader,Origin:'https://evil.example','Content-Type':'application/x-www-form-urlencoded'},body:'action=settings&cap=45000'}),adminEnv);assert.equal(denied.status,403);
// Archive requests have their own bounded keys even while cloud backups are throttled.
const storageKeys=[];const storageEnv={...adminEnv,PAID_METADATA_LIMITER:{limit:async({key})=>{storageKeys.push(key);return {success:!key.startsWith('cloud-')}}}};
const storageCall=path=>privateRoute(new Request(origin+path,{method:'POST',headers:{...cookieHeader,Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:'{}'}),storageEnv);
assert.equal((await storageCall('/api/cloud-restore')).status,429);
assert.equal((await storageCall('/api/party-activity')).status,200);
assert.ok(storageKeys.includes('party-archive-account:123'));assert.ok(storageKeys.includes('cloud-account:123'));
console.log('Admin tab routing, server-rendered charts, escaping, security headers and action redirects passed.');
