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
  assert.equal(await classifyOpenDota400(new Response(JSON.stringify({error:'match ID not found',secret:'new-fake-key'}),{status:400})),'match-not-found');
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

// Cloud records are additive and account-bound; uploaded rows cannot create party evidence.
{
 const db2=new DatabaseSync(':memory:'),sql2={exec(q,...p){const st=db2.prepare(q);if(/^\s*SELECT/i.test(q)){const rows=st.all(...p);return {toArray:()=>rows,one:()=>rows[0]}}st.run(...p);return {toArray:()=>[]}}};
 const ctx2={storage:{sql:sql2,transactionSync(fn){db2.exec('BEGIN IMMEDIATE');try{const v=fn();db2.exec('COMMIT');return v}catch(e){db2.exec('ROLLBACK');throw e}}}};
 const engine=new FreeMetadataEngine(ctx2,{PRIVATE_BETA:'1',PRIVATE_ADMIN_ID:'123'}),a=engine.access,token=randomToken(),friend=randomToken();
 sql2.exec('INSERT INTO sessions VALUES(?,?,?)',await hash(token),'123',Date.now()+86400000);await a.admin(token,'add',{account:'200',label:'Friend',daily:15});sql2.exec('INSERT INTO sessions VALUES(?,?,?)',await hash(friend),'200',Date.now()+86400000);
 const call=(op,tok,data={})=>engine.fetch(new Request('https://metadata.internal/private/'+op,{method:'POST',body:JSON.stringify({token:tok,...data})}));
 const r={matchId:'777',hero:'Axe',source:'midway-public-metadata',classification:'dark-carnival-metadata',metadataIntegrity:'provisional',metadataTransport:'https',date:'2026-12-14T10:00:00Z',result:'win',difficulty:4,itemIds:[],items:[{id:'item_dc_vambrace',souvenir:false},{id:'item_dc_vambrace',souvenir:false},{id:'item_dark_carnival_relic_eldwurms_heart',souvenir:true}],stats:{damage:500}};
 assert.equal((await (await call('cloud-save',token,{runs:[r]})).json()).ok,true);
 assert.equal((await (await call('cloud-restore',friend,{after:''})).json()).runs.length,0);
 assert.equal((await (await call('party-activity',token,{after:''})).json()).matches.length,0);
 const weak={...r,source:'steam-history',classification:'event-history-lobby-12-four-player',result:'unknown',stats:{}};
 await call('cloud-save',token,{runs:[weak]});const restored=await (await call('cloud-restore',token,{after:''})).json();assert.equal(restored.runs.length,1);assert.equal(restored.runs[0].stats.damage,500);
 const steam={...r,matchId:'778',source:'steam-sequence',classification:'event-19-lobby-12-four-player',teammates:[{id:'200',hero:'Lina'},{id:'999',hero:'Axe'}]};
 await call('observe-steam',token,{runs:[steam]});assert.equal(engine.cloud.archived('778').length,2);assert.ok(engine.cloud.archived('778').every(s=>s.decoded===false));
 engine.cloud.observe({matchId:'777',runs:{'123':r,'200':{...r,hero:'Lina'},'999':r}});
 const legacy={...r,matchId:'779'};sql2.exec('INSERT INTO cache VALUES(?,?,?)','/__midway_metadata_beta/v1/match/779',Date.now()-1000,JSON.stringify({matchId:'779',runs:{'123':legacy,'200':{...legacy,hero:'Lina'}}}));
 const oldCompare=await (await call('party-compare',token,{players:['123','200'],matches:['779'],group:true})).json();assert.equal(oldCompare.matches.length,1);assert.equal(engine.cloud.archived('779').length,2);
 const grant=await a.grant(token,'a'.repeat(64),'123');assert.equal(grant.ok,true);const recover=await engine.fetch(new Request('https://metadata.internal/score',{method:'POST',body:JSON.stringify({account:'123',matchId:'779',session:grant.session,run:'a'.repeat(64),recovery:true})}));const skip=await recover.json();assert.equal(skip.status,'archived');assert.equal(skip.paidRequests,0);
 const cachedDifficulty={...r,matchId:'778'};sql2.exec('INSERT INTO cache VALUES(?,?,?)','/__midway_metadata_beta/v1/match/778',Date.now()+86400000,JSON.stringify({matchId:'778',runs:{'123':cachedDifficulty,'200':{...cachedDifficulty,hero:'Lina'}}}));
 const group=await (await call('party-activity',friend,{after:''})).json();assert.equal(group.matches.length,3);assert.equal(group.matches[0].scores.length,2);assert.equal(group.matches.find(m=>m.matchId==='777').difficulty,4);assert.equal(group.matches.find(m=>m.matchId==='778').difficulty,4);const collected=group.collections.find(v=>v.account==='123');assert.equal(collected.decoded,3);assert.deepEqual(collected.antiques,['item_dc_vambrace']);assert.deepEqual(collected.souvenirs,['item_dark_carnival_relic_eldwurms_heart']);assert.ok(!group.collections.some(v=>v.account==='999'));
 assert.equal((await call('cloud-restore','0'.repeat(64),{after:''})).status,403);
 const own={...r,stats:{damage:999,goldEarned:34988,healing:0}},peer={...r,hero:'Lina',stats:{goldEarned:35538}};
 engine.cloud.observe({matchId:'777',runs:{'123':own,'200':peer}});
 const prevRev=engine.cloud.revision('123');
 assert.equal(engine.cloud.reconcileBasic('123'),1);
 const fixed=engine.cloud.delta('123',prevRev).runs[0];
 assert.equal(fixed.stats.damage,500);assert.equal(fixed.stats.goldEarned,34988);assert.equal(fixed.goldEvidence,'present');
 assert.equal(engine.cloud.reconcileBasic('123'),0);assert.equal(engine.cloud.restore('200').runs.length,0);
 // Test real pagination across 100 matches, membership filtering and legacy cache salvage.
 for(let i=0;i<105;i++){const id=String(2000+i);engine.cloud.observeSteam('123',[{matchId:id,sequence:id,source:'steam-history',classification:'event-history-lobby-12-four-player',hero:'Axe',date:'2026-12-15T12:00:00Z',result:'unknown',itemIds:[],teammates:[{id:'200',hero:'Lina'}]}]);}
 const first=await (await call('party-activity',friend,{after:''})).json();assert.equal(first.matches.length,100);assert.ok(first.next);
 const second=await (await call('party-activity',friend,{after:first.next})).json();assert.equal(second.matches.length,8);assert.equal(second.next,null);assert.equal(new Set([...first.matches,...second.matches].map(m=>m.matchId)).size,108);
 {
 // Partial inventory and personal damage are independent of full scorecard status.
 const baseRun={matchId:'9900',hero:'Axe',heroId:2,sequence:'9901',date:r.date,result:'win',source:'steam-sequence',classification:'event-19-lobby-12-four-player',itemIds:[12299,12422],teammates:[{id:'200',hero:'Lina'}]};
 engine.cloud.save('123',[baseRun],true);engine.cloud.observeSteam('123',[baseRun]);
 const archived=()=>engine.cloud.archived('9900');
 assert.deepEqual(archived().find(x=>x.account==='123').finalItems,['item_dc_paladin_sword']);
 assert.deepEqual(archived().find(x=>x.account==='200').finalItems,[]);
 assert.ok(engine.cloud.activity('9899').collections.find(x=>x.account==='123').antiques.includes('item_dc_paladin_sword'));
 for(const [matchId,result] of [['9902','loss'],['9903','unknown']]){
  const row={...baseRun,result,matchId,sequence:matchId,itemIds:[13077,12299]};
  engine.cloud.observeSteam('123',[row]);
  const page=engine.cloud.activity('9901'),v=page.collections.find(x=>x.account==='123');
  assert.deepEqual(v.antiques,[]);assert.deepEqual(v.souvenirs,[]);
  assert.ok(page.matches.find(x=>x.matchId===matchId).scores.find(x=>x.account==='123').used.includes('item_dark_carnival_relic_training_scope'));
 }
 const info={account:'123',matchId:'9900',heroId:2,start:Date.parse(r.date)/1000,sequence:'9901',itemIds:[12322,13077,12422]};
 for(const changes of [{heroId:3},{sequence:'1'},{start:1},{account:'200'}])assert.equal(engine.cloud.repairInventory({...info,...changes}),false);
 assert.equal(engine.cloud.repairInventory(info),true);assert.equal(engine.cloud.repairInventory(info),false);
 const restored=()=>engine.cloud.restore('123').runs.find(x=>x.matchId==='9900');
 assert.equal(restored().stats,undefined);assert.equal(restored().archivedDamage,undefined);
 assert.ok(restored().archivedItems.includes('item_dark_carnival_relic_training_scope'));
 engine.cloud.observe({matchId:'9900',runs:{'123':{...r,matchId:'9900',stats:{damage:0}},'200':{...r,matchId:'9900',hero:'Lina',stats:{damage:123456}}}});
 assert.equal(engine.cloud.reconcileBasic('123'),1);assert.equal(engine.cloud.reconcileBasic('123'),0);
 assert.equal(restored().archivedDamage,0);assert.equal(restored().source,'steam-sequence');
 assert.ok(restored().archivedItems.includes('item_dark_carnival_relic_eldwurms_heart'));
 engine.cloud.save('123',[{...baseRun,itemIds:[]}],true);assert.equal(restored().archivedDamage,0);assert.deepEqual(restored().itemIds,[12299,12422]);
 }
 {
  const {partyFixture}=await import('./replay-test.mjs');
  const packet={...partyFixture,players:[{account:'123',slot:0,heroId:135,deaths:3},{account:'200',slot:1,heroId:135,deaths:3}]};
  const m=packet.matchId;
  const base={matchId:m,result:'win',date:new Date(packet.start*1000).toISOString(),duration:1200,hero:'Dawnbreaker',heroId:135,source:'steam-sequence',classification:'event-19-lobby-12-four-player',itemIds:[],deaths:3};
  for(const id of ['123','200']){engine.auto.setPlayer(id,true);engine.cloud.observeSteam(id,[base]);engine.cloud.save(id,[base],true)}
  const submit=async changes=>(await call('owner-replay',token,{...packet,...changes})).json();
  assert.equal((await call('owner-replay',friend,packet)).status,403);
  assert.equal((await submit({preview:true})).accounts.length,2);
  assert.equal((await submit({start:packet.start+1})).error,'owner-match-unavailable');
  assert.equal((await submit({players:[packet.players[0],{...packet.players[1],slot:0}]})).error,'invalid-replay');
  assert.equal((await submit({players:[packet.players[0],{...packet.players[1],heroId:2}]})).error,'conflicting-record');
  assert.ok(engine.cloud.archived(m).every(s=>!s.decoded));
  const result=await submit({});assert.equal(result.updated,2);assert.equal(result.failed,0);
  assert.equal(engine.cloud.archived(m).find(s=>s.account==='200').stats.damage,2222);
  assert.equal(engine.cloud.archived(m).find(s=>s.account==='123').stats.damage,1234);
  assert.equal((await submit({})).unchanged,2);
 }
 // Only authenticated non-owner portal openings are counted; no auto-sync or anonymous activity.
 assert.equal((await call('portal-load','0'.repeat(64))).status,403);assert.equal((await call('portal-load',token)).status,200);
 assert.equal((await call('portal-load',friend)).status,200);assert.equal((await call('portal-load',friend)).status,200);
 const usage=engine.usageReport();assert.equal(usage.people.length,1);assert.equal(usage.people[0].account,'200');assert.equal(usage.people[0].loads,2);assert.equal(usage.people[0].last%900000,0);
 assert.equal((await call('admin',friend,{action:'view'})).status,403);
 assert.equal((await (await call('admin',token,{action:'view'})).json()).usage.people[0].loads,2);
 sql2.exec('INSERT INTO portal_usage VALUES(?,?,?,?)','200',Math.floor(Date.now()/86400000)-30,10,0);assert.equal(engine.usageReport().people[0].loads,2);
 await call('admin',token,{action:'remove',data:{account:'200'}});assert.equal(engine.usageReport().people.length,0);assert.equal(sql2.exec('SELECT COUNT(*) AS n FROM portal_usage').one().n,0);assert.equal((await (await call('party-activity',token,{after:''})).json()).matches.length,0);
 db2.close();
}

