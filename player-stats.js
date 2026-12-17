/* Pure analytics for the player's imported event matches. No network or storage. */
(function(root){
'use strict';
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const n=(r,k)=>k==='damage'?(r.stats?.damage??r.archivedDamage):k==='duration'?r.duration:k==='deaths'?(r.stats?.deaths??r.deaths):r.stats?.[k];
const keys=['damage','healing','bossDamage','damageTaken','kills','deaths','goldEarned','duration'];
function summarize(rows){
 const runs=rows.length,wins=rows.filter(r=>r.result==='win').length,losses=rows.filter(r=>r.result==='loss').length,known=wins+losses;
 const metrics={};for(const k of keys){const values=rows.map(r=>n(r,k)).filter(finite);metrics[k]={count:values.length,total:values.length?values.reduce((a,b)=>a+b,0):null,average:values.length?values.reduce((a,b)=>a+b,0)/values.length:null,best:values.length?Math.max(...values):null}}
 return {runs,wins,losses,unknown:runs-known,winRate:known?wins/known*100:null,metrics};
}
function group(rows,key){const m=new Map();for(const r of rows){const k=r[key]??null;if(!m.has(k))m.set(k,[]);m.get(k).push(r)}return [...m].map(([key,rs])=>({key,...summarize(rs)})).sort((a,b)=>b.runs-a.runs||String(a.key).localeCompare(String(b.key)))}
function trend(rows,key){return [...rows].sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)||String(a.matchId).localeCompare(String(b.matchId))).map((r,i)=>({index:i+1,matchId:r.matchId,date:r.date,hero:r.hero,result:r.result,value:key==='winRate'?null:n(r,key)})).map((p,i,all)=>{if(key==='runs')return {...p,value:i+1};if(key!=='winRate')return {...p,value:finite(p.value)?p.value:null};const known=all.slice(0,i+1).filter(x=>x.result==='win'||x.result==='loss');return {...p,value:known.length?known.filter(x=>x.result==='win').length/known.length*100:null}})}
// Release switch only. Keep collecting and backing up every score while coverage is incomplete.
root.MidwayStats={summarize,group,trend,keys,showCombat:false};
})(globalThis);
