// One globally named SQLite Durable Object coordinates OpenDota requests and private paid protection.
// Optional server-side STRATZ reads use their own budget and never carry OpenDota credentials.
import {readStratz,supplementMatch} from './stratz.mjs';
import {getMetadata,validMetadataId} from './metadata.mjs';
import {PrivateAccess,validToken,randomToken,validAccount} from './private-auth.mjs';
import {CloudHistory,validBackupRun,validDifficulty,metrics} from './cloud-history.mjs';
import {AutoSync,autoWindow} from './auto-sync.mjs';
const MINUTE=60000,HOUR=3600000,DAY=86400000;
export const FREE_LIMITS=Object.freeze({minute:20,day:1000,month:15000});
export const PAID_LIMITS=Object.freeze({minute:330,day:1500,month:45000});
export function reserveBudget(previous,now,weight,limits=FREE_LIMITS){
 const minute=Math.floor(now/MINUTE),day=Math.floor(now/DAY),month=new Date(now).toISOString().slice(0,7);
 const next={minute,day,month,minuteUsed:previous?.minute===minute?previous.minuteUsed:0,dayUsed:previous?.day===day?previous.dayUsed:0,monthUsed:previous?.month===month?previous.monthUsed:0,until:Number(previous?.until)||0};
 if(next.until>now)return {allowed:false,retryAt:next.until,reason:'provider-rate-limit',state:next};
 const later=new Date(now);later.setUTCDate(1);later.setUTCHours(0,0,0,0);later.setUTCMonth(later.getUTCMonth()+1);
 const retryAt=Math.max(next.minuteUsed+weight>limits.minute?(minute+1)*MINUTE:0,next.dayUsed+weight>limits.day?(day+1)*DAY:0,next.monthUsed+weight>limits.month?later.getTime():0);
 if(retryAt)return {allowed:false,retryAt,reason:'internal-budget',retryScope:next.monthUsed+weight>limits.month?'month':next.dayUsed+weight>limits.day?'day':'minute',state:next};
 next.minuteUsed+=weight;next.dayUsed+=weight;next.monthUsed+=weight;return {allowed:true,state:next};
}
export function rateLimitUntil(headers,now){
 const raw=headers.get('retry-after'),seconds=raw&&/^\d+$/.test(raw)?Number(raw):NaN,date=raw?Date.parse(raw):NaN;
 let until=Number.isFinite(seconds)?now+seconds*1000:Number.isFinite(date)?date:now+HOUR;
 if(headers.get('x-rate-limit-remaining-day')==='0')until=Math.max(until,(Math.floor(now/DAY)+1)*DAY+MINUTE);
 if(headers.get('x-rate-limit-remaining-month')==='0'){const d=new Date(now);d.setUTCDate(1);d.setUTCHours(0,0,0,0);d.setUTCMonth(d.getUTCMonth()+1);until=Math.max(until,d.getTime()+MINUTE)}
 return Math.max(now+15*MINUTE,until);
}
const pause=retryAt=>({status:'metadata-paused',reason:'free-budget-paused',retryAt});
const CACHE_MAX=512*1024,CACHE_ROWS=1000;
const AUTO_META_BATCH=5,AUTO_META_ATTEMPTS=3,AUTO_META_DAILY=170;
// Static SQL fragments: absent/null values are not zeros, and both archive and published run must have the core metrics.
const missingStat=(column,k)=>`${column==='run'&&k==='damage'?"(COALESCE(json_type(run,'$.archivedDamage'),'null') NOT IN ('integer','real') OR json_extract(run,'$.archivedDamage')<0) AND ":''}(COALESCE(json_type(${column},'$.stats.${k}'),'null') NOT IN ('integer','real') OR json_extract(${column},'$.stats.${k}')<0)`;
const missingStats=column=>metrics.map(k=>missingStat(column,k)).join(' OR ');
const missingLevel=column=>`(COALESCE(json_type(${column},'$.difficulty'),'null')!='integer' OR json_extract(${column},'$.difficulty') NOT BETWEEN 1 AND 100)`;
const missingItems=column=>['items','souvenirs','augments'].map(k=>`COALESCE(json_type(${column},'$.${k}'),'null')!='array'`).join(' OR ');
const incomplete=v=>v.levels!==1||v.difficulty_missing===1||v.items_missing===1||v.stats_missing===1||v.publication_missing===1;
const diagnosticFields=v=>[...metrics.filter(k=>v['archive_'+k]||v['cloud_'+k]),...(v.levels!==1||v.difficulty_missing||v.cloud_difficulty?['difficulty']:[]),...(v.archive_collection?['collection']:[]),...['items','souvenirs','augments'].filter(k=>v['cloud_'+k]),...(v.cloud_source?['advancedSource']:[]),...(v.cloud_result?['result']:[]),...(v.cloud_duration?['duration']:[])];
const RELEASE='group-recovery-v16'; // Admin-only report for the latest hourly or forced cycle.
const RECENT_PAID_RESERVE=20,CACHE_REPAIR_INTERVAL=30*MINUTE;
const LOOKUP_INTERVAL=15*MINUTE,LOOKUP_MAX=2;
// Only recent locator failures qualify for early read-only checks. Never retry rejected POSTs early.
const lookupReason=r=>r==='event-parse-unsupported'||r?.startsWith('stratz-')||/^parse-rejected-(?:unclassified-http-400|match-not-found)$/.test(r||'');
// Only exact known provider messages become fixed diagnostic codes. Never persist or emit upstream bodies, URLs, or keys.
export async function classifyOpenDota400(response){
 if(response.status!==400||!response.body)return 'unclassified-http-400';
 const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,raw='';
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096)return 'unclassified-http-400';raw+=decoder.decode(value,{stream:true})}
  raw+=decoder.decode();let error;try{const parsed=JSON.parse(raw);error=typeof parsed==='string'?parsed:parsed?.error;}catch{error=raw.trim();}
  if(error==='match ID not found')return 'match-not-found';
  if(error==='Invalid API key format')return 'invalid-key-format';
  if(error==='API key invalid. Please check the API dashboard or email support@opendota.com.')return 'key-invalid-or-revoked';
 }catch{}finally{try{await reader.cancel()}catch{}reader.releaseLock()}
 return 'unclassified-http-400';
}
export class FreeMetadataEngine{
 constructor(ctx,env={}){
  this.ctx=ctx;this.env=env;this.sql=ctx.storage.sql;this.inflight=new Set();this.access=new PrivateAccess(ctx,env);this.cloud=new CloudHistory(ctx,this.access);this.auto=new AutoSync(ctx,env,this.access,this.cloud);
  this.sql.exec('CREATE TABLE IF NOT EXISTS replay_jobs (match_id TEXT PRIMARY KEY,ticket TEXT NOT NULL,checked INTEGER NOT NULL,next_at INTEGER NOT NULL,status TEXT NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS portal_usage (account TEXT NOT NULL, day INTEGER NOT NULL, loads INTEGER NOT NULL, last INTEGER NOT NULL, PRIMARY KEY(account,day))');
  this.sql.exec('CREATE TABLE IF NOT EXISTS budget (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, expires INTEGER NOT NULL, payload TEXT NOT NULL)');
  this.sql.exec('CREATE INDEX IF NOT EXISTS cache_expiry ON cache(expires)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS auto_metadata_settings (id INTEGER PRIMARY KEY, enabled INTEGER NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS auto_metadata_jobs (match_id TEXT PRIMARY KEY, attempts INTEGER NOT NULL, next_at INTEGER NOT NULL, status TEXT NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS auto_cache_repair (match_id TEXT PRIMARY KEY, next_at INTEGER NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS auto_metadata_lookup (match_id TEXT PRIMARY KEY, checks INTEGER NOT NULL, next_at INTEGER NOT NULL, status TEXT NOT NULL, reason TEXT NOT NULL)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS auto_metadata_usage (day INTEGER PRIMARY KEY, calls INTEGER NOT NULL)');
  this.sql.exec("CREATE TABLE IF NOT EXISTS history_recovery (id INTEGER PRIMARY KEY, enabled INTEGER NOT NULL, last_slot INTEGER NOT NULL, last_at INTEGER NOT NULL)");
  this.sql.exec('CREATE TABLE IF NOT EXISTS auto_metadata_hourly (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, payload TEXT NOT NULL)');
   this.sql.exec('CREATE TABLE IF NOT EXISTS auto_cycle_progress (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)');
   this.sql.exec('CREATE TABLE IF NOT EXISTS auto_player_summary (account TEXT PRIMARY KEY, payload TEXT NOT NULL)');
  this.sql.exec("CREATE TABLE IF NOT EXISTS history_recovery_diagnostics (match_id TEXT PRIMARY KEY, status TEXT NOT NULL, reason TEXT NOT NULL, last_at INTEGER NOT NULL, paid_calls INTEGER NOT NULL)");
 }
 state(id=1){const row=this.sql.exec('SELECT payload FROM budget WHERE id=?',id).toArray()[0];return row?JSON.parse(row.payload):{}}
 saveState(s,id=1){this.sql.exec('INSERT INTO budget(id,payload) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',id,JSON.stringify(s))}
 metadataEnabled(){return this.sql.exec('SELECT enabled FROM auto_metadata_settings WHERE id=1').toArray()[0]?.enabled!==0}
 metadataAllowed(account,matchId,now=Date.now()){
  return this.env.PRIVATE_BETA==='1'&&this.metadataEnabled()&&this.auto.enabled()&&autoWindow(now)&&this.access.member(account)&&this.auto.status(account,now).optedIn&&!!this.sql.exec('SELECT account FROM party_archive WHERE match_id=? AND account=?',matchId,account).toArray()[0];
 }
 metadataAdmin(now=Date.now()){const day=Math.floor(now/DAY),jobs=this.sql.exec("SELECT status,COUNT(*) AS n FROM auto_metadata_jobs GROUP BY status").toArray();const hourly=this.sql.exec('SELECT at,payload FROM auto_metadata_hourly WHERE id=1').toArray()[0];return {hourly:hourly?{at:hourly.at,...JSON.parse(hourly.payload)}:null,enabled:this.metadataEnabled(),callsToday:this.sql.exec('SELECT calls FROM auto_metadata_usage WHERE day=?',day).toArray()[0]?.calls||0,limit:AUTO_META_DAILY,recovered:jobs.find(j=>j.status==='done')?.n||0,pending:jobs.find(j=>j.status==='pending')?.n||0,unavailable:jobs.find(j=>j.status==='unavailable')?.n||0};}
 playerCoverage(){
  // Count the fields published to each individual, including valid zeros.
  const flags={result:"COALESCE(json_extract(run,'$.result'),'') NOT IN ('win','loss')",
   duration:"COALESCE(json_type(run,'$.duration'),'null') NOT IN ('integer','real') OR json_extract(run,'$.duration')<0",
   difficulty:missingLevel('run'),...Object.fromEntries(metrics.map(k=>[k,missingStat('run',k)])),
   ...Object.fromEntries(['items','souvenirs','augments'].map(k=>[k,"COALESCE(json_type(run,'$."+k+"'),'null')!='array'"]))};
  const cols=Object.entries(flags).map(([key,expr])=>'SUM(CASE WHEN '+expr+' THEN 0 ELSE 1 END) AS '+key);
  return this.sql.exec(`SELECT account,COUNT(*) AS total,${cols.join(',')},
   SUM(CASE WHEN COALESCE(json_extract(run,'$.source'),'') IN ('midway-public-metadata','midway-replay')
    AND NOT (${Object.values(flags).map(x=>'('+x+')').join(' OR ')}) THEN 1 ELSE 0 END) AS complete
   FROM (SELECT p.account,c.payload AS run FROM party_archive p JOIN auto_players a ON a.account=p.account AND a.enabled=1
   LEFT JOIN cloud_runs c ON c.match_id=p.match_id AND c.account=p.account
   WHERE p.account=? OR EXISTS(SELECT 1 FROM members m WHERE m.account=p.account))
   GROUP BY account`,this.access.owner()||'').toArray();
 }
 runnerEnabled(){
  return this.env.REPLAY_RUNNER==='1'&&this.env.PRIVATE_BETA==='1'&&this.auto.enabled()&&this.metadataEnabled()&&autoWindow(Date.now());
 }
 runnerReport(){
  return {enabled:this.env.REPLAY_RUNNER==='1',last:this.state(5).last||0,
   counts:this.sql.exec('SELECT status,COUNT(*) AS n FROM replay_jobs GROUP BY status').toArray()};
 }
 async runnerJobs(){
  if(!this.runnerEnabled())return [];
  const now=Date.now(),last=this.state(5).last||0;
  if(now-last<30*MINUTE)return [];
  this.saveState({last:now},5);
  this.sql.exec('DELETE FROM replay_jobs WHERE checked<?',now-14*DAY);
  const prior=new Map(this.sql.exec('SELECT * FROM replay_jobs').toArray().map(x=>[x.match_id,x]));
  const jobs=this.historyRecoveryCoverage(now).filter(row=>{
   const age=now-Date.parse(row.latest),prev=prior.get(row.match_id);
   return age>=0&&age<=7*DAY&&(age<=DAY||this.historyRecoveryEnabled())&&
    (!prev||prev.next_at<=now)&&incomplete(row)&&diagnosticFields(row).some(k=>k!=='goldEarned');
  }).sort((a,b)=>(prior.get(a.match_id)?.checked||0)-(prior.get(b.match_id)?.checked||0)||Date.parse(b.latest)-Date.parse(a.latest)).slice(0,3);
  const result=[];
  for(const row of jobs){
   const id=row.match_id;
   if(!this.runnerEnabled()||!this.metadataAllowed(row.account,id))continue;
   const ticket=randomToken();
   this.sql.exec("INSERT OR REPLACE INTO replay_jobs VALUES(?,?,?,?,'running')",id,ticket,now,now+HOUR);
   let locator;
   if(this.env.STRATZ_API_TOKEN?.trim()){
    try{
     const other=await this.alternateLocator(row.account,id,null,new Set());
     const m=other?.match;
     if(other?.hasLocator&&m&&Date.parse(row.latest)===m.startDateTime*1000&&
        this.cloud.archived(id).some(s=>s.account===row.account&&(!s.duration||s.duration===m.durationSeconds)&&m.players.some(p=>String(p.steamAccountId)===s.account)))
       locator={matchId:id,cluster:m.clusterId,salt:m.replaySalt};
    }catch{ /* The runner also supports anonymous OpenDota discovery. */ }
   }
   if(this.runnerEnabled()&&this.metadataAllowed(row.account,id))result.push({id,ticket,...(locator?{locator}:{})});
  }
  return result;
 }
 runnerResult(data){
  const {id,ticket,packet,transport}=data;
  if(!this.runnerEnabled()||!validMetadataId(id)||!validToken(ticket))return {error:'disabled'};
  const now=Date.now(),job=this.sql.exec("SELECT checked FROM replay_jobs WHERE match_id=? AND ticket=? AND status='running'",id,ticket).toArray()[0];
  if(!job||job.checked<now-15*MINUTE)return {error:'expired'};
  const archive=this.cloud.archived(id).filter(s=>this.metadataAllowed(s.account,id));
  if(!archive.length||(!this.historyRecoveryEnabled()&&!archive.some(s=>Date.parse(s.date)>=now-DAY)))return {error:'disabled'};
  let status=['no-locator','expired-replay','provider-limit','download-failed','invalid-replay'].includes(data.status)?data.status:'invalid-replay';
  let response={};
  if(packet?.matchId===id&&Array.isArray(packet.players)&&packet.players.length<=4&&['https','http'].includes(transport)){
   const players=packet.players.filter(p=>archive.some(s=>s.account===p?.account));
   response=this.ownerReplay({matchId:id,players,table:packet.table,start:packet.start,duration:packet.duration},transport);
   status=response.error||response.failed?'invalid-replay':response.updated?'recovered':'unchanged';
  }
  this.sql.exec("UPDATE replay_jobs SET ticket='',checked=?,next_at=?,status=? WHERE match_id=?",now,now+(['recovered','unchanged'].includes(status)?7*DAY:6*HOUR),status,id);
  return {status,updated:response.updated||0};
 }
 // A signed-in owner explicitly imports a recording. Decode the event table here, never accept client stats.
 ownerReplay(data,transport=null){
  const {matchId,start,duration,players,table}=data;
  if(!validMetadataId(matchId)||!Number.isSafeInteger(start)||start<=0||!Number.isSafeInteger(duration)||duration<1)return {error:'invalid-match'};
  const archive=this.cloud.archived(matchId),outcome=this.cloud.outcome(matchId,archive);
  const eligible=archive.filter(s=>this.auto.status(s.account).optedIn&&Date.parse(s.date)===start*1000&&
    (s.duration==null||s.duration===duration));
  if(!eligible.length)return {error:'owner-match-unavailable'};
  if(data.preview===true)return {accounts:eligible.map(s=>s.account)};
  if(!Array.isArray(players)||!players.length||players.length>4||
    new Set(players.map(p=>p?.account)).size!==players.length||new Set(players.map(p=>p?.slot)).size!==players.length||
    typeof table!=='string'||table.length>266668||!table.startsWith('VkJLV'))return {error:'invalid-replay'};
  const seats=Array.from({length:4},(_,player_slot)=>({player_slot}));
  for(const p of players){
   if(!eligible.some(s=>s.account===p.account)||!Number.isInteger(p.slot)||p.slot<0||p.slot>3||!Number.isSafeInteger(p.heroId)||!Number.isSafeInteger(p.deaths)||p.deaths<0)return {error:'invalid-player'};
   seats[p.slot]={player_slot:p.slot,account_id:Number(p.account),hero_id:p.heroId,deaths:p.deaths};
  }
  const match={match_id:matchId,start_time:start,duration,players:seats,game_mode:19,lobby_type:12};
  const runs=Object.create(null);let bytes;
  try{
   bytes=Uint8Array.from(atob(table),c=>c.charCodeAt(0));
   for(const p of players){
    const id=p.account,e=eligible.find(s=>s.account===id);
    const run=globalThis.MidwayReplay.parseEventTable(bytes,match,id,matchId);
    const saved=this.sql.exec('SELECT payload FROM cloud_runs WHERE account=? AND match_id=?',id,matchId).toArray()[0];
    const prior=saved?JSON.parse(saved.payload):null;
    if(run.hero!==e.hero||!validDifficulty(run.difficulty)||!Array.isArray(run.items)||
       outcome.result!=='unknown'&&outcome.result!==run.result||outcome.difficulty!=null&&outcome.difficulty!==run.difficulty||
       [e,prior].some(v=>v&&(v.hero!==run.hero||Date.parse(v.date)!==start*1000||v.duration!=null&&v.duration!==duration||
         v.result!=='unknown'&&v.result!==run.result||v.difficulty!=null&&v.difficulty!==run.difficulty||
         v.deaths!=null&&v.deaths!==run.deaths||v.archivedDamage!=null&&v.archivedDamage!==run.stats.damage||metrics.some(k=>v.stats?.[k]!=null&&v.stats[k]!==run.stats[k]))))
      return {error:'conflicting-record'};
    if(e.decoded&&e.collection&&prior&&['midway-public-metadata','midway-replay'].includes(prior.source)&&
       !metrics.some(k=>run.stats[k]!=null&&(e.stats?.[k]==null||prior.stats?.[k]==null))&&
       ['items','souvenirs','augments'].every(k=>Array.isArray(prior[k]))&&prior.difficulty===run.difficulty)continue;
    const row={...run,itemIds:[],metadataOrigin:transport?'server-replay':'owner-replay',metadataTransport:transport||'https',metadataIntegrity:'provisional'};
    if(!validBackupRun(row))return {error:'invalid-scorecard'};
    runs[id]=row;
   }
  }catch{return {error:'invalid-event-table'}}
  // Membership cannot change during synchronous validation and storage. Each cloud save has its own transaction.
  const ids=Object.keys(runs);
  if(ids.length)this.ctx.storage.transactionSync(()=>this.cloud.observe({matchId,runs}));
  let updated=0;
  for(const id of ids){try{this.cloud.save(id,[runs[id]],true);updated++}catch{/* Report partial writes for retry. */}}
  return {matchId,updated,unchanged:players.length-ids.length,failed:ids.length-updated};
 }
 publishScheduledGroup(group){
  if(!group?.runs||!validMetadataId(group.matchId))return;
  this.ctx.storage.transactionSync(()=>this.cloud.observe(group));
  for(const [id,r] of Object.entries(group.runs)){
   if(!this.access.member(id)||!this.auto.status(id).optedIn||r.matchId!==group.matchId||!validBackupRun(r)||r.source!=='midway-public-metadata')continue;
   try{this.cloud.save(id,[r],true)}catch{console.warn('scheduled-scorecard: cloud save failed')}
  }
 }
 missingCollection(matchId){
  return this.cloud.archived(matchId).some(s=>this.auto.status(s.account).optedIn&&(s.decoded!==true||!s.collection));
 }
 historyRecoveryEnabled(){return this.sql.exec('SELECT enabled FROM history_recovery WHERE id=1').toArray()[0]?.enabled===1}
 setHistoryRecovery(enabled){this.sql.exec("INSERT INTO history_recovery VALUES(1,?,-1,0) ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled",enabled?1:0)}
 // Scope is the server-observed history of current, opted-in members; never use uploaded match IDs as paid targets.
 historyRecoveryCoverage(now=Date.now(),matchId=null,targets=false,recentOnly=false){
  // One definition of completeness for the dashboard, queue, cache and completion checks.
  const filter=matchId?' AND p.match_id=?':'',params=[this.access.owner()||''];if(matchId)params.push(matchId);
  const targetFilter=targets?`WHERE (v.levels!=1 OR v.difficulty_missing=1 OR v.items_missing=1 OR v.stats_missing=1 OR v.publication_missing=1)
    AND ((COALESCE(j.attempts,0)<? AND (COALESCE(j.next_at,0)<=? OR (v.latest>=? AND (d.reason LIKE 'stratz-%' OR d.reason IN ('event-parse-unsupported','parse-rejected-unclassified-http-400','parse-rejected-match-not-found') OR d.status IN ('locator-requested','locator-pending')) AND COALESCE(l.checks,0)<? AND MAX(COALESCE(l.next_at,0),COALESCE(d.last_at,0)+?)<=?))
    AND (j.status IS NULL OR j.status IN ('pending','done'))) OR (COALESCE(cr.next_at,0)<=? AND EXISTS(SELECT 1 FROM cache k WHERE k.expires>? AND k.key IN ('/__midway_metadata_beta/v1/raw/'||v.match_id,'/__midway_metadata_beta/v1/locator/'||v.match_id))))${recentOnly?' AND v.latest>=?':''}
    ORDER BY (v.latest>=?) DESC,v.cloud_source DESC,(v.difficulty_missing=1 OR v.cloud_difficulty=1 OR v.cloud_source=1 OR v.archive_damage=1 OR v.archive_healing=1 OR v.archive_bossDamage=1 OR v.cloud_damage=1 OR v.cloud_healing=1 OR v.cloud_bossDamage=1) DESC,CASE WHEN v.latest>=? THEN v.latest END DESC,(v.players>=2 AND v.levels!=1) DESC,(v.levels!=1) DESC,attempts,LENGTH(v.match_id) DESC,v.match_id DESC LIMIT ?`:'';
  if(targets){const recent=new Date(now-DAY).toISOString();params.push(AUTO_META_ATTEMPTS,now,recent,LOOKUP_MAX,LOOKUP_INTERVAL,now,now,now);if(recentOnly)params.push(recent);params.push(recent,recent,AUTO_META_BATCH);}
  return this.sql.exec(`
   WITH active AS (
    SELECT p.*,c.payload AS run FROM party_archive p JOIN auto_players a ON a.account=p.account AND a.enabled=1
    LEFT JOIN cloud_runs c ON c.account=p.account AND c.match_id=p.match_id
    WHERE (p.account=? OR EXISTS(SELECT 1 FROM members m WHERE m.account=p.account))${filter}
   ), per_player AS (
    SELECT match_id,account,payload,
      ${metrics.map(k=>`CASE WHEN ${missingStat('payload',k)} THEN 1 ELSE 0 END AS archive_${k}, CASE WHEN ${missingStat('run',k)} THEN 1 ELSE 0 END AS cloud_${k}`).join(',\n      ')},
      CASE WHEN COALESCE(json_type(payload,'$.collection'),'null')!='object' THEN 1 ELSE 0 END AS archive_collection,
      ${['items','souvenirs','augments'].map(k=>`CASE WHEN COALESCE(json_type(run,'$.${k}'),'null')!='array' THEN 1 ELSE 0 END AS cloud_${k}`).join(',\n      ')},
      CASE WHEN ${missingLevel('run')} THEN 1 ELSE 0 END AS cloud_difficulty,
      CASE WHEN COALESCE(json_extract(run,'$.source'),'') NOT IN ('midway-public-metadata','midway-replay') THEN 1 ELSE 0 END AS cloud_source,
      CASE WHEN COALESCE(json_extract(run,'$.result'),'unknown') NOT IN ('win','loss') THEN 1 ELSE 0 END AS cloud_result,
      CASE WHEN COALESCE(json_type(run,'$.duration'),'null') NOT IN ('integer','real') OR json_extract(run,'$.duration')<0 THEN 1 ELSE 0 END AS cloud_duration,
      CASE WHEN ${missingStat('payload','goldEarned')} AND json_extract(payload,'$.goldEvidence')='absent' THEN 1 ELSE 0 END AS gold_absent,
      CASE WHEN ${missingStat('payload','goldEarned')} AND json_extract(payload,'$.goldEvidence')='invalid' THEN 1 ELSE 0 END AS gold_invalid,
      CASE WHEN COALESCE(json_extract(payload,'$.decoded'),0)!=1 OR ${missingLevel('payload')} THEN 1 ELSE 0 END AS difficulty_missing,
      CASE WHEN COALESCE(json_type(payload,'$.collection'),'null')!='object' OR ${missingItems('run')} THEN 1 ELSE 0 END AS items_missing,
      CASE WHEN ${missingStats('payload')} OR ${missingStats('run')} THEN 1 ELSE 0 END AS stats_missing,
      CASE WHEN COALESCE(json_extract(run,'$.source'),'') NOT IN ('midway-public-metadata','midway-replay')
         OR ${missingLevel('run')} OR COALESCE(json_extract(run,'$.result'),'unknown') NOT IN ('win','loss')
         OR COALESCE(json_type(run,'$.duration'),'null') NOT IN ('integer','real') OR json_extract(run,'$.duration')<0 THEN 1 ELSE 0 END AS publication_missing
    FROM active
   ), coverage AS (
    SELECT match_id,COUNT(*) AS players,MAX(json_extract(payload,'$.date')) AS latest,
     COUNT(DISTINCT CASE WHEN difficulty_missing=0 THEN json_extract(payload,'$.difficulty') END) AS levels,
     MAX(difficulty_missing) AS difficulty_missing,MAX(items_missing) AS items_missing,MAX(stats_missing) AS stats_missing,MAX(publication_missing) AS publication_missing,
     ${[...metrics.flatMap(k=>['archive_'+k,'cloud_'+k]),'archive_collection','cloud_items','cloud_souvenirs','cloud_augments','cloud_difficulty','cloud_source','cloud_result','cloud_duration','gold_absent','gold_invalid'].map(k=>`MAX(${k}) AS ${k}`).join(',')},
     COALESCE(MIN(CASE WHEN difficulty_missing=1 OR items_missing=1 OR stats_missing=1 OR publication_missing=1 THEN account END),MIN(account)) AS account
    FROM per_player GROUP BY match_id
   )
   SELECT v.*,COALESCE(j.attempts,0) AS attempts,COALESCE(j.next_at,0) AS next_at,COALESCE(j.status,'new') AS job_status,
    COALESCE(d.reason,'') AS diagnostic_reason,COALESCE(d.status,'') AS diagnostic_status,COALESCE(d.last_at,0) AS diagnostic_at,
    COALESCE(l.checks,0) AS lookup_checks,COALESCE(l.next_at,0) AS lookup_next,COALESCE(l.status,'') AS lookup_status,COALESCE(l.reason,'') AS lookup_reason
   FROM coverage v LEFT JOIN auto_metadata_jobs j ON j.match_id=v.match_id
    LEFT JOIN history_recovery_diagnostics d ON d.match_id=v.match_id LEFT JOIN auto_metadata_lookup l ON l.match_id=v.match_id LEFT JOIN auto_cache_repair cr ON cr.match_id=v.match_id ${targetFilter}
  `,...params).toArray();
 }
 lookupEligibility(job,now=Date.now()){
  const qualifies=job&&job.attempts<AUTO_META_ATTEMPTS&&job.job_status!=='unavailable'&&job.next_at>now&&Date.parse(job.latest)>=now-DAY&&(lookupReason(job.diagnostic_reason)||['locator-requested','locator-pending'].includes(job.diagnostic_status))&&job.lookup_checks<LOOKUP_MAX;
  const next=qualifies?Math.max(job.lookup_next,job.diagnostic_at+LOOKUP_INTERVAL):null;
  return {eligible:qualifies&&next<=now,next,checks:job?.lookup_checks||0};
 }
 incompleteScorecard(matchId){const row=this.historyRecoveryCoverage(Date.now(),matchId)[0];return !!row&&incomplete(row)}
 // A single additional pass for exhausted games, gated by the bulk opt-in.
 extraDue(row){
  if(row.attempts!==AUTO_META_ATTEMPTS||!['unavailable','pending'].includes(row.job_status))return null;
  // Honour provider deferrals. Only shorten the engine's own 72h final backoff.
  const standard=row.diagnostic_at>0&&Math.abs(row.next_at-row.diagnostic_at-72*HOUR)<5000;
  return Math.max(row.diagnostic_at+6*HOUR,standard?0:row.next_at);
 }
 extraTarget(now){
  if(!this.historyRecoveryEnabled()||now<(this.state(6).last||0)+15*MINUTE)return null;
  const rows=this.historyRecoveryCoverage(now).filter(r=>incomplete(r)&&validMetadataId(r.match_id)&&this.extraDue(r)!=null&&this.extraDue(r)<=now);
  return rows.sort((a,b)=>b.players-a.players||a.diagnostic_at-b.diagnostic_at||Date.parse(b.latest)-Date.parse(a.latest))[0];
 }
 historyRecoveryReport(now=Date.now()){
  const rows=this.historyRecoveryCoverage(now),missing=rows.filter(incomplete);
  const earlyReady=missing.filter(v=>this.lookupEligibility(v,now).eligible).length;
  const blocked=missing.filter(v=>v.attempts>=AUTO_META_ATTEMPTS||v.job_status==='unavailable'),waiting=missing.filter(v=>v.attempts<AUTO_META_ATTEMPTS&&v.job_status!=='unavailable'&&v.next_at>now),ready=missing.length-blocked.length-waiting.length;
  const state=this.sql.exec('SELECT enabled,last_at FROM history_recovery WHERE id=1').toArray()[0],byId=new Map(missing.map(v=>[v.match_id,v]));
  const diagnostics=this.sql.exec('SELECT match_id,status,reason,last_at,paid_calls FROM history_recovery_diagnostics ORDER BY last_at DESC LIMIT 100').toArray().filter(v=>byId.has(v.match_id));
  const recent=diagnostics.slice(0,20);const seen=new Set(recent.map(v=>v.match_id));
  for(const v of missing){if(recent.length>=20)break;if(!seen.has(v.match_id))recent.push({match_id:v.match_id,status:'not-recorded',reason:'',paid_calls:null,last_at:null});}
  const detailed=recent.map(v=>{const c=byId.get(v.match_id);return {...v,attempts:c.attempts,nextAt:c.next_at,lookup:this.lookupEligibility(c,now),lookupStatus:c.lookup_status,lookupReason:c.lookup_reason,missingFields:diagnosticFields(c),archiveMissing:metrics.filter(k=>c['archive_'+k]),cloudMissing:metrics.filter(k=>c['cloud_'+k]),goldEvidence:[...(c.gold_absent?['absent']:[]),...(c.gold_invalid?['invalid']:[])]};});
  const fieldCounts=Object.fromEntries([...metrics,'difficulty','collection','items','souvenirs','augments','advancedSource','result','duration'].map(k=>[k,0]));for(const row of missing)for(const k of diagnosticFields(row))fieldCounts[k]++;
  const extra=blocked.map(r=>this.extraDue(r)).filter(x=>x!=null);
  return {extraPending:extra.length,extraNext:extra.length?Math.max((this.state(6).last||0)+15*MINUTE,Math.min(...extra)):0,enabled:state?.enabled===1,lastAt:state?.last_at||0,total:rows.length,complete:rows.length-missing.length,missing:missing.length,ready,waiting:waiting.length,unavailable:blocked.length,missingDifficulty:missing.filter(v=>v.levels!==1||v.difficulty_missing===1).length,missingItems:missing.filter(v=>v.items_missing===1).length,missingStats:missing.filter(v=>v.stats_missing===1).length,missingPublication:missing.filter(v=>v.publication_missing===1).length,nextRetry:waiting.length?Math.min(...waiting.map(v=>v.next_at)):0,earlyReady,estimatedCalls:ready+earlyReady,fieldCounts,recent:detailed};
 }
 recordHistoryDiagnostic(matchId,out,now=Date.now()){
  const status=typeof out.status==='string'&&/^[a-z0-9-]{1,60}$/.test(out.status)?out.status:'metadata-unavailable';
  const reason=typeof out.reason==='string'&&/^[a-z0-9-]{1,80}$/.test(out.reason)?out.reason:'';
  this.sql.exec('INSERT INTO history_recovery_diagnostics VALUES(?,?,?,?,?) ON CONFLICT(match_id) DO UPDATE SET status=excluded.status,reason=excluded.reason,last_at=excluded.last_at,paid_calls=history_recovery_diagnostics.paid_calls+excluded.paid_calls',matchId,status,reason,now,Math.max(0,Math.min(2,Number(out.paidRequests)||0)));
 }
 async historyRecoveryTick(scheduledAt,now=Date.now()){
   if(this.pipelineBusy)return {status:'busy'};
  if(this.env.PRIVATE_BETA!=='1'||!this.metadataEnabled()||!this.auto.enabled()||!autoWindow(now)||!Number.isFinite(scheduledAt)||!autoWindow(scheduledAt)||Math.abs(now-scheduledAt)>5*MINUTE)return {status:'skipped'};
  const recentOnly=!this.historyRecoveryEnabled();
  // Without bulk recovery, only recent eligible matches may use the five-minute catch-up.
  if(recentOnly&&!this.metadataTargets(now,true).length)return {status:'skipped'};
  const slot=Math.floor(scheduledAt/(5*MINUTE));
  const claimed=this.ctx.storage.transactionSync(()=>{const state=this.sql.exec('SELECT enabled,last_slot FROM history_recovery WHERE id=1').toArray()[0];if((state?.last_slot??-1)>=slot||(!recentOnly&&!state?.enabled))return false;this.sql.exec('INSERT INTO history_recovery VALUES(1,0,?,?) ON CONFLICT(id) DO UPDATE SET last_slot=excluded.last_slot,last_at=excluded.last_at',slot,now);return true});
  if(!claimed)return {status:'duplicate'};
  const report=await this.recoverScheduledMetadata(now,true,recentOnly);
  if(!recentOnly){const coverage=this.historyRecoveryReport();if(!coverage.extraPending&&coverage.missing===coverage.unavailable)this.setHistoryRecovery(false);}
  return {...report,mode:recentOnly?'recent-catchup':'full-history'};
 }
 metadataTargets(now=Date.now(),recentOnly=false){
  // The same coverage predicate drives hourly and accelerated batches.
  return this.historyRecoveryCoverage(now,null,true,recentOnly).filter(v=>validMetadataId(v.match_id));
 }
 async recoverScheduledMetadata(now=Date.now(),accelerated=false,recentOnly=false,progress=()=>{},target=null){
  const report={status:'finished',checked:0,recovered:0,paidRequests:0};if(this.recoveryBusy)return {...report,status:'busy'};if(!this.metadataEnabled()||!this.auto.enabled()||!autoWindow(now))return {...report,status:'skipped'};
  this.recoveryBusy=true;try{const keyHash=await this.access.keyHash();
   const targets=target?[target]:this.metadataTargets(now,recentOnly);let processed=0;
  if(!target&&!recentOnly&&targets.length<AUTO_META_BATCH){
   const extra=this.extraTarget(now);
   if(extra){
    const queued=targets.find(t=>t.match_id===extra.match_id);
    if(queued)queued.extra=true;else targets.push({...extra,extra:true});
   }
  }
  progress({total:targets.length,processed,...report});
  for(const job of targets){
   const step={id:job.match_id,reason:'waiting-for-retry',paid:0,initial:diagnosticFields(job)};
   progress({total:targets.length,processed,...report,current:job.match_id});
   try{
   if(accelerated&&!recentOnly&&!this.historyRecoveryEnabled())break;
   const account=job.account,matchId=job.match_id;if(!this.metadataAllowed(account,matchId)){step.reason='not-authorized';continue;}
   if(this.inflight.has(matchId)){step.reason='metadata-busy';continue;}
   const cached=this.archiveLegacy(matchId);
   if(cached?.runs?.[account]&&validBackupRun(cached.runs[account])){
    this.publishScheduledGroup(cached);
    if(!this.incompleteScorecard(matchId)){this.sql.exec("INSERT INTO auto_metadata_jobs VALUES(?,0,0,'done') ON CONFLICT(match_id) DO UPDATE SET next_at=0,status='done'",matchId);step.reason='cache-hit';report.recovered++;this.recordHistoryDiagnostic(matchId,{status:'decoded',reason:'cache-hit'});continue;}
   }
   const cacheResult=await this.repairStoredMetadata(job);
   if(cacheResult==='complete'){step.reason='stored-metadata-recovered';report.recovered++;this.sql.exec("INSERT INTO auto_metadata_jobs VALUES(?,?,0,'done') ON CONFLICT(match_id) DO UPDATE SET next_at=0,status='done'",matchId,job.attempts);this.recordHistoryDiagnostic(matchId,{status:'decoded',reason:'stored-metadata-recovered'});continue;}
   if(cacheResult==='partial'){step.reason='partial-cache';Object.assign(job,this.historyRecoveryCoverage(Date.now(),matchId)[0]);}
   if(!job.extra&&(job.attempts>=AUTO_META_ATTEMPTS||job.job_status==='unavailable'||(job.next_at>Date.now()&&!this.lookupEligibility(job).eligible))){report.status='partial';continue;}
   // An old Gold-only scorecard with a current raw snapshot is not improved by re-requesting identical bytes.
   const fields=diagnosticFields(job);if(!target&&fields.length===1&&fields[0]==='goldEarned'&&(job.gold_absent||job.gold_invalid)&&Date.parse(job.latest)<now-DAY){const raw=this.sql.exec('SELECT expires FROM cache WHERE key=? AND expires>?','/__midway_metadata_beta/v1/raw/'+matchId,now).toArray()[0];if(raw){this.sql.exec("INSERT INTO auto_metadata_jobs VALUES(?,?,?,'pending') ON CONFLICT(match_id) DO UPDATE SET next_at=MAX(next_at,excluded.next_at),status='pending'",matchId,job.attempts,raw.expires);step.reason='gold-absent-or-invalid';report.status='partial';continue;}}
   const current=this.metadataAdmin();if(Date.parse(job.latest)<now-DAY&&current.callsToday>=AUTO_META_DAILY-RECENT_PAID_RESERVE){step.reason=report.status='recent-budget-reserved';continue;}
   if(!this.access.paidReady(keyHash)||current.callsToday>=AUTO_META_DAILY||this.access.paidUsed()>=this.access.settings().cap){step.reason=!this.access.paidReady(keyHash)?'paid-disabled':current.callsToday>=AUTO_META_DAILY?'daily-limit':'shared-limit';report.status='budget-or-disabled';continue;}
   if(job.extra){
    if(!this.historyRecoveryEnabled()||this.extraDue(job)==null||this.extraDue(job)>Date.now())continue;
    this.saveState({last:Date.now()},6);
   }
   const early=!job.extra&&job.next_at>Date.now();
   if(early){const gate=this.lookupEligibility(job);if(!gate.eligible){report.status='partial';continue;}this.sql.exec("INSERT INTO auto_metadata_lookup VALUES(?,1,?,'running','') ON CONFLICT(match_id) DO UPDATE SET checks=checks+1,next_at=excluded.next_at,status='running',reason=''",matchId,Date.now()+LOOKUP_INTERVAL);}
   let out;try{out=await this.score({account,matchId,requirePaid:true,refreshSource:!!job.extra||cacheResult==='partial'},x=>x,true,early)}catch{out={status:'metadata-unavailable'}}
   report.checked++;report.paidRequests+=out.paidRequests||0;report.lastResult=out.status;report.lastReason=out.reason||null;report.providerDiagnostic=out.providerDiagnostic||null;
   step.paid=out.paidRequests||0;step.reason=out.providerDiagnostic&&out.reason==='parse-request-upstream-http-400'?'parse-rejected-'+out.providerDiagnostic:out.reason||out.status;
   if(early){
    this.sql.exec('UPDATE auto_metadata_lookup SET status=?,reason=?,next_at=MAX(next_at,?) WHERE match_id=?',out.status,out.reason||'',out.status==='metadata-paused'?(out.retryAt||0):0,matchId);
    if(!this.incompleteScorecard(matchId)){report.recovered++;this.sql.exec("UPDATE auto_metadata_jobs SET next_at=0,status='done' WHERE match_id=?",matchId);this.recordHistoryDiagnostic(matchId,{status:'decoded',reason:'lookup-recovered',paidRequests:out.paidRequests});}
    else{this.sql.exec('UPDATE history_recovery_diagnostics SET paid_calls=paid_calls+? WHERE match_id=?',out.paidRequests||0,matchId);if(report.status==='finished')report.status='partial';}
    if(['metadata-paused','paid-disabled','metadata-busy'].includes(out.status)){report.status=out.status;break;}continue;
   }
   this.recordHistoryDiagnostic(matchId,{...out,reason:out.providerDiagnostic&&out.reason==='parse-request-upstream-http-400'?'parse-rejected-'+out.providerDiagnostic:out.reason||(out.status==='decoded'&&this.incompleteScorecard(matchId)?'incomplete-scorecard':'')});
   if((out.status==='decoded'||out.peerRecovered===true)&&!this.incompleteScorecard(matchId)){report.recovered++;this.sql.exec("INSERT INTO auto_metadata_jobs VALUES(?,?,0,'done') ON CONFLICT(match_id) DO UPDATE SET status='done'",matchId,job.attempts+1);continue}
   if(['metadata-paused','paid-disabled','metadata-busy'].includes(out.status)){
    report.status=out.status;
    // Throttling/authorization is not a completed match attempt. Preserve existing attempt count and defer.
    this.sql.exec("INSERT INTO auto_metadata_jobs VALUES(?,?,?,'pending') ON CONFLICT(match_id) DO UPDATE SET next_at=excluded.next_at,status='pending'",matchId,job.attempts,Math.max(Date.now()+30*MINUTE,out.retryAt||0));break;
   }
   if(report.status==='finished')report.status='partial';
   const attempts=job.attempts+1,delay=['locator-requested','locator-pending'].includes(out.status)?Math.min(attempts,3)*30*MINUTE:[6,24,72][Math.min(attempts-1,2)]*HOUR;
   this.sql.exec('INSERT INTO auto_metadata_jobs VALUES(?,?,?,?) ON CONFLICT(match_id) DO UPDATE SET attempts=excluded.attempts,next_at=excluded.next_at,status=excluded.status',matchId,attempts,Math.max(Date.now()+delay,out.retryAt||0),attempts>=AUTO_META_ATTEMPTS?'unavailable':'pending');
   if(out.status==='metadata-paused'||out.status==='paid-disabled')break;
  }catch(e){step.reason='processing-error';throw e}
   finally{processed++;progress({total:targets.length,processed,...report,step})}}
  return report;}finally{this.recoveryBusy=false}
 }
 reserve(weight,paid,account,session,run,keyHash,scheduledMatch=null){return this.ctx.storage.transactionSync(()=>{const now=Date.now(),id=paid?2:1,r=reserveBudget(this.state(id),now,weight,paid?PAID_LIMITS:FREE_LIMITS);if(!r.allowed)return r;if(scheduledMatch){const day=Math.floor(now/DAY),used=this.sql.exec('SELECT calls FROM auto_metadata_usage WHERE day=?',day).toArray()[0]?.calls||0;if(!paid||used>=AUTO_META_DAILY||(used>=AUTO_META_DAILY-RECENT_PAID_RESERVE&&Date.parse(this.historyRecoveryCoverage(now,scheduledMatch)[0]?.latest)<now-DAY)||!this.metadataAllowed(account,scheduledMatch,now)||!this.access.reserveScheduledPaid(account,keyHash,now))return {allowed:false,retryAt:now+HOUR,reason:'paid-protection'};this.sql.exec('INSERT INTO auto_metadata_usage VALUES(?,1) ON CONFLICT(day) DO UPDATE SET calls=calls+1',day);this.sql.exec('DELETE FROM auto_metadata_usage WHERE day<?',day-31)}else if(paid&&!this.access.reservePaid(account,session,run,keyHash,now))return {allowed:false,retryAt:now+HOUR,reason:'paid-protection'};if(!paid&&this.env.PRIVATE_BETA==='1'&&!this.access.active(account,session,run,now))return {allowed:false,retryAt:now+HOUR,reason:'authorization'};this.saveState(r.state,id);return r})}
 cooldown(until,paid){this.ctx.storage.transactionSync(()=>{const id=paid?2:1,s=this.state(id);this.saveState({...s,until:Math.max(Number(s.until)||0,until)},id)})}
 archiveLegacy(matchId){
  const row=this.sql.exec('SELECT payload FROM cache WHERE key=?','/__midway_metadata_beta/v1/match/'+matchId).toArray()[0];
  if(!row)return null;
  let group;try{group=JSON.parse(row.payload)}catch{return null}
  if(group?.matchId!==matchId||!group.runs)return null;
  this.ctx.storage.transactionSync(()=>this.cloud.observe(group));return group;
 }
 // Salvage old public scorecards before deleting expired cache entries. Bounded work per request.
 migrateExpired(){
  const rows=this.sql.exec("SELECT key,payload FROM cache WHERE expires<=? AND key LIKE '/__midway_metadata_beta/v1/match/%' ORDER BY expires LIMIT 20",Date.now()).toArray();
  this.ctx.storage.transactionSync(()=>{for(const row of rows){let group;try{group=JSON.parse(row.payload)}catch{}if(group?.runs)this.cloud.observe(group);this.sql.exec('DELETE FROM cache WHERE key=?',row.key)}});
 }
 cache(){
  return {delete:async key=>{this.sql.exec('DELETE FROM cache WHERE key=?',new URL(key.url).pathname);return true},match:async key=>{const row=this.sql.exec('SELECT payload FROM cache WHERE key=? AND expires>?',new URL(key.url).pathname,Date.now()).toArray()[0];return row?new Response(row.payload):undefined},
   put:async(key,response)=>{const payload=await response.text(),size=new TextEncoder().encode(payload).byteLength;if(size>CACHE_MAX)throw Error('cache-size');const ttl=Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1]);if(!Number.isInteger(ttl)||ttl<1||ttl>86400)throw Error('cache-ttl');
    this.migrateExpired();this.ctx.storage.transactionSync(()=>{const now=Date.now();if(new URL(key.url).pathname.includes('/v1/match/'))this.cloud.observe(JSON.parse(payload));this.sql.exec("DELETE FROM cache WHERE expires<=? AND key NOT LIKE '/__midway_metadata_beta/v1/match/%'",now);this.sql.exec('INSERT INTO cache(key,expires,payload) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET expires=excluded.expires,payload=excluded.payload',new URL(key.url).pathname,now+ttl*1000,payload);const excess=this.sql.exec('SELECT COUNT(*) AS n FROM cache').one().n-CACHE_ROWS;if(excess>0){const victims=this.sql.exec('SELECT key,payload FROM cache ORDER BY expires ASC LIMIT ?',excess).toArray();for(const v of victims){if(v.key.includes('/v1/match/')){let group;try{group=JSON.parse(v.payload)}catch{}if(group?.runs)this.cloud.observe(group)}this.sql.exec('DELETE FROM cache WHERE key=?',v.key)}}})}
  };
 }
 pruneUsage(now=Date.now()){this.sql.exec('DELETE FROM portal_usage WHERE day<?',Math.floor(now/DAY)-29)}
 recordUsage(member,now=Date.now()){if(!member||member.admin||!this.access.member(member.account))return;const day=Math.floor(now/DAY),rounded=Math.floor(now/900000)*900000;
  this.pruneUsage(now);this.sql.exec('INSERT INTO portal_usage VALUES(?,?,1,?) ON CONFLICT(account,day) DO UPDATE SET loads=loads+1,last=MAX(last,excluded.last)',member.account,day,rounded);
 }
 usageReport(now=Date.now()){this.pruneUsage(now);const day=Math.floor(now/DAY);const people=this.sql.exec('SELECT p.account, SUM(CASE WHEN p.day=? THEN p.loads ELSE 0 END) AS todayLoads, SUM(p.loads) AS loads, MAX(p.last) AS last, COUNT(*) AS activeDays FROM portal_usage p JOIN members m ON m.account=p.account GROUP BY p.account',day).toArray();
 const daily=this.sql.exec('SELECT p.day,COUNT(*) AS active,SUM(p.loads) AS loads FROM portal_usage p JOIN members m ON m.account=p.account GROUP BY p.day ORDER BY p.day').toArray();return {people,daily};}
   cycleProgress(){
   const row=this.sql.exec('SELECT payload FROM auto_cycle_progress WHERE id=1').toArray()[0];if(!row)return null;
   const p=JSON.parse(row.payload);if(p.status==='running'&&!this.pipelineBusy)return {...p,status:'interrupted'};return p;
  }
  playerAutoStatus(account){
   const base=this.auto.status(account),p=this.cycleProgress(),row=this.sql.exec('SELECT payload FROM auto_player_summary WHERE account=?',account).toArray()[0];
   return {...base,lastCycle:row?JSON.parse(row.payload):null,cycle:p?.status==='running'&&base.optedIn&&Object.hasOwn(p.players||{},account)?{phase:p.players[account],stage:p.phase,percent:p.percent,started:p.started}:null};
  }
  async runAutoCycle(scheduledAt,forced=false){
   if(this.pipelineBusy||this.recoveryBusy)return {status:'busy'};
   this.pipelineBusy=true;
   let p=null;const baselines=new Map();
   let beforeRows=[];
   const summarize=rows=>({total:rows.length,complete:rows.filter(v=>!incomplete(v)).length});
   const finishReport=()=>{
    const after=this.historyRecoveryCoverage(),old=new Map(beforeRows.map(v=>[v.match_id,diagnosticFields(v)]));
    const steps=new Map(p.steps.map(v=>[v.id,v])),rows=[];
    for(const v of after){
     const id=v.match_id,s=steps.get(id),initial=old.get(id)??s?.initial,missing=diagnosticFields(v);
     const gained=(initial||[]).filter(k=>!missing.includes(k));
     if(!s&&initial&&!gained.length)continue;
     const state=!incomplete(v)?'complete':gained.length?'partial':initial?'unchanged':'new';
     const exhausted=v.attempts>=AUTO_META_ATTEMPTS||v.job_status==='unavailable';
     const early=this.lookupEligibility(v);
     rows.push({id,state,gained,missing,reason:s?.reason||(!initial?'discovered':'steam-or-archive'),paid:s?.paid||0,
      retry:state==='complete'||exhausted?null:early.next&&early.next<v.next_at?early.next:v.next_at||null,exhausted});
    }
    rows.sort((a,b)=>Number(steps.has(b.id))-Number(steps.has(a.id)));
    const blocked=after.filter(v=>incomplete(v)&&(v.attempts>=AUTO_META_ATTEMPTS||v.job_status==='unavailable')).length;
    const waiting=after.filter(v=>incomplete(v)&&v.attempts<AUTO_META_ATTEMPTS&&v.job_status!=='unavailable'&&v.next_at>Date.now());
    return {before:summarize(beforeRows),after:summarize(after),blocked,waiting:waiting.length,next:waiting.length?Math.min(...waiting.map(v=>v.next_at)):null,
     counts:Object.fromEntries(['complete','partial','unchanged','new'].map(k=>[k,rows.filter(r=>r.state===k).length])),total:rows.length,rows:rows.slice(0,100)};
   };
   const write=()=>{if(p)this.sql.exec('INSERT INTO auto_cycle_progress VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',JSON.stringify(p))};
   const snapshot=id=>({count:this.sql.exec('SELECT COUNT(*) AS n FROM cloud_runs WHERE account=?',id).one().n,revision:this.cloud.revision(id)});
   try{
    const tick=await this.auto.run(scheduledAt,undefined,undefined,forced,event=>{
     if(event.users){beforeRows=this.historyRecoveryCoverage();p={steps:[],steamIssues:[],started:Date.now(),forced,status:'running',phase:'steam',percent:0,players:Object.fromEntries(event.users.map(id=>[id,'waiting'])),steam:{total:event.total,processed:0,matches:0,calls:0,errors:0},advanced:null};for(const id of event.users)baselines.set(id,snapshot(id));}
     if(!p)return;
     if(event.account)p.players[event.account]=event.done?'history-checked':'checking-history';
     if(event.done&&event.state&&event.state!=='ok')p.steamIssues.push({account:event.account,state:event.state,reason:event.reason||event.state});
     if(event.done&&event.history)(p.historyChecks??=[]).push({account:event.account,...event.history});
     p.steam={total:event.total,processed:event.processed,matches:event.matches,calls:event.calls,errors:event.errors};
     p.percent=event.total?Math.floor(50*event.processed/event.total):50;write();
    },()=>this.historyRecoveryEnabled());
    if(tick.status!=='finished'&&tick.status!=='partial')return tick;
    if(p){p.phase='advanced';p.percent=50;write();}
    try{tick.metadata=await this.recoverScheduledMetadata(Date.now(),false,false,event=>{if(p){const {step,...summary}=event;if(step)p.steps.push(step);p.advanced=summary;p.percent=event.total?50+Math.floor(49*event.processed/event.total):99;write();}})}catch{tick.metadata={status:'unavailable'}}
    if(!forced)this.sql.exec('INSERT INTO auto_metadata_hourly VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET at=excluded.at,payload=excluded.payload',Date.now(),JSON.stringify(tick.metadata));
    if(p){
     const ended=Date.now(),partial=tick.status!=='finished'||tick.metadata.status!=='finished';
     for(const [id,before] of baselines){
      if(!this.access.member(id)||!this.auto.status(id).optedIn)continue;
      const after=snapshot(id),changed=this.sql.exec('SELECT COUNT(*) AS n FROM cloud_auto_changes WHERE account=? AND rev>?',id,before.revision).one().n;
      if(p.players[id]!=='history-checked'&&!changed)continue;
      const summary={at:ended,newMatches:Math.max(0,after.count-before.count),changedMatches:changed,status:partial?'partial':'finished',forced,historyStatus:this.auto.status(id).status};
      this.sql.exec('INSERT INTO auto_player_summary VALUES(?,?) ON CONFLICT(account) DO UPDATE SET payload=excluded.payload',id,JSON.stringify(summary));
     }
     try{p.report=finishReport()}catch{p.reportError=true}
     p={...p,phase:'ended',status:partial?'partial':'finished',percent:100,ended,advanced:{...p.advanced,...tick.metadata}};write();
    }
    return tick;
   }catch(e){if(p){p.status='interrupted';try{p.report=finishReport()}catch{p.reportError=true}p.phase='ended';p.ended=Date.now();write()}throw e}
   finally{this.pipelineBusy=false}
  }
  async forceAutoCycle(){
   const now=Date.now();if(this.pipelineBusy||this.recoveryBusy)return {status:'busy'};
   if(!this.auto.enabled()||!autoWindow(now)||!/^[a-f0-9]{32}$/i.test(this.env.STEAM_API_KEY||''))return {status:'skipped'};
   if(this.auto.forceNext(now)>now)return {status:'cooldown'};
   const task=this.runAutoCycle(now,true).catch(()=>({status:'unavailable'}));
   if(typeof this.ctx.waitUntil==='function'){this.ctx.waitUntil(task);return {status:'started'}}
   return await task;
  }
  async fetch(request){
  const send=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  const path=new URL(request.url).pathname,data=await request.json();
  // Internal Durable Object binding only; public Worker never forwards this route.
  if(path==='/internal/history-recovery-tick'){if(request.method!=='POST')return new Response(null,{status:405});
   if(this.pipelineBusy||this.recoveryBusy)return send({status:'busy'});
   this.pipelineBusy=true;
   try{await this.auto.discoverRecent(data.scheduledAt)}finally{this.pipelineBusy=false}
   return send(await this.historyRecoveryTick(data.scheduledAt))}
   if(path==='/internal/auto-tick'){if(request.method!=='POST')return new Response(null,{status:405});try{this.pruneUsage()}catch{}return send(await this.runAutoCycle(data.scheduledAt))}
  if(path.startsWith('/private/')){
   if(this.env.PRIVATE_BETA!=='1')return new Response(null,{status:403});
   try{const op=path.slice(9),a=this.access;
    if(op==='challenge')return send({state:await a.challenge()});
    if(op==='complete'){if(!validToken(data.state)||data.origin!==this.env.PRIVATE_ORIGIN)throw Error('invalid-state');return send({token:await a.complete(data.state,data.query,data.origin)})}
    if(op==='info'){const member=await a.info(data.token);return send({member:member?{...member,metadataMode:a.paidReady(await a.keyHash())?'paid':'free'}:null})}
    if(op==='portal-load'){const member=await a.info(data.token);if(!member)return new Response(null,{status:403});this.recordUsage(member);return send({ok:true})}
    if(op==='logout'){await a.logout(data.token);return send({ok:true})}
    if(op==='grant'){const grant=await a.grant(data.token,data.run,data.account);return send({...grant,metadataMode:a.paidReady(await a.keyHash())?'paid':'free'})}
    if(op==='runner-jobs')return send({jobs:await this.runnerJobs()});
    if(op==='runner-result')return send(this.runnerResult(data));
    if(op==='owner-replay'){
     const member=await a.info(data.token);
     if(!member?.admin||member.account!==a.owner())return new Response(null,{status:403});
     return send(this.ownerReplay(data));
    }
    if(op==='investigate-match'){await a.admin(data.token,'view');return send(await this.investigateMatch(data.matchId));}
    if(op==='admin'){const action=data.action;const d=await a.admin(data.token,['auto-settings','auto-player','auto-metadata-settings','history-recovery-start','history-recovery-pause','auto-force'].includes(action)?'view':action,data.data);if(action==='auto-force')return send(await this.forceAutoCycle());if(action==='history-recovery-start'||action==='history-recovery-pause')this.setHistoryRecovery(action==='history-recovery-start');if(action==='auto-settings')this.auto.setEnabled(data.data?.enabled===true);if(action==='auto-metadata-settings')this.sql.exec('INSERT INTO auto_metadata_settings VALUES(1,?) ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled',data.data?.enabled===true?1:0);if(action==='auto-player'){if(typeof data.data?.enabled!=='boolean')throw Error('invalid-auto-player');this.auto.setPlayer(data.data.account,data.data.enabled,'admin',data.data.confirmed===true)}if(action==='remove'){this.auto.remove(data.data.account);this.sql.exec('DELETE FROM auto_player_summary WHERE account=?',data.data.account);this.sql.exec('DELETE FROM portal_usage WHERE account=?',data.data.account)}const day=Math.floor(Date.now()/DAY);const paidDaily=this.sql.exec('SELECT day,SUM(count) AS calls FROM paid_calls WHERE day>=? GROUP BY day ORDER BY day',day-13).toArray();return send({...d,release:RELEASE,frontendRef:this.env.PRIVATE_ASSET_REF||null,paidDaily,usage:this.usageReport(),auto:{...this.auto.admin(),playerCoverage:this.playerCoverage(),runner:this.runnerReport(),progress:this.cycleProgress(),metadata:this.metadataAdmin(),historyRecovery:this.historyRecoveryReport()},freePausedUntil:Number(this.state(1).until)||0,paidPausedUntil:Number(this.state(2).until)||0})}
    if(op==='auto-preference'||op==='auto-delta'){const member=await a.info(data.token);if(!member)return new Response(null,{status:403});if(op==='auto-preference'){const current=this.auto.status(member.account);if(data.enabled!==true||current.source!=='player-off')return new Response(null,{status:403});this.auto.setPlayer(member.account,true);return send(this.playerAutoStatus(member.account))}return send({...this.cloud.delta(member.account,data.after),auto:this.playerAutoStatus(member.account)});}
    if(op==='observe-steam'){const member=await a.info(data.token);if(!member)return new Response(null,{status:403});return send(this.cloud.observeSteam(member.account,data.runs));}
    if(['cloud-save','cloud-restore','party-activity'].includes(op)){const member=await a.info(data.token);if(!member)return new Response(null,{status:403});if(op==='cloud-save')return send(this.cloud.save(member.account,data.runs));if(op==='cloud-restore')return send({...this.cloud.restore(member.account,data.after),auto:this.playerAutoStatus(member.account)});// Cache salvage is best effort: an old cache entry must not prevent archive reads.
     try{this.migrateExpired()}catch{console.warn('party-archive: expired cache salvage failed')}
     const page=this.cloud.activity(data.after),keys=page.collectionMissing.map(id=>'/__midway_metadata_beta/v1/match/'+id);
     try{let changed=false;for(let i=0;i<keys.length;i+=20){const batch=keys.slice(i,i+20),cached=this.sql.exec('SELECT key,payload FROM cache WHERE key IN ('+batch.map(()=>'?').join(',')+')',...batch).toArray();if(cached.length){this.ctx.storage.transactionSync(()=>{for(const row of cached){let group;try{group=JSON.parse(row.payload)}catch{continue}if('/__midway_metadata_beta/v1/match/'+group?.matchId===row.key)this.cloud.observe(group)}});changed=true}}if(changed)return send(this.cloud.activity(data.after))}catch{console.warn('party-archive: difficulty cache salvage failed')}return send(page);}
    if(op==='party-compare'){
     const member=await a.info(data.token);
     if(!member)return new Response(null,{status:403});
     if(!Array.isArray(data.players)||(data.group===true?(data.players.length<2||data.players.length>10||!data.players.includes(member.account)):data.players.length!==2)||!data.players.every(validAccount)||new Set(data.players).size!==data.players.length||!Array.isArray(data.matches)||!data.matches.length||data.matches.length>20||!data.matches.every(validMetadataId)||new Set(data.matches).size!==data.matches.length)return new Response(null,{status:400});
     const metrics=['damage','healing','bossDamage','damageTaken','kills','deaths','goldEarned'];
     const result=[];
     for(const matchId of data.matches){
      const group=this.archiveLegacy(matchId);
      if(!group){const archived=this.cloud.archived(matchId).filter(s=>s.decoded===true);if(!archived.some(s=>s.account===member.account))continue;const scores=archived.filter(s=>data.players.includes(s.account)).map(({account,hero,stats})=>({account,hero,stats}));if(data.group===true?scores.length>=2:scores.length===data.players.length)result.push({matchId,scores});continue;}
      const valid=id=>Object.hasOwn(group?.runs||{},id)&&group.runs[id]?.matchId===matchId&&group.runs[id]?.source==='midway-public-metadata'&&group.runs[id]?.metadataIntegrity==='provisional';
      // Requester must have their own decoded scorecard in this same public match.
      if(group?.matchId!==matchId||!valid(member.account))continue;
      const selected=data.players.filter(valid);
      if(data.group===true?selected.length<2:selected.length!==data.players.length)continue;
      const scores=selected.map(id=>{const r=group.runs[id],stats={};for(const k of metrics){const v=r.stats?.[k];if(Number.isFinite(v)&&v>=0)stats[k]=v}return {account:id,hero:typeof r.hero==='string'?r.hero.slice(0,100):'',stats}});
      result.push({matchId,scores});
     }
     return send({matches:result});
    }
    if(op==='test'){
     const member=await a.info(data.token);
     if(!member?.admin)return new Response(null,{status:403});
     if(!validMetadataId(data.matchId))return send({status:'invalid-match'});
     const authMethod=data.authMethod??'bearer';if(!['bearer','query'].includes(authMethod))return send({status:'invalid-auth-method'});
     if(!a.paidReady(await a.keyHash()))return send({status:'paid-disabled'});
     const run=randomToken(),grant=await a.grant(data.token,run,member.account);
     if(!grant.ok)return send({status:'test-denied',reason:grant.reason});
     const result=await this.fetch(new Request('https://metadata.internal/score',{method:'POST',body:JSON.stringify({account:member.account,matchId:data.matchId,session:grant.session,run,requirePaid:true,authMethod})}));
     const x=await result.json();
     return send({status:x.status,reason:x.reason,retryAt:x.retryAt,retryScope:x.retryScope,cached:!!x.cached,paidRequests:x.paidRequests||0,providerDiagnostic:x.providerDiagnostic,authMethod});
    }
   }catch{return new Response(null,{status:403})}
   return new Response(null,{status:404});
  }
  if(path!=='/score')return new Response(null,{status:404});
  return this.score(data,send);
 }
 async repairStoredMetadata(job){
  const {account,match_id:matchId}=job,now=Date.now();if(!this.metadataAllowed(account,matchId,now)||this.inflight.has(matchId))return null;
  const cacheRows=this.sql.exec('SELECT key FROM cache WHERE expires>? AND key IN (?,?)',now,'/__midway_metadata_beta/v1/raw/'+matchId,'/__midway_metadata_beta/v1/locator/'+matchId).toArray();
  if(!cacheRows.length)return null;
  const last=this.sql.exec('SELECT next_at FROM auto_cache_repair WHERE match_id=?',matchId).toArray()[0];
  if(last?.next_at>now)return null;
  this.sql.exec('INSERT INTO auto_cache_repair VALUES(?,?) ON CONFLICT(match_id) DO UPDATE SET next_at=excluded.next_at',matchId,now+CACHE_REPAIR_INTERVAL);
  this.sql.exec('DELETE FROM auto_cache_repair WHERE next_at<?',now-DAY);
  this.inflight.add(matchId);
  try{
   const authorizedAccounts=this.cloud.archived(matchId).map(s=>s.account).filter(id=>this.metadataAllowed(id,matchId));
   const out=await getMetadata({account,matchId,base:'https://metadata.internal',cache:this.cache(),sharedCache:true,redecode:true,reuseLocator:true,locatorOnly:true,lookupOnly:true,retainRaw:true,authorizedAccounts,observeGroup:g=>this.publishScheduledGroup(g),fetchImpl:(url,opts)=>{const u=new URL(url);if(u.hostname==='api.opendota.com'||!this.metadataAllowed(account,matchId))throw Error('cache-only-no-provider');return globalThis.fetch(url,opts)}});
   if(out.status==='decoded'||out.peerRecovered)return this.incompleteScorecard(matchId)?'partial':'complete';
   return null;
  }catch{return null}finally{this.inflight.delete(matchId)}
 }
 async investigateMatch(matchId){
  if(!validMetadataId(matchId))return {status:'invalid-match'};
  if(this.pipelineBusy||this.recoveryBusy||this.inflight.has(matchId))return {status:'busy'};
  const now=Date.now(),job=this.historyRecoveryCoverage(now,matchId)[0];
  if(!job||!this.metadataAllowed(job.account,matchId,now))return {status:'not-eligible',matchId};
  const summary=(status,extra={})=>{const c=this.historyRecoveryCoverage(Date.now(),matchId)[0],rows=this.cloud.archived(matchId).filter(x=>this.metadataAllowed(x.account,matchId));return {status,matchId,missingFields:c?diagnosticFields(c):[],goldEvidence:c?[...(c.gold_absent?['absent']:[]),...(c.gold_invalid?['invalid']:[])]:[],goldFieldNames:[...new Set(rows.flatMap(x=>Array.isArray(x.goldFieldNames)?x.goldFieldNames:[]))].sort().slice(0,24),schemaRecorded:rows.some(x=>Array.isArray(x.goldFieldNames)),attempts:c?.attempts??0,nextAt:c?.next_at??0,lookup:this.lookupEligibility(c),lookupStatus:c?.lookup_status||'',paidRequests:0,...extra}};
  // Recheck already stored evidence first, even during retry delay, without contacting providers.
  this.recoveryBusy=true;
  try{
   const cached=this.archiveLegacy(matchId);
   if(cached?.runs?.[job.account])this.publishScheduledGroup(cached);
   if(!this.incompleteScorecard(matchId)){this.recordHistoryDiagnostic(matchId,{status:'decoded',reason:'cache-hit'});return summary('complete-from-cache');}
   const authorizedAccounts=this.cloud.archived(matchId).map(s=>s.account).filter(id=>this.metadataAllowed(id,matchId,now));
   let raw;
   try{raw=await getMetadata({account:job.account,matchId,base:'https://metadata.internal',cache:this.cache(),sharedCache:true,redecode:true,cacheOnly:true,authorizedAccounts,observeGroup:g=>this.publishScheduledGroup(g),fetchImpl:()=>{throw Error('cache-only-no-network')}})}catch{raw={status:'raw-cache-invalid'}}
   if(raw.status==='decoded'||raw.peerRecovered){
    const done=!this.incompleteScorecard(matchId);
    this.recordHistoryDiagnostic(matchId,{status:'decoded',reason:done?'raw-cache-recovered':'raw-cache-incomplete'});
    return summary(done?'complete-from-cache':'decoded-incomplete',{source:'raw-cache'});
   }
  }finally{this.recoveryBusy=false}
  this.recoveryBusy=true;try{const stored=await this.repairStoredMetadata(job);if(stored==='complete'){this.sql.exec("INSERT INTO auto_metadata_jobs VALUES(?,?,0,'done') ON CONFLICT(match_id) DO UPDATE SET next_at=0,status='done'",matchId,job.attempts);this.recordHistoryDiagnostic(matchId,{status:'decoded',reason:'stored-metadata-recovered'});return summary('complete-from-cache',{source:'stored-locator'});}if(stored==='partial')return summary('decoded-incomplete',{source:'stored-locator'});}finally{this.recoveryBusy=false}
  if(job.attempts>=AUTO_META_ATTEMPTS||job.job_status==='unavailable')return summary('retry-limit');
  if(job.next_at>now&&!this.lookupEligibility(job,now).eligible)return summary('waiting-for-retry');
  const report=await this.recoverScheduledMetadata(now,false,false,()=>{},job);
  return summary(!this.incompleteScorecard(matchId)?'recovered':report.lastResult||report.status,{paidRequests:report.paidRequests||0,reason:report.lastReason||null,providerDiagnostic:report.providerDiagnostic||null});
 }
 async alternateLocator(account,matchId,match,allowed){
  if(!this.metadataAllowed(account,matchId))return {reason:'not-authorized'};
  const reserved=this.ctx.storage.transactionSync(()=>{
   const budget=reserveBudget(this.state(3),Date.now(),1,{minute:5,day:100,month:2000});
   if(budget.allowed)this.saveState(budget.state,3);
   return budget.allowed;
  });
  if(!reserved)return {reason:'stratz-paused'};
  const result=await readStratz(matchId,this.env.STRATZ_API_TOKEN);
  if(['stratz-auth','stratz-limit','stratz-query-error'].includes(result.reason)){
   const state=this.state(3);
   this.saveState({...state,until:Math.max(state.until||0,Date.now()+HOUR)},3);
  }
  if(!this.metadataAllowed(account,matchId))return {reason:'not-authorized'};
  return match===null?result:supplementMatch(match,result,allowed);
 }
 async score(data,send,scheduled=false,lookupOnly=false){
  lookupOnly=scheduled&&lookupOnly===true;
  const {account,matchId,session,run,requirePaid}=data;
  const queryProbe=!scheduled&&requirePaid===true&&data.authMethod==='query';
  if(queryProbe&&account!==this.access.owner())return send({status:'metadata-unavailable',reason:'not-authorized'});
  if(scheduled?!this.metadataAllowed(account,matchId):this.env.PRIVATE_BETA==='1'&&!this.access.active(account,session,run))return send({status:'metadata-unavailable',reason:'not-authorized'});
  const keyHash=await this.access.keyHash(),paid=this.access.paidReady(keyHash)&&(scheduled?this.metadataAllowed(account,matchId):this.access.active(account,session,run));
  if(requirePaid&&!paid)return send({status:'paid-disabled'});
  if(!validMetadataId(matchId)||typeof account!=='string'||!/^[1-9]\d{0,9}$/.test(account)||Number(account)>=4294967295)return send({status:'metadata-unavailable',reason:'invalid-request'});
  if(data.recovery===true){if(this.env.PRIVATE_BETA!=='1')return send({status:'metadata-unavailable',reason:'not-authorized'});this.archiveLegacy(matchId);const scores=this.cloud.archived(matchId).filter(s=>s.decoded===true);if(scores.some(s=>s.account===account)&&scores.length>=2&&scores.some(s=>validDifficulty(s.difficulty)))return send({status:'archived',cached:true,paidRequests:0});}
  if(this.inflight.has(matchId))return send({status:scheduled?'metadata-busy':'locator-pending'});
  if(data.turbo===true&&this.inflight.size>=3)return send({status:'metadata-busy'});
  this.inflight.add(matchId);
  let retryAt=0,pauseReason='',retryScope='',paidRequests=0,providerDiagnostic='';
  const upstreamFetch=async(url,opts)=>{
    const u=new URL(url);
    if(u.hostname==='api.opendota.com'){
     if(u.protocol!=='https:'||u.username||u.password||u.searchParams.has('api_key'))throw Error('invalid-request');
     if((opts.method||'GET')!=='GET'||u.pathname!=='/api/matches/'+matchId)throw Error('invalid-request');
     if(scheduled&&paidRequests>=1)throw Error('free-budget-paused');
     const r=this.reserve(1,paid,account,session,run,keyHash,scheduled?matchId:null);
     if(!r.allowed){retryAt=r.retryAt;pauseReason=r.reason||'internal-budget';retryScope=r.retryScope||'';throw Error('free-budget-paused')}
     // The secret is attached only after atomic quota reservation to the fixed HTTPS API origin.
     const headers=new Headers(opts.headers);
     if(paid){if(queryProbe)u.searchParams.set('api_key',this.env.OPENDOTA_API_KEY.trim());else headers.set('Authorization','Bearer '+this.env.OPENDOTA_API_KEY.trim());paidRequests++;}
     const response=await globalThis.fetch(u.href,{...opts,headers,redirect:'manual'});
     if(response.status===400){providerDiagnostic=await classifyOpenDota400(response);if(paid&&['invalid-key-format','key-invalid-or-revoked'].includes(providerDiagnostic))this.access.disablePaid();}
     if(paid&&[401,403].includes(response.status)){this.access.disablePaid();}
     if(response.status===429){retryAt=rateLimitUntil(response.headers,Date.now());pauseReason='provider-rate-limit';this.cooldown(retryAt,paid)}
     return response;
    }
    return globalThis.fetch(url,opts);
   };
  try{
   if(queryProbe){
    // Explicit owner-only credential comparison: exactly one GET, no cache, no parse or Valve request.
    const response=await upstreamFetch('https://api.opendota.com/api/matches/'+matchId+'?meta=true',{method:'GET',signal:AbortSignal.timeout(24000)});
    if(response.status===429)throw Error('upstream-rate-limit');
    if(response.body)try{await response.body.cancel()}catch{}
    return send({status:response.ok?'auth-probe-accepted':'metadata-unavailable',reason:response.ok?undefined:'opendota-upstream-http-'+response.status,providerDiagnostic:providerDiagnostic||undefined,metadataMode:'paid',paidRequests});
   }
   const cache=this.cache();
   if(scheduled||data.recovery===true){
    // Only bypass an incomplete shared scorecard.
    const read=cache.match;
    cache.match=async key=>{
     if(scheduled&&data.refreshSource===true&&new URL(key.url).pathname.endsWith('/locator/'+matchId))return undefined;
     const hit=await read(key);
     if(hit&&new URL(key.url).pathname.endsWith('/match/'+matchId)){
      const scores=this.cloud.archived(matchId);
      if((new Set(scores.filter(s=>s.decoded===true&&validDifficulty(s.difficulty)).map(s=>s.difficulty)).size!==1)||(scheduled&&this.incompleteScorecard(matchId)))return undefined;
     }
     return hit;
    };
   }
   // Only the server's trusted archive can authorize alternate participants in scheduled recovery.
    const authorizedAccounts=scheduled?this.cloud.archived(matchId).map(s=>s.account).filter(id=>this.metadataAllowed(id,matchId)):[];
    const result=await getMetadata({account,matchId,base:'https://metadata.internal',cache,sharedCache:true,reuseLocator:scheduled,retainRaw:scheduled,lookupOnly,authorizedAccounts,
    alternateLookup:scheduled&&!lookupOnly&&this.env.STRATZ_API_TOKEN?.trim()
     ?(match,allowed)=>this.alternateLocator(account,matchId,match,allowed):undefined,
    observeInventory:scheduled?info=>{
     if(!authorizedAccounts.includes(info.account)||!this.metadataAllowed(info.account,matchId))return;
     try{this.cloud.repairInventory(info)}catch{console.warn('scheduled inventory repair failed')}
    }:undefined,
    observeDuration:scheduled?info=>{
     try{this.cloud.repairDuration(info,id=>authorizedAccounts.includes(id)&&this.metadataAllowed(id,matchId))}
     catch{console.warn('scheduled duration repair failed')}
    }:undefined,observeGroup:group=>{if(this.env.PRIVATE_BETA==='1'&&this.metadataEnabled())this.publishScheduledGroup(group);else this.ctx.storage.transactionSync(()=>this.cloud.observe(group))},fetchImpl:upstreamFetch});
   if(result.cached)this.access.saved();return send({...result,metadataMode:paid?'paid':'free',paidRequests});
  }catch(e){
   if(['free-budget-paused','upstream-rate-limit'].includes(e?.message))return send({...pause(retryAt||Date.now()+HOUR),reason:pauseReason||'provider-rate-limit',retryScope:retryScope||undefined,metadataMode:paid?'paid':'free',paidRequests});
   // Stable diagnostic code only, no raw exception messages or URLs.
   const reason=/^(?:(?:opendota|locator|parse-request|valve-download|valve-body|decompress|scorecard)-(?:failed|type-error|timeout|size-limit|empty-response|unknown-compression|zstd-unavailable|match-identity-or-mode|invalid-locator|parse-job-not-returned|upstream-http-\d{3}|metadata-http-\d{3})|valve-http-\d{3}|parse-job-not-returned|decoded-identity-mismatch|scorecard-too-large|invalid-request)$/.test(e?.message||'')?e.message:'download-or-decode-failed';
   return send({status:'metadata-unavailable',reason,providerDiagnostic:providerDiagnostic||undefined,metadataMode:paid?'paid':'free',paidRequests});
  }finally{this.inflight.delete(matchId)}
 }
}
export async function freeMetadataProvider(env,args){
 const stub=env.FREE_METADATA.get(env.FREE_METADATA.idFromName('free-metadata-v1'));
 const r=await stub.fetch('https://metadata.internal/score',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:args.account,matchId:args.matchId,session:args.session,run:args.run,requirePaid:args.requirePaid===true,turbo:args.turbo===true,recovery:args.recovery===true})});
 if(!r.ok)throw Error('free-storage-unavailable');return r.json();
}
