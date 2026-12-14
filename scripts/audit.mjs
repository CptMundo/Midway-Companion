import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const db=JSON.parse(fs.readFileSync(new URL('../souvenirs.json',import.meta.url),'utf8'));
const extract=(pattern)=>{const m=html.match(pattern);assert.ok(m,'Embedded data not found');return JSON.parse(m[1]);};
const data=extract(/const DATA=(.*);const \{items,heroes,components,icons,slugs\}=DATA;/);
const prices=extract(/const BASE_PRICES=(\{.*?\});/);
const embedded=extract(/const V18_DATA=(.*);\nconst V18_BY_NAME/);
for(const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(match[1]);
new vm.Script(fs.readFileSync(new URL('../language.js',import.meta.url),'utf8'));
new vm.Script(fs.readFileSync(new URL('../quality.js',import.meta.url),'utf8'));
assert.deepEqual(embedded,db.souvenirs,'Souvenir database drift');
function unique(arr,key){assert.equal(new Set(arr.map(x=>x[key])).size,arr.length,'Duplicate '+key);}
unique(data.items,'id');unique(data.items,'name');unique(db.souvenirs,'id');unique(db.souvenirs,'name');
assert.equal(new Set(data.heroes).size,data.heroes.length);
const heroSet=new Set(data.heroes);
for(const i of data.items){assert.ok(i.routes.length);assert.ok(i.heroes.every(h=>heroSet.has(h)));assert.ok(i.recommended.every(h=>heroSet.has(h)));}
function cost(n,stack=[]){
 assert.ok(!stack.includes(n),'Recipe cycle: '+n);
 if(n==='Vambrace') return data.items.find(i=>i.id==='vambrace').total;
 const c=data.components[n];
 if(c){assert.ok(Number.isFinite(c.scroll)&&c.scroll>=0);return c.scroll+c.parts.reduce((a,p)=>a+cost(p,[...stack,n]),0);}
 assert.ok(Number.isFinite(prices[n])&&prices[n]>=0,'Unpriced component: '+n);return prices[n];
}
for(const i of data.items)for(const r of i.routes)assert.equal(i.scroll+r.reduce((s,n)=>s+cost(n),0),i.total,i.name+' total');
for(const s of db.souvenirs){assert.ok(s.effect?.trim(),s.name+' effect missing');assert.ok(/^https:\/\//.test(s.image),s.name+' image URL missing');assert.ok(s.augments?.length,s.name+' augments missing');assert.ok(Array.isArray(s.main)&&Array.isArray(s.flex));}
assert.ok(html.includes("midway-run-planner-v1"),'Storage key changed');
console.log(JSON.stringify({antiques:data.items.length,heroes:data.heroes.length,components:Object.keys(data.components).length,souvenirs:db.souvenirs.length,recipeRoutes:data.items.reduce((n,i)=>n+i.routes.length,0),status:'PASS — internal checks only; external image availability and game accuracy not tested'},null,2));

const skillData=JSON.parse(fs.readFileSync(new URL('../augment-data.js',import.meta.url),'utf8').replace(/^window\.MidwaySkillAugments=/,'').replace(/;\s*$/,''));assert.equal(skillData.records.length,555);assert.equal(new Set(skillData.records.map(r=>r.id)).size,555);for(const r of skillData.records){assert.ok(r.hero&&r.abilities.length);for(const a of r.abilities)for(const v of a.values){assert.equal(v.tiers.length,4);assert.ok(v.tiers.every(Number.isFinite))}}new vm.Script(fs.readFileSync(new URL('../augments.js',import.meta.url),'utf8'));console.log('Skill augment snapshot: 555 source ability modifiers validated');

const effects=extract(/const ANTIQUE_EFFECTS=(.*);/);assert.equal(Object.keys(effects).length,26);for(const item of data.items){assert.ok(effects[item.id]?.length);assert.ok(effects[item.id].every(e=>['active','passive'].includes(e.kind)&&e.text.length>0));}console.log('All Antique effects classified and visible: 26/26.');

const skillIds=new Set(skillData.records.flatMap(r=>r.abilities.map(a=>a.id)));assert.equal(skillIds.size,183);for(const id of skillIds){const icon=skillData.skillIcons[id];assert.ok(icon&&/^\/apps\/dota2\/images\/dota_react\/abilities\/[a-z0-9_]+\.png$/.test(icon.path),id);assert.ok(['ability-index','event-texture'].includes(icon.source));}console.log('Skill art references: '+skillIds.size+'/'+skillIds.size+'; remote availability not tested');
