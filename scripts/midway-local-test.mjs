import assert from 'node:assert/strict';
import {observe,listen} from './midway-local.mjs';
import {once} from 'node:events';
const steam='76561197960265729';
const d={map:{matchid:'123',name:'camp2'},hero:{name:'npc_dota_hero_axe'},player:{steamid:steam,kills:3,name:'private'},abilities:{ability0:{name:'axe_counter_helix_dc',level:6}}};
const first=observe(d,steam);
assert.deepEqual(first,{matchId:'123',hero:d.hero.name,kills:3,deaths:null,assists:null,highestObserved:{axe_counter_helix_dc:6}});
assert.equal(observe(d,'other'),undefined);
assert.equal(observe({...d,map:{matchid:'../bad'}},steam),undefined);
assert.equal(observe({...d,map:{matchid:'1',name:'dota'},abilities:{}},steam),undefined);
d.abilities.ability0.level=4;
assert.equal(observe(d,steam,first).highestObserved.axe_counter_helix_dc,6);
d.map.matchid='124';
assert.equal(observe(d,steam,first).highestObserved.axe_counter_helix_dc,4);
let received=0;
const s=listen('test',()=>received++);
s.listen(37941,'127.0.0.1');
await once(s,'listening');
try{
 const post=(path,headers={},body='{}')=>fetch('http://127.0.0.1:37941/'+path,{method:'POST',headers,body}).then(r=>r.status);
 assert.equal(await post('wrong'),403);
 assert.equal(await post('test',{Origin:'https://example.org'}),403);
 assert.equal(await post('test',{},'bad'),400);
 assert.equal(await post('test',{},'x'.repeat(262145)),413);
 assert.equal(await post('test',{},JSON.stringify(d)),200);
 assert.equal(received,1);
}finally{s.close()}