// Hourly schedule: Zurich winter/summer, no session or paid quota usage, durable duplicate suppression.
{
 const {AutoSync,autoWindow,nextAuto}=await import('../backend/auto-sync.mjs');
 for(const [stamp,allowed] of [['2026-12-15T02:00:00Z',true],['2026-12-15T03:00:00Z',false],['2026-12-15T09:00:00Z',false],['2026-12-15T10:00:00Z',true],['2026-07-15T01:00:00Z',true],['2026-07-15T02:00:00Z',false],['2026-07-15T09:00:00Z',true]])assert.equal(autoWindow(Date.parse(stamp)),allowed,stamp);
 assert.equal(nextAuto(Date.parse('2026-12-15T02:00:00Z')),Date.parse('2026-12-15T10:00:00Z'));
 const db3=new DatabaseSync(':memory:'),sql3={exec(q,...p){const st=db3.prepare(q);if(/^\s*SELECT/i.test(q)){const rows=st.all(...p);return {toArray:()=>rows,one:()=>rows[0]}}st.run(...p);return {toArray:()=>[]}}};
 const ctx3={storage:{sql:sql3,transactionSync(fn){db3.exec('BEGIN IMMEDIATE');try{const v=fn();db3.exec('COMMIT');return v}catch(e){db3.exec('ROLLBACK');throw e}}}};
 const env={PRIVATE_BETA:'1',PRIVATE_ADMIN_ID:'123',STEAM_API_KEY:'a'.repeat(32)},engine=new FreeMetadataEngine(ctx3,env),a=engine.access,auto=engine.auto;
 const now=Date.parse('2026-12-15T10:00:00Z'),clock=()=>now;let calls=0;
 const match={match_id:999,match_seq_num:888,start_time:Date.parse('2026-12-14T18:00:00Z')/1000,game_mode:19,lobby_type:12,radiant_win:true,duration:1200,players:[{account_id:123,hero_id:2,player_slot:0},{account_id:200,hero_id:25,player_slot:1},{account_id:300,hero_id:5,player_slot:2},{account_id:400,hero_id:35,player_slot:3}]};
 const provider=async url=>{calls++;const u=new URL(url);assert.equal(u.hostname,'api.steampowered.com');return new Response(JSON.stringify({result:{status:1,matches:[match],results_remaining:0}}))};
 assert.equal((await auto.run(now,provider,clock)).status,'skipped');auto.setEnabled(true);auto.setPlayer('123',true);assert.equal((await auto.run(now,provider,clock)).status,'finished');assert.equal(calls,2);assert.equal(engine.cloud.delta('123',0).runs[0].result,'win');assert.equal(sql3.exec('SELECT status FROM match_recovery WHERE match_id=?','999').one().status,'recovered');assert.equal(engine.cloud.delta('200',0).runs.length,0);assert.equal(a.paidUsed(now),0);assert.equal(sql3.exec('SELECT COUNT(*) AS n FROM sync_daily').one().n,0);
 assert.equal((await auto.run(now,provider,clock)).status,'duplicate');assert.equal(calls,2);assert.equal((await auto.run(now+3600000,provider,()=>now+3600000)).status,'finished');assert.equal(calls,3);auto.setPlayer('123',false);await auto.run(now+2*3600000,provider,()=>now+2*3600000);assert.equal(calls,3);
 assert.throws(()=>auto.setPlayer('123',true,'admin',true),/player-consent-required/);
 auto.setPlayer('123',true);assert.equal(auto.status('123').source,'player-on');
 const adminToken=randomToken();sql3.exec('INSERT INTO sessions VALUES(?,?,?)',await hash(adminToken),'123',Date.now()+86400000);await a.admin(adminToken,'add',{account:'200',label:'Friend',daily:15});
 const rpc=(token,action,data)=>engine.fetch(new Request('https://metadata.internal/private/admin',{method:'POST',body:JSON.stringify({token,action,data})}));
 assert.equal((await rpc(adminToken,'auto-player',{account:'200',enabled:true})).status,403);
 assert.equal((await rpc('0'.repeat(64),'auto-player',{account:'200',enabled:true,confirmed:true})).status,403);
 assert.equal((await rpc(adminToken,'auto-player',{account:'200',enabled:true,confirmed:true})).status,200);assert.equal(auto.status('200').source,'admin-on');
 const friendToken=randomToken();sql3.exec('INSERT INTO sessions VALUES(?,?,?)',await hash(friendToken),'200',Date.now()+86400000);
 const preference=(enabled)=>engine.fetch(new Request('https://metadata.internal/private/auto-preference',{method:'POST',body:JSON.stringify({token:friendToken,enabled})}));
 assert.equal((await preference(false)).status,403);assert.equal(auto.status('200').optedIn,true);
 assert.equal((await preference(true)).status,403);
 auto.setPlayer('200',false);assert.equal((await rpc(adminToken,'auto-player',{account:'200',enabled:true,confirmed:true})).status,403);
 assert.equal((await preference(true)).status,200);assert.equal(auto.status('200').source,'player-on');
 assert.equal((await rpc(adminToken,'auto-player',{account:'200',enabled:false})).status,200);assert.equal(auto.status('200').optedIn,false);assert.equal((await preference(true)).status,403);
 const metrics=auto.admin(now+2*3600000);assert.equal(metrics.cycles.length,3);assert.equal(metrics.usage[0].calls,3);assert.equal(metrics.cycles[0].ended,now+2*3600000);
 const unknown={matchId:'1001',sequence:'1002',source:'steam-history',classification:'event-history-lobby-12-four-player',hero:'Axe',date:'2026-12-15T12:00:00Z',result:'unknown',itemIds:[],teammates:[{id:'200',hero:'Lina'}]};
 engine.cloud.observeSteam('123',[unknown]);assert.equal(auto.recoveryTargets('123',[],now)[0].matchId,'1001');auto.recordRecovery('1001',now);assert.equal(auto.recoveryTargets('123',[],now+3600000).length,0);assert.equal(auto.recoveryTargets('123',[],now+7200000)[0].matchId,'1001');
 const retryAt=now+2*3600000;
 auto.recordRecovery('1001',retryAt);
 assert.deepEqual(auto.manualRetry('123',retryAt+1,[]),{matchId:'1001',sequence:'1002'});
 assert.equal(auto.manualRetry('123',retryAt+1,[{matchId:'1001'}]),null);
 assert.equal(auto.manualRetry('777',retryAt+1,[]),null);
 assert.equal(auto.recoveryTargets('123',[],retryAt+1).length,0);
 assert.equal(auto.recoveryStats().pending,1);engine.cloud.observeSteam('123',[{...unknown,source:'steam-sequence',classification:'event-19-lobby-12-four-player',result:'win'}]);auto.recordRecovery('1001',now+7200000);assert.equal(auto.recoveryStats().recovered,1);assert.equal(auto.recoveryTargets('123',[],now+86400000).length,0);assert.equal(auto.recoveryTargets('200',[],now+86400000).length,0);
 // Party already knows the result, while the player's own cloud run is still unknown.
 const basic={...unknown,matchId:'1007',sequence:'1008',teammates:[{id:'200',hero:'Lina'}],duration:null};
 engine.cloud.save('123',[basic],true);
 engine.cloud.observeSteam('200',[{...basic,hero:'Lina',teammates:[{id:'123',hero:'Axe'}],source:'steam-sequence',classification:'event-19-lobby-12-four-player',result:'win',duration:1234}]);
 const durationRun={...basic,matchId:'1099',sequence:'1100',teammates:[]};
 engine.cloud.save('123',[durationRun],true);engine.cloud.observeSteam('123',[durationRun]);
 const info={matchId:'1099',sequence:'1100',start:Date.parse(durationRun.date)/1000,duration:2242};
 const allow=id=>id==='123';
 assert.equal(engine.cloud.repairDuration(info,()=>false),0);
 assert.equal(engine.cloud.repairDuration({...info,sequence:'1101'},allow),0);
 assert.equal(engine.cloud.repairDuration({...info,start:info.start+1},allow),0);
 const revBefore=engine.cloud.revision('123');
 assert.equal(engine.cloud.repairDuration(info,allow),1);
 const fixedRun=engine.cloud.delta('123',revBefore).runs[0];assert.equal(fixedRun.duration,2242);assert.equal(fixedRun.result,'unknown');assert.equal(fixedRun.stats,undefined);
 assert.equal(engine.cloud.repairDuration({...info,duration:1},allow),0);
 const before=engine.cloud.revision('123');assert.equal(engine.cloud.reconcileBasic('123'),1);
 const repaired=engine.cloud.delta('123',before).runs[0];assert.equal(repaired.matchId,'1007');assert.equal(repaired.result,'win');assert.equal(repaired.duration,1234);assert.equal(repaired.source,'steam-history');assert.equal(repaired.stats,undefined);
 engine.cloud.save('123',[basic]);
 assert.equal(engine.cloud.restore('123').runs.find(r=>r.matchId==='1007').duration,1234);
 assert.equal(engine.cloud.reconcileBasic('123'),0);assert.equal(engine.cloud.restore('200').runs.length,0);
 // A known shared result does not suppress exact Steam detail retrieval for missing duration.
 const gap={...basic,matchId:'1009',sequence:'1010',result:'win'};
 engine.cloud.save('123',[gap],true);engine.cloud.observeSteam('123',[gap]);
 assert.ok(auto.recoveryTargets('123',[],now+86400000).some(v=>v.matchId==='1009'));
 // Conflicting server-observed outcomes are not propagated to an unknown player.
 const conflict={...basic,matchId:'1011',sequence:'1012'};
 engine.cloud.save('123',[conflict],true);
 engine.cloud.observeSteam('123',[{...conflict,teammates:[],result:'win'}]);engine.cloud.observeSteam('200',[{...conflict,teammates:[],result:'loss'}]);
 engine.cloud.reconcileBasic('123');assert.equal(engine.cloud.restore('123').runs.find(v=>v.matchId==='1011').result,'unknown');
 assert.equal(a.paidUsed(now),0);
 db3.close();
}


