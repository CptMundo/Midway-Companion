import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {PrivateAccess,randomToken,hash,today,PAID_MAX,MIN_SYNC} from '../backend/private-auth.mjs';
import {FreeMetadataEngine,classifyOpenDota400} from '../backend/free-metadata.mjs';
const db=new DatabaseSync(':memory:'),sql={exec(q,...p){const st=db.prepare(q);if(/^\s*SELECT/i.test(q)){const rows=st.all(...p);return {toArray:()=>rows,one:()=>rows[0]}}st.run(...p);return {toArray:()=>[]}}};
const ctx={storage:{sql,transactionSync(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}}};
const env={PRIVATE_BETA:'1',PRIVATE_ADMIN_ID:'123',OPENDOTA_API_KEY:'fake-key-only'};
const a=new PrivateAccess(ctx,env),token=randomToken(),h=await hash(token),original=Date.now;
let now=Date.UTC(2026,11,14,10);Date.now=()=>now;
try{
 sql.exec('INSERT INTO sessions VALUES(?,?,?)',h,'123',now+86400000);
 for(let i=0;i<9;i++)await a.admin(token,'add',{account:String(200+i),label:'Friend '+i,daily:15});
 await assert.rejects(()=>a.admin(token,'add',{account:'300',label:'Too many',daily:15}),/member-limit/);
 await assert.rejects(()=>a.admin(token,'remove',{account:'123'}),/invalid-member/);
 let run;
 for(let i=0;i<15;i++){run=randomToken();const r=await a.grant(token,run,'123');assert.equal(r.ok,true);assert.equal(r.used,i+1);assert.equal((await a.grant(token,run,'123')).used,i+1);now+=MIN_SYNC}
 assert.equal((await a.grant(token,randomToken(),'123')).reason,'Daily Resync limit reached');
 assert.equal((await a.grant(token,run,'124')).code,403);
 const keyHash=await a.keyHash();assert.equal(a.paidReady(keyHash),false);
 await a.admin(token,'settings',{cap:PAID_MAX,enabled:true});assert.equal(a.paidReady(keyHash),true);
 sql.exec('INSERT INTO paid_calls VALUES(?,?,?)',today(now)-31,'123',PAID_MAX-1);
 assert.equal(ctx.storage.transactionSync(()=>a.reservePaid('123',h,run,keyHash,now)),true);
 assert.equal(a.paidUsed(now),PAID_MAX);
 assert.equal(ctx.storage.transactionSync(()=>a.reservePaid('123',h,run,keyHash,now)),false);
 env.OPENDOTA_API_KEY='new-fake-key';assert.equal(a.paidReady(await a.keyHash()),false);
 assert.equal(a.paidUsed(now),PAID_MAX);
 await a.logout(token);assert.equal(a.active('123',h,run),false);
 // The probe cannot use paid access unless the owner explicitly enables it.
 now+=86400000*33;
 const ownerToken=randomToken(),friendToken=randomToken();
 sql.exec('INSERT INTO sessions VALUES(?,?,?)',await hash(ownerToken),'123',now+86400000);
 sql.exec('INSERT INTO sessions VALUES(?,?,?)',await hash(friendToken),'200',now+86400000);
 const engine=new FreeMetadataEngine(ctx,env);
 const probe=(token,authMethod='bearer')=>engine.fetch(new Request('https://metadata.internal/private/test',{method:'POST',body:JSON.stringify({token,matchId:'12345',authMethod})}));
 assert.equal((await probe(friendToken)).status,403);
 assert.equal((await (await probe(ownerToken)).json()).status,'paid-disabled');
 assert.equal((await a.info(ownerToken)).syncs,0);
 await a.admin(ownerToken,'settings',{cap:2,enabled:true});
 // A free upstream cooldown must not block the independently protected paid test.
 engine.cooldown(now+3600000,false);
 const originalFetch=globalThis.fetch;let requests=0;
 try{
  globalThis.fetch=async (url,opts)=>{requests++;assert.equal(new URL(url).origin,'https://api.opendota.com');assert.equal(new Headers(opts.headers).get('Authorization'),'Bearer new-fake-key');return new Response(null,{status:429,headers:{'Retry-After':'1200'}})};
  const out=await (await probe(ownerToken)).json();
  assert.equal(out.status,'metadata-paused');assert.equal(out.reason,'provider-rate-limit');assert.equal(out.paidRequests,1);assert.equal(requests,1);
  assert.equal((await a.info(ownerToken)).syncs,1);assert.equal(a.paidUsed(now),1);
  assert.equal(engine.state(1).until,now+3600000);assert.equal(engine.state(2).until,now+1200000);
  assert.equal((await (await probe(ownerToken)).json()).status,'test-denied');assert.equal(requests,1);
  now+=MIN_SYNC;
  const paused=await (await probe(ownerToken)).json();assert.equal(paused.status,'metadata-paused');assert.equal(paused.paidRequests,0);assert.equal(requests,1);
  // Known error classifications are allowlisted, not raw upstream content.
  assert.equal(await classifyOpenDota400(new Response(JSON.stringify({error:'Invalid API key format'}),{status:400})),'invalid-key-format');
  assert.equal(await classifyOpenDota400(new Response(JSON.stringify({error:'API key invalid. Please check the API dashboard or email support@opendota.com.'}),{status:400})),'key-invalid-or-revoked');
  assert.equal(await classifyOpenDota400(new Response(JSON.stringify({error:'new-fake-key'}),{status:400})),'unclassified-http-400');
  assert.equal(await classifyOpenDota400(new Response('x'.repeat(5000),{status:400})),'unclassified-http-400');
  now+=1200000;await a.admin(ownerToken,'settings',{cap:100,enabled:true});
  const prior=a.paidUsed(now);
  assert.equal((await probe(friendToken,'query')).status,403);
  assert.equal((await (await probe(ownerToken,'arbitrary')).json()).status,'invalid-auth-method');
  globalThis.fetch=async(url,opts)=>{requests++;const u=new URL(url);assert.equal(u.origin,'https://api.opendota.com');assert.equal(u.pathname,'/api/matches/12345');assert.equal(u.searchParams.get('api_key'),'new-fake-key');assert.equal(new Headers(opts.headers).get('Authorization'),null);assert.equal(opts.redirect,'manual');assert.equal(opts.method,'GET');return new Response('{}',{status:200})};
  const comparison=await (await probe(ownerToken,'query')).json();
  assert.equal(comparison.status,'auth-probe-accepted');assert.equal(comparison.authMethod,'query');assert.equal(comparison.paidRequests,1);assert.equal(a.paidUsed(now),prior+1);assert.equal(requests,2);assert.ok(!JSON.stringify(comparison).includes('new-fake-key'));
  now+=MIN_SYNC;
  globalThis.fetch=async(url,opts)=>{requests++;assert.equal(new URL(url).searchParams.has('api_key'),false);assert.equal(new Headers(opts.headers).get('Authorization'),'Bearer new-fake-key');return new Response(JSON.stringify({error:'Invalid API key format',secret:'new-fake-key'}),{status:400})};
  const failure=await (await probe(ownerToken)).json();assert.equal(failure.status,'metadata-unavailable');assert.equal(failure.reason,'opendota-upstream-http-400');assert.equal(failure.providerDiagnostic,'invalid-key-format');assert.equal(failure.paidRequests,1);assert.ok(!JSON.stringify(failure).includes('new-fake-key'));assert.equal(a.paidReady(await a.keyHash()),false);assert.equal(requests,3);
 }finally{globalThis.fetch=originalFetch}
 console.log('SQLite quota checks: ten users, fifteen explicit Resyncs, 45000 rolling cap, key rotation and logout passed.');
}finally{Date.now=original;db.close()}
