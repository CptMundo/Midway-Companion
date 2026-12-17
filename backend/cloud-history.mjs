import '../replay-parser.js';
// Account-bound backups and server-observed shared scorecards. No upstream requests.
import {validAccount} from './private-auth.mjs';
const rank={'steam-history':1,'steam-sequence':2,'midway-public-metadata':3,'midway-replay':4};
const mid=id=>typeof id==='string'&&/^[1-9]\d{0,19}$/.test(id);
export const validDifficulty=v=>Number.isSafeInteger(v)&&v>=1&&v<=100;
export const metrics=['damage','healing','bossDamage','damageTaken','kills','deaths','goldEarned'];
const knownNumber=v=>Number.isFinite(v)&&v>=0;
const eventSource=r=>r?.source==='midway-public-metadata'||r?.source==='midway-replay';
// Preserve known values when a newer or higher-priority event scorecard is partial. Steam is not a source of event metrics.
export function mergeEventFields(best,other){
 const fields={};
 if(other&&other.hero===best.hero&&Date.parse(other.date)===Date.parse(best.date)){
  if(!best.itemIds?.length&&other.itemIds?.length)fields.itemIds=other.itemIds;
  if(best.archivedDamage==null&&knownNumber(other.archivedDamage))fields.archivedDamage=other.archivedDamage;
  const carried=globalThis.MidwayReplay?.collectionItems?.(other)||[];
  if(carried.length){
   const ids=new Set((globalThis.MidwayReplay.collectionItems(best)||[]).map(i=>i.id));
   if(carried.some(i=>!ids.has(i.id)))fields.archivedItems=[...new Set([...(Array.isArray(best.archivedItems)?best.archivedItems:[]),...carried.map(i=>i.id)])];
  }
 }
 if(eventSource(best)&&eventSource(other)){
  const stats={...other.stats,...best.stats};for(const [k,v] of Object.entries(other.stats||{}))if(!knownNumber(stats[k])&&knownNumber(v))stats[k]=v;fields.stats=stats;
  for(const k of ['items','souvenirs','augments','abilities','rounds'])if(!Array.isArray(best[k])&&Array.isArray(other[k]))fields[k]=other[k];
  if(!validDifficulty(best.difficulty)&&validDifficulty(other.difficulty))fields.difficulty=other.difficulty;
 }
 for(const k of ['duration','deaths'])if(!knownNumber(best[k])&&knownNumber(other?.[k]))fields[k]=other[k];
 return fields;
}
const collectionId=id=>typeof id==='string'&&/^item_[a-z0-9_]{1,100}$/.test(id);
function finalItems(r,old){
 const values=globalThis.MidwayReplay.collectionItems({itemIds:r.itemIds}).map(x=>x.id);
 return [...new Set([...(old?.finalItems||[]),...values])];
}
function collectionEvidence(r,prior){
 if(!Array.isArray(r.items))return prior?.collection??null;
 const antiques=new Set(prior?.collection?.antiques||[]),souvenirs=new Set(prior?.collection?.souvenirs||[]);
 for(const item of r.items.slice(0,100)){if(!collectionId(item?.id))continue;if(item.souvenir===true||item.id.startsWith("item_dark_carnival_relic_"))souvenirs.add(item.id);else if(item.souvenir===false)antiques.add(item.id)}
 for(const id of Array.isArray(r.souvenirs)?r.souvenirs.slice(0,100):[])if(collectionId(id))souvenirs.add(id);
 return {antiques:[...antiques].sort().slice(0,100),souvenirs:[...souvenirs].sort().slice(0,100)};
}
const size=s=>new TextEncoder().encode(s).length;
export function validBackupRun(r){
 return !!(r&&mid(r.matchId)&&Object.hasOwn(rank,r.source)&&typeof r.hero==='string'&&r.hero.length<=100&&['win','loss','unknown'].includes(r.result)&&Number.isFinite(Date.parse(r.date))&&Array.isArray(r.itemIds)&&r.itemIds.length<=100&&r.itemIds.every(Number.isSafeInteger)&&((r.source==='steam-history'&&r.classification==='event-history-lobby-12-four-player')||(r.source==='steam-sequence'&&r.classification==='event-19-lobby-12-four-player')||(r.classification==='dark-carnival-metadata'&&(r.source==='midway-replay'||r.source==='midway-public-metadata'&&r.metadataIntegrity==='provisional'&&['http','https'].includes(r.metadataTransport))))&&size(JSON.stringify(r))<=512000);
}
export function mergeBackupRun(old,r){
 if(!old)return r;
 const prefer=rank[r.source]>=rank[old.source],best=prefer?r:old,other=prefer?old:r;
 const peers=new Map();
 for(const p of [...(Array.isArray(other.teammates)?other.teammates:[]),...(Array.isArray(best.teammates)?best.teammates:[])])if(validAccount(p?.id))peers.set(p.id,p);
 const a=Array.isArray(best.teamHeroes)?best.teamHeroes:[],b=Array.isArray(other.teamHeroes)?other.teamHeroes:[];
 return {...other,...best,...mergeEventFields(best,other),...(best.result==='unknown'&&other.result!=='unknown'?{result:other.result}:{}),...(a.filter(Boolean).length>=b.filter(Boolean).length?{teamHeroes:a}:{teamHeroes:b}),teammates:[...peers.values()].slice(0,3)};
}
export class CloudHistory{
 constructor(ctx,access){this.ctx=ctx;this.sql=ctx.storage.sql;this.access=access;
  this.sql.exec('CREATE TABLE IF NOT EXISTS cloud_runs (account TEXT NOT NULL, match_id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(account,match_id))');
  this.sql.exec('CREATE TABLE IF NOT EXISTS cloud_auto_changes (account TEXT NOT NULL, match_id TEXT NOT NULL, rev INTEGER NOT NULL, PRIMARY KEY(account,match_id))');
  this.sql.exec('CREATE INDEX IF NOT EXISTS cloud_auto_rev ON cloud_auto_changes(account,rev)');
  this.sql.exec('CREATE TABLE IF NOT EXISTS party_archive (match_id TEXT NOT NULL, account TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(match_id,account))');
  this.sql.exec('CREATE INDEX IF NOT EXISTS party_archive_account ON party_archive(account,match_id)');
 }
 save(account,runs,auto=false){
  if(!validAccount(account)||!Array.isArray(runs)||runs.length>10||!runs.length||!runs.every(validBackupRun)||new Set(runs.map(r=>r.matchId)).size!==runs.length)throw Error('invalid-cloud-runs');
  return this.ctx.storage.transactionSync(()=>{let count=this.sql.exec('SELECT COUNT(*) AS n FROM cloud_runs WHERE account=?',account).one().n;
   let rev=auto?this.revision(account):0;
   for(const r of runs){const row=this.sql.exec('SELECT payload FROM cloud_runs WHERE account=? AND match_id=?',account,r.matchId).toArray()[0];if(!row&&++count>10000)throw Error('cloud-capacity');
    const payload=JSON.stringify(mergeBackupRun(row?JSON.parse(row.payload):null,r));if(size(payload)>512000)throw Error('cloud-run-too-large');
    if(payload!==row?.payload){this.sql.exec('INSERT INTO cloud_runs VALUES(?,?,?) ON CONFLICT(account,match_id) DO UPDATE SET payload=excluded.payload',account,r.matchId,payload);if(auto)this.sql.exec('INSERT INTO cloud_auto_changes VALUES(?,?,?) ON CONFLICT(account,match_id) DO UPDATE SET rev=excluded.rev',account,r.matchId,++rev);}
   }return {ok:true,count};
  });
 }
 revision(account){return Number(this.sql.exec('SELECT COALESCE(MAX(rev),0) AS n FROM cloud_auto_changes WHERE account=?',account).one().n)}
 delta(account,after=0){
 if(!validAccount(account)||!Number.isSafeInteger(after)||after<0)throw Error('invalid-auto-cursor');
 const rows=this.sql.exec('SELECT c.rev,r.payload FROM cloud_auto_changes c JOIN cloud_runs r ON r.account=c.account AND r.match_id=c.match_id WHERE c.account=? AND c.rev>? ORDER BY c.rev LIMIT 11',account,after).toArray();
 return {account,runs:rows.slice(0,10).map(r=>JSON.parse(r.payload)),revision:rows.length?rows[Math.min(9,rows.length-1)].rev:after,more:rows.length>10};
 }
 restore(account,after=''){
  if(!validAccount(account)||after!==''&&!mid(after))throw Error('invalid-cursor');
  const rows=this.sql.exec('SELECT match_id,payload FROM cloud_runs WHERE account=? AND match_id>? ORDER BY match_id LIMIT 11',account,after).toArray();
  return {account,autoRevision:this.revision(account),runs:rows.slice(0,10).map(r=>JSON.parse(r.payload)),next:rows.length>10?rows[9].match_id:null};
 }
 // Only trusted server-side decoded public scorecards enter the shared archive.
 observe(group){
  if(!mid(group?.matchId)||!group.runs||typeof group.runs!=='object')return;
  for(const [account,r] of Object.entries(group.runs)){
   if(!this.access.member(account)||r?.matchId!==group.matchId||r.source!=='midway-public-metadata'||r.metadataIntegrity!=='provisional'||typeof r.hero!=='string'||!Number.isFinite(Date.parse(r.date)))continue;
   const stats={};for(const k of metrics)if(Number.isFinite(r.stats?.[k])&&r.stats[k]>=0)stats[k]=r.stats[k];
   const old=this.sql.exec('SELECT payload FROM party_archive WHERE match_id=? AND account=?',r.matchId,account).toArray()[0],prior=old?JSON.parse(old.payload):null;
   const payload=JSON.stringify({matchId:r.matchId,account,hero:r.hero.slice(0,100),date:new Date(r.date).toISOString(),result:['win','loss'].includes(r.result)?r.result:prior?.result||'unknown',difficulty:validDifficulty(r.difficulty)?r.difficulty:prior?.difficulty??null,sequence:prior?.sequence||null,duration:knownNumber(r.duration)?r.duration:prior?.duration??null,stats:{...prior?.stats,...stats},...(knownNumber(stats.goldEarned)||knownNumber(prior?.stats?.goldEarned)?{goldEvidence:'present'}:['absent','invalid'].includes(r.goldEvidence)?{goldEvidence:r.goldEvidence}:['absent','invalid'].includes(prior?.goldEvidence)?{goldEvidence:prior.goldEvidence}:{}),...(Array.isArray(r.goldFieldNames)?{goldFieldNames:r.goldFieldNames.filter(k=>typeof k==='string'&&/^[a-zA-Z0-9_]{1,64}$/.test(k)&&/gold/i.test(k)).slice(0,12)}:Array.isArray(prior?.goldFieldNames)?{goldFieldNames:prior.goldFieldNames}:{}),...(r.metadataOrigin==='owner-replay'||prior?.ownerReplay?{ownerReplay:true}:{}),collection:collectionEvidence(r,prior),finalItems:[...new Set([...finalItems(r,prior),...globalThis.MidwayReplay.usedItems({souvenirs:r.souvenirs}).map(i=>i.id)])],decoded:true});
   if(old?.payload!==payload)this.sql.exec('INSERT INTO party_archive VALUES(?,?,?) ON CONFLICT(match_id,account) DO UPDATE SET payload=excluded.payload',r.matchId,account,payload);
  }
 }
 observeSteam(account,runs){
  if(!this.access.member(account)||!Array.isArray(runs)||runs.length>100)throw Error('invalid-steam-observation');
  this.ctx.storage.transactionSync(()=>{for(const r of runs){
   if(!validBackupRun(r)||!['steam-history','steam-sequence'].includes(r.source))continue;
   const players=[{id:account,hero:r.hero},...(Array.isArray(r.teammates)?r.teammates.slice(0,3):[])];
   for(const p of players){if(!this.access.member(p?.id))continue;
    const previous=this.sql.exec('SELECT payload FROM party_archive WHERE match_id=? AND account=?',r.matchId,p.id).toArray()[0];
    const old=previous?JSON.parse(previous.payload):null;
    // A known public Steam participant is activity evidence, never a decoded ranking score.
    const duration=r.source==='steam-sequence'&&knownNumber(r.duration)?r.duration:old?.duration??null;
    const sequence=mid(r.sequence)?r.sequence:old?.sequence||null;
    const next=old&&old.decoded!==false?{...old,duration:knownNumber(old.duration)?old.duration:duration,sequence:old.sequence||sequence,result:old.result==='unknown'?r.result:old.result}:{matchId:r.matchId,account:p.id,hero:typeof p.hero==='string'?p.hero.slice(0,100):old?.hero||'',date:new Date(r.date).toISOString(),result:r.result==='unknown'?old?.result||'unknown':r.result,sequence,duration,stats:{},decoded:false};
    const payload=JSON.stringify({...next,finalItems:p.id===account&&r.source==='steam-sequence'?finalItems(r,old):old?.finalItems||[]});
    if(payload!==previous?.payload)this.sql.exec('INSERT INTO party_archive VALUES(?,?,?) ON CONFLICT(match_id,account) DO UPDATE SET payload=excluded.payload',r.matchId,p.id,payload);
   }
  }});return {ok:true};
 }
 repairInventory({account,matchId,start,heroId,sequence,itemIds}){
  if(!this.access.member(account)||!mid(matchId)||!Number.isSafeInteger(heroId)||heroId<=0||!Number.isSafeInteger(start)||start<=0||!Array.isArray(itemIds)||itemIds.length>9)return false;
  const row=this.sql.exec('SELECT c.payload run,p.payload evidence FROM cloud_runs c JOIN party_archive p ON p.account=c.account AND p.match_id=c.match_id WHERE c.account=? AND c.match_id=?',account,matchId).toArray()[0];
  if(!row)return false;
  const run=JSON.parse(row.run),e=JSON.parse(row.evidence);
  if(!validBackupRun(run)||e.account!==account||e.matchId!==matchId||run.matchId!==matchId||run.heroId!==heroId||run.hero!==e.hero||
     Date.parse(e.date)!==start*1000||Date.parse(run.date)!==start*1000||new Set([run.sequence,e.sequence,sequence].filter(v=>v!=null).map(String)).size>1)return false;
  const found=finalItems({itemIds},e);
  if(!found.length)return false;
  if(found.length!==(e.finalItems||[]).length)this.sql.exec('UPDATE party_archive SET payload=? WHERE match_id=? AND account=?',JSON.stringify({...e,finalItems:found}),matchId,account);
  const ids=[...new Set([...(Array.isArray(run.archivedItems)?run.archivedItems:[]),...found])];
  if(ids.length===(run.archivedItems||[]).length)return false;
  this.save(account,[{...run,archivedItems:ids}],true);return true;
 }
 // This callback receives only match-level fields from a validated provider match.
 repairDuration({matchId,start,duration,sequence},allowed){
  if(!mid(matchId)||!Number.isSafeInteger(start)||start<=0||!Number.isSafeInteger(duration)||duration<=0)return 0;
  let count=0;
  for(const e of this.archived(matchId)){
   if(!allowed(e.account)||e.matchId!==matchId||Date.parse(e.date)!==start*1000)continue;
   const row=this.sql.exec('SELECT payload FROM cloud_runs WHERE account=? AND match_id=?',e.account,matchId).toArray()[0];
   if(!row)continue;
   const run=JSON.parse(row.payload);
   if(!validBackupRun(run)||run.matchId!==matchId||Date.parse(run.date)!==start*1000||knownNumber(run.duration))continue;
   if(knownNumber(e.duration)&&e.duration!==duration)continue;
   if(new Set([e.sequence,run.sequence,sequence].filter(v=>v!=null).map(String)).size>1)continue;
   this.save(e.account,[{...run,duration}],true);count++;
  }
  return count;
 }
 // Only repair existing account-bound runs with that account's trusted server-observed evidence.
 reconcileBasic(account,limit=100){
  if(!this.access.member(account))return 0;
  const rows=this.sql.exec("SELECT c.payload run,p.payload evidence FROM cloud_runs c JOIN party_archive p ON p.account=c.account AND p.match_id=c.match_id WHERE c.account=? AND ((json_extract(c.payload,'$.hero')=json_extract(p.payload,'$.hero') AND julianday(json_extract(c.payload,'$.date'))=julianday(json_extract(p.payload,'$.date')) AND EXISTS(SELECT 1 FROM json_each(p.payload,'$.finalItems') f WHERE f.type='text' AND NOT EXISTS(SELECT 1 FROM json_each(c.payload,'$.archivedItems') a WHERE a.value=f.value))) OR (json_extract(p.payload,'$.decoded')=1 AND json_extract(c.payload,'$.source') IN ('steam-history','steam-sequence') AND json_extract(c.payload,'$.hero')=json_extract(p.payload,'$.hero') AND julianday(json_extract(c.payload,'$.date'))=julianday(json_extract(p.payload,'$.date')) AND ((json_extract(c.payload,'$.archivedDamage') IS NULL AND json_type(p.payload,'$.stats.damage') IN ('integer','real')) OR EXISTS(SELECT 1 FROM json_tree(p.payload,'$.collection') it WHERE it.type='text' AND NOT EXISTS(SELECT 1 FROM json_each(c.payload,'$.archivedItems') own WHERE own.value=it.value)))) OR (COALESCE(json_extract(c.payload,'$.result'),'unknown')='unknown' AND json_extract(p.payload,'$.result') IN ('win','loss')) OR (COALESCE(json_type(c.payload,'$.duration'),'null') NOT IN ('integer','real') AND json_type(p.payload,'$.duration') IN ('integer','real')) OR (json_extract(c.payload,'$.source') IN ('midway-replay','midway-public-metadata') AND json_extract(p.payload,'$.decoded')=1 AND ("+metrics.map(k=>" (COALESCE(json_type(c.payload,'$.stats."+k+"'),'null') NOT IN ('integer','real') AND json_type(p.payload,'$.stats."+k+"') IN ('integer','real'))").join(" OR ")+"))) ORDER BY LENGTH(c.match_id) DESC,c.match_id DESC LIMIT ?",account,limit).toArray();
  const fixes=[];
  for(const row of rows){const run=JSON.parse(row.run),e=JSON.parse(row.evidence);if(!validBackupRun(run)||e.account!==account||e.matchId!==run.matchId)continue;
   const patch={};if(run.result==='unknown'&&['win','loss'].includes(e.result)&&this.outcome(run.matchId).result===e.result){patch.result=e.result;patch.resultBasis='trusted same-match archive';}
   if(!knownNumber(run.duration)&&knownNumber(e.duration))patch.duration=e.duration;
   // Personal metrics require that player's own server-decoded row, never a teammate's.
   if(run.hero===e.hero&&Date.parse(run.date)===Date.parse(e.date)&&(!run.sequence||!e.sequence||String(run.sequence)===String(e.sequence))){
    if(!eventSource(run)&&e.decoded===true&&!knownNumber(run.archivedDamage)&&knownNumber(e.stats?.damage))patch.archivedDamage=e.stats.damage;
    const prior=Array.isArray(run.archivedItems)?run.archivedItems:[];
    const ids=[...new Set([...prior,...(e.finalItems||[]),...globalThis.MidwayReplay.usedItems({archivedItems:e.decoded?[...(e.collection?.antiques||[]),...(e.collection?.souvenirs||[])]:[]}).map(i=>i.id)].filter(collectionId))];
    if(ids.length>prior.length)patch.archivedItems=ids;
   }
   if(eventSource(run)&&e.decoded===true&&run.hero===e.hero&&Date.parse(run.date)===Date.parse(e.date)){
    const additions={};
    for(const k of metrics)if(!knownNumber(run.stats?.[k])&&knownNumber(e.stats?.[k]))additions[k]=e.stats[k];
    if(Object.keys(additions).length)patch.stats={...run.stats,...additions};
    if(knownNumber(additions.goldEarned))patch.goldEvidence='present';
   }
   if(Object.keys(patch).length)fixes.push({...run,...patch});
  }
  for(let i=0;i<fixes.length;i+=10)this.save(account,fixes.slice(i,i+10),true);
  return fixes.length;
 }
 archived(matchId){return this.sql.exec('SELECT account,payload FROM party_archive WHERE match_id=?',matchId).toArray().filter(r=>this.access.member(r.account)).map(r=>JSON.parse(r.payload));}
 outcome(matchId,scores=this.archived(matchId)){
 const decoded=scores.filter(s=>s.decoded===true&&['win','loss'].includes(s.result)),source=decoded.length?decoded:scores;
 const results=[...new Set(source.map(s=>s.result).filter(v=>['win','loss'].includes(v)))],levels=[...new Set(scores.filter(s=>s.decoded===true&&validDifficulty(s.difficulty)).map(s=>s.difficulty))];
 return {result:results.length===1?results[0]:'unknown',difficulty:levels.length===1?levels[0]:null};
 }
 activity(after=''){
  if(after!==''&&!mid(after))throw Error('invalid-cursor');
  const ids=this.sql.exec('SELECT DISTINCT match_id FROM party_archive WHERE match_id>? ORDER BY match_id LIMIT 101',after).toArray();
  // One bounded membership join replaces hundreds of per-match/member SQLite lookups.
  const page=ids.slice(0,100),matches=[],collections=new Map(),collectionMissing=[];if(!page.length)return {matches,collections:after===''?[this.access.member(this.access.owner()),...this.sql.exec('SELECT account,label FROM members').toArray()].filter(Boolean).map(m=>({account:m.account,label:m.label,tracked:0,decoded:0,antiques:[],souvenirs:[]})):[],collectionMissing,next:null};
  const owner=this.access.owner()||'',rows=this.sql.exec("SELECT p.match_id,p.account,p.payload,CASE WHEN p.account=? THEN 'Owner' ELSE m.label END AS label FROM party_archive p LEFT JOIN members m ON m.account=p.account WHERE p.match_id>? AND p.match_id<=? AND (p.account=? OR m.account IS NOT NULL) ORDER BY p.match_id,p.account",owner,after,page.at(-1).match_id,owner).toArray();
  const groups=new Map();for(const row of rows){let score;try{score=JSON.parse(row.payload)}catch{continue}if(!score||score.matchId!==row.match_id||score.account!==row.account||!Number.isFinite(Date.parse(score.date)))continue;const group=groups.get(row.match_id)||[];group.push({...score,label:row.label});groups.set(row.match_id,group)}
  // Aggregate server-observed final inventories and decoded collection evidence, including solo matches, without exposing solo match histories.
  for(const {match_id:id} of page){const scores=groups.get(id)||[];
   if(scores.some(s=>s.decoded!==true||!s.collection||!validDifficulty(s.difficulty)))collectionMissing.push(id);
   const outcome=this.outcome(id,scores);
   const usage=s=>globalThis.MidwayReplay.collectionItems({archivedItems:[...(s.finalItems||[]),...(s.collection?.antiques||[]),...(s.collection?.souvenirs||[])]}).map(i=>i.id);
   for(const s of scores){let v=collections.get(s.account);if(!v){v={account:s.account,label:s.label,tracked:0,decoded:0,antiques:new Set(),souvenirs:new Set()};collections.set(s.account,v)}
    v.tracked++;if(s.decoded===true&&s.collection)v.decoded++;
    if(outcome.result==='win')for(const item of usage(s))v[item.startsWith('item_dark_carnival_relic_')?'souvenirs':'antiques'].add(item);
   }
   if(scores.length<2)continue;matches.push({matchId:id,date:scores[0].date,...outcome,scores:scores.map(({collection,finalItems,...s})=>({...s,used:usage({collection,finalItems})}))});
  }
  // Include invited accounts without observed matches on the first page.
  if(after===''){for(const m of [this.access.member(owner),...this.sql.exec('SELECT account,label FROM members').toArray()].filter(Boolean)){if(!collections.has(m.account))collections.set(m.account,{account:m.account,label:m.label,tracked:0,decoded:0,antiques:new Set(),souvenirs:new Set()})}}
  return {matches,collections:[...collections.values()].map(v=>({...v,antiques:[...v.antiques],souvenirs:[...v.souvenirs]})),collectionMissing,next:ids.length>100?page.at(-1).match_id:null};
 }
}