// A forced pass can recover a delayed result before its scheduled retry.
{
 const db3=new DatabaseSync(':memory:'),sql3={exec(q,...p){const st=db3.prepare(q);if(/^\s*SELECT/i.test(q)){const rows=st.all(...p);return {toArray:()=>rows,one:()=>rows[0]}}st.run(...p);return {toArray:()=>[]}}};
 const ctx3={storage:{sql:sql3,transactionSync(fn){db3.exec('BEGIN IMMEDIATE');try{const v=fn();db3.exec('COMMIT');return v}catch(e){db3.exec('ROLLBACK');throw e}}}};
 const env={PRIVATE_BETA:'1',PRIVATE_ADMIN_ID:'123',STEAM_API_KEY:'a'.repeat(32)},engine=new FreeMetadataEngine(ctx3,env),a=engine.access,auto=engine.auto;
 const now=Date.parse('2026-12-15T10:00:00Z'),clock=()=>now;let calls=0;
 const match={match_id:999,match_seq_num:888,start_time:Date.parse('2026-12-14T18:00:00Z')/1000,game_mode:19,lobby_type:12,radiant_win:true,duration:1200,players:[{account_id:123,hero_id:2,player_slot:0},{account_id:200,hero_id:25,player_slot:1},{account_id:300,hero_id:5,player_slot:2},{account_id:400,hero_id:35,player_slot:3}]};

 auto.setEnabled(true);auto.setPlayer('123',true);
 let available=false;
 const provider=async url=>{
  const seq=url.includes('BySequenceNum');
  return Response.json({result:{status:1,matches:seq&&!available?[]:[match],results_remaining:0}});
 };
 await auto.run(now,provider,clock);
 const retry=()=>sql3.exec('SELECT attempts,next_at FROM match_recovery WHERE match_id=?','999').one();
 const initial=retry();assert.equal(initial.attempts,1);
 const force=minutes=>auto.run(now+minutes*60000,provider,()=>now+minutes*60000,true);
 assert.equal((await force(6)).calls,2);
 assert.deepEqual(retry(),initial);
 available=true;
 const fixed=await force(12);
 assert.equal(fixed.calls,2);assert.equal(fixed.matches,0);
 assert.equal(engine.cloud.restore('123').runs.find(r=>r.matchId==='999').result,'win');
 db3.close();
}
// Bounded final pass, incomplete raw repair and account deduplication.
{
 const d=new DatabaseSync(':memory:'),sql={exec(q,...p){const st=d.prepare(q);if(/^\s*(?:SELECT|WITH)\b/i.test(q)){const rows=st.all(...p);return {toArray:()=>rows,one:()=>rows[0]}}st.run(...p);return {toArray:()=>[]}}};
 const ctx={storage:{sql,transactionSync(fn){d.exec('BEGIN IMMEDIATE');try{const v=fn();d.exec('COMMIT');return v}catch(e){d.exec('ROLLBACK');throw e}}}};
 const env={PRIVATE_BETA:'1',PRIVATE_ADMIN_ID:'123',OPENDOTA_API_KEY:'test-only'},engine=new FreeMetadataEngine(ctx,env),a=engine.access;
 const originalNow=Date.now,originalFetch=globalThis.fetch;let now=Date.parse('2026-12-15T10:00:00Z'),calls=0;Date.now=()=>now;
 try{
  const token=randomToken();sql.exec('INSERT INTO sessions VALUES(?,?,?)',await hash(token),'123',now+86400000);
  await a.admin(token,'add',{account:'200',label:'Friend',daily:15});await a.admin(token,'settings',{cap:20,enabled:true});
  engine.auto.setEnabled(true);engine.auto.setPlayer('123',true);engine.auto.setPlayer('200',true);
  globalThis.fetch=async(url,opts)=>{calls++;assert.equal(new URL(url).origin,'https://api.opendota.com');assert.equal(new Headers(opts.headers).get('Authorization'),'Bearer test-only');return new Response(null,{status:404})};
  const steam=id=>({matchId:id,hero:'Axe',source:'steam-history',classification:'event-history-lobby-12-four-player',date:'2026-12-14T10:00:00Z',result:'unknown',itemIds:[],teammates:[{id:'200',hero:'Lina'}]});
  for(const id of ['7771','7772']){
   engine.cloud.observeSteam('123',[steam(id)]);
   sql.exec("INSERT INTO auto_metadata_jobs VALUES(?,3,?,'unavailable')",id,now-1);
  }
  assert.equal(engine.historyRecoveryReport().extraPending,2);
  assert.equal((await engine.recoverScheduledMetadata()).paidRequests,0);
  engine.setHistoryRecovery(true);
  assert.equal((await engine.recoverScheduledMetadata()).paidRequests,1);
  assert.equal(engine.historyRecoveryReport().extraPending,1);
  assert.equal((await engine.recoverScheduledMetadata()).paidRequests,0);
  now+=15*60000;
  assert.equal((await engine.recoverScheduledMetadata()).paidRequests,1);
  assert.equal(engine.historyRecoveryReport().extraPending,0);
  now+=15*60000;
  assert.equal((await engine.recoverScheduledMetadata()).paidRequests,0);
  engine.cloud.observeSteam('123',[steam('7773')]);
  engine.repairStoredMetadata=async()=> 'partial';
  assert.equal((await engine.recoverScheduledMetadata()).paidRequests,1);
  assert.equal(calls,3);
  assert.equal((await engine.recoverScheduledMetadata()).paidRequests,0);
 }finally{Date.now=originalNow;globalThis.fetch=originalFetch;d.close()}
}
// Server discovery without a tab, a replay folder or metadata providers.
{
 const db3=new DatabaseSync(':memory:'),sql3={exec(q,...p){const st=db3.prepare(q);if(/^\s*SELECT/i.test(q)){const rows=st.all(...p);return {toArray:()=>rows,one:()=>rows[0]}}st.run(...p);return {toArray:()=>[]}}};
 const ctx3={storage:{sql:sql3,transactionSync(fn){db3.exec('BEGIN IMMEDIATE');try{const v=fn();db3.exec('COMMIT');return v}catch(e){db3.exec('ROLLBACK');throw e}}}};
 const env={PRIVATE_BETA:'1',PRIVATE_ADMIN_ID:'123',STEAM_API_KEY:'a'.repeat(32)},engine=new FreeMetadataEngine(ctx3,env),a=engine.access,auto=engine.auto;
 const now=Date.parse('2026-12-15T10:00:00Z'),clock=()=>now;let calls=0;
 const match={match_id:999,match_seq_num:888,start_time:Date.parse('2026-12-14T18:00:00Z')/1000,game_mode:19,lobby_type:12,radiant_win:true,duration:1200,players:[{account_id:123,hero_id:2,player_slot:0},{account_id:200,hero_id:25,player_slot:1},{account_id:300,hero_id:5,player_slot:2},{account_id:400,hero_id:35,player_slot:3}]};

 auto.setEnabled(true);auto.setPlayer('123',true);
 const probe=(minutes,provider)=>{const at=now+minutes*60000;return auto.discoverRecent(at,provider,()=>at)};
 const steam=async url=>{calls++;return Response.json({result:{status:1,matches:[match],results_remaining:0}})};
 assert.equal((await probe(0,steam)).status,'skipped');
 assert.equal((await probe(5,steam)).matches,1);
 assert.equal(calls,2);
 assert.equal((await probe(5,steam)).status,'duplicate');
 assert.equal((await probe(10,steam)).matches,0);
 assert.equal(calls,3);
 assert.equal(auto.dailyCalls(now),3);
 assert.equal(auto.admin(now).totals.calls,3);
 assert.equal(sql3.exec('SELECT COUNT(*) AS n FROM cloud_runs WHERE account=?','123').one().n,1);
 assert.equal(engine.cloud.outcome('999').result,'win');
 assert.equal((await probe(15,async url=>{auto.setPlayer('123',false);return steam(url)})).status,'stopped');
 assert.equal((await probe(20,steam)).status,'skipped');
 auto.setPlayer('123',true);
 sql3.exec("INSERT INTO auto_ticks VALUES(?,1,0,490,0,0,'finished')",Math.floor(now/3600000));
 assert.equal((await probe(25,steam)).status,'budget');
 assert.equal(calls,4);
}
// Scheduled advanced scorecards: trusted match source, shared cache, deduplication, paid accounting without a session grant.
{
 const d=new DatabaseSync(':memory:'),sql={exec(q,...p){const st=d.prepare(q);if(/^\s*(?:SELECT|WITH)\b/i.test(q)){const rows=st.all(...p);return {toArray:()=>rows,one:()=>rows[0]}}st.run(...p);return {toArray:()=>[]}}};
 const ctx={storage:{sql,transactionSync(fn){d.exec('BEGIN IMMEDIATE');try{const v=fn();d.exec('COMMIT');return v}catch(e){d.exec('ROLLBACK');throw e}}}};
 const env={PRIVATE_BETA:'1',PRIVATE_ADMIN_ID:'123',OPENDOTA_API_KEY:'test-only'},engine=new FreeMetadataEngine(ctx,env),a=engine.access;
 const originalNow=Date.now,originalFetch=globalThis.fetch;let now=Date.parse('2026-12-15T10:00:00Z'),calls=0;Date.now=()=>now;
 try{
  const token=randomToken();sql.exec('INSERT INTO sessions VALUES(?,?,?)',await hash(token),'123',now+86400000);
  await a.admin(token,'add',{account:'200',label:'Friend',daily:15});await a.admin(token,'settings',{cap:2,enabled:true});
  engine.auto.setEnabled(true);engine.auto.setPlayer('123',true);engine.auto.setPlayer('200',true);
  globalThis.fetch=async(url,opts)=>{calls++;assert.equal(new URL(url).origin,'https://api.opendota.com');assert.equal(new Headers(opts.headers).get('Authorization'),'Bearer test-only');return new Response(null,{status:404})};
  const steam=id=>({matchId:id,hero:'Axe',source:'steam-history',classification:'event-history-lobby-12-four-player',date:'2026-12-14T10:00:00Z',result:'unknown',itemIds:[],teammates:[{id:'200',hero:'Lina'}]});
  const score=id=>({...steam(id),source:'midway-public-metadata',classification:'dark-carnival-metadata',metadataIntegrity:'provisional',metadataTransport:'https',result:'win',difficulty:4,duration:1200,items:[{id:'item_dc_vambrace',souvenir:false},{id:'item_dark_carnival_relic_eldwurms_heart',souvenir:true}],souvenirs:['item_dark_carnival_relic_eldwurms_heart'],augments:[],stats:{damage:500,healing:0,bossDamage:100,damageTaken:40,kills:20,deaths:0,goldEarned:2000}});
  engine.cloud.save('123',[steam('9999')]); // untrusted backup alone cannot initiate a paid lookup
  assert.equal((await engine.recoverScheduledMetadata()).paidRequests,0);assert.equal(calls,0);
  engine.cloud.observeSteam('123',[steam('1001')]);
  sql.exec('INSERT INTO cache VALUES(?,?,?)','/__midway_metadata_beta/v1/match/1001',now-1000,JSON.stringify({matchId:'1001',runs:{'123':score('1001'),'200':{...score('1001'),hero:'Lina'}}}));
  const cached=await engine.recoverScheduledMetadata();assert.equal(cached.recovered,1);assert.equal(calls,0);
  assert.equal(engine.cloud.delta('123',0).runs[0].difficulty,4);assert.equal(engine.cloud.delta('200',0).runs[0].stats.damage,500);
  assert.equal(engine.metadataTargets().length,0);
  assert.equal(engine.historyRecoveryReport().complete,1);
  assert.equal((await engine.historyRecoveryTick(now)).status,'skipped');
  // Optional fields never trigger combat recovery. A real zero is still a measured value.
  const goldMissing={...score('1005'),goldEvidence:'absent',stats:{...score('1005').stats,goldEarned:null}};
  engine.publishScheduledGroup({matchId:'1005',runs:{'123':goldMissing}});
  sql.exec("INSERT INTO auto_metadata_jobs VALUES('1005',1,0,'done')");
  assert.equal(engine.incompleteScorecard('1005'),false);
  assert.equal(engine.metadataTargets().length,0);
  sql.exec("UPDATE party_archive SET payload=json_remove(payload,'$.stats.kills') WHERE match_id='1005'");
  sql.exec("UPDATE cloud_runs SET payload=json_remove(payload,'$.stats.kills') WHERE match_id='1005'");
  const missingKillsReport=engine.historyRecoveryReport();
  assert.equal(missingKillsReport.estimatedCalls,1);
  assert.equal(missingKillsReport.missingStats,1);assert.equal(missingKillsReport.fieldCounts.kills,1);assert.equal(missingKillsReport.fieldCounts.healing,0);
  const rawNoMatch=await engine.investigateMatch('999999');assert.equal(rawNoMatch.status,'not-eligible');
  sql.exec("UPDATE auto_metadata_jobs SET next_at=? WHERE match_id='1005'",now+3600000);
  const beforeInvestigate=calls,wait=await engine.investigateMatch('1005');assert.equal(wait.status,'waiting-for-retry');assert.equal(wait.paidRequests,0);assert.equal(calls,beforeInvestigate);
  sql.exec("UPDATE auto_metadata_jobs SET next_at=0 WHERE match_id='1005'");
  const missingKillsRow=missingKillsReport.recent.find(v=>v.match_id==='1005');
  assert.deepEqual(missingKillsRow.missingFields,['kills']);assert.ok(missingKillsRow.archiveMissing.includes('kills'));assert.ok(missingKillsRow.cloudMissing.includes('kills'));
  assert.equal(engine.metadataTargets()[0].match_id,'1005');
  sql.exec('INSERT INTO cache VALUES(?,?,?)','/__midway_metadata_beta/v1/match/1005',now+86400000,JSON.stringify({matchId:'1005',runs:{'123':score('1005')}}));
  assert.equal((await engine.recoverScheduledMetadata()).recovered,1);assert.equal(calls,0);
  assert.equal(engine.historyRecoveryReport().missingStats,0);
  engine.publishScheduledGroup({matchId:'1005',runs:{'123':goldMissing}});
  assert.equal(engine.cloud.restore('123').runs.find(r=>r.matchId==='1005').stats.goldEarned,2000);
  assert.equal(engine.cloud.restore('123').runs.find(r=>r.matchId==='1005').stats.healing,0);
  assert.equal(engine.incompleteScorecard('1005'),false);
  // Missing publication is a recovery target even when the trusted shared archive has every stat.
  engine.cloud.observe({matchId:'1006',runs:{'123':score('1006')}});
  assert.equal(engine.historyRecoveryReport().missingPublication,1);
  const publicationGap=engine.historyRecoveryReport().recent.find(v=>v.match_id==='1006');assert.deepEqual(publicationGap.archiveMissing,[]);assert.ok(publicationGap.cloudMissing.includes('goldEarned'));assert.ok(publicationGap.missingFields.includes('advancedSource'));
  sql.exec('INSERT INTO cache VALUES(?,?,?)','/__midway_metadata_beta/v1/match/1006',now+86400000,JSON.stringify({matchId:'1006',runs:{'123':score('1006')}}));
  assert.equal((await engine.recoverScheduledMetadata()).recovered,1);assert.equal(calls,0);
  assert.equal(engine.historyRecoveryReport().missingPublication,0);
  // Old decoded archive rows may have a difficulty but no item collection. Salvage a full cached group.
  const {items:omitted,...legacy}=score('1000');
  engine.publishScheduledGroup({matchId:'1000',runs:{'123':legacy,'200':{...legacy,hero:'Lina'}}});
  sql.exec("INSERT INTO auto_metadata_jobs VALUES('1000',1,0,'done')");
  assert.equal(engine.metadataTargets()[0].match_id,'1000');assert.equal(engine.historyRecoveryReport().missingItems,1);
  sql.exec('INSERT INTO cache VALUES(?,?,?)','/__midway_metadata_beta/v1/match/1000',now-1000,JSON.stringify({matchId:'1000',runs:{'123':score('1000'),'200':{...score('1000'),hero:'Lina'}}}));
  engine.setHistoryRecovery(true);assert.equal((await engine.historyRecoveryTick(now)).recovered,1);assert.equal(calls,0);
  assert.equal(engine.historyRecoveryReport().complete,4);assert.equal(engine.historyRecoveryEnabled(),false);
  assert.ok(!engine.missingCollection('1000'));assert.equal(engine.metadataTargets().length,0);
  assert.ok(engine.cloud.activity().collections.find(v=>v.account==='123').antiques.includes('item_dc_vambrace'));
  // A shared match without the owner was incorrectly marked done by a partial cache hit.
  await a.admin(token,'add',{account:'300',label:'Another',daily:15});
  engine.auto.setPlayer('300',true);
  const partial={matchId:'1002',runs:{'200':{...score('1002'),difficulty:null},'300':{...score('1002'),difficulty:null}}};
  engine.publishScheduledGroup(partial);
  sql.exec("INSERT INTO auto_metadata_jobs VALUES('1002',0,0,'done')");
  sql.exec('INSERT INTO cache VALUES(?,?,?)','/__midway_metadata_beta/v1/match/1002',now+86400000,JSON.stringify(partial));
  engine.cloud.observeSteam('123',[{...steam('9998'),teammates:[]}]);
  // History-only now precedes even a shared partial in the same age tier.
  assert.deepEqual(engine.metadataTargets().map(j=>j.match_id),['9998','1002']);
  sql.exec("DELETE FROM party_archive WHERE match_id='9998'");
  assert.equal(engine.metadataTargets().length,1);
  engine.setHistoryRecovery(true);const result=await engine.historyRecoveryTick(now+300000,now);assert.equal(result.paidRequests,1);assert.equal((await engine.historyRecoveryTick(now+300000,now)).status,'duplicate');assert.equal(engine.historyRecoveryReport().waiting,1);assert.equal(engine.historyRecoveryReport().recent[0].paid_calls,1);engine.setHistoryRecovery(false);assert.equal((await engine.historyRecoveryTick(now+600000,now+600000)).status,'skipped');assert.equal(calls,1);assert.equal(a.paidUsed(now),1);
  assert.equal((await engine.recoverScheduledMetadata()).paidRequests,0);assert.equal(calls,1);
  assert.equal(sql.exec("SELECT status FROM auto_metadata_jobs WHERE match_id='1002'").one().status,'pending');
  engine.publishScheduledGroup({matchId:'1002',runs:{'200':score('1002'),'300':score('1002')}});
  assert.equal(engine.cloud.activity().matches.find(m=>m.matchId==='1002').difficulty,4);
  assert.ok(!engine.metadataTargets(now+86400000).some(j=>j.match_id==='1002'));
  engine.cloud.observeSteam('123',[steam('1003')]);assert.equal((await engine.recoverScheduledMetadata()).paidRequests,1);assert.equal(a.paidUsed(now),2);
  engine.cloud.observeSteam('123',[steam('1004')]);assert.equal((await engine.recoverScheduledMetadata()).paidRequests,0);assert.equal(calls,2);
  assert.equal(sql.exec('SELECT COUNT(*) AS n FROM sync_daily').one().n,0);assert.equal(engine.metadataAdmin().callsToday,2);
  // Public score route cannot select scheduled authorization using supplied JSON.
  const forged=await engine.fetch(new Request('https://metadata.internal/score',{method:'POST',body:JSON.stringify({account:'123',matchId:'1004',scheduled:true,requirePaid:true})}));assert.equal((await forged.json()).reason,'not-authorized');
  await a.admin(token,'settings',{cap:15000,enabled:false});assert.equal((await engine.recoverScheduledMetadata()).paidRequests,0);
  await a.admin(token,'settings',{cap:15000,enabled:true});sql.exec('INSERT INTO auto_metadata_settings VALUES(1,0)');assert.equal((await engine.recoverScheduledMetadata()).paidRequests,0);
  sql.exec('UPDATE auto_metadata_settings SET enabled=1');now=Date.parse('2026-12-15T03:00:00Z');assert.equal((await engine.recoverScheduledMetadata()).paidRequests,0);assert.equal(calls,2);
 }finally{Date.now=originalNow;globalThis.fetch=originalFetch;d.close()}
}
console.log('Scheduled scorecards: cache, shared matches, retry delay, authorization, schedule and shared cap passed.');

