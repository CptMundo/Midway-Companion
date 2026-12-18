// Steam OpenID relying party, fixed provider and callback, no Steam credentials.
const DAY=86400000,HOUR=3600000;
export const SESSION_TTL_MS=DAY;
export const STEAM='https://steamcommunity.com/openid/login';
export const NS='http://specs.openid.net/auth/2.0';
export const validAccount=s=>typeof s==='string'&&/^[1-9]\d{0,9}$/.test(s)&&Number(s)<4294967295;
export const validToken=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export const randomToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
export const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
export const today=n=>Math.floor(n/DAY);
export const PAID_MAX=45000,MAX_USERS=10,MAX_SYNCS=15,MIN_SYNC=300000,MAX_STEPS=300;
export function steamLogin(origin,state){
 const u=new URL(STEAM),ret=origin+'/auth/callback?state='+state;
 for(const [k,v] of Object.entries({ns:NS,mode:'checkid_setup',return_to:ret,realm:origin+'/',identity:NS+'/identifier_select',claimed_id:NS+'/identifier_select'}))u.searchParams.set('openid.'+k,v);
 return u.href;
}
export async function verifySteam(query,origin,state,now=Date.now(),fetchImpl=(u,o)=>globalThis.fetch(u,o)){
 if(!validToken(state)||typeof query!=='string'||query.length>16000)throw Error('invalid-assertion');
 const q=new URLSearchParams(query);
 const names=new Set();for(const [k] of q){if(names.has(k))throw Error('duplicate-field');names.add(k)}
 const get=k=>q.get('openid.'+k);
 if(q.get('state')!==state||get('ns')!==NS||get('mode')!=='id_res'||get('op_endpoint')!==STEAM||get('return_to')!==origin+'/auth/callback?state='+state||get('identity')!==get('claimed_id'))throw Error('invalid-assertion');
 const signed=new Set((get('signed')||'').split(','));
 if(!['op_endpoint','claimed_id','identity','return_to','response_nonce','assoc_handle'].every(k=>signed.has(k)&&!!get(k))||!get('sig'))throw Error('unsigned-assertion');
 const id=get('claimed_id')?.match(/^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/)?.[1];
 if(!id)throw Error('invalid-identity');
 const n=BigInt(id)-76561197960265728n;if(n<1n||n>=4294967295n)throw Error('invalid-identity');
 const nonce=get('response_nonce'),stamp=Date.parse(nonce.slice(0,20));
 if(!Number.isFinite(stamp)||Math.abs(now-stamp)>300000||nonce.length<21||nonce.length>256)throw Error('expired-assertion');
 const form=new URLSearchParams();for(const [k,v] of q)if(k.startsWith('openid.'))form.set(k,v);
 form.set('openid.mode','check_authentication');
 const r=await fetchImpl(STEAM,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:form.toString(),redirect:'manual',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('verification-unavailable');
 // Bound even a malformed provider response. Never trust user-provided is_valid.
 const reader=r.body?.getReader();if(!reader)throw Error('verification-unavailable');let size=0,parts=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192)throw Error('verification-unavailable');parts.push(value)}}finally{try{await reader.cancel()}catch{}reader.releaseLock()}
 const b=new Uint8Array(size);let off=0;for(const p of parts){b.set(p,off);off+=p.length}
 const fields=new Map();for(const line of new TextDecoder().decode(b).split(/\r?\n/)){const i=line.indexOf(':');if(i<0)continue;const k=line.slice(0,i);if(fields.has(k))throw Error('verification-invalid');fields.set(k,line.slice(i+1).trim())}
 if(fields.get('is_valid')!=='true')throw Error('verification-invalid');
 return {account:String(n),nonce};
}
export class PrivateAccess{
 constructor(ctx,env){
  this.ctx=ctx;this.env=env;this.sql=ctx.storage.sql;
  this.sql.exec('CREATE TABLE IF NOT EXISTS members (account TEXT PRIMARY KEY, label TEXT NOT NULL, daily INTEGER NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS auth_challenges (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS auth_nonces (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS sync_daily (account TEXT NOT NULL, day INTEGER NOT NULL, count INTEGER NOT NULL, last INTEGER NOT NULL, PRIMARY KEY(account,day))');
  this.sql.exec('CREATE TABLE IF NOT EXISTS sync_grants (account TEXT PRIMARY KEY, session TEXT NOT NULL, run TEXT NOT NULL, expires INTEGER NOT NULL, steps INTEGER NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS private_settings (id INTEGER PRIMARY KEY, enabled INTEGER NOT NULL, cap INTEGER NOT NULL, key_hash TEXT NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS paid_calls (day INTEGER NOT NULL, account TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(day,account))');
  this.sql.exec('CREATE TABLE IF NOT EXISTS cache_savings (day INTEGER PRIMARY KEY, hits INTEGER NOT NULL)');
 }
 owner(){return validAccount(this.env.PRIVATE_ADMIN_ID)?this.env.PRIVATE_ADMIN_ID:null}
 member(id){if(!validAccount(id))return null;if(id===this.owner())return {account:id,label:'Owner',daily:MAX_SYNCS,admin:true};const m=this.sql.exec('SELECT account,label,daily FROM members WHERE account=?',id).toArray()[0];return m?{...m,admin:false}:null}
 settings(){return this.sql.exec('SELECT enabled,cap,key_hash FROM private_settings WHERE id=1').toArray()[0]||{enabled:0,cap:PAID_MAX,key_hash:''}}
 cleanup(now){for(const table of ['auth_challenges','auth_nonces','sessions','sync_grants'])this.sql.exec('DELETE FROM '+table+' WHERE expires<=?',now);this.sql.exec('DELETE FROM sync_daily WHERE day<?',today(now)-2);this.sql.exec('DELETE FROM paid_calls WHERE day<?',today(now)-32);this.sql.exec('DELETE FROM cache_savings WHERE day<?',today(now)-32)}
 async challenge(){const token=randomToken(),h=await hash(token),now=Date.now();this.ctx.storage.transactionSync(()=>{this.cleanup(now);if(this.sql.exec('SELECT COUNT(*) AS n FROM auth_challenges').one().n>=1000)throw Error('login-busy');this.sql.exec('INSERT INTO auth_challenges VALUES(?,?)',h,now+300000)});return token}
 async complete(state,query,origin){
  const h=await hash(state),now=Date.now();
  const consumed=this.ctx.storage.transactionSync(()=>{const row=this.sql.exec('SELECT expires FROM auth_challenges WHERE hash=?',h).toArray()[0];this.sql.exec('DELETE FROM auth_challenges WHERE hash=?',h);return row?.expires>now});
  if(!consumed)throw Error('invalid-state');
  const result=await verifySteam(query,origin,state,now);
  const nonce=await hash(result.nonce),token=randomToken(),session=await hash(token);
  return this.ctx.storage.transactionSync(()=>{const at=Date.now();this.cleanup(at);
   if(this.sql.exec('SELECT hash FROM auth_nonces WHERE hash=?',nonce).toArray().length)throw Error('replayed-assertion');
   this.sql.exec('INSERT INTO auth_nonces VALUES(?,?)',nonce,at+600000);
   const m=this.member(result.account);if(!m)return null;
   // One active session per account. New login revokes the old grant.
   this.sql.exec('DELETE FROM sessions WHERE account=?',m.account);this.sql.exec('DELETE FROM sync_grants WHERE account=?',m.account);
   this.sql.exec('INSERT INTO sessions VALUES(?,?,?)',session,m.account,at+SESSION_TTL_MS);return token;
  });
 }
 authHash(h,now=Date.now()){if(!validToken(h))return null;const row=this.sql.exec('SELECT account FROM sessions WHERE hash=? AND expires>?',h,now).toArray()[0];return row?this.member(row.account):null}
 async auth(token){if(!validToken(token))return null;return this.authHash(await hash(token))}
 async logout(token){if(!validToken(token))return;const h=await hash(token);this.ctx.storage.transactionSync(()=>{this.sql.exec('DELETE FROM sync_grants WHERE session=?',h);this.sql.exec('DELETE FROM sessions WHERE hash=?',h)})}
 async grant(token,run,account){
  if(!validToken(token)||!validToken(run))return {ok:false,code:401,reason:'Sign in again'};
  const h=await hash(token);
  return this.ctx.storage.transactionSync(()=>{const now=Date.now(),m=this.authHash(h,now);if(!m||m.account!==account)return {ok:false,code:403,reason:'Account not authorized'};
   const g=this.sql.exec('SELECT session,run,expires,steps FROM sync_grants WHERE account=?',account).toArray()[0];
   if(g&&g.session===h&&g.run===run){if(g.expires<=now||g.steps>=MAX_STEPS)return {ok:false,code:409,reason:'Resync expired; start a new one'};this.sql.exec('UPDATE sync_grants SET steps=steps+1 WHERE account=?',account);return {ok:true,session:h,used:this.sql.exec('SELECT count FROM sync_daily WHERE account=? AND day=?',account,today(now)).toArray()[0]?.count||0,limit:m.daily}}
   const day=today(now),row=this.sql.exec('SELECT count,last FROM sync_daily WHERE account=? AND day=?',account,day).toArray()[0];
   // Cooldown crosses midnight; use yesterday's last request as well.
   const last=this.sql.exec('SELECT MAX(last) AS last FROM sync_daily WHERE account=?',account).one().last||0;
   if((row?.count||0)>=m.daily)return {ok:false,code:429,reason:'Daily Resync limit reached'};
   if(now-last<MIN_SYNC)return {ok:false,code:429,reason:'Wait five minutes between Resyncs'};
   this.sql.exec('INSERT INTO sync_daily VALUES(?,?,1,?) ON CONFLICT(account,day) DO UPDATE SET count=count+1,last=excluded.last',account,day,now);
   this.sql.exec('INSERT INTO sync_grants VALUES(?,?,?,?,1) ON CONFLICT(account) DO UPDATE SET session=excluded.session,run=excluded.run,expires=excluded.expires,steps=1',account,h,run,now+2*HOUR);
   return {ok:true,session:h,used:(row?.count||0)+1,limit:m.daily};
  });
 }
 active(account,session,run,now=Date.now()){return this.authHash(session,now)?.account===account&&!!this.sql.exec('SELECT account FROM sync_grants WHERE account=? AND session=? AND run=? AND expires>?',account,session,run,now).toArray().length}
 disablePaid(){this.sql.exec('UPDATE private_settings SET enabled=0 WHERE id=1')}
 paidUsed(now=Date.now()){return Number(this.sql.exec('SELECT COALESCE(SUM(count),0) AS n FROM paid_calls WHERE day>=?',today(now)-31).one().n)}
 async keyHash(){const key=this.env.OPENDOTA_API_KEY;return typeof key==='string'&&key.trim()?hash(key.trim()):''}
 paidReady(keyHash){const s=this.settings();return this.env.PRIVATE_BETA==='1'&&validToken(keyHash)&&s.enabled===1&&s.key_hash===keyHash}
 reserveScheduledPaid(account,keyHash,now=Date.now()){
  // Internal scheduler only; caller checks trusted match, enabled player and cycle, inside the quota transaction.
  const settings=this.settings();if(!this.member(account)||!this.paidReady(keyHash)||!Number.isInteger(settings.cap)||settings.cap<1||settings.cap>PAID_MAX||this.paidUsed(now)>=settings.cap)return false;
  this.sql.exec('INSERT INTO paid_calls VALUES(?,?,1) ON CONFLICT(day,account) DO UPDATE SET count=count+1',today(now),account);return true;
 }
 reservePaid(account,session,run,keyHash,now=Date.now()){
  // Caller runs this inside the same transaction as the weighted quota reservation.
  const settings=this.settings();if(!this.paidReady(keyHash)||!this.active(account,session,run,now))return false;
  if(!Number.isInteger(settings.cap)||settings.cap<1||settings.cap>PAID_MAX||this.paidUsed(now)>=settings.cap)return false;
  this.sql.exec('INSERT INTO paid_calls VALUES(?,?,1) ON CONFLICT(day,account) DO UPDATE SET count=count+1',today(now),account);return true;
 }
 saved(now=Date.now()){this.sql.exec('INSERT INTO cache_savings VALUES(?,1) ON CONFLICT(day) DO UPDATE SET hits=hits+1',today(now))}
 async admin(token,action,data={}){
  const h=validToken(token)?await hash(token):'',keyHash=await this.keyHash();
  return this.ctx.storage.transactionSync(()=>{const now=Date.now(),m=this.authHash(h,now);if(!m?.admin)throw Error('not-authorized');this.cleanup(now);
   if(action==='add'){
    const id=String(data.account||''),daily=Number(data.daily),label=String(data.label||'').trim().slice(0,40);
    if(!validAccount(id)||id===this.owner()||!Number.isInteger(daily)||daily<1||daily>MAX_SYNCS||!label)throw Error('invalid-member');
    if(!this.member(id)&&this.sql.exec('SELECT COUNT(*) AS n FROM members').one().n>=MAX_USERS-1)throw Error('member-limit');
    this.sql.exec('INSERT INTO members VALUES(?,?,?) ON CONFLICT(account) DO UPDATE SET label=excluded.label,daily=excluded.daily',id,label,daily);
   }else if(action==='remove'){
    if(!validAccount(data.account)||data.account===this.owner())throw Error('invalid-member');
    this.sql.exec('DELETE FROM members WHERE account=?',data.account);this.sql.exec('DELETE FROM sessions WHERE account=?',data.account);this.sql.exec('DELETE FROM sync_grants WHERE account=?',data.account);
   }else if(action==='settings'){
    const cap=Number(data.cap),enabled=data.enabled===true?1:0;
    if(!Number.isInteger(cap)||cap<1||cap>PAID_MAX)throw Error('invalid-cap');
    if(enabled&&(this.env.PRIVATE_BETA!=='1'||!keyHash))throw Error('key-not-configured');
    this.sql.exec('INSERT INTO private_settings VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled,cap=excluded.cap,key_hash=excluded.key_hash',enabled,cap,enabled?keyHash:'');
   }else if(action!=='view')throw Error('invalid-action');
   const s=this.settings(),members=[this.member(this.owner()),...this.sql.exec('SELECT account,label,daily FROM members ORDER BY label').toArray()].filter(Boolean).map(x=>({...x,syncs:this.sql.exec('SELECT count FROM sync_daily WHERE account=? AND day=?',x.account,today(now)).toArray()[0]?.count||0,calls:Number(this.sql.exec('SELECT COALESCE(SUM(count),0) AS n FROM paid_calls WHERE account=? AND day>=?',x.account,today(now)-31).one().n)}));
   return {members,cap:s.cap,enabled:this.paidReady(keyHash),keyConfigured:!!keyHash,used:this.paidUsed(now),cacheHits:Number(this.sql.exec('SELECT COALESCE(SUM(hits),0) AS n FROM cache_savings WHERE day>=?',today(now)-31).one().n)};
  });
 }
 async info(token){const m=await this.auth(token);if(!m)return null;return {...m,syncs:this.sql.exec('SELECT count FROM sync_daily WHERE account=? AND day=?',m.account,today(Date.now())).toArray()[0]?.count||0}}
}
