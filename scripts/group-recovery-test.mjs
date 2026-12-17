import {DatabaseSync} from 'node:sqlite';
import {FreeMetadataEngine} from '../backend/free-metadata.mjs';
import {randomToken,hash} from '../backend/private-auth.mjs';
import assert from 'node:assert/strict';
import {runnerIdentity} from '../backend/private-routes.mjs';
import {recover} from './replay-runner.mjs';
function database(){
 const db=new DatabaseSync(':memory:'),sql={exec(q,...p){const st=db.prepare(q);if(/^\s*(?:SELECT|WITH)\b/i.test(q)){const rows=st.all(...p);return {toArray:()=>rows,one:()=>rows[0]}}st.run(...p);return {toArray:()=>[]}}};
 const ctx={storage:{sql,transactionSync(fn){db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}}}};
 const engine=new FreeMetadataEngine(ctx,{PRIVATE_BETA:'1',PRIVATE_ADMIN_ID:'123',REPLAY_RUNNER:'1'});
 return {db,engine,sql};
}

import {partyFixture} from './replay-test.mjs';
{
 const origin='https://example.workers.dev',repo='CptMundo/Midway-Companion',now=Math.floor(Date.now()/1000);
 const alg={name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'};
 const pair=await crypto.subtle.generateKey(alg,true,['sign','verify']);
 const pub=await crypto.subtle.exportKey('jwk',pair.publicKey);
 const jwks=async url=>{assert.equal(url,'https://token.actions.githubusercontent.com/.well-known/jwks');return Response.json({keys:[{...pub,kid:'test'}]})};
 const base={iss:'https://token.actions.githubusercontent.com',aud:origin+'/api/replay-runner',ref:'refs/heads/main',workflow_ref:repo+'/.github/workflows/private-replay.yml@refs/heads/main',repository:repo,repository_id:'1495455408',repository_owner_id:'135335488',runner_environment:'github-hosted',iat:now,nbf:now-1,exp:now+120,event_name:'schedule'};
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const sign=async patch=>{
  const input=enc({alg:'RS256',kid:'test'})+'.'+enc({...base,...patch});
  return input+'.'+Buffer.from(await crypto.subtle.sign(alg,pair.privateKey,Buffer.from(input))).toString('base64url');
 };
 const jwt=await sign({});
 assert.ok(await runnerIdentity(jwt,origin,jwks));
 assert.equal(await runnerIdentity(jwt+'xx',origin,jwks),false);
 for(const patch of [{repository_id:'1'},{exp:now-5},{ref:'refs/heads/dev'},{aud:'other'},{workflow_ref:'other'},{event_name:'pull_request'},{job_workflow_ref:'other'}])assert.equal(await runnerIdentity(await sign(patch),origin,jwks),false);
}
{
 const {db,engine,sql}=database();
 const id=partyFixture.matchId,old=Date.now,clock=new Date(partyFixture.start*1000);clock.setUTCHours(14);
 Date.now=()=>+clock+86400000;
 try{
  const token=randomToken();sql.exec('INSERT INTO sessions VALUES(?,?,?)',await hash(token),'123',Date.now()+86400000);
  await engine.access.admin(token,'add',{account:'200',label:'Friend',daily:5});
  engine.auto.setPlayer('200',true);
  engine.auto.setEnabled(true);
  const base={matchId:id,result:'win',date:new Date(partyFixture.start*1000).toISOString(),duration:1200,hero:'Dawnbreaker',heroId:135,source:'steam-sequence',classification:'event-19-lobby-12-four-player',itemIds:[],deaths:3};
  engine.cloud.observeSteam('200',[base]);engine.cloud.save('200',[base],true);
  const packet={...partyFixture,players:[{account:'200',slot:0,heroId:135,deaths:3}]};
  assert.deepEqual(engine.ownerReplay({...packet,preview:true}).accounts,['200']);
  assert.equal(engine.playerCoverage()[0].damage,0);
  engine.setHistoryRecovery(true);engine.env.REPLAY_RUNNER='0';assert.deepEqual(await engine.runnerJobs(),[]);
  engine.env.REPLAY_RUNNER='1';const [job]=await engine.runnerJobs();
  assert.equal(job.id,id);assert.deepEqual(await engine.runnerJobs(),[]);
  assert.equal(engine.runnerResult({...job,ticket:randomToken(),packet,transport:'https'}).error,'expired');
  engine.auto.setPlayer('200',false);
  assert.equal(engine.runnerResult({...job,packet,transport:'https'}).error,'disabled');
  assert.equal(engine.playerCoverage().length,0);engine.auto.setPlayer('200',true);
  assert.equal(engine.runnerResult({...job,packet,transport:'https'}).updated,1);
  assert.equal(engine.runnerResult({...job,packet,transport:'https'}).error,'expired');
  assert.equal(engine.cloud.restore('123').runs.length,0);
  assert.equal(engine.cloud.restore('200').runs[0].stats.damage,1234);
  assert.equal(engine.playerCoverage()[0].damage,1);
  assert.equal(engine.playerCoverage()[0].souvenirs,1);
  assert.equal(engine.runnerReport().counts[0].status,'recovered');
  const request=async()=>Response.json({match_id:Number(id),game_mode:19,lobby_type:12,players:[{},{},{},{}]});
  assert.equal((await recover(job,{request})).status,'no-locator');
  const locator={matchId:id,cluster:189,salt:33},download=async()=>new Uint8Array();
  const opts={request:async()=>{throw Error('no network')},download,parse:async()=>packet};
  assert.deepEqual((await recover({...job,locator},opts)).packet,packet);
  assert.equal((await recover({...job,locator},{...opts,parse:async()=>({...packet,matchId:'1'})})).status,'invalid-replay');
 }finally{Date.now=old;db.close()}
}
console.log('Independent owner-absent recovery, opt-out, signed runner identity, ticket replay and per-player coverage passed.');
