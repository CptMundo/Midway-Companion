import assert from 'node:assert/strict';
import '../party-core.js';
const C=globalThis.MidwayPartyCore;
const run=(id,hero,source,result='win',extra={})=>({matchId:id,hero,source,result,date:'2026-12-10T12:00:00Z',...extra});
const profile=(accountId,alias,runs)=>C.snapshot({schema:'midway-steam-runs-v1',accountId,alias,runs});
const a=profile('1','A',[run('100','Axe','steam-history','win',{stats:{damage:999}}),run('100','Axe','midway-replay','win',{difficulty:4,stats:{damage:500,deaths:2},items:[{id:'axe_item',augments:[{id:'a',level:2},{id:'a',level:2}]}]}),run('101','Axe','steam-history','win')]);
const b=profile('2','B',[run('100','Lina','steam-sequence','loss',{deaths:3,stats:{damage:999}})]);
assert.equal(a.runs.length,2);assert.equal(C.summary(a.runs).known,1);assert.equal(C.summary(a.runs).bestDifficulty,4);assert.equal(C.summary(b.runs).stats.damage.total,null);
const shared=C.sharedMatches([a,b]);assert.equal(shared.length,1);assert.equal(shared[0].result,'win');assert.equal(shared[0].verified,true);
const build=C.buildUsage(a.runs,'Axe','4');assert.equal(build.sample,1);assert.equal(build.rows.length,2);assert.ok(build.rows.every(r=>r.runs===1));
assert.equal(C.buildUsage(a.runs,'Lina').sample,0);
const c=profile('3','C',[run('101','Sniper','steam-history')]),d=profile('4','D',[run('102','Dazzle','steam-history')]);
const teams=C.teamOptions([a,b,c,d],{Axe:['Frontline'],Lina:['Wave clear'],Sniper:['Boss DPS'],Dazzle:['Support']}).options;
assert.equal(teams[0].covered.length,4);assert.equal(new Set(teams[0].heroes.map(h=>h.hero)).size,4);
assert.throws(()=>profile('x','Bad',[]));
assert.throws(()=>profile('1','Bad',[run('100','Axe','fake')]));
assert.deepEqual(C.snapshot(a),a);
console.log('Party snapshots, coverage, unique shared matches, verified builds and role coverage passed.');

{const rows=[{matchId:'1',result:'win',source:'steam-sequence',teammates:[{id:'2',hero:'Axe'},{id:'2',hero:'Axe'},{id:'4294967295'},{id:'1'}]},{matchId:'2',result:'unknown',source:'steam-history',teammates:[{id:'2'}]}];const peers=globalThis.MidwayPartyCore.frequentTeammates(rows,'1');assert.equal(peers.length,1);assert.equal(peers[0].runs,2);assert.equal(peers[0].known,1);assert.equal(peers[0].winRate,100);}

{const m=[{matchId:'101',scores:[{account:'1',stats:{damage:100,deaths:3}},{account:'2',stats:{damage:200,deaths:1}}]},{matchId:'102',scores:[{account:'2',stats:{damage:50,healing:10}},{account:'1',stats:{damage:100}}]}];const v=C.versus([...m,m[0],{matchId:'103',scores:[{account:'3',stats:{damage:100}},{account:'2',stats:{damage:1}}]}],['1','2']);assert.equal(v.matches,2);assert.deepEqual(v.metrics.damage.average,[100,125]);assert.deepEqual(v.metrics.damage.ahead,[1,1]);assert.equal(v.metrics.healing.count,0);assert.deepEqual(v.metrics.healing.total,[null,null]);assert.deepEqual(v.metrics.deaths.best,[3,1]);}

{const rows=[1,2,3].map(i=>({matchId:String(200+i),scores:[{account:'1',stats:{damage:100,healing:0}},{account:'2',stats:{damage:200}},{account:'3',stats:{damage:200,healing:20}}]}));rows.push({matchId:'204',scores:[{account:'1',stats:{damage:100}},{account:'3',stats:{damage:200}},{account:'99',stats:{damage:900}}]},{matchId:'205',scores:[{account:'4',stats:{damage:999}}]},rows[0]);const v=C.leaderboard(rows,['1','2','3','4']);assert.equal(v.matches,4);assert.deepEqual(v.metrics.damage.ranked.map(r=>[r.account,r.rank,r.count]),[['2',1,3],['3',1,4],['1',3,4]]);assert.equal(v.metrics.damage.unranked[0].account,'4');assert.deepEqual(v.metrics.healing.ranked.map(r=>[r.account,r.average]),[['3',20],['1',0]]);assert.equal(v.metrics.goldEarned.ranked.length,0);}

// Personal records rank by maximum, not average; one observed run is sufficient.
{const rows=[{matchId:'901',scores:[{account:'1',stats:{damage:1000}},{account:'2',stats:{damage:500}},{account:'3',stats:{damage:1200}}]},{matchId:'902',scores:[{account:'1',stats:{damage:0}},{account:'2',stats:{damage:500}}]},{matchId:'903',scores:[{account:'1',stats:{damage:0}},{account:'2',stats:{damage:500}}]}];assert.deepEqual(C.leaderboard(rows,['1','2','3']).metrics.damage.ranked.map(r=>r.account),['2','1']);assert.deepEqual(C.leaderboard(rows,['1','2','3'],3,'best').metrics.damage.ranked.map(r=>[r.account,r.best,r.rank]),[['3',1200,1],['1',1000,2],['2',500,3]]);assert.equal(C.leaderboard(rows,['1','2','3'],3,'best').metrics.healing.ranked.length,0);}

// A record's hero is from the exact scorecard that supplied the maximum, not a player's most-used hero.
{const rows=[{matchId:'910',scores:[{account:'1',hero:'Axe',stats:{damage:10,healing:80}},{account:'2',hero:'Lina',stats:{damage:5}}]},{matchId:'911',scores:[{account:'1',hero:'Muerta',stats:{damage:100,healing:20}},{account:'2',stats:{damage:70}}]},{matchId:'912',scores:[{account:'1',hero:'Sniper',stats:{damage:100,healing:5}},{account:'2',hero:'Kunkka',stats:{damage:70}}]}];const a=C.leaderboard(rows,['1','2'],3,'best').metrics;assert.deepEqual(a.damage.ranked.map(r=>[r.account,r.bestHero,r.bestMatchId]),[['1','Muerta','911'],['2','Kunkka','912']]);assert.equal(a.healing.ranked[0].bestHero,'Axe');assert.equal(a.goldEarned.unranked[0].bestHero,null);}
