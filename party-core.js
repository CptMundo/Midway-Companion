/* Friends-first analytics. No network or storage. All inputs are voluntary snapshots. */
(function(root){
'use strict';
const finite=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const id=v=>typeof v==='string'&&/^\d{1,20}$/.test(v);
const text=(v,n=100)=>typeof v==='string'?v.slice(0,n):'';
const uniq=xs=>[...new Set(xs)];
const sources=new Set(['steam-history','steam-sequence','midway-public-metadata','midway-replay']);
const metricKeys=['damage','healing','bossDamage','damageTaken','kills','deaths','goldEarned'];
function cleanRun(r){
 if(!r||!id(r.matchId)||!sources.has(r.source)||(r.source==='midway-public-metadata'&&(r.metadataIntegrity!=='provisional'||!['http','https'].includes(r.metadataTransport)))||!text(r.hero)||!Number.isFinite(Date.parse(r.date))||!['win','loss','unknown'].includes(r.result))return null;
 const replay=r.source==='midway-replay'||r.source==='midway-public-metadata'&&r.metadataIntegrity==='provisional',detailed=r.source!=='steam-history';
 const stats={};if(replay)for(const k of metricKeys)if(finite(r.stats?.[k]))stats[k]=r.stats[k];
 const arr=(a,max=100)=>Array.isArray(a)?a.slice(0,max).map(v=>text(v,160)).filter(Boolean):[];
 return {matchId:r.matchId,hero:text(r.hero),date:new Date(r.date).toISOString(),source:r.source,...(r.source==='midway-public-metadata'?{metadataIntegrity:'provisional',metadataTransport:r.metadataTransport==='https'?'https':'http'}:{}),result:detailed?r.result:'unknown',duration:detailed&&finite(r.duration)?r.duration:null,deaths:detailed&&finite(r.stats?.deaths??r.deaths)?r.stats?.deaths??r.deaths:null,difficulty:replay&&Number.isInteger(r.difficulty)&&r.difficulty>0?r.difficulty:null,stats,souvenirs:replay&&Array.isArray(r.souvenirs)?uniq(arr(r.souvenirs)):null,items:replay&&Array.isArray(r.items)?r.items.slice(0,30).filter(i=>i&&text(i.id)).map(i=>({id:text(i.id,160),souvenir:i.souvenir===true,augments:Array.isArray(i.augments)?i.augments.slice(0,30).filter(a=>a&&text(a.id)).map(a=>({id:text(a.id,160),level:finite(a.level)?a.level:null})):[]})):null};
}
function snapshot(input,alias){
 if(!input||!['midway-steam-runs-v1','midway-party-profile-v1'].includes(input.schema)||!id(input.accountId)||!Array.isArray(input.runs)||input.runs.length>10000)throw Error('Invalid profile snapshot');
 const name=text(alias||input.alias||'Player',48).trim();if(!name)throw Error('Choose a player name');
 const map=new Map(),rank={'steam-history':1,'steam-sequence':2,'midway-public-metadata':3,'midway-replay':4};
 for(const r of input.runs){const v=cleanRun(r);if(!v)throw Error('Invalid match in snapshot');const old=map.get(v.matchId);if(!old||rank[v.source]>=rank[old.source])map.set(v.matchId,v);}
 return {schema:'midway-party-profile-v1',accountId:input.accountId,alias:name,runs:[...map.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))};
}
function summary(rows){
 const confirmed=rows.filter(r=>r.source==='midway-replay'),known=rows.filter(r=>r.result!=='unknown'),wins=known.filter(r=>r.result==='win').length,verifiedWins=confirmed.filter(r=>r.result==='win').length,verifiedKnown=confirmed.filter(r=>r.result!=='unknown').length;
 const difficulty=confirmed.filter(r=>r.result==='win'&&r.difficulty!==null).map(r=>r.difficulty);
 const stats={};for(const k of metricKeys){const values=rows.map(r=>k==='deaths'?r.deaths:r.stats[k]).filter(finite);stats[k]={count:values.length,total:values.length?values.reduce((a,b)=>a+b,0):null,average:values.length?values.reduce((a,b)=>a+b,0)/values.length:null,best:values.length?Math.max(...values):null};}
 return {runs:rows.length,known:known.length,wins,winRate:known.length?wins/known.length*100:null,verified:confirmed.length,verifiedWins,verifiedKnown,bestDifficulty:difficulty.length?Math.max(...difficulty):null,stats};
}
function sharedMatches(profiles){
 const map=new Map();
 for(const p of profiles)for(const r of p.runs){if(!map.has(r.matchId))map.set(r.matchId,[]);map.get(r.matchId).push({alias:p.alias,accountId:p.accountId,run:r});}
 return [...map].filter(([,members])=>members.length>=2).map(([matchId,members])=>{
  const verified=members.filter(m=>m.run.source==='midway-replay'),known=(verified.length?verified:members).map(m=>m.run.result).filter(r=>r!=='unknown');
  const result=known.length&&known.every(r=>r===known[0])?known[0]:'unknown';
  return {matchId,members,result,verified:verified.length>0,date:members[0].run.date,conflict:uniq(known).length>1};
 }).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
}
function buildUsage(rows,hero='all',difficulty='all'){
 const selected=rows.filter(r=>r.source==='midway-replay'&&Array.isArray(r.items)&&(hero==='all'||r.hero===hero)&&(difficulty==='all'||String(r.difficulty)===String(difficulty)));
 const map=new Map();for(const r of selected){const seen=new Set();for(const i of r.items){
  for(const [key,label,kind] of [[i.id,i.id,i.souvenir?'souvenir':'item'],...i.augments.map(a=>[i.id+' / '+a.id,i.id+' / '+a.id,'augment'])]){
   const k=kind+':'+key;if(seen.has(k))continue;seen.add(k);
   const row=map.get(k)||{label,kind,runs:0,wins:0,known:0};row.runs++;if(r.result!=='unknown')row.known++;if(r.result==='win')row.wins++;map.set(k,row);
  }
 }}
 return {sample:selected.length,rows:[...map.values()].sort((a,b)=>b.runs-a.runs||a.label.localeCompare(b.label))};
}
function teamOptions(players,roles){
 // Only observed heroes or explicitly entered unlocked pools, never infer unlocks.
 const required=['Frontline','Boss DPS','Wave clear','Support'],used=new Set(),out=[];
 if(players.length!==4)return {options:[],missing:required};
 function visit(i,chosen,covered){
  if(i===4){out.push({heroes:chosen,covered:[...covered],missing:required.filter(r=>!covered.has(r))});return;}
  const p=players[i],hist=Object.create(null);for(const r of p.runs)hist[r.hero]=(hist[r.hero]||0)+1;
  const pool=uniq(p.pool?.length?p.pool:Object.keys(hist)).filter(h=>roles[h]).sort((a,b)=>(hist[b]||0)-(hist[a]||0)||a.localeCompare(b)).slice(0,8);
  for(const hero of pool){if(used.has(hero))continue;used.add(hero);const next=new Set([...covered,...roles[hero]]);visit(i+1,[...chosen,{alias:p.alias,hero,runs:hist[hero]||0,roles:roles[hero]}],next);used.delete(hero);}
 }
 visit(0,[],new Set());
 return {options:out.sort((a,b)=>b.covered.length-a.covered.length||b.heroes.reduce((s,h)=>s+h.runs,0)-a.heroes.reduce((s,h)=>s+h.runs,0)).slice(0,3),missing:required};
}
function frequentTeammates(rows,self){
 const groups=new Map(),seen=new Set();
 for(const r of rows||[]){if(!id(r.matchId)||seen.has(r.matchId))continue;seen.add(r.matchId);
  const unique=new Set();for(const v of Array.isArray(r.teammates)?r.teammates:[]){if(!v||!id(v.id)||Number(v.id)<=0||Number(v.id)>=4294967295||v.id===self||unique.has(v.id))continue;unique.add(v.id);
  const x=groups.get(v.id)||{id:v.id,runs:0,wins:0,losses:0,verified:0,matches:[]};x.runs++;if(r.result==='win')x.wins++;if(r.result==='loss')x.losses++;if(r.source==='midway-replay'&&r.result!=='unknown')x.verified++;x.matches.push({matchId:r.matchId,date:r.date,hero:text(v.hero),result:r.result});groups.set(v.id,x);}
 }
 return [...groups.values()].map(x=>({...x,known:x.wins+x.losses,winRate:x.wins+x.losses?100*x.wins/(x.wins+x.losses):null})).sort((a,b)=>b.runs-a.runs||a.id.localeCompare(b.id));
}
// Equal sample: a metric is included only when both selected players have it in the same match.
function versus(matches,players){
 const valid=Array.isArray(players)&&players.length===2&&players[0]!==players[1],seen=new Set(),rows=[];
 if(valid)for(const m of Array.isArray(matches)?matches:[]){
  if(!id(m?.matchId)||seen.has(m.matchId)||!Array.isArray(m.scores)||m.scores.length!==2)continue;
  const scores=players.map(p=>m.scores.find(s=>s?.account===p));
  if(scores.some(s=>!s))continue;seen.add(m.matchId);rows.push(scores);
 }
 const metrics={};for(const k of metricKeys){const pairs=rows.map(r=>r.map(s=>s.stats?.[k])).filter(p=>p.every(finite));const total=[0,0],best=[null,null],ahead=[0,0];let ties=0;
  for(const pair of pairs){for(let i=0;i<2;i++){total[i]+=pair[i];best[i]=best[i]===null?pair[i]:Math.max(best[i],pair[i]);}if(pair[0]===pair[1])ties++;else ahead[pair[0]>pair[1]?0:1]++;}
  metrics[k]={count:pairs.length,total:pairs.length?total:[null,null],average:pairs.length?total.map(v=>v/pairs.length):[null,null],best,ahead,ties};
 }
 return {matches:rows.length,metrics};
}
// Rank by measured average, using only cached runs with at least two roster members.
function leaderboard(matches,players,min=3,mode='average'){
 const field=mode==='best'?'best':'average';
 const allowed=new Set(players),seen=new Set(),values=new Map(players.map(p=>[p,{runs:0,metrics:Object.fromEntries(metricKeys.map(k=>[k,[]])),records:{}}]));
 for(const m of matches||[]){
  if(!id(m?.matchId)||seen.has(m.matchId)||!Array.isArray(m.scores))continue;
  const unique=new Map();for(const s of m.scores)if(allowed.has(s?.account)&&!unique.has(s.account))unique.set(s.account,s);
  if(unique.size<2)continue;seen.add(m.matchId);
  for(const [p,s] of unique){const a=values.get(p);a.runs++;for(const k of metricKeys)if(finite(s.stats?.[k])){const v=s.stats[k],hero=text(s.hero,100),prev=a.records[k];a.metrics[k].push(v);if(!prev||v>prev.value||(v===prev.value&&hero&&!prev.hero))a.records[k]={value:v,hero,matchId:m.matchId};}}
 }
 const metrics={};
 for(const k of metricKeys){
  const eligible=[],unranked=[];for(const [account,p] of values){const v=p.metrics[k],total=v.reduce((a,b)=>a+b,0),r={account,count:v.length,average:v.length?total/v.length:null,best:v.length?Math.max(...v):null,bestHero:p.records[k]?.hero||null,bestMatchId:p.records[k]?.matchId||null,total:v.length?total:null};(v.length>=(field==='best'?1:min)?eligible:unranked).push(r);}
  eligible.sort((a,b)=>b[field]-a[field]||a.account.localeCompare(b.account));let rank=0;for(let i=0;i<eligible.length;i++){if(i===0||eligible[i][field]!==eligible[i-1][field])rank=i+1;eligible[i].rank=rank;}
  metrics[k]={ranked:eligible,unranked};
 }
 return {matches:seen.size,players:[...values].map(([account,v])=>({account,runs:v.runs})),metrics};
}
root.MidwayPartyCore={snapshot,summary,sharedMatches,buildUsage,teamOptions,frequentTeammates,versus,leaderboard};
})(globalThis);