// End-to-end scheduled import: actual Steam normalizer, metadata decoder, paid reservation,
// shared archive and published per-account cloud delta. No external requests or real credentials.
{
 const {metadata,publicMatch,account}=await import('./replay-test.mjs');
 const {execFileSync}=await import('node:child_process');
 const packed=execFileSync('bzip2',['-c'],{input:Buffer.from(metadata)});
 const db=new DatabaseSync(':memory:'),sql={exec(q,...p){const st=db.prepare(q);if(/^\s*(?:SELECT|WITH)\b/i.test(q)){const rows=st.all(...p);return {toArray:()=>rows,one:()=>rows[0]}}st.run(...p);return {toArray:()=>[]}}};
 const ctx={storage:{sql,transactionSync(fn){db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}}}};
 const owner=String(account),peer='12',id=String(publicMatch.match_id),env={PRIVATE_BETA:'1',PRIVATE_ADMIN_ID:owner,STEAM_API_KEY:'a'.repeat(32),OPENDOTA_API_KEY:'fixture-key'};
 const engine=new FreeMetadataEngine(ctx,env),a=engine.access,originalNow=Date.now,originalFetch=globalThis.fetch;
 let now=Date.parse('2026-12-15T11:00:00Z'),calls=[],failed=false;
 Date.now=()=>now;
 try{
  const token=randomToken();sql.exec('INSERT INTO sessions VALUES(?,?,?)',await hash(token),owner,now+86400000);
  await a.admin(token,'add',{account:peer,label:'Peer',daily:15});await a.admin(token,'settings',{cap:20,enabled:true});
  engine.auto.setEnabled(true);engine.auto.setPlayer(owner,true);engine.auto.setPlayer(peer,true);
  const steam={...publicMatch,match_seq_num:publicMatch.match_id+1,radiant_win:true};
  globalThis.fetch=async(url,opts)=>{
   const u=new URL(url);calls.push({host:u.hostname,path:u.pathname});
   if(u.hostname==='api.steampowered.com')return new Response(JSON.stringify({result:{status:1,matches:[steam],results_remaining:0}}));
   if(u.hostname==='api.opendota.com'){assert.equal(new Headers(opts.headers).get('Authorization'),'Bearer fixture-key');assert.equal(u.pathname,'/api/matches/'+id);return failed?new Response('rate limited',{status:429,headers:{'Retry-After':'1800'}}):new Response(JSON.stringify({...publicMatch,cluster:193,replay_salt:456}));}
   if(u.hostname==='replay193.valve.net'){assert.equal(new Headers(opts.headers).get('Authorization'),null);assert.equal(u.pathname,'/570/'+id+'_456.meta.bz2');return new Response(packed);}
   throw Error('unexpected upstream');
  };
  const tick=async()=>await (await engine.fetch(new Request('https://metadata.internal/internal/auto-tick',{method:'POST',body:JSON.stringify({scheduledAt:now})}))).json();
  const first=await tick();assert.equal(first.status,'finished');assert.equal(first.metadata.recovered,1);assert.equal(first.metadata.paidRequests,1);
   const progress=engine.cycleProgress();assert.equal(progress.percent,100);assert.equal(progress.status,'finished');assert.equal(progress.steam.processed,2);assert.equal(progress.advanced.recovered,1);
   assert.equal(progress.historyChecks.length,2);assert.equal(progress.historyChecks[0].eligible,1);
   assert.equal(progress.report.before.total,0);assert.equal(progress.report.after.complete,1);
   assert.equal(progress.report.counts.complete,1);assert.equal(progress.report.rows[0].paid,1);
   assert.ok(progress.report.rows[0].gained.includes('kills'));assert.deepEqual(progress.report.rows[0].missing,[]);
   assert.equal(progress.report.rows[0].id,id);assert.ok(!JSON.stringify(progress.report).includes('fixture-key'));
   const player=engine.playerAutoStatus(owner);assert.equal(player.lastCycle.newMatches,1);assert.equal(player.lastCycle.changedMatches,1);assert.equal(player.cycle,null);assert.equal(engine.playerAutoStatus(peer).lastCycle.newMatches,1);
  const ownerRun=engine.cloud.delta(owner,0).runs[0],peerRun=engine.cloud.delta(peer,0).runs[0];
  assert.equal(ownerRun.matchId,id);assert.equal(ownerRun.difficulty,2);assert.equal(ownerRun.stats.damage,1234);assert.equal(ownerRun.stats.healing,567);assert.equal(ownerRun.stats.goldEarned,1000);assert.equal(ownerRun.stats.bossDamage,100);assert.equal(ownerRun.stats.damageTaken,789);assert.equal(ownerRun.stats.kills,7);assert.equal(ownerRun.stats.deaths,3);assert.equal(ownerRun.augments.length,1);assert.equal(ownerRun.souvenirs.length,1);assert.equal(peerRun.stats.damage,2222);assert.equal(peerRun.stats.healing,888);
  assert.equal(engine.historyRecoveryReport().complete,1);assert.equal(engine.metadataTargets().length,0);assert.equal(engine.metadataAdmin().hourly.recovered,1);
  assert.equal(sql.exec('SELECT COUNT(*) AS n FROM sync_daily').one().n,0);
  const paidBefore=calls.filter(c=>c.host==='api.opendota.com').length;
  assert.equal((await tick()).status,'duplicate');now+=3600000;assert.equal((await tick()).metadata.paidRequests,0);assert.equal(calls.filter(c=>c.host==='api.opendota.com').length,paidBefore);
   assert.equal(engine.playerAutoStatus(owner).lastCycle.newMatches,0);
   const requestForce=t=>engine.fetch(new Request('https://metadata.internal/private/admin',{method:'POST',body:JSON.stringify({token:t,action:'auto-force'})}));
   const peerToken=randomToken();sql.exec('INSERT INTO sessions VALUES(?,?,?)',await hash(peerToken),peer,now+86400000);
   assert.equal((await requestForce(peerToken)).status,403);
   const requestInvestigation=t=>engine.fetch(new Request('https://metadata.internal/private/investigate-match',{method:'POST',body:JSON.stringify({token:t,matchId:id})}));
   assert.equal((await requestInvestigation(peerToken)).status,403);assert.equal((await requestInvestigation('0'.repeat(64))).status,403);
   const inspect=await (await requestInvestigation(token)).json();assert.equal(inspect.status,'complete-from-cache');assert.equal(inspect.paidRequests,0);assert.equal((await requestForce('0'.repeat(64))).status,403);
   const previousFetch=globalThis.fetch;let checkedLive=false;globalThis.fetch=async(...args)=>{if(!checkedLive&&new URL(args[0]).hostname==='api.steampowered.com'){checkedLive=true;assert.equal(engine.cycleProgress().status,'running');assert.equal(engine.playerAutoStatus(owner).cycle.stage,'steam');assert.equal((await engine.runAutoCycle(now)).status,'busy');}return previousFetch(...args)};
   const forced=await (await requestForce(token)).json();assert.equal(forced.status,'finished');assert.equal(checkedLive,true);assert.equal(engine.cycleProgress().forced,true);assert.equal(engine.cycleProgress().report.rows.length,0);assert.equal(engine.playerAutoStatus(owner).lastCycle.forced,true);assert.equal(engine.playerAutoStatus(owner).lastCycle.newMatches,0);
   const beforeCooldown=calls.length;assert.equal((await (await requestForce(token)).json()).status,'cooldown');assert.equal(calls.length,beforeCooldown);assert.equal((await tick()).status,'duplicate');
   assert.equal(engine.auto.admin(now).cycles.filter(c=>c.forced).length,1);assert.equal(engine.auto.admin(now).totals.calls,engine.auto.dailyCalls(now));assert.equal(calls.filter(c=>c.host==='api.opendota.com').length,paidBefore);assert.equal(sql.exec('SELECT COUNT(*) AS n FROM sync_daily').one().n,0);
   globalThis.fetch=previousFetch;
  // Recent catch-up runs independently of the bulk recovery switch and does not consume a retry on a pause.
  const fresh={...steam,match_id:publicMatch.match_id+2,match_seq_num:publicMatch.match_id+3,start_time:Math.floor(now/1000)-60};
  const {normalizeHistory}=await import('./steam-core.mjs');
  engine.cloud.observeSteam(owner,[normalizeHistory(fresh,owner)]);
  const freshId=String(fresh.match_id);assert.equal(engine.metadataTargets(now,true)[0].match_id,freshId);
  globalThis.fetch=async()=>new Response('rate limited',{status:429,headers:{'Retry-After':'1800'}});
  now+=300000;const catchup=await engine.historyRecoveryTick(now,now);
  assert.equal(catchup.mode,'recent-catchup');assert.equal(catchup.status,'metadata-paused');
  const job=sql.exec('SELECT attempts,next_at FROM auto_metadata_jobs WHERE match_id=?',freshId).one();assert.equal(job.attempts,0);assert.ok(job.next_at>=now+1800000);
  assert.equal(engine.metadataTargets(now,true).length,0);
  // Verified locator survives exhaustion of paid access and full retry attempts.
  sql.exec("UPDATE party_archive SET payload=json_remove(payload,'$.stats.damageTaken') WHERE match_id=?",id);
  sql.exec("UPDATE cloud_runs SET payload=json_remove(payload,'$.stats.damageTaken') WHERE match_id=?",id);
  sql.exec("DELETE FROM cache WHERE key IN (?,?)",'/__midway_metadata_beta/v1/match/'+id,'/__midway_metadata_beta/v1/raw/'+id);
  sql.exec("UPDATE auto_metadata_jobs SET attempts=3,status='unavailable',next_at=? WHERE match_id=?",now+86400000,id);
  await a.admin(token,'settings',{cap:20,enabled:false});
  let cdn=0;globalThis.fetch=async(url,opts)=>{assert.equal(new URL(url).hostname,'replay193.valve.net');assert.equal(new Headers(opts.headers).get('Authorization'),null);cdn++;return new Response(packed)};
  assert.equal(engine.incompleteScorecard(id),true);assert.ok(engine.metadataTargets().some(j=>j.match_id===id));
  const cachedRepair=await engine.recoverScheduledMetadata();assert.equal(cachedRepair.recovered,1);assert.equal(cachedRepair.paidRequests,0);assert.equal(cdn,1);
  assert.equal(engine.cloud.delta(owner,0).runs.find(r=>r.matchId===id).stats.damageTaken,789);
  const fixed=sql.exec("SELECT attempts,status FROM auto_metadata_jobs WHERE match_id=?",id).one();assert.equal(fixed.attempts,3);assert.equal(fixed.status,'done');
  assert.equal(engine.incompleteScorecard(id),false);
 }finally{Date.now=originalNow;globalThis.fetch=originalFetch;db.close()}
}
console.log('End-to-end hourly Steam + metadata + cloud publication passed.');

