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
// The everyday sync view is compact; raw diagnostics and controls remain in closed disclosures.
const syncFixture={...fixture,auto:{...fixture.auto,activeWindow:true,historyRecovery:{total:100,complete:43,missing:57,enabled:false},metadata:{enabled:true,callsToday:170,limit:170},progress:{status:'finished',percent:100,started:Date.now(),steam:{processed:4,total:4,matches:1},advanced:{checked:1,recovered:0,processed:1,total:1,paidRequests:2}}}};
const simple=await adminPage(null,syncFixture,null,'sync','',{matchId:'9148520491',status:'budget-or-disabled',paidRequests:0,attempts:1,lookup:{eligible:true,checks:0},missingFields:['goldEarned']}).text();
assert.ok(simple.includes('Cycle ended · data pending'));assert.ok(simple.includes('Daily automatic paid request limit reached.'));assert.ok(simple.includes('43 / 100'));assert.ok(simple.includes('57 missing'));assert.ok(simple.includes('170 / 170'));assert.ok(simple.includes('Recovery blocked by budget or settings'));
assert.ok(simple.includes('Match recovery &amp; diagnostics'));assert.ok(simple.includes('Engine settings &amp; history'));assert.ok(simple.includes('Technical details'));
assert.ok(!/<details class="sync-fold"\s+open/.test(simple));assert.ok(!simple.includes('<progress aria-label="Auto Sync cycle progress"'));assert.ok(simple.includes('name="action" value="investigate-match"')||simple.includes('No incomplete match diagnostics recorded yet.'));
for(const enabled of [true,false]){
 const html=await adminPage(null,{...syncFixture,auto:{...syncFixture.auto,enabled,metadata:{enabled},historyRecovery:{enabled,missing:4}}},null,'sync').text();
 const forms=html.match(/<form [^>]*>[^]*?<\/form>/g).filter(s=>s.includes('role="switch"'));
 assert.equal(forms.length,3);
 for(const [i,action] of ['auto-settings','auto-metadata-settings',enabled?'history-recovery-pause':'history-recovery-start'].entries()){
  assert.ok(forms[i].includes('name="action" value="'+action+'"'));
  assert.ok(forms[i].includes('name="enabled" value="'+(enabled?'no':'yes')+'"'));
  assert.ok(forms[i].includes('aria-checked="'+enabled+'"'));
  assert.ok(forms[i].includes('<span>'+(enabled?'ON':'OFF')+'</span>'));
 }
}
const live=await adminPage(null,{...syncFixture,auto:{...syncFixture.auto,progress:{...syncFixture.auto.progress,status:'running',phase:'advanced',percent:65}}},null,'sync').text();assert.ok(live.includes('Syncing…'));assert.ok(live.includes('value="65"'));
assert.ok((await adminPage(null,fixture,null,'<bad>').text()).includes('data-tab="overview"'));
assert.ok((await adminPage(null,fixture,{status:'decoded'},'overview').text()).includes('data-tab="system"'));
const reportFixture={before:{total:104,complete:44},after:{total:104,complete:44},counts:{complete:0,partial:1,unchanged:0},waiting:56,blocked:0,total:1,rows:[{id:'9130687828',state:'partial',paid:2,reason:'parse-rejected-unclassified-http-400',gained:['duration'],missing:['goldEarned'],retry:Date.now()+60000}]};
const reportHtml=await adminPage(null,{...syncFixture,auto:{...syncFixture.auto,progress:{...syncFixture.auto.progress,forced:true,ended:Date.now(),report:reportFixture}}},null,'sync').text();
for(const part of ['Manual sync report','HTTP 400','Recovered: Duration','Missing: Gold','Eligible:','0.0002 CHF','44/104 → 44/104'])assert.ok(reportHtml.includes(part),part);
assert.ok(live.includes('Refreshes every 1s'));
const shortNow=Date.now(),shortCycle={...syncFixture.auto.progress,forced:true,started:shortNow-3000,ended:shortNow,report:reportFixture};
const shortPage=adminPage(null,{...syncFixture,auto:{...syncFixture.auto,enabled:true,players:[{account:'123',enabled:1}],forceNextAt:shortNow+297000,progress:shortCycle}},null,'sync');
const shortHtml=await shortPage.text();
assert.match(shortPage.headers.get('Refresh'),/^29[0-7]; url=\/admin\?tab=sync$/);
for(const part of ['Cycle finished in 3s','100% of cycle','5 min cooldown','Swiss time','<details open><summary>Match results','Matches improved'])assert.ok(shortHtml.includes(part),part);
assert.ok(!shortHtml.includes('Forced Auto Sync started.'));
const livePage=adminPage(null,{...syncFixture,auto:{...syncFixture.auto,progress:{...shortCycle,status:'running',phase:'steam',percent:25,started:Date.now()}}},null,'sync');
assert.equal(livePage.headers.get('Refresh'),'1; url=/admin?tab=sync');
const adminRPCs=[];const adminEnv={PRIVATE_ORIGIN:origin,PRIVATE_BETA:'1',FREE_METADATA:{idFromName:x=>x,get:()=>({fetch:async(url,options)=>{const data=JSON.parse(options.body);adminRPCs.push(data);return Response.json(url.endsWith('/info')?{member:{admin:true,account:'123'}}:fixture)}})}};
const loginEnv={...adminEnv,FREE_METADATA:{idFromName:x=>x,get:()=>({fetch:async()=>Response.json({token:state})})}};
const signedIn=await privateRoute(new Request(origin+'/auth/callback?state='+state,{headers:{Cookie:'__Host-midway_state='+state}}),loginEnv);
assert.equal(signedIn.headers.get('Location'),'/app/');
assert.ok(signedIn.headers.get('Set-Cookie').includes('__Host-midway_session='+state+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400'));
const cookieHeader={'Cookie':'__Host-midway_session='+state};
const adminGet=await privateRoute(new Request(origin+'/admin?tab=budget',{headers:cookieHeader}),adminEnv);assert.ok((await adminGet.text()).includes('data-tab="budget"'));
const adminPost=await privateRoute(new Request(origin+'/admin',{method:'POST',headers:{...cookieHeader,Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},body:'action=settings&cap=15000&enabled=yes'}),adminEnv);assert.equal(adminPost.status,303);assert.equal(adminPost.headers.get('Location'),'/admin?tab=budget');assert.equal(adminRPCs.at(-1).data.cap,'15000');
const denied=await privateRoute(new Request(origin+'/admin',{method:'POST',headers:{...cookieHeader,Origin:'https://evil.example','Content-Type':'application/x-www-form-urlencoded'},body:'action=settings&cap=45000'}),adminEnv);assert.equal(denied.status,403);
// Archive requests have their own bounded keys even while cloud backups are throttled.
const storageKeys=[];const storageEnv={...adminEnv,PAID_METADATA_LIMITER:{limit:async({key})=>{storageKeys.push(key);return {success:!key.startsWith('cloud-')}}}};
const storageCall=path=>privateRoute(new Request(origin+path,{method:'POST',headers:{...cookieHeader,Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:'{}'}),storageEnv);
assert.equal((await storageCall('/api/cloud-restore')).status,429);
assert.equal((await storageCall('/api/party-activity')).status,200);
// 84 runs require nine read and nine write batches. The limiter is 12 per minute per key.
const counts=new Map();
storageEnv.PAID_METADATA_LIMITER.limit=async({key})=>{counts.set(key,(counts.get(key)||0)+1);return {success:counts.get(key)<=12}};
for(const op of ['cloud-restore','cloud-save'])for(let i=0;i<9;i++)assert.equal((await storageCall('/api/'+op)).status,200);
assert.equal(counts.get('backup-write-account:123'),9);assert.equal(counts.get('cloud-ip:192.0.2.1'),9);
for(let i=0;i<3;i++)assert.equal((await storageCall('/api/cloud-save')).status,200);
assert.equal((await storageCall('/api/cloud-save')).status,429);
assert.ok(storageKeys.includes('party-archive-account:123'));assert.ok(storageKeys.includes('cloud-account:123'));
console.log('Admin tab routing, server-rendered charts, escaping, security headers and action redirects passed.');
