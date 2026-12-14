import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {PrivateAccess,randomToken,hash,today,PAID_MAX,MIN_SYNC} from '../backend/private-auth.mjs';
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
 console.log('SQLite quota checks: ten users, fifteen explicit Resyncs, 45000 rolling cap, key rotation and logout passed.');
}finally{Date.now=original;db.close()}