// Durable hourly backfill: a failed older page must not discard the fresh page,
// and the next hourly cycle resumes the saved cursor without extra budget.
{
 const db=new DatabaseSync(':memory:'),sql={exec(q,...p){const st=db.prepare(q);if(/^\s*(?:SELECT|WITH)\b/i.test(q)){const rows=st.all(...p);return {toArray:()=>rows,one:()=>rows[0]}}st.run(...p);return {toArray:()=>[]}}};
 const ctx={storage:{sql,transactionSync(fn){db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}}}};
 const env={PRIVATE_BETA:'1',PRIVATE_ADMIN_ID:'123',STEAM_API_KEY:'a'.repeat(32)},engine=new FreeMetadataEngine(ctx,env);
 let now=Date.parse('2026-12-15T11:00:00Z'),failOlder=true,calls=[];
 const match=(id)=>({match_id:id,match_seq_num:id+100,game_mode:19,lobby_type:12,start_time:Math.floor(now/1000)-3600,duration:1200,radiant_win:true,players:[123,200,300,400].map((account_id,i)=>({account_id,player_slot:i,hero_id:2,deaths:3}))});
 const provider=async(url)=>{const u=new URL(url);calls.push(u.pathname);
  if(u.pathname.includes('BySequenceNum')){const id=Number(u.searchParams.get('start_at_match_seq_num'))-100;
   const detail=match(id);if(id===3000){detail.start_time=Date.parse('2026-12-15T10:00:00Z')/1000;if(!failOlder)detail.players[0].backpack_0=13077;}
   return new Response(JSON.stringify({result:{status:1,matches:[detail]}}));}
  if(u.searchParams.has('start_at_match_id')){assert.equal(u.searchParams.get('start_at_match_id'),'2999');if(failOlder)return new Response('temporary error',{status:503});return new Response(JSON.stringify({result:{status:1,matches:[match(2999)],results_remaining:0}}));}
  return new Response(JSON.stringify({result:{status:1,matches:[match(3000)],results_remaining:1}}));
 };
 try{
  engine.auto.setEnabled(true);engine.auto.setPlayer('123',true);
  const first=await engine.auto.run(now,provider,()=>now);assert.equal(first.status,'partial');assert.equal(first.calls,3);assert.equal(engine.cloud.restore('123').runs[0].matchId,'3000');assert.equal(sql.exec('SELECT cursor FROM auto_history_cursor WHERE account=?','123').one().cursor,'2999');
  failOlder=false;now+=3600000;calls=[];const second=await engine.auto.run(now,provider,()=>now);assert.equal(second.status,'finished');assert.equal(second.calls,3);assert.equal(sql.exec('SELECT cursor FROM auto_history_cursor WHERE account=?','123').one().cursor,null);assert.deepEqual(engine.cloud.restore('123').runs.map(r=>r.matchId).sort(),['2999','3000']);
  now+=3600000;calls=[];await engine.auto.run(now,provider,()=>now);assert.equal(calls.length,1);assert.equal(engine.cloud.restore('123').runs.length,2);
  sql.exec("DELETE FROM inventory_checked WHERE match_id='3000'");
  assert.equal(engine.auto.inventoryTarget('123').matchId,'3000');
  now+=3600000;calls=[];await engine.auto.run(now,provider,()=>now,false,()=>{},()=>true);
  assert.equal(calls.length,2);assert.equal(engine.auto.inventoryTarget('123'),null);
  assert.ok(engine.cloud.restore('123').runs.find(r=>r.matchId==='3000').archivedItems.includes('item_dark_carnival_relic_training_scope'));
 }finally{db.close()}
}
console.log('Durable automatic history cursor resumes after a failed page.');



 // An event without a locator must permit bounded GET-only recovery without advancing the full retry or its attempts.
 {
 const {metadata,publicMatch,account}=await import('./replay-test.mjs');
 const {execFileSync}=await import('node:child_process');
 const {normalizeHistory}=await import('./steam-core.mjs');
 const packed=execFileSync('bzip2',['-c'],{input:Buffer.from(metadata)});
 const db=new DatabaseSync(':memory:'),sql={exec(q,...p){const st=db.prepare(q);if(/^\s*(?:SELECT|WITH)\b/i.test(q)){const rows=st.all(...p);return {toArray:()=>rows,one:()=>rows[0]}}st.run(...p);return {toArray:()=>[]}}};
 const ctx={storage:{sql,transactionSync(fn){db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}}}};
 const owner=String(account),id=String(publicMatch.match_id),engine=new FreeMetadataEngine(ctx,{PRIVATE_BETA:'1',PRIVATE_ADMIN_ID:owner,STEAM_API_KEY:'a'.repeat(32),OPENDOTA_API_KEY:'fixture-key'});
 const originalNow=Date.now,originalFetch=globalThis.fetch;let now=Date.parse('2026-12-15T15:00:00Z'),gets=0,posts=0,downloads=0,available=false;Date.now=()=>now;
 try{
 const token=randomToken();sql.exec('INSERT INTO sessions VALUES(?,?,?)',await hash(token),owner,now+86400000);
 await engine.access.admin(token,'settings',{cap:20,enabled:true});engine.auto.setEnabled(true);engine.auto.setPlayer(owner,true);
 const match={...publicMatch,start_time:Math.floor(now/1000)-60,match_seq_num:publicMatch.match_id+1,radiant_win:true};
 engine.cloud.observeSteam(owner,[normalizeHistory(match,owner)]);
 globalThis.fetch=async(url,opts)=>{const u=new URL(url);if(u.hostname==='api.opendota.com'){if(opts.method==='POST'){posts++;return new Response(JSON.stringify({error:'match ID not found'}),{status:400})}gets++;return new Response(JSON.stringify(available?{...match,cluster:193,replay_salt:456}:match));}if(u.hostname==='replay193.valve.net'){downloads++;return new Response(packed);}throw Error('unexpected upstream');};
 const events=[];
 const first=await engine.recoverScheduledMetadata(now,false,false,v=>events.push(v));assert.equal(first.paidRequests,1);assert.equal(posts,0);assert.equal(gets,1);
 assert.equal(events.at(-2).current,id);assert.equal(events.at(-1).step.reason,'event-parse-unsupported');
 assert.equal(events.at(-1).step.paid,1);assert.equal(events.at(-1).processed,1);
 const job=()=>sql.exec('SELECT attempts,next_at,status FROM auto_metadata_jobs WHERE match_id=?',id).one();
 const initial=job();assert.equal(initial.attempts,1);assert.ok(initial.next_at>=now+6*3600000);
 assert.equal((await engine.investigateMatch(id)).status,'waiting-for-retry');assert.equal(gets,1);
 now+=15*60000;assert.equal(engine.metadataTargets(now,true)[0].match_id,id);
 const check=await engine.investigateMatch(id);assert.equal(check.status,'locator-not-ready');assert.equal(check.paidRequests,1);assert.equal(posts,0);assert.equal(gets,2);assert.deepEqual(job(),initial);
 assert.equal((await engine.investigateMatch(id)).status,'waiting-for-retry');assert.equal(gets,2);
 now+=15*60000;available=true;
 const recovered=await engine.historyRecoveryTick(now,now);assert.equal(recovered.recovered,1);assert.equal(recovered.paidRequests,1);assert.equal(posts,0);assert.equal(gets,3);assert.equal(downloads,1);assert.equal(job().attempts,1);assert.equal(job().status,'done');
 assert.equal(engine.cloud.delta(owner,0).runs[0].stats.goldEarned,1000);
 assert.equal(engine.metadataAdmin().callsToday,3);assert.equal(engine.metadataTargets().length,0);
 const altId=String(Number(id)+50),alt={...match,match_id:Number(altId),match_seq_num:Number(altId)+1};
 engine.cloud.observeSteam(owner,[normalizeHistory(alt,owner)]);
 engine.env.STRATZ_API_TOKEN='alternate-fixture';
 let lookups=0;
 globalThis.fetch=async(url,opts)=>{
  if(url==='https://api.stratz.com/graphql'){
   lookups++;assert.equal(opts.redirect,'manual');assert.equal(opts.headers.Authorization,'Bearer alternate-fixture');
   assert.deepEqual(JSON.parse(opts.body).variables,{id:Number(altId)});
   return Response.json({data:{match:{id:Number(altId),gameMode:'EVENT',startDateTime:alt.start_time,durationSeconds:alt.duration,clusterId:193,replaySalt:456,
    players:alt.players.map(p=>({heroId:p.hero_id,playerSlot:p.player_slot,steamAccountId:p.account_id,deaths:p.deaths}))}}});
  }
  assert.ok(!JSON.stringify(opts).includes('alternate-fixture'));
  if(url.startsWith('https://api.opendota.com/'))return Response.json({...alt,players:alt.players.map(p=>({...p,account_id:null}))});
  assert.equal(url,'https://replay193.valve.net/570/'+altId+'_456.meta.bz2');
  assert.equal(opts.headers,undefined);return new Response(null,{status:410});
 };
 const expired=await engine.score({account:owner,matchId:altId},v=>v,true);
 assert.equal(expired.reason,'valve-http-410');assert.equal(expired.paidRequests,1);assert.equal(lookups,1);
 for(let i=0;i<4;i++)await engine.alternateLocator(owner,altId,alt,new Set([owner]));
 assert.equal((await engine.alternateLocator(owner,altId,alt,new Set([owner]))).reason,'stratz-paused');
 assert.equal(lookups,5);assert.equal(engine.state(3).dayUsed,5);
 assert.equal(engine.metadataAdmin().callsToday,4);
 }finally{Date.now=originalNow;globalThis.fetch=originalFetch;db.close()}
 }
 console.log('Read-only early lookup respects parse backoff and restores real fixture scorecard.');
