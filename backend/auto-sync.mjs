// Server-owned Steam-only hourly import; no session grants or OpenDota.
import {syncSteam,safeSteamError} from '../scripts/steam-core.mjs';
import {MAX_USERS} from './private-auth.mjs';
import {validBackupRun} from './cloud-history.mjs';
const HOUR=3600000,DAY=86400000;
const MAX_RECOVERY_ATTEMPTS=5;
export const FORCE_COOLDOWN=5*60000;
export const AUTO_MAX_CALLS=510;
const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Zurich',hour:'2-digit',hourCycle:'h23'});
export function autoWindow(now){const h=Number(fmt.format(new Date(now)));return h>=11||h<=3}
export function nextAuto(now){for(let n=(Math.floor(now/HOUR)+1)*HOUR;n<=now+26*HOUR;n+=HOUR)if(autoWindow(n))return n;return null}
export class AutoSync{
 constructor(ctx,env,access,cloud){this.ctx=ctx;this.env=env;this.access=access;this.cloud=cloud;this.sql=ctx.storage.sql;
 this.sql.exec('CREATE TABLE IF NOT EXISTS auto_recent (slot INTEGER PRIMARY KEY, account TEXT, calls INTEGER DEFAULT 0, matches INTEGER DEFAULT 0, errors INTEGER DEFAULT 0)');
 this.sql.exec('CREATE TABLE IF NOT EXISTS auto_settings (id INTEGER PRIMARY KEY, enabled INTEGER NOT NULL)');
 this.sql.exec('CREATE TABLE IF NOT EXISTS auto_players (account TEXT PRIMARY KEY, enabled INTEGER NOT NULL, last_at INTEGER NOT NULL, status TEXT NOT NULL)');
 this.sql.exec('CREATE TABLE IF NOT EXISTS auto_ticks (slot INTEGER PRIMARY KEY, checks INTEGER NOT NULL, matches INTEGER NOT NULL, calls INTEGER NOT NULL, reused INTEGER NOT NULL, errors INTEGER NOT NULL, status TEXT NOT NULL)');
 this.sql.exec('CREATE TABLE IF NOT EXISTS auto_preference_source (account TEXT PRIMARY KEY, source TEXT NOT NULL)');
 this.sql.exec('CREATE TABLE IF NOT EXISTS auto_tick_timing (slot INTEGER PRIMARY KEY, started INTEGER NOT NULL, ended INTEGER)');
 this.sql.exec('CREATE TABLE IF NOT EXISTS auto_force_ticks (slot INTEGER PRIMARY KEY, checks INTEGER NOT NULL, matches INTEGER NOT NULL, calls INTEGER NOT NULL, reused INTEGER NOT NULL, errors INTEGER NOT NULL, status TEXT NOT NULL, ended INTEGER)');
 this.sql.exec('CREATE TABLE IF NOT EXISTS match_recovery (match_id TEXT PRIMARY KEY, attempts INTEGER NOT NULL, next_at INTEGER NOT NULL, status TEXT NOT NULL)');
 this.sql.exec('CREATE TABLE IF NOT EXISTS auto_history_cursor (account TEXT PRIMARY KEY, cursor TEXT)');
 this.sql.exec('CREATE TABLE IF NOT EXISTS inventory_checked (account TEXT NOT NULL,match_id TEXT NOT NULL,PRIMARY KEY(account,match_id))');
 this.sql.exec('CREATE TABLE IF NOT EXISTS auto_seen (account TEXT NOT NULL, match_id TEXT NOT NULL, sequence TEXT, detailed INTEGER NOT NULL, attempts INTEGER NOT NULL, PRIMARY KEY(account,match_id))');
 }
 enabled(){return this.sql.exec('SELECT enabled FROM auto_settings WHERE id=1').toArray()[0]?.enabled===1}
 setEnabled(v){this.sql.exec('INSERT INTO auto_settings VALUES(1,?) ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled',v?1:0)}
 preferenceSource(account){return this.sql.exec('SELECT source FROM auto_preference_source WHERE account=?',account).toArray()[0]?.source||''}
 setPlayer(account,v,source='player',confirmed=false){
 if(!this.access.member(account)||typeof v!=='boolean'||!['admin','player'].includes(source))throw Error('invalid-auto-player');
 this.ctx.storage.transactionSync(()=>{const p=this.sql.exec('SELECT enabled FROM auto_players WHERE account=?',account).toArray()[0],old=this.preferenceSource(account);
 if(source==='admin'&&v&&(!confirmed||old==='player-off'||p?.enabled===0&&!old))throw Error('player-consent-required');
 const next=source==='player'?(v?'player-on':'player-off'):old==='player-off'||p?.enabled===0&&!old?'player-off':v?'admin-on':'admin-off';
 this.sql.exec("INSERT INTO auto_players VALUES(?,?,0,'never') ON CONFLICT(account) DO UPDATE SET enabled=excluded.enabled",account,v?1:0);
 this.sql.exec('INSERT INTO auto_preference_source VALUES(?,?) ON CONFLICT(account) DO UPDATE SET source=excluded.source',account,next);
 });
 }
 remove(account){this.sql.exec("UPDATE auto_recent SET account=NULL WHERE account=?",account);this.sql.exec('DELETE FROM auto_preference_source WHERE account=?',account);this.sql.exec('DELETE FROM auto_players WHERE account=?',account);this.sql.exec('DELETE FROM auto_seen WHERE account=?',account);this.sql.exec('DELETE FROM auto_history_cursor WHERE account=?',account)}
 status(account,now=Date.now()){const p=this.sql.exec('SELECT enabled,last_at,status FROM auto_players WHERE account=?',account).toArray()[0];return {enabled:this.enabled(),optedIn:p?.enabled===1,source:this.preferenceSource(account)||(p?(p.enabled?'player-on':'player-off'):''),lastAt:p?.last_at||0,status:p?.status||'never',nextAt:nextAuto(now),activeWindow:autoWindow(now)}}
 forceNext(now=Date.now()){const last=this.sql.exec('SELECT MAX(slot) AS n FROM auto_force_ticks').one()?.n||0;return Math.max(now,last+FORCE_COOLDOWN)}
 dailyCalls(now){const day=Math.floor(now/DAY);return this.sql.exec('SELECT COALESCE(SUM(calls),0) AS n FROM auto_ticks WHERE slot>=?',day*24).one().n+this.sql.exec('SELECT COALESCE(SUM(calls),0) AS n FROM auto_force_ticks WHERE slot>=?',day*DAY).one().n+this.sql.exec('SELECT COALESCE(SUM(calls),0) AS n FROM auto_recent WHERE slot>=?',day*DAY).one().n}
 admin(now=Date.now()){const players=this.sql.exec('SELECT account,enabled,last_at,status FROM auto_players').toArray().filter(p=>this.access.member(p.account)).map(p=>({...p,source:this.preferenceSource(p.account)||(!p.enabled?'player-off':'player-on')}));const day=Math.floor(now/DAY)*24;
 const totals=this.sql.exec('SELECT COALESCE(SUM(checks),0) AS checks,COALESCE(SUM(matches),0) AS matches,COALESCE(SUM(calls),0) AS calls,COALESCE(SUM(reused),0) AS reused,COALESCE(SUM(errors),0) AS errors FROM auto_ticks WHERE slot>=?',day).one();
 const last=this.sql.exec('SELECT slot,status FROM auto_ticks ORDER BY slot DESC LIMIT 1').toArray()[0];
 const cycles=this.sql.exec('SELECT t.*,s.started,s.ended FROM auto_ticks t LEFT JOIN auto_tick_timing s ON s.slot=t.slot ORDER BY t.slot DESC LIMIT 30').toArray();
 const forced=this.sql.exec('SELECT * FROM auto_force_ticks WHERE slot>=? ORDER BY slot DESC',now-32*DAY).toArray();
 const recent=this.sql.exec('SELECT CAST(slot/86400000 AS INTEGER)*86400000 AS slot,COUNT(*) AS checks,SUM(matches) AS matches,SUM(calls) AS calls,0 AS reused,SUM(errors) AS errors FROM auto_recent WHERE slot>=? GROUP BY CAST(slot/86400000 AS INTEGER)',now-15*DAY).toArray();
 for(const r of [...forced,...recent]){if(r.slot>=Math.floor(now/DAY)*DAY)for(const k of ['checks','matches','calls','reused','errors'])totals[k]+=r[k];}
 cycles.push(...forced.slice(0,30).map(r=>({...r,started:r.slot,slot:Math.floor(r.slot/HOUR),forced:true})));cycles.sort((a,b)=>(b.started??b.slot*HOUR)-(a.started??a.slot*HOUR));cycles.splice(30);
 const usage=this.sql.exec('SELECT CAST(slot/24 AS INTEGER) AS day,SUM(calls) AS calls,SUM(matches) AS matches,SUM(errors) AS errors FROM auto_ticks WHERE slot>=? GROUP BY CAST(slot/24 AS INTEGER)',day-24*13).toArray();
 for(const r of [...forced,...recent]){const d=Math.floor(r.slot/DAY);if(d<Math.floor(now/DAY)-13)continue;let u=usage.find(x=>x.day===d);if(!u){u={day:d,calls:0,matches:0,errors:0};usage.push(u)}for(const k of ['calls','matches','errors'])u[k]+=r[k];}
 const recovery=this.recoveryStats(now);
 return {cycles,usage,recovery,enabled:this.enabled(),players,totals,lastAt:cycles[0]?(cycles[0].started??cycles[0].slot*HOUR):last?last.slot*HOUR:0,lastStatus:cycles[0]?.status||last?.status||'never',nextAt:nextAuto(now),forceNextAt:this.forceNext(now),activeWindow:autoWindow(now),limit:AUTO_MAX_CALLS}}
 recoveryStats(now=Date.now()){
 // SQLite aggregates only current authorized members; no per-match JS storage queries.
 const rows=this.sql.exec("SELECT SUM(CASE WHEN known=1 AND status='recovered' THEN 1 ELSE 0 END) recovered,SUM(CASE WHEN known!=1 AND attempts<5 THEN 1 ELSE 0 END) pending,SUM(CASE WHEN known!=1 AND attempts>=5 THEN 1 ELSE 0 END) unavailable,SUM(CASE WHEN known!=1 THEN 1 ELSE 0 END) unknown FROM (SELECT p.match_id,CASE WHEN COUNT(DISTINCT CASE WHEN json_extract(p.payload,'$.decoded')=1 AND json_extract(p.payload,'$.result') IN ('win','loss') THEN json_extract(p.payload,'$.result') END)>0 THEN COUNT(DISTINCT CASE WHEN json_extract(p.payload,'$.decoded')=1 AND json_extract(p.payload,'$.result') IN ('win','loss') THEN json_extract(p.payload,'$.result') END) ELSE COUNT(DISTINCT CASE WHEN json_extract(p.payload,'$.result') IN ('win','loss') THEN json_extract(p.payload,'$.result') END) END AS known,COALESCE(j.attempts,0) attempts,j.status FROM party_archive p LEFT JOIN match_recovery j ON j.match_id=p.match_id WHERE (p.account=? OR EXISTS(SELECT 1 FROM members m WHERE m.account=p.account)) GROUP BY p.match_id HAVING COUNT(*)>=2)",this.access.owner()||'').one();
 return Object.fromEntries(['recovered','pending','unavailable','unknown'].map(k=>[k,Number(rows?.[k])||0]));
 }
 inventoryTarget(account){
  // Only trusted Steam sequences. Never replace a result/duration lookup or retry a permanent miss.
  const row=this.sql.exec(`SELECT p.match_id,json_extract(p.payload,'$.sequence') seq FROM party_archive p
   JOIN cloud_runs c ON c.account=p.account AND c.match_id=p.match_id
   LEFT JOIN inventory_checked i ON i.account=p.account AND i.match_id=p.match_id
   WHERE p.account=? AND i.match_id IS NULL AND json_extract(p.payload,'$.decoded')=0
    AND json_extract(p.payload,'$.result') IN ('win','loss') AND json_extract(p.payload,'$.duration') IS NOT NULL
    AND json_extract(p.payload,'$.sequence') IS NOT NULL AND COALESCE(json_array_length(p.payload,'$.finalItems'),0)=0
   ORDER BY LENGTH(p.match_id) DESC,p.match_id DESC LIMIT 1`,account).toArray()[0];
  return row&&/^[1-9]\d{0,19}$/.test(row.seq)?{matchId:row.match_id,sequence:String(row.seq)}:null;
 }
 recoveryTargets(account,fresh,now){
 // Limit candidates before checking the shared outcome. Avoid repeated provider calls for known matches.
 const seen=this.sql.exec("SELECT a.match_id,a.sequence,COALESCE(j.attempts,0) attempts FROM auto_seen a LEFT JOIN match_recovery j ON j.match_id=a.match_id WHERE a.account=? AND a.sequence IS NOT NULL AND COALESCE(j.attempts,0)<5 AND COALESCE(j.next_at,0)<=? AND (NOT EXISTS(SELECT 1 FROM party_archive p WHERE p.match_id=a.match_id AND (p.account=? OR EXISTS(SELECT 1 FROM members m WHERE m.account=p.account)) AND json_extract(p.payload,'$.result') IN ('win','loss')) OR EXISTS(SELECT 1 FROM cloud_runs c JOIN party_archive e ON e.match_id=c.match_id AND e.account=c.account WHERE c.account=a.account AND c.match_id=a.match_id AND ((COALESCE(json_type(c.payload,'$.duration'),'null') NOT IN ('integer','real') AND COALESCE(json_type(e.payload,'$.duration'),'null') NOT IN ('integer','real')) OR (COALESCE(json_extract(c.payload,'$.result'),'unknown')='unknown' AND COALESCE(json_extract(e.payload,'$.result'),'unknown')='unknown')))) ORDER BY attempts,LENGTH(a.match_id) DESC,a.match_id DESC LIMIT 12",account,now,this.access.owner()||'').toArray();
 const archived=this.sql.exec("SELECT p.match_id,json_extract(p.payload,'$.sequence') sequence,COALESCE(j.attempts,0) attempts FROM party_archive p LEFT JOIN match_recovery j ON j.match_id=p.match_id WHERE p.account=? AND json_extract(p.payload,'$.sequence') IS NOT NULL AND COALESCE(j.attempts,0)<5 AND COALESCE(j.next_at,0)<=? AND (NOT EXISTS(SELECT 1 FROM party_archive q WHERE q.match_id=p.match_id AND (q.account=? OR EXISTS(SELECT 1 FROM members m WHERE m.account=q.account)) AND json_extract(q.payload,'$.result') IN ('win','loss')) OR EXISTS(SELECT 1 FROM cloud_runs c JOIN party_archive e ON e.match_id=c.match_id AND e.account=c.account WHERE c.account=p.account AND c.match_id=p.match_id AND ((COALESCE(json_type(c.payload,'$.duration'),'null') NOT IN ('integer','real') AND COALESCE(json_type(e.payload,'$.duration'),'null') NOT IN ('integer','real')) OR (COALESCE(json_extract(c.payload,'$.result'),'unknown')='unknown' AND COALESCE(json_extract(e.payload,'$.result'),'unknown')='unknown')))) ORDER BY attempts,LENGTH(p.match_id) DESC,p.match_id DESC LIMIT 12",account,now,this.access.owner()||'').toArray();
 const ready=new Map();
 for(const a of [...seen,...archived])if(/^[1-9]\d{0,19}$/.test(a.sequence))ready.set(a.match_id,{matchId:a.match_id,sequence:a.sequence,attempts:a.attempts});
 for(const r of fresh){if(!/^[1-9]\d{0,19}$/.test(r.sequence||'')||ready.has(r.matchId))continue;
 const evidence=this.cloud.archived(r.matchId).find(s=>s.account===account);if(evidence&&this.cloud.outcome(r.matchId).result!=='unknown'&&Number.isFinite(evidence.duration)&&evidence.duration>=0)continue;
 const job=this.sql.exec('SELECT attempts,next_at FROM match_recovery WHERE match_id=?',r.matchId).toArray()[0];
 if((job?.attempts||0)>=MAX_RECOVERY_ATTEMPTS||(job?.next_at||0)>now)continue;
 ready.set(r.matchId,{matchId:r.matchId,sequence:r.sequence,attempts:job?.attempts||0});
 }
 const newest=new Set(fresh.map(r=>r.matchId));
 return [...ready.values()].sort((a,b)=>Number(newest.has(b.matchId))-Number(newest.has(a.matchId))||a.attempts-b.attempts||(BigInt(a.matchId)>BigInt(b.matchId)?-1:BigInt(a.matchId)<BigInt(b.matchId)?1:0)).slice(0,2);
 }
 manualRetry(account,now,selected){
 // Only use an unused detail slot for a recent, pending Steam lookup.
 for(const row of this.recoveryTargets(account,[],now+DAY)){
  if(selected.some(t=>t.matchId===row.matchId))continue;
  const job=this.sql.exec('SELECT next_at,status FROM match_recovery WHERE match_id=?',row.matchId).toArray()[0];
  if(job?.status!=='pending'||!(job.next_at>now))continue;
  const own=this.cloud.archived(row.matchId).find(p=>p.account===account);
  const age=now-Date.parse(own?.date);
  if(age>=0&&age<=DAY)return {matchId:row.matchId,sequence:row.sequence};
 }
 return null;
 }
 recordRecovery(id,now){
 const prev=this.sql.exec('SELECT attempts FROM match_recovery WHERE match_id=?',id).toArray()[0],attempts=(prev?.attempts||0)+1,ok=this.cloud.outcome(id).result!=='unknown';
 this.sql.exec('INSERT INTO match_recovery VALUES(?,?,?,?) ON CONFLICT(match_id) DO UPDATE SET attempts=excluded.attempts,next_at=excluded.next_at,status=excluded.status',id,attempts,now+Math.min(24,2**attempts)*HOUR,ok?'recovered':attempts>=MAX_RECOVERY_ATTEMPTS?'unavailable':'pending');
 }
 // Between full cycles, rotate through consenting players. Leave enough Steam
 // requests for every remaining hourly pass, including a possible DST change.
 async discoverRecent(at,fetchImpl=(url,opts)=>globalThis.fetch(url,opts),clock=()=>Date.now()){
  const now=clock(),step=300000,slot=Math.floor(at/step)*step;
  if(this.env.PRIVATE_BETA!=='1'||!this.enabled()||!Number.isFinite(at)||slot%HOUR===0||
     Math.floor(now/step)*step!==slot||!autoWindow(now)||!/^[a-f0-9]{32}$/i.test(this.env.STEAM_API_KEY||''))return {status:'skipped'};
  const players=this.sql.exec(`SELECT p.account FROM auto_players p LEFT JOIN auto_recent r ON r.account=p.account
    WHERE p.enabled=1 GROUP BY p.account ORDER BY COALESCE(MAX(r.slot),0),p.account`).toArray().filter(p=>this.access.member(p.account));
  if(!players.length)return {status:'skipped'};
  let reserve=0;
  for(let t=(Math.floor(now/HOUR)+1)*HOUR;t<(Math.floor(now/DAY)+1)*DAY;t+=HOUR)if(autoWindow(t))reserve+=players.length*3;
  const remaining=()=>AUTO_MAX_CALLS-reserve-this.dailyCalls(clock());
  if(remaining()<1)return {status:'budget'};
  if(this.sql.exec('SELECT slot FROM auto_recent WHERE slot=?',slot).toArray().length)return {status:'duplicate'};
  const {account}=players[0];
  this.sql.exec('DELETE FROM auto_recent WHERE slot<?',now-16*DAY);
  this.sql.exec('INSERT INTO auto_recent(slot,account) VALUES(?,?)',slot,account);
  const active=()=>this.enabled()&&this.access.member(account)&&this.status(account).optedIn&&autoWindow(clock());
  const request=(url,opts)=>{
   if(!active()||remaining()<1||new URL(url).origin!=='https://api.steampowered.com')throw Error('recent-paused');
   this.sql.exec('UPDATE auto_recent SET calls=calls+1 WHERE slot=?',slot);
   return fetchImpl(url,opts);
  };
  try{
   const known=this.sql.exec('SELECT match_id FROM auto_seen WHERE account=? ORDER BY LENGTH(match_id) DESC,match_id DESC LIMIT 2000',account).toArray().map(r=>r.match_id);
   const out=await syncSteam({account,apiKey:this.env.STEAM_API_KEY,known,maxLookups:remaining()>1?1:0,fetchImpl:request});
   if(!active())return {status:'stopped'};
   const runs=out.runs.filter(validBackupRun);
   for(let i=0;i<runs.length;i+=10)this.cloud.save(account,runs.slice(i,i+10),true);
   if(runs.length){
    this.cloud.observeSteam(account,runs);
    this.cloud.reconcileBasic(account);
    this.ctx.storage.transactionSync(()=>{
     if(out.nextCursor&&runs.length===out.eligible)this.sql.exec('INSERT OR IGNORE INTO auto_history_cursor VALUES(?,?)',account,out.nextCursor);
     for(const r of runs)this.sql.exec('INSERT OR IGNORE INTO auto_seen VALUES(?,?,?,?,0)',account,r.matchId,r.sequence||null,r.source==='steam-sequence'?1:0);
    });
   }
   this.sql.exec('UPDATE auto_recent SET matches=? WHERE slot=?',runs.length,slot);
   this.sql.exec("UPDATE auto_players SET last_at=?,status=? WHERE account=?",clock(),out.discovered?'ok':'no-public-history',account);
   return {status:'finished',matches:runs.length};
  }catch{
   this.sql.exec('UPDATE auto_recent SET errors=1 WHERE slot=?',slot);
   return {status:'partial'};
  }
 }
 async run(scheduledAt,fetchImpl=(url,opts)=>globalThis.fetch(url,opts),clock=()=>Date.now(),forced=false,progress=()=>{},recoverInventory=()=>false){
 const now=clock();if(this.env.PRIVATE_BETA!=='1'||!this.enabled()||!Number.isFinite(scheduledAt)||!autoWindow(now)||!autoWindow(scheduledAt)||Math.abs(now-scheduledAt)>HOUR||!/^[a-f0-9]{32}$/i.test(this.env.STEAM_API_KEY||''))return {status:'skipped'};
 if(forced&&this.forceNext(now)>now)return {status:'cooldown'};
 const slot=forced?now:Math.floor(scheduledAt/HOUR),day=Math.floor(now/DAY)*24,table=forced?'auto_force_ticks':'auto_ticks';
 const claimed=this.ctx.storage.transactionSync(()=>{if(forced){if(this.forceNext(now)>now)return false;this.sql.exec("INSERT INTO auto_force_ticks VALUES(?,0,0,0,0,0,'running',NULL)",slot);this.sql.exec('DELETE FROM auto_force_ticks WHERE slot<?',now-32*DAY);return true}if(this.sql.exec('SELECT slot FROM auto_ticks WHERE slot=?',slot).toArray().length)return false;this.sql.exec("INSERT INTO auto_ticks VALUES(?,0,0,0,0,0,'running')",slot);this.sql.exec('INSERT INTO auto_tick_timing VALUES(?,?,NULL)',slot,now);this.sql.exec('DELETE FROM auto_ticks WHERE slot<?',day-24*32);this.sql.exec('DELETE FROM auto_tick_timing WHERE slot<?',day-24*32);return true});if(!claimed)return {status:'duplicate'};
 const users=this.sql.exec('SELECT account FROM auto_players WHERE enabled=1 ORDER BY account').toArray().map(p=>p.account).filter(id=>this.access.member(id)).slice(0,MAX_USERS);
 const memo=new Map(),tickIds=new Set();let checks=0,matches=0,calls=0,reused=0,errors=0,paused=false,partial=false,processed=0;
 progress({users,total:users.length,processed,matches,calls,errors});
 const update=()=>this.sql.exec('UPDATE '+table+' SET checks=?,matches=?,calls=?,reused=?,errors=? WHERE slot=?',checks,matches,calls,reused,errors,slot);
 const active=()=>!paused&&this.enabled()&&autoWindow(clock());
 let issue='';
 const request=async(url,opts)=>{
 if(!active())throw Error('auto-stopped');const u=new URL(url);if(u.origin!=='https://api.steampowered.com'||!/^\/IDOTA2Match_570\/(GetMatchHistory|GetMatchHistoryBySequenceNum)\/v1\/$/.test(u.pathname))throw Error('auto-provider-denied');
 const key=u.pathname.includes('BySequenceNum')?u.searchParams.get('start_at_match_seq_num'):null;
 if(key&&memo.has(key)){reused++;update();return new Response(memo.get(key),{status:200})}
 if(calls>=MAX_USERS*3||this.dailyCalls(clock())>=AUTO_MAX_CALLS){issue='steam-limit';throw Error('auto-cap')}
 calls++;update();const response=await fetchImpl(url,opts);if(!response.ok)issue='steam-http-'+response.status;if(response.status===429){paused=true;throw Error('auto-rate-limit')}
 if(!key||!response.ok)return response;const raw=await response.text();if(raw.length>1000000)throw Error('auto-size');memo.set(key,raw);return new Response(raw,{status:200});
 };
 try{for(const account of users){if(!active())break;if(!this.access.member(account)||!this.status(account).optedIn)continue;
 checks++;update();progress({account,total:users.length,processed,matches,calls,errors});let state='ok',history=null;issue='';
 try{
 const seen=this.sql.exec('SELECT match_id FROM auto_seen WHERE account=? ORDER BY LENGTH(match_id) DESC,match_id DESC LIMIT 2000',account).toArray().map(r=>r.match_id);
 const out=await syncSteam({account,apiKey:this.env.STEAM_API_KEY,known:seen,maxLookups:0,fetchImpl:request});
 const fresh=out.runs.filter(validBackupRun);
 history={returned:out.discovered,eligible:out.eligible,fresh:fresh.length,older:0,attempted:0,received:0,retried:false};
 // The newest page always runs first. Persist a historical cursor and spend at most one of the two existing follow-up requests on it.
 const historyState=this.sql.exec('SELECT cursor FROM auto_history_cursor WHERE account=?',account).toArray()[0];
 const pendingCursor=historyState?.cursor??(!historyState||out.runs.length===out.eligible?out.nextCursor:null);
 let older=[],detailLimit=2,nextCursor=pendingCursor??null;
 if(pendingCursor&&active()){
  detailLimit=1;
  try{const backfill=await syncSteam({account,apiKey:this.env.STEAM_API_KEY,cursor:pendingCursor,known:[...new Set([...seen,...fresh.map(r=>r.matchId)])],maxLookups:0,fetchImpl:request});older=backfill.runs.filter(validBackupRun);nextCursor=backfill.nextCursor===pendingCursor?null:backfill.nextCursor;}catch{issue||='history-backfill-failed';state='partial';}
 }
 history.older=older.length;
 const discovered=[...new Map([...older,...fresh].map(r=>[r.matchId,r])).values()];
 this.cloud.reconcileBasic(account);
 const targets=this.recoveryTargets(account,discovered,clock()).map(({matchId,sequence})=>({matchId,sequence})).slice(0,detailLimit);
 const retry=forced&&targets.length<detailLimit?this.manualRetry(account,clock(),targets):null;
 if(retry)targets.push(retry);
 const candidate=targets.length<detailLimit&&recoverInventory()?this.inventoryTarget(account):null;
 const inventory=candidate&&!targets.some(t=>t.matchId===candidate.matchId)?candidate:null;
 if(inventory)targets.push(inventory);
 let details=[],attempted=[];if(targets.length&&active()){try{const d=await syncSteam({account,apiKey:this.env.STEAM_API_KEY,details:targets,maxLookups:detailLimit,fetchImpl:request});details=d.runs.filter(validBackupRun);attempted=d.attempted||[];
 history.attempted=attempted.length;history.received=details.length;history.retried=!!retry&&attempted.includes(retry.matchId);
 if(this.access.member(account)&&this.status(account).optedIn)for(const id of attempted)if(id!==d.retryable)this.sql.exec('INSERT OR IGNORE INTO inventory_checked VALUES(?,?)',account,id);
 attempted=attempted.filter(id=>id!==inventory?.matchId);if(d.retryable){issue||='details-delayed';state='partial'}}catch{issue||='details-failed';state='partial'}}
 if(!this.access.member(account)||!this.status(account).optedIn)continue;
 if(inventory){
  const row=details.find(r=>r.matchId===inventory.matchId);
  if(row)this.cloud.repairInventory({account,matchId:row.matchId,start:Date.parse(row.date)/1000,sequence:row.sequence,heroId:row.heroId,itemIds:row.itemIds});
  details=details.filter(r=>r.matchId!==inventory.matchId);
 }
 const combined=[...new Map([...discovered,...details].map(r=>[r.matchId,r])).values()];
 for(let i=0;i<combined.length;i+=10)this.cloud.save(account,combined.slice(i,i+10),true);
 if(combined.length)this.cloud.observeSteam(account,combined);
 this.cloud.reconcileBasic(account);
 for(const id of attempted)if(id===retry?.matchId?details.some(r=>r.matchId===id&&['win','loss'].includes(r.result)):active()||details.some(r=>r.matchId===id))this.recordRecovery(id,clock());
 this.ctx.storage.transactionSync(()=>{this.sql.exec('INSERT INTO auto_history_cursor VALUES(?,?) ON CONFLICT(account) DO UPDATE SET cursor=excluded.cursor',account,nextCursor);for(const run of combined)this.sql.exec('INSERT INTO auto_seen VALUES(?,?,?,?,0) ON CONFLICT(account,match_id) DO UPDATE SET sequence=COALESCE(excluded.sequence,auto_seen.sequence),detailed=MAX(auto_seen.detailed,excluded.detailed)',account,run.matchId,run.sequence||null,run.source==='steam-sequence'?1:0);for(const id of attempted)this.sql.exec('UPDATE auto_seen SET attempts=attempts+1 WHERE account=? AND match_id=? AND detailed=0',account,id)});
 for(const run of discovered)if(!tickIds.has(run.matchId)){tickIds.add(run.matchId);matches++}
 if(!out.discovered&&state==='ok')state='no-public-history';if(state==='partial')partial=true;
 }catch(e){issue||=safeSteamError(e)?.reason||'temporarily-unavailable';errors++;state='temporarily-unavailable'}
 this.sql.exec('UPDATE auto_players SET last_at=?,status=? WHERE account=?',clock(),state,account);update();processed++;progress({account,done:true,state,history,reason:issue,total:users.length,processed,matches,calls,errors});
 }
 // A later teammate's exact Steam details can fill gaps for an account checked earlier in this cycle.
 for(const account of users)if(this.access.member(account)&&this.status(account).optedIn){try{this.cloud.reconcileBasic(account)}catch{partial=true}}
 }finally{if(processed<users.length)partial=true;this.sql.exec('UPDATE '+table+' SET status=? WHERE slot=?',errors||paused||partial?'partial':'finished',slot);if(forced)this.sql.exec('UPDATE auto_force_ticks SET ended=? WHERE slot=?',clock(),slot);else this.sql.exec('UPDATE auto_tick_timing SET ended=? WHERE slot=?',clock(),slot)}
 return {status:errors||paused||partial?'partial':'finished',checks,matches,calls,reused,errors};
 }
}
