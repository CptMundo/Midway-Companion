import assert from 'node:assert/strict';
import '../player-stats.js';
const {summarize,group,trend}=globalThis.MidwayStats;
const rows=[
 {matchId:'1',date:'2026-12-04T00:00:00Z',hero:'Axe',difficulty:2,result:'win',duration:1800,stats:{damage:100,healing:0,deaths:2}},
 {matchId:'2',date:'2026-12-05T00:00:00Z',hero:'Axe',difficulty:3,result:'loss',duration:1200,stats:{damage:300,healing:null,deaths:5}},
 {matchId:'3',date:'2026-12-06T00:00:00Z',hero:'Lina',difficulty:2,result:'unknown',duration:null,stats:{damage:null,healing:40}}];
const s=summarize(rows);
assert.equal(s.runs,3);assert.equal(s.winRate,50);assert.equal(s.unknown,1);
assert.deepEqual(s.metrics.damage,{count:2,total:400,average:200,best:300});
assert.deepEqual(s.metrics.healing,{count:2,total:40,average:20,best:40});
assert.equal(s.metrics.duration.total,3000);
assert.equal(group(rows,'hero')[0].key,'Axe');assert.equal(group(rows,'difficulty')[0].key,2);
assert.deepEqual(trend(rows,'damage').map(x=>x.value),[100,300,null]);
assert.deepEqual(trend(rows,'winRate').map(x=>x.value),[100,50,50]);
assert.equal(summarize([]).winRate,null);
assert.equal(summarize([]).metrics.damage.total,null);
console.log('Player analytics tests passed (missing values excluded, not treated as zero).');
