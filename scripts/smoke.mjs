import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';

const files={'/':'index.html','/index.html':'index.html','/language.js':'language.js','/quality.js':'quality.js','/tracker.js':'tracker.js','/party.js':'party.js','/party-core.js':'party-core.js','/v20.css':'v20.css','/history-config.js':'history-config.js','/player-stats.js':'player-stats.js','/replay-parser.js':'replay-parser.js','/favicon.svg':'favicon.svg','/souvenirs.json':'souvenirs.json','/augment-data.js':'augment-data.js','/augments.js':'augments.js'};
const server=http.createServer(async(req,res)=>{
 const path=files[new URL(req.url,'http://localhost').pathname];
 if(!path){res.writeHead(404);res.end();return;}
 const type=path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':path.endsWith('.svg')?'image/svg+xml':path.endsWith('.json')?'application/json':'text/html; charset=utf-8';
 try{res.writeHead(200,{'Content-Type':type});res.end(await fs.readFile(new URL('../'+path,import.meta.url)))}catch{res.writeHead(500);res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port+'/';
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 // Remote artwork is intentionally not validated in this offline application test.
 await page.route('**/*',route=>route.request().url().startsWith(url)||route.request().url().startsWith('data:')?route.continue():route.abort());
 // Verify shop trees and the independent base and upgrade choices on a phone.
 const recipes=await browser.newPage({viewport:{width:390,height:844}});
 try{
  await recipes.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  await recipes.goto(url);
  const audit=await recipes.evaluate(shop=>{
   const trees=shop.map(([name,cost,slug])=>{
    const item=window.midwayShopItem('i:'+slug),tree=recipeTree(item);
    const leaves=allLeaves(tree.root);
    return {name,valid:tree.root.price===cost&&leaves.every(x=>x.price>0)&&leaves.reduce((n,x)=>n+x.price,0)===cost&&new Set(tree.rows.map(x=>x.key)).size===tree.rows.length,parts:tree.root.children.map(c=>c.n)};
   });
   state.hero='Axe';state.pins=['apex'];state.routes={};state.checked=['i:devastator'];
   state.runGuide={hero:'Axe',goals:[],shop:[{key:'i:devastator'},{key:'i:yasha_and_kaya'}]};
   egView(false);render();startRunFocus();
   return trees;
  },[["Aghanim's Scepter",4200,"ultimate_scepter"],["Aghanim's Shard",1400,"aghanims_shard"],["Arcane Blink",6800,"arcane_blink"],["Assault Cuirass",5125,"assault"],["Battle Fury",3900,"bfury"],["Black King Bar",4050,"black_king_bar"],["Bloodstone",4700,"bloodstone"],["Bloodthorn",6250,"bloodthorn"],["Boots of Bearing",4225,"boots_of_bearing"],["Butterfly",5000,"butterfly"],["Caduceus",5400,"caduceus"],["Crella's Crozier",4800,"crellas_crozier"],["Daedalus",5200,"greater_crit"],["Ethereal Blade",5200,"ethereal_blade"],["Eye of Skadi",5900,"skadi"],["Gleipnir",4650,"gungir"],["Guardian Greaves",4350,"guardian_greaves"],["Harpoon",4700,"harpoon"],["Hurricane Pike",4550,"hurricane_pike"],["Hydra's Breath",5900,"hydras_breath"],["Kaya and Sange",4000,"kaya_and_sange"],["Manta Style",4550,"manta"],["Mjollnir",5500,"mjollnir"],["Monkey King Bar",5000,"monkey_king_bar"],["Moon Shard",4000,"moon_shard"],["Octarine Core",5100,"octarine_core"],["Overwhelming Blink",6800,"overwhelming_blink"],["Parasma",5975,"devastator"],["Refresher Orb",5000,"refresher"],["Ristul's Devotion",3800,"ristuls_devotion"],["Sabatons of Mordiggian",5950,"berserkers_sabatons"],["Sange and Yasha",4000,"sange_and_yasha"],["Satanic",5050,"satanic"],["Shiva's Guard",4500,"shivas_guard"],["Starforge",6000,"starforge"],["Swift Blink",6800,"swift_blink"],["Wind Waker",6800,"wind_waker"],["Yasha and Kaya",4000,"yasha_and_kaya"]]);
  assert.equal(audit.length,38);
  assert.deepEqual(audit.filter(x=>!x.valid),[]);
  assert.deepEqual(audit.filter(x=>!x.parts.length).map(x=>x.name),["Aghanim's Shard"]);
  assert.deepEqual(audit.find(x=>x.name==='Parasma').parts,['Witch Blade','Mystic Staff','Recipe: Parasma']);
  assert.deepEqual(audit.find(x=>x.name==='Yasha and Kaya').parts,['Yasha','Kaya']);
  await recipes.locator('[data-undo="i:devastator:root.0"]').click({timeout:5000});
  assert.ok(await recipes.locator('[data-buy="i:devastator"]').isVisible());
  assert.ok(await recipes.locator('[data-undo="i:devastator:root.1"]').isVisible());
  await recipes.locator('[data-variant="vambrace"][data-choice="2"]').click({timeout:5000});
  await recipes.locator('[data-buy="apex:root.0"]').click({timeout:5000});
  await recipes.locator('[data-variant="apex"][data-choice="2"]').click({timeout:5000});
  assert.ok(await recipes.locator('[data-undo="apex:root.0"]').isVisible());
  assert.match(await recipes.locator('[data-buy="apex:root.1"]').innerText(),/Eaglesong/);
  assert.ok(await recipes.locator('[data-recipe-id="apex"]').evaluate(x=>x.scrollWidth<=x.clientWidth+2));
 }finally{await recipes.close()}
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#midwayLanguage').waitFor();
 assert.equal(await page.locator('html').getAttribute('lang'),'en');
 assert.ok(await page.locator('#steamTracker').getByText('Player Dashboard',{exact:true}).isVisible());
 assert.ok(await page.locator('#ptSaveAccount').isVisible());
 assert.equal(await page.locator('#ptAdvanced').evaluate(e=>e.open),false);
 assert.equal(await page.locator('#replayImport').isVisible(),false);
 assert.equal(await page.locator('#heroDialog').evaluate(e=>e.open),false);
 assert.equal(await page.locator('#appNav button').first().getAttribute('id'),'navTracker');
 await page.evaluate(()=>{egView(false);render();recordView();if(!state.poolConfigured&&!$('heroDialog').open)openPool()});
 if(await page.locator('#heroDialog').evaluate(e=>e.open)) await page.locator('#poolSave').click();
 assert.equal(await page.locator('#manageHeroes').textContent(),'Manage heroes');
 assert.equal(await page.locator('#heroes .hero.on').count(),0);
 assert.equal(await page.locator('#catalog .item').count(),26);
 assert.equal(await page.locator('#catalog [data-pin]:disabled').count(),0);
 await page.locator('#catalog [data-pin]').first().click();
 assert.ok(await page.locator('#heroMatch button').isVisible());
 await page.locator('#heroMatch button').click();
 await page.locator('#shopTab').click();
 assert.equal(await page.locator('#catalog [data-shop-key]').count(),38);
 await page.locator('#relicsTab').click();
 assert.equal(await page.locator('#catalog [data-shop-key]').count(),await page.evaluate(()=>V18_DATA.length));
 await page.locator('#upgradesTab').click();
 assert.equal(await page.locator('#catalog [data-shop-key]').count(),await page.evaluate(()=>V18_DATA.reduce((n,s)=>n+s.augments.length,0)));
 await page.locator('#skillsTab').click();
 assert.equal(await page.locator('#catalog [data-shop-key]').count(),await page.evaluate(()=>MidwaySkillAugments.records.length));
 await page.locator('#catalog [data-shop-key^="u:item_dark_carnival_affix_axe_"]').first().click();
 assert.deepEqual(await page.locator('#heroes [data-hero]').evaluateAll(nodes=>nodes.map(n=>n.dataset.hero)),await page.evaluate(()=>state.unlocked.filter(h=>h==='Axe')));
 await page.locator('#heroMatch button').click();
 await page.locator('#runTab').click();
 assert.equal(await page.locator('#search').isEnabled(),true);
 await page.locator('#heroes [data-hero="Legion Commander"]').click();
 assert.equal(await page.locator('#heroes .hero.on').count(),1);
 assert.ok(await page.locator('#catalog .item').count()>0);
 assert.ok(await page.locator('#catalog .item').count()<26);
 assert.equal(await page.locator('#catalog [data-pin]:disabled').count(),0);
 assert.equal(await page.locator('#catalog .item .stat-details').count(),0);
 assert.equal(await page.locator('#catalog .item .item-abilities').count(),await page.locator('#catalog .item').count());
 assert.ok(await page.locator('#catalog .effect-active').first().isVisible());
 assert.ok(await page.locator('#catalog .effect-passive').first().isVisible());
 assert.match(await page.locator('#heroes .hero.on small').innerText(),/Antique/i);
 await page.locator('#shopTab').click();
 const regular=page.locator('#catalog [data-shop-key]').first();
 assert.ok(await regular.isVisible());
 const shopKey=await regular.getAttribute('data-shop-key');
 await regular.click();
 assert.ok(await page.locator('#plan [data-buy="'+shopKey+'"]').isVisible());
 await page.locator('#runTab').click();
 assert.ok(await page.locator('#plan [data-buy="'+shopKey+'"]').isVisible());
 await page.locator('#shopTab').click();
 await regular.click();
 assert.equal(await page.locator('#plan [data-buy="'+shopKey+'"]').count(),0);
 await page.locator('#runTab').click();
 const pin=page.locator('#catalog [data-pin]').first(),pinId=await pin.getAttribute('data-pin');await pin.click();
 assert.ok(await page.locator('#runOverview .run-workspace-kpi').first().isVisible());
 assert.equal(await page.locator('[data-run-view="shopping"]').getAttribute('aria-pressed'),'true');
 assert.ok(await page.locator('#plan .run-recipe').first().isVisible());
 await page.locator('#finish').click();assert.ok(await page.locator('#finishDialog').isVisible());assert.equal(await page.locator('#privateFinishDialog').isVisible(),false);await page.locator('#cancel').click();
 const runBefore=await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-run-planner-v1')));
 await page.locator('[data-run-view="augments"]').click();assert.ok(await page.locator('#runAugChoice').isVisible());assert.equal(await page.locator('#runShopping').isVisible(),false);
 await page.locator('[data-run-view="souvenirs"]').click();assert.ok(await page.locator('#v17RunPicker').isVisible());assert.equal(await page.locator('#runAugments').isVisible(),false);
 await page.locator('[data-run-view="shopping"]').click();assert.equal(await page.locator('#optToggle,#optimizerBody,#auto').count(),0);
 assert.ok(await page.locator('#plan .run-item-details h4').first().isVisible());
 assert.ok(await page.locator('#plan .run-item-stats').first().isVisible());
 const purchase=page.locator('#plan .tree-hit.is-leaf[data-buy]').first(),purchaseKey=await purchase.getAttribute('data-buy');
 assert.equal(await purchase.evaluate(e=>getComputedStyle(e).display),'grid');
 await purchase.click();assert.ok(await page.locator('#plan [data-undo="'+purchaseKey+'"]').isVisible());
 await page.locator('#plan [data-undo="'+purchaseKey+'"]').click();assert.ok(await page.locator('#plan [data-buy="'+purchaseKey+'"]').isVisible());
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-run-planner-v1')).pins),runBefore.pins);
 await page.locator('#catalog [data-pin="'+pinId+'"]').click();
 await page.locator('#midwayLanguage').selectOption('pt');
 assert.equal(await page.locator('#manageHeroes').textContent(),'Gerir heróis');
 await page.reload({waitUntil:'domcontentloaded'});
 assert.equal(await page.locator('html').getAttribute('lang'),'pt-PT');
 await page.locator('#midwayLanguage').selectOption('en');
 // Initialize/confirm the hero pool if the first-run modal opens.
 if(await page.locator('#heroDialog').evaluate(e=>e.open)) await page.locator('#poolSave').click();
 await page.locator('#navSettings summary').click();
 await page.locator('[data-v16-page=quality]').click();
 assert.ok((await page.locator('#extraContent').textContent()).includes('Internal data coverage'));
 await page.evaluate(()=>{egView(false);render();recordView();if(!state.poolConfigured&&!$('heroDialog').open)openPool()});
 const key='midway-run-planner-v1';
 const previous=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 assert.ok(previous&&Array.isArray(previous.done));
 const file=page.locator('#file');
 page.once('dialog',d=>d.accept());
 await file.setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"hero":"INVALID"}')});
 await page.waitForFunction(()=>document.querySelector('#file').value==='');
 assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),previous);
 const imported={...previous,done:[...new Set([...previous.done,'vambrace'])]};
 page.once('dialog',d=>d.accept());
 await file.setInputFiles({name:'progress.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(imported))});
 await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).done.includes('vambrace'),key);
 assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k+'-before-import')),key),previous);
 assert.equal(await page.locator('#previousBackup').isVisible(),true);
 await page.locator('[data-v16-page=history]').click();
 assert.ok(await page.locator('#steamTracker').getByText('Player Dashboard',{exact:true}).isVisible());
 assert.equal(await page.locator('#steamSync').count(),0);
 await page.locator('#steamAccount').fill('12345');
 assert.ok(await page.locator('#ptSync').isEnabled());
 assert.equal(await page.locator('#ptSaveAccount').textContent(),'Import event matches');
 page.once('dialog',d=>d.dismiss());
 await page.locator('#ptSaveAccount').click();
 assert.ok((await page.locator('#ptStatus').textContent()).includes('sync was not enabled'));
 assert.equal(await page.locator('#replayImport').isVisible(),false);
 // A Steam-only row can identify catalogue items without pretending to have a decoded scorecard.
 const recoveredItems=await page.evaluate(()=>{
  const key='midway-steam-tracker-v1',old=localStorage.getItem(key);
  const row={matchId:'999',source:'steam-sequence',classification:'event-19-lobby-12-four-player',itemIds:[12299,12299,12422,12324,13077],archivedDamage:500};
  try{
   return [['loss'],['unknown'],['win'],['win','loss'],['loss']].map(results=>{
    const runs=results.map((result,i)=>({...row,matchId:String(999+i),result}));
    localStorage.setItem(key,JSON.stringify({account:'12345',profiles:{'12345':{runs}}}));
    refreshHistoryCollection();
    return [[...historyAntiques],historySouvenirs.size,MidwayReplay.usedItems(row).length,MidwayStats.summarize([row]).metrics.damage.total];
   });
  }finally{if(old===null)localStorage.removeItem(key);else localStorage.setItem(key,old);refreshHistoryCollection()}
 });
 const usedOnly=[[],0,2,500],acquired=[['paladin'],1,2,500];
 assert.deepEqual(recoveredItems,[usedOnly,usedOnly,acquired,acquired,usedOnly]);
 const tracked=(matchId,hero,result,damage,difficulty,date)=>({matchId,hero,result,difficulty,date,duration:1200,itemIds:[],source:'midway-replay',classification:'dark-carnival-metadata',stats:{damage,healing:200,deaths:3,bossDamage:0,damageTaken:50,kills:10,goldEarned:300},souvenirs:[],items:[],augments:[],rounds:[]});
 const backup={schema:'midway-steam-runs-v1',accountId:'12345',runs:[tracked('100','Axe','win',500,2,'2026-12-04T12:00:00Z'),tracked('101','Lina','loss',700,3,'2026-12-05T12:00:00Z')]};
 const importFile=()=>page.locator('#steamFile').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
 await importFile();
 await page.waitForFunction(()=>document.querySelectorAll('[data-pt-delete]').length===2);
 assert.equal(await page.locator('.pt-kpi').nth(0).locator('b').textContent(),'2');
 assert.equal(await page.locator('#steamFilter option[value="unknown"]').count(),0);
 assert.equal(await page.locator('#steamAccount').isVisible(),false);
 assert.equal(await page.locator('#ptSaveAccount').textContent(),'Resync');
 await page.locator('#ptChangeAccount').click();assert.ok(await page.locator('#steamAccount').isVisible());
 await page.locator('#ptChangeAccount').click();assert.equal(await page.locator('#steamAccount').isVisible(),false);
 assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-run-planner-v1')).unlocked.includes('Axe')));
 assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-run-planner-v1')).unlocked.includes('Lina')));
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-run-planner-v1')).hero),'');
 assert.ok(await page.locator('#ptCalendar').isVisible());
 assert.equal(await page.locator('.pt-chart').count(),0);
 assert.ok((await page.locator('[data-pt-day="2026-12-04"]').textContent()).includes('100.0% WR'));
 assert.ok((await page.locator('[data-pt-day="2026-12-05"]').textContent()).includes('0.0% WR'));
 const calBox=await page.locator('#ptCalendar').boundingBox(),histBox=await page.locator('#ptMatchHistory').boundingBox();
 assert.ok(Math.abs(calBox.y-histBox.y)<3&&histBox.x>calBox.x);
 assert.ok(Math.abs(calBox.height-histBox.height)<3);
 await page.locator('[data-pt-day="2026-12-04"]').scrollIntoViewIfNeeded();
 const scrollBefore=await page.evaluate(()=>window.scrollY);
 await page.locator('[data-pt-day="2026-12-04"]').click();
 assert.ok(Math.abs(await page.evaluate(()=>window.scrollY)-scrollBefore)<3);
 assert.equal(await page.locator('[data-pt-match]').count(),1);
 assert.equal(await page.locator('[data-pt-match]').first().getAttribute('data-pt-match'),'100');
 await page.locator('#ptClearDay').click();
 assert.equal(await page.locator('[data-pt-match]').count(),2);
 await page.locator('[data-pt-match="100"] > summary').click();
 assert.ok(await page.locator('[data-pt-match="100"] .pt-run-detail').isVisible());
 await page.locator('[data-pt-match="100"] > summary').click();
 assert.equal(await page.locator('.pt-kpi').nth(3).locator('b').textContent(),'50.0%');
 assert.equal(await page.locator('#ptPerformanceOverview,[data-hero-sort="damage"],[data-hero-sort="healing"]').count(),3);
 assert.match(await page.locator('#ptDifficultyOverview').textContent(),/damage|healing/i);
 assert.equal(await page.locator('[data-pt-match="100"] .pt-run-metrics .pt-kpi').count(),5);
 assert.match(await page.locator('[data-pt-match="100"] .pt-run-metrics').textContent(),/DifficultyD2.*Damage500.*Healing200.*Kills10.*Damage taken50/);
 assert.equal(await page.locator('#ptDifficultyOverview .pt-metric-card').count(),2);
 assert.equal(await page.locator('#ptAdvancedBreakdown').count(),0);
 await page.locator('[data-hero-sort="winRate"]').click();assert.ok((await page.locator('#ptHeroStats tbody tr').first().textContent()).includes('Axe'));
 await page.locator('[data-hero-sort="winRate"]').click();assert.ok((await page.locator('#ptHeroStats tbody tr').first().textContent()).includes('Lina'));
 assert.equal(await page.locator('[data-hero-sort="winRate"]').locator('..').getAttribute('aria-sort'),'ascending');
 await importFile();
 await page.waitForFunction(()=>document.querySelector('#steamFile').value==='');
 assert.equal(await page.locator('[data-pt-delete]').count(),2);
 await page.locator('#ptHero').selectOption('Axe');
 assert.equal(await page.locator('[data-pt-delete]').count(),1);
 assert.equal(await page.locator('.pt-kpi').nth(3).locator('b').textContent(),'100.0%');
 assert.ok((await page.locator('[data-pt-day="2026-12-04"]').textContent()).includes('100.0% WR'));
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('[data-pt-match]').first().waitFor();
 assert.equal(await page.locator('[data-pt-delete]').count(),2);
 // Mock a configured history provider; never call Steam or use real account data in CI.
 const configuredEndpoint=await page.evaluate(()=>window.MidwayHistoryEndpoint);
 assert.match(configuredEndpoint,/^https:\/\/midway-history-sync\.[a-z0-9-]+\.workers\.dev\/api\/steam-sync$/);
 await page.route(configuredEndpoint,async route=>{
  const data=route.request().postDataJSON();assert.equal(data.account,'12345');
  if(data.details){
   assert.deepEqual(data.details,[{matchId:'103',sequence:'1003'}]);
   await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({schema:'midway-steam-runs-v1',mode:'details',accountId:'12345',checkedAt:new Date().toISOString(),runs:[{matchId:'103',sequence:'1003',hero:'Axe',result:'loss',date:'2026-12-07T12:00:00Z',duration:1000,deaths:4,itemIds:[30],source:'steam-sequence',classification:'event-19-lobby-12-four-player'}],attempted:['103'],warnings:[]})});return;
  }

  await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({schema:'midway-steam-runs-v1',accountId:'12345',checkedAt:new Date().toISOString(),runs:[{matchId:'102',hero:'Axe',result:'win',difficulty:null,date:'2026-12-06T12:00:00Z',duration:1200,deaths:2,itemIds:[],source:'steam-sequence',classification:'event-19-lobby-12-four-player'},{matchId:'103',sequence:'1003',hero:'Axe',result:'unknown',difficulty:null,date:'2026-12-07T12:00:00Z',duration:null,deaths:null,itemIds:[],source:'steam-history',classification:'event-history-lobby-12-four-player'},{matchId:'100',hero:'Axe',result:'unknown',date:'2026-12-04T12:00:00Z',itemIds:[],source:'steam-history',classification:'event-history-lobby-12-four-player'}],nextCursor:'99',teamUpdates:[{matchId:'100',hero:'Axe',teamHeroes:['Axe','Lina','Sniper','Mars']}],warnings:[]})});
 });
 page.once('dialog',d=>d.accept());
 await page.locator('#ptAdvanced summary').click();
 await page.locator('#ptSync').click();
 await page.waitForFunction(()=>document.querySelectorAll('[data-pt-delete]').length===4);
 assert.equal(await page.locator('.pt-kpi').nth(0).locator('b').textContent(),'4');
 assert.ok((await page.locator('#steamTracker').textContent()).includes('Steam history candidate'));
 assert.equal(await page.locator('#ptOlder').isEnabled(),true);
 assert.ok((await page.locator('#steamTracker').textContent()).includes('result and detailed stats unavailable'));
 assert.ok((await page.locator('#steamTracker').textContent()).includes('1 unknown results'));
 assert.equal(await page.locator('.pt-kpi').nth(3).locator('b').textContent(),'66.7%');
 assert.equal(await page.locator('#ptDetailCount').textContent(),'3/4');
 const updatedRun=await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-steam-tracker-v1')).profiles['12345'].runs.find(r=>r.matchId==='100'));
 assert.equal(updatedRun.source,'midway-replay');assert.equal(updatedRun.stats.damage,500);assert.deepEqual(updatedRun.teamHeroes,['Axe','Lina','Sniper','Mars']);
 await page.locator('#ptEnrich').click();
 await page.waitForFunction(()=>document.querySelector('#ptDetailCount')?.textContent==='4/4');
 assert.equal(await page.locator('[data-pt-delete]').count(),4);
 assert.equal(await page.locator('.pt-kpi').nth(3).locator('b').textContent(),'50.0%');
 assert.equal(await page.locator('#ptOlder').isEnabled(),true);
 assert.equal(await page.locator('#ptEnrich').isEnabled(),false);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#ptDetailCount').waitFor({state:'attached'});
 assert.equal(await page.locator('#ptDetailCount').textContent(),'4/4');
 // Auto enrichment is opt-in; use fake time and intercepted requests, not Steam.
 const basicRows=Array.from({length:5},(_,i)=>({matchId:String(200+i),sequence:String(1200+i),hero:'Axe',result:'unknown',date:'2026-12-08T12:00:00Z',itemIds:[],source:'steam-history',classification:'event-history-lobby-12-four-player'}));
 await page.locator('#steamFile').setInputFiles({name:'basic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema:'midway-steam-runs-v1',accountId:'12345',runs:basicRows}))});
 await page.waitForFunction(()=>document.querySelector('#ptDetailCount')?.textContent==='4/9');
 assert.ok(await page.locator('#ptCalendar').isVisible());
 assert.ok((await page.locator('[data-pt-day="2026-12-08"]').textContent()).includes('5'));
 const rowSizes=await page.locator('#ptMatchHistory .pt-run').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().height));
 assert.ok(rowSizes.every(h=>h>=56));
 const crowdedCal=await page.locator('#ptCalendar').boundingBox(),crowdedHist=await page.locator('#ptMatchHistory').boundingBox();assert.ok(Math.abs(crowdedCal.height-crowdedHist.height)<3);
 await page.locator('#ptAdvanced summary').click();
 assert.equal(await page.locator('.pt-kpi').nth(3).getAttribute('title'),'4/9 runs measured');
 assert.ok(!(await page.locator('.pt-grid').first().textContent()).includes('runs measured'));
 assert.ok(!(await page.locator('.beta-podiums').textContent()).includes('known wins'));
 await page.unroute(configuredEndpoint);
 let batches=[];
 await page.route(configuredEndpoint,async route=>{
  const data=route.request().postDataJSON();assert.equal(data.account,'12345');assert.ok(data.details.length<=4);batches.push(data.details);
  const runs=data.details.map(d=>({...basicRows.find(r=>r.matchId===d.matchId),result:'win',duration:1000,deaths:2,source:'steam-sequence',classification:'event-19-lobby-12-four-player'}));
  await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({schema:'midway-steam-runs-v1',mode:'details',accountId:'12345',runs,attempted:data.details.map(d=>d.matchId),warnings:[]})});
 });
 await page.clock.install();
 page.once('dialog',d=>d.accept());
 await page.locator('#ptAutoDetails').click();
 await page.waitForFunction(()=>document.querySelector('#ptDetailCount')?.textContent==='8/9');
 assert.equal(batches.length,1);assert.equal(batches[0].length,4);
 assert.equal(await page.locator('#ptSync').isEnabled(),false);
 await page.locator('#ptAutoDetails').click();
 await page.clock.fastForward(65000);
 assert.equal(batches.length,1);
 assert.equal(await page.locator('#ptSync').isEnabled(),true);
 page.once('dialog',d=>d.accept());
 await page.locator('#ptAutoDetails').click();
 await page.waitForFunction(()=>document.querySelector('#ptDetailCount')?.textContent==='9/9');
 assert.equal(batches.length,2);assert.equal(batches[1].length,1);
 assert.equal(await page.locator('#ptAutoDetails').isEnabled(),false);
 assert.equal(await page.locator('.pt-kpi').nth(0).locator('b').textContent(),'9');
 // A selected local folder upgrades only known, unverified IDs. Stub parser, not a real replay.
 const folder=await fs.mkdtemp(path.join(os.tmpdir(),'midway-replay-fixture-'));
 try{
  for(const name of ['200.dem','201.dem','100.dem','999.dem','202.dem.bz2','readme.txt'])await fs.writeFile(path.join(folder,name),name);
  await page.evaluate(()=>{window.__parsedFolder=[];window.MidwayReplay.parse=async(bytes,account)=>{
   const name=new TextDecoder().decode(bytes);window.__parsedFolder.push(name);
   const id=name==='201.dem'?'999':name.split('.')[0];
   return {schema:'midway-steam-runs-v1',accountId:account,runs:[{matchId:id,hero:'Axe',result:'loss',difficulty:3,date:'2026-12-08T12:00:00Z',duration:1000,itemIds:[],source:'midway-replay',classification:'dark-carnival-metadata',stats:{damage:1000,deaths:2},souvenirs:[],items:[],rounds:[]}]};
  }});
  await page.locator('#ptFolderFile').setInputFiles(folder);
  await page.waitForFunction(()=>document.querySelector('#ptStatus')?.textContent.includes('1 matches upgraded'));
  assert.deepEqual((await page.evaluate(()=>window.__parsedFolder)).sort(),['200.dem','201.dem']);
  assert.ok((await page.locator('#ptStatus').textContent()).includes('Replay identity mismatch'));
  assert.ok((await page.locator('#ptStatus').textContent()).includes('1 compressed files need extraction'));
  assert.equal(await page.locator('.pt-kpi').nth(0).locator('b').textContent(),'9');
  assert.ok((await page.locator('#ptReplayCoverage').textContent()).includes('3/9 event replays verified'));
  assert.ok((await page.locator('#ptReplayCoverage').textContent()).includes('1 disagreements'));
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-steam-tracker-v1')).profiles['12345'].runs);
  assert.equal(saved.find(r=>r.matchId==='200').result,'loss');
  assert.equal(saved.find(r=>r.matchId==='200').steamComparison.result,'win');
  assert.equal(saved.find(r=>r.matchId==='201').source,'steam-sequence');
  assert.ok(!saved.some(r=>r.matchId==='999'));
  const isolated=await browser.newContext({storageState:await page.context().storageState()});
  try{
   const local=await isolated.newPage();
   await local.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
   await local.goto(url);
   await local.locator('#navTracker').click();
   await local.evaluate(()=>{
    window.__reads=0;
    window.MidwayReplay.parse=async(bytes,account)=>{
     window.__reads++;
     const id=new TextDecoder().decode(bytes).split('.')[0];
     if(id!=='999')throw Error('Unrelated');
     return {schema:'midway-steam-runs-v1',accountId:account,runs:[{matchId:id,hero:'Axe',result:'win',difficulty:3,date:'2026-12-08T12:00:00Z',duration:1000,itemIds:[],source:'midway-replay',classification:'dark-carnival-metadata',stats:{damage:1000,deaths:2,healing:0,bossDamage:2,damageTaken:22,kills:3,goldEarned:4500},items:[],souvenirs:[],augments:[]}]};
    };
   });
   await local.locator('#ptLocalFiles').setInputFiles(folder);
   await local.waitForFunction(()=>document.querySelector('#ptLocalResults')?.textContent.includes('1 new matches'));
   const reads=await local.evaluate(()=>window.__reads);
   await local.locator('#ptLocalFiles').setInputFiles(folder);
   await local.waitForFunction(()=>document.querySelector('#ptLocalResults')?.textContent.includes('0 new matches'));
   assert.equal(await local.evaluate(()=>window.__reads),reads*2-1);
   assert.equal(await local.evaluate(()=>JSON.parse(localStorage.getItem('midway-steam-tracker-v1')).profiles['12345'].runs.filter(x=>x.matchId==='999').length),1);
  }finally{await isolated.close()}
 }finally{await fs.rm(folder,{recursive:true,force:true});}
 {
  const runsBefore=await page.evaluate(()=>JSON.stringify([state.hero,state.pins,state.runAugments,state.runSouvenirs]));
  await page.locator('[data-v16-page=builds]').click();
  async function pickHero(p,h){
   const hero=p.locator('[data-pick-hero="'+h+'"]');
   if(!await hero.count())await p.locator('#bpReset').click({timeout:3000});
   await hero.click({timeout:5000});
  }
  const shown=()=>page.locator('[data-pick-hero]').evaluateAll(nodes=>nodes.map(n=>n.dataset.pickHero));
  await page.locator('#bpManage').click();
  await page.locator('#poolFree').click();
  await page.evaluate(()=>{if(state.hero)draftPool.add(state.hero)});
  await page.locator('#poolSave').click();
  assert.deepEqual(await shown(),await page.evaluate(()=>heroes.filter(h=>state.unlocked.includes(h))));
  assert.ok((await shown()).length<31);
  await page.locator('#bpManage').click();
  await page.locator('#poolAll').click();
  await page.locator('#poolSave').click();
  assert.equal((await shown()).length,31);
  await pickHero(page,'Techies');
  await page.locator('[data-pool="1"]').click();
  await page.locator('[data-build-id="a:force"]').click();
  const boots=page.locator('[data-sockets="a:force"]');
  const itemCard=page.locator('.bp-entry:has([data-sockets="a:force"])');
  assert.ok(await itemCard.locator('.bp-stats').isVisible());
  await boots.locator('summary').click();
  for(const [i,v] of ['active0','active1','active1','active3','active0'].entries())await boots.locator('select').nth(i).selectOption(v);
  assert.deepEqual(await itemCard.locator('.bp-item-line b').allTextContents(),['2,812.5','2,812.5']);
  await boots.locator('select').first().selectOption('stats0');
  assert.equal(await itemCard.locator('.bp-item-line').count(),9);
  await boots.locator('select').last().selectOption('amp2');
  assert.equal(await itemCard.locator('.bp-item-line b').last().innerText(),'2,765.63');
  assert.equal(await boots.locator('.bp-results,.bp-item-line').count(),0);
  assert.equal(await itemCard.locator('.bp-item-gains').count(),1);
  assert.ok(await boots.locator('.bp-amplified').isVisible());
  await boots.locator('summary').click();
  assert.match(await itemCard.locator('.bp-item-gains').innerText(),/2,765\.63/);
  await boots.locator('summary').click();
  await page.locator('[data-pool="4"]').click();
  assert.ok(await page.locator('#bpList').evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('#bpTabs').getBoundingClientRect().top));
  const staffCard=page.locator('[data-build-id="u:arcane_bolt/cooldown"]');
  assert.ok(await staffCard.locator('[data-add-tier="0"]').first().isDisabled());
  await staffCard.locator('[data-add-tier="2"]').first().click();
  assert.equal(await page.locator('[data-mod]').count(),0);
  await staffCard.locator('[data-confirm-tier]').click();
  const staffGain=page.locator('[data-category="4"] .bp-bonuses').first();
  assert.match(await staffGain.innerText(),/-14%/);
  assert.match(await staffGain.innerText(),/-0\.168s/);
  assert.ok(await page.locator('[data-category="4"] .bp-edit[open]').last().isVisible());
  const impact=page.locator('#bpList .bp-impact');
  assert.match(await impact.innerText(),/Staff of the Scion/);
  assert.match(await impact.innerText(),/1\.032s/);
  assert.match(await impact.innerText(),/Skill impact/);
  assert.match(await impact.innerText(),/Souvenirs/);
  assert.equal(await page.locator('#bpList [data-config=slot]').count(),0);
  const staff=page.locator('[data-mod="u:arcane_bolt/cooldown"]');

  await boots.locator('select').first().selectOption('');
  await staff.locator('[data-config=tier]').selectOption('3');

  assert.match(await impact.innerText(),/0\.96s/);

  await staffCard.locator('[data-add-tier="3"]').first().click();
  await staffCard.locator('[data-confirm-tier]').click();

  assert.equal(await staffCard.locator('[data-add-tier="3"]').first().getAttribute('data-count'),'2');
  const secondStaff=page.locator('[data-mod="u:arcane_bolt/cooldown#2"]');
  assert.equal(await secondStaff.locator('[data-config=tier]').inputValue(),'3');

  await boots.locator('select[data-slot="1"]').selectOption('');

  assert.equal(await impact.locator('.bp-impact-line').count(),1);
  assert.match(await impact.innerText(),/0\.72s/);
  assert.equal(await page.locator('[data-category="4"] .bp-entry').count(),1);

  await staffCard.locator('[data-less]').click();
  assert.equal(await secondStaff.count(),0);

  await page.locator('[data-pool="3"]').click();
  const bombId='u:item_dark_carnival_affix_techies_sticky_bomb_damage';
  await page.locator('[data-build-id="'+bombId+'"] [data-add-tier="0"]').click();
  await page.locator('[data-build-id="'+bombId+'"] [data-confirm-tier]').click();
  assert.ok(await page.locator('[data-category="3"] .bp-edit[open]').last().isVisible());
  await page.locator('[data-category="4"] .bp-edit summary').click();
  await page.locator('#bpSearch').fill('Sticky');
  assert.equal(await page.locator('[data-category="4"] .bp-edit[open]').count(),0);
  await page.locator('#bpSearch').fill('');
  await page.locator('[data-category="4"] .bp-edit summary').click();
  assert.deepEqual(await page.locator('#bpList .bp-category').evaluateAll(nodes=>nodes.map(x=>x.dataset.category)),['0','2','3','4']);
  assert.equal(await page.locator('#bpList .bp-num').count(),1);
  assert.equal(await page.locator('#bpList [data-move]').count(),0);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.locator('#bpList').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.setViewportSize({width:1360,height:900});
  const bomb=page.locator('[data-mod="'+bombId+'"]');
  assert.equal(await page.locator('[data-category="3"] [data-config=level]').count(),0);
  assert.match(await impact.innerText(),/420/);

  assert.equal(await bomb.locator('[data-config=slot]').count(),0);
  assert.match(await impact.innerText(),/0\.96s/);
  assert.match(await page.locator('[data-category="3"] .bp-bonuses').innerText(),/\+100/);
  assert.doesNotMatch(await impact.innerText(),/Amplifier|Preview|socketed/);

  await page.locator('[data-remove="a:force"]').click();
  assert.match(await impact.innerText(),/420/);
  await page.locator('[data-build-id="'+bombId+'"] [data-add-tier="0"]').click();
  await page.locator('[data-build-id="'+bombId+'"] [data-confirm-tier]').click();
  assert.equal(await page.locator('[data-category="3"] .bp-entry').count(),1);
  assert.equal(await page.locator('[data-category="3"] [data-config=slot]').count(),0);
  assert.equal(await page.locator('#bpList [data-category="0"]').count(),0);
  assert.equal(await page.locator('#bpList [data-category="3"] h3 span').innerText(),'2');
  const secondBomb=page.locator('[data-mod="'+bombId+'#2"]');
  assert.match(await impact.innerText(),/520/);
  await secondBomb.locator('[data-config=tier]').selectOption('1');
  assert.match(await impact.innerText(),/570/);
  await secondBomb.locator('[data-config=tier]').selectOption('4');
  assert.match(await impact.innerText(),/720/);
  assert.match(await impact.innerText(),/720/);
  assert.match(await page.locator('[data-category="3"] .bp-bonuses').last().innerText(),/≈ \+400/);
  assert.doesNotMatch(await impact.innerText(),/Amplifier/);
  await page.locator('[data-remove="'+bombId+'"]').click();
  assert.match(await impact.innerText(),/620/);
  const cooldown=page.locator('[data-build-id^="u:"]:has-text("Sticky Bomb - Cooldown")').first();
  await cooldown.locator('[data-add-tier="4"]').nth(1).press('Enter');
  assert.equal(await cooldown.locator('[data-add-tier="4"]').first().getAttribute('data-count'),'0');
  await cooldown.locator('[data-confirm-tier]').press('Enter');
  assert.equal(await cooldown.locator('[data-add-tier="4"]').first().getAttribute('data-count'),'1');
  assert.equal(await page.locator('[data-mod] [data-config=tier][data-rank="4"]').count(),2);
  await pickHero(page,'Arc Warden');
  for(const [id,count] of [['caduceus',5],['hurricane_pike',4],['aghanims_shard',0]]){
   const button=page.locator('[data-build-id="i:'+id+'"]');
   assert.equal(await button.locator('.bp-cap').innerText(),'Sockets · '+count);
   assert.ok(await button.locator('.bp-add').isVisible());
  }
  assert.equal(await page.locator('article:has([data-build-id="i:caduceus"]) .bp-stats span').evaluateAll(nodes=>new Set(nodes.map(n=>getComputedStyle(n).color)).size),3);
  await pickHero(page,'Axe');
  assert.equal(await page.locator('[data-build-id^="i:"]').count(),12);
  assert.equal(await page.locator('[data-build-id^="a:"]').count(),0);
  assert.equal(await page.locator('[data-pool="1"]').textContent(),'Antiques · 13');
  const search=page.locator('#bpSearch');
  await search.fill('life steal');
  for(const id of ['i:satanic','i:ristuls_devotion'])assert.equal(await page.locator('[data-build-id="'+id+'"]').count(),1);
  assert.equal(await page.locator('article:has([data-build-id="i:satanic"]) .bp-effect').count(),2);
  await search.fill('range');
  assert.equal(await page.locator('[data-build-id="i:berserkers_sabatons"]').count(),0);

  assert.equal(await page.locator('[data-build-id="i:harpoon"]').count(),1);
  await page.locator('[data-pool="1"]').click();
  assert.equal(await page.locator('[data-build-id^="i:"]').count(),0);
  assert.equal(await page.locator('[data-build-id^="a:"]').count(),13);
  await search.fill('life steal');
  assert.equal(await page.locator('[data-build-id="a:paladin"]').count(),1);
  await search.fill('range');
  assert.equal(await page.locator('[data-build-id="a:penta"]').count(),1);
  await search.fill('');
  assert.ok(await page.locator('.bp-guide progress').isVisible());
  await page.locator('#bpGrid').click();
  assert.equal(await page.locator('[data-pick-hero]').count(),31);
  await page.locator('[data-browse="4"]').click();
  const target=page.locator('#bpResults [data-shop-key]').first();
  const parent=(await target.getAttribute('data-shop-key')).slice(2).split('/')[0];
  await target.click();
  const expectedHeroes=await page.evaluate(id=>heroes.filter(h=>v18Pool(V18_DATA.find(s=>s.id===id).name,h)),parent);
  assert.deepEqual(await page.locator('[data-pick-hero]').evaluateAll(nodes=>nodes.map(n=>n.dataset.pickHero)),expectedHeroes);
  await page.locator('[data-browse="1"]').click();
  await page.locator('#bpResults [data-shop-key="a:vambrace"]').click();
  assert.deepEqual(await shown(),await page.evaluate(list=>list.filter(h=>byId.vambrace.heroes.includes(h)),expectedHeroes));
  await page.locator('#bpReset').click();
  assert.equal(await page.locator('[data-pick-hero]').count(),31);
  await page.locator('#bpBack').click();
  await page.locator('#bpNew').click();
  await page.locator('[data-pick-hero="Axe"]').click();
  await page.locator('[data-pool="3"]').click();
  const helix=page.locator('[data-build-id="u:item_dark_carnival_affix_axe_counter_helix_dc_level"]');
  const skill=page.locator('[data-category="3"] .bp-entry');
  for(let i=0;i<2;i++){
   await helix.locator('[data-add-tier="3"]').first().click();
   await helix.locator('[data-confirm-tier]').click();
  }
  assert.equal(await skill.count(),1);
  assert.match(await skill.innerText(),/Legendary ×2/);
  assert.deepEqual(await shown(),['Axe']);
  await page.locator('#bpReset').click();
  assert.equal((await shown()).length,31);
  assert.match(await impact.innerText(),/4\s*→\s*8/);
  assert.match(await impact.innerText(),/Counter Helix/);
  assert.match(await impact.innerText(),/Pure damage per spin/);
  assert.match(await impact.innerText(),/160\s*→\s*≈ 240/);
  assert.match(await impact.innerText(),/\+80/);
  assert.match(await impact.innerText(),/Unconfirmed: Attacks per spin/);
  assert.equal(await skill.locator('[data-config=slot]').count(),0);
  assert.ok(await skill.locator('.bp-edit[open]').isVisible());
  const baseLevel=skill.locator('[data-config=level]');
  assert.equal(await baseLevel.count(),0);

  await skill.locator('[data-config=tier]').last().selectOption('2');
  assert.match(await impact.innerText(),/4\s*→\s*7/);
  assert.deepEqual(await skill.locator('.bp-augment-line strong').allTextContents(),['+2 levels','+1 level']);
  assert.doesNotMatch(await skill.innerText(),/Copy [12]/);
  for(const width of [1360,390]){
   await page.setViewportSize({width,height:844});
   assert.ok(await skill.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   assert.ok(await skill.locator('[data-remove]').evaluateAll(nodes=>nodes.length===2&&nodes.every(n=>n.offsetWidth===n.offsetHeight&&n.offsetWidth<=38)));
   assert.ok(await skill.locator('[data-config=tier]').first().evaluate(el=>el.offsetWidth<=250));
  }
  await page.setViewportSize({width:1360,height:900});
  await skill.locator('[data-remove]').last().click();
  assert.match(await impact.innerText(),/4\s*→\s*6/);
  assert.match(await impact.innerText(),/160\s*→\s*≈ 200/);

  await skill.locator('[data-decrement]').click();
  await page.locator('[data-pool="0"]').click();
  await page.locator('[data-build-id="i:satanic"]').click();
  const sat=page.locator('[data-sockets="i:satanic"]');
  await sat.locator(':scope > summary').click();
  assert.equal(await sat.locator('select').count(),3);
  await sat.locator('.bp-adjust summary').click();
  await sat.locator('input').fill('4');
  await sat.locator('input').press('Enter');
  await sat.locator('input').blur();
  assert.equal(await sat.locator('select').count(),4);
  await sat.locator('select').first().selectOption('active3');
  assert.equal(await sat.locator('select').first().inputValue(),'active3');
  assert.equal(await sat.locator('select').first().getAttribute('data-rank'),'3');
  assert.equal(await sat.locator('select').first().locator('option[data-rank="2"]').count(),3);
  assert.equal(await sat.locator('select').first().locator('option[value^="amp"]').count(),4);
  await sat.locator('select').nth(1).selectOption('amp2');
  assert.match(await sat.locator('.bp-amplified').innerText(),/131\.25%/);
  await sat.locator('select').nth(1).selectOption('');
  assert.equal(await sat.locator('.bp-amplified').count(),0);
  await page.locator('[data-build-id="i:satanic"]').click();
  for(const id of await page.locator('[data-build-id^="i:"]').evaluateAll(els=>els.map(e=>e.dataset.buildId)))await page.locator('[data-build-id="'+id+'"]').click();
  assert.equal(await page.locator('.bp-guide.over').count(),1);
  page.once('dialog',d=>d.accept());
  await page.locator('#bpDelete').click();
  await page.locator('#bpName').fill('Axe <test>');
  await page.locator('[data-build-id="i:assault"]').click();

  const passive=page.locator('[data-sockets="i:assault"] select').first();
  assert.equal(await passive.locator('option[value^="amp"]').count(),4);
  assert.equal(await passive.locator('option[value^="active"]').count(),0);
  await page.locator('[data-pool="1"]').click();
  await page.locator('[data-build-id="a:vambrace"]').click();
  const va=page.locator('[data-sockets="a:vambrace"]');
  await va.locator('summary').click();
  assert.equal(await va.locator('select').count(),4);
  await va.locator('select').first().selectOption('stats2');
  assert.equal((await page.locator('.bp-total strong').innerText()).replace(/\D/g,''),'7125');
  await page.locator('[data-move="a:vambrace"]').click();
  assert.match(await page.locator('.bp-pick').first().innerText(),/Vambrace/);
  await page.locator('[data-pool="2"]').click();
  assert.equal(await page.locator('[data-build-id]').count(),35);
  await page.locator('[data-pool="3"]').click();
  assert.equal(await page.locator('[data-build-id]').count(),17);
  await page.locator('[data-build-id]').first().locator('[data-add-tier]:enabled').first().click();
  await page.locator('[data-build-id]').first().locator('[data-confirm-tier]').click();
  await page.locator('[data-pool="4"]').click();
  await page.locator('[data-build-id]').first().locator('[data-add-tier]:enabled').first().click();
  await page.locator('[data-build-id]').first().locator('[data-confirm-tier]').click();
  assert.equal(await page.locator('.bp-pick').count(),5);
  assert.ok(await page.locator('.bp-compare .souv-ranks').first().isVisible());
  await page.locator('#bpCopy').click();
  await va.locator('summary').click();
  await va.locator('select').first().selectOption('stats0');
  await page.locator('[data-remove="i:assault"]').click();
  await pickHero(page,'Lina');
  assert.equal(await page.locator('.bp-pick').count(),0);
  assert.equal(await page.locator('[data-build-id="i:assault"]').count(),0);
  await pickHero(page,'Axe');
  assert.equal(await page.locator('.bp-pick').count(),4);
  await page.locator('#bpPlans').selectOption('0');
  assert.equal(await page.locator('.bp-pick').count(),5);
  assert.equal(await page.locator('#bpName').inputValue(),'Axe <test>');
  assert.equal(await page.evaluate(()=>JSON.stringify([state.hero,state.pins,state.runAugments,state.runSouvenirs])),runsBefore);
  const restored=await browser.newContext({storageState:await page.context().storageState(),viewport:{width:390,height:844}});
  const reopened=await restored.newPage();
  await reopened.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
  try{
   await reopened.goto(url);
   await reopened.locator('[data-v16-page=builds]').click();
   assert.equal(await reopened.locator('#bpName').inputValue(),'Axe <test>');
   assert.equal(await reopened.locator('.bp-pick').count(),5);
   assert.equal(await reopened.locator('[data-sockets="a:vambrace"] select').first().inputValue(),'stats2');
   reopened.on('dialog',d=>d.accept());
   await reopened.locator('#bpStart').click({timeout:5000});
   assert.ok(await reopened.locator('#compactToggle').isVisible());
   assert.ok(await reopened.evaluate(()=>state.compact&&state.hero==='Axe'&&state.pins.includes('vambrace')));
   assert.ok(await reopened.evaluate(()=>state.runGuide.goals.length>0&&state.runAugments.length===2&&!state.runSouvenirs.length));
   assert.equal(await reopened.locator('#runImpact .bp-impact-group').count(),2);
   assert.ok(await reopened.locator('#runImpact .bp-impact-line').first().isVisible());
   await reopened.locator('#runShopping [data-buy="i:assault"]').click({timeout:5000});
   const progress=await reopened.evaluate(()=>state.checked);
   assert.ok(progress.length);
   await reopened.locator('#compactToggle').click();
   assert.equal(await reopened.locator('#bpStart').isVisible(),false);
   await pickHero(reopened,'Lina');
   await reopened.locator('#bpResume').click({timeout:5000});
   assert.deepEqual(await reopened.evaluate(()=>state.checked),progress);
   await reopened.locator('#compactToggle').click();
   assert.equal(await reopened.locator('#bpRoster [aria-pressed=true]').getAttribute('data-pick-hero'),'Axe');
   await reopened.locator('[data-remove="a:vambrace"]').click();
   await reopened.locator('#bpStart').click({timeout:5000});
   assert.ok(await reopened.evaluate(()=>!state.pins.length&&state.compact));
   assert.deepEqual(await reopened.evaluate(()=>state.checked),progress);
   await reopened.locator('#navPlanner').click();
   for(const pool of [3,4]){
    await reopened.locator('[data-pool="'+pool+'"]').click();
    const cells=reopened.locator('.bp-compare .souv-ranks').first().locator('.souv-rank');
    assert.equal(await cells.count(),5);
    assert.equal(await cells.evaluateAll(els=>new Set(els.map(x=>x.offsetTop)).size),1);
   }
    const allHeroes=await reopened.evaluate(()=>[...heroes]);
   for(const h of allHeroes){
    await pickHero(reopened,h);
    assert.ok((await reopened.locator('.bp-cap').allTextContents()).every(v=>/^Sockets · \d+$/.test(v)));
    const counts=await reopened.locator('#bpTabs button').allTextContents();
    assert.equal(counts.length,5);
    assert.equal(await reopened.locator('[data-build-id^="i:"]').count(),Number(counts[0].split(' · ').pop()),h);
    await reopened.locator('[data-pool="1"]').click();
    assert.equal(await reopened.locator('[data-build-id^="a:"]').count(),Number(counts[1].split(' · ').pop()),h);
    assert.equal(await reopened.locator('[data-build-id^="i:"]').count(),0);
    assert.ok(counts.every(text=>Number(text.split(' · ').pop())>0),h+' '+counts);
   }
   // Run every compatible augment through the real planner in an isolated browser context.
   const fixtures=await reopened.evaluate(names=>{
    const book={},expectations={};
    for(const hero of names){
     const picks=[],modifiers={},expected=[];
     const add=(id,groups)=>{
      const tier=[3,2,1,0].find(i=>groups.some(g=>g.values.some(v=>Number(v.tiers[i]))));
      if(tier===undefined)return;
      picks.push(id);modifiers[id]={tier};
      expected.push([id,groups.filter(g=>g.values.some(v=>Number(v.tiers[tier]))).length]);
     };
     for(const r of window.MidwaySkillAugments.records.filter(x=>x.hero===hero))add('u:'+r.id,r.abilities);
     for(const s of V18_DATA.filter(x=>v18Pool(x.name,hero)&&x.augments.length)){
      picks.push('s:'+s.id);
      for(const aug of s.augments)add('u:'+s.id+'/'+aug.id,[aug]);
     }
     book[hero]={index:0,plans:[{name:'Coverage',picks,modifiers}]};expectations[hero]=expected;
    }
    localStorage.setItem('midway-builds-v1-local',JSON.stringify({book,heroPick:names[0]}));
    return expectations;
   },allHeroes);
   await reopened.reload();
   await reopened.locator('[data-v16-page=builds]').click();
   for(const h of allHeroes){
    await pickHero(reopened,h);
    const seen=await reopened.locator('#bpList .bp-impact').evaluate(el=>{
     const targets={};
     for(const card of el.querySelectorAll('article'))for(const id of new Set([...card.querySelectorAll('[data-source]')].map(line=>line.dataset.source)))targets[id]=(targets[id]||0)+1;
     return {targets,bad:/NaN|undefined|Infinity/.test(el.innerText)};
    });
    assert.ok(!seen.bad,h);
    for(const [id,count] of fixtures[h])assert.equal(seen.targets[id],count,h+' '+id);
   }
   console.log('Impact coverage',allHeroes.length,'heroes',new Set(Object.values(fixtures).flat().map(x=>x[0])).size,'distinct augments');
  }finally{await restored.close()}
 }
 {
  await page.locator('[data-v16-page=sandbox]').click();
  const box=page.locator('.sb');
  await box.locator('.sb-steps select').selectOption('6');
  assert.match(await box.locator('code').first().textContent(),/difficulty=6 /);
  const find=box.locator('input');
  for (const [group,term,id] of [
   [0,'rubick scepter','item_dark_carnival_tome_of_aghanim'],
   [0,'rubik shard','item_dark_carnival_scroll_of_aghanim'],
   [0,'soul booster','item_soul_booster'],
   [2,'eldritch cleanser','item_dark_carnival_socket_tool_cleanse'],
   [2,'extractor','item_dark_carnival_socket_tool_extract'],
   [2,'glass cannon','item_dark_carnival_affix_event_npc_glass_cannon'],
   [2,'adjacent amplifier','item_dark_carnival_affix_support_adjacent'],
   [0,'black king','item_black_king_bar'],
   [0,'vambrace','item_dc_vambrace'],
   [1,'ataques cleave','item_dark_carnival_relic_dark_rift_scythe'],
   [2,'duplicator','item_dark_carnival_socket_tool_duplicate'],
   [2,'celestial hammer damage','item_dark_carnival_affix_dawnbreaker_celestial_hammer_damage']
  ]) {
   await box.locator('[data-sb="'+group+'"]').click();
   await find.fill(term);
   const card=box.locator('article').filter({hasText:id});
   assert.equal(await card.locator('code').textContent(),'dota_create_item '+id);
   const image=card.locator('img');
   assert.match(await image.getAttribute('src'),/^(https:\/\/|data:image\/)/);
   if(term==='rubick scepter'){
    await image.dispatchEvent('error');
    assert.ok(await image.isHidden());
    assert.ok(await card.locator('.sb-thumb svg').isVisible());
   }
  }
  for (const [group,size] of [250,186,835].entries()) {
   await box.locator('[data-sb="'+group+'"]').click();
   await find.fill('');
   assert.equal(await box.locator('output').textContent(),size+' / '+size);
  }
  const heroFilter=box.locator('.sb-hero');
  assert.equal(await heroFilter.locator('option').count(),33);
  await heroFilter.selectOption('Axe');
  await find.fill('helix');
  const names=await box.locator('article h3').allTextContents();
  assert.ok(names.length && names.every(n=>n.startsWith('Axe · ') && /helix/i.test(n)));
  await find.fill('');
  await box.locator('[data-sb="0"]').click();
  assert.ok(await heroFilter.isHidden());
  assert.equal(await box.locator('output').textContent(),'250 / 250');
  await box.locator('[data-sb="2"]').click();
  assert.equal(await heroFilter.inputValue(),'Axe');
  await heroFilter.selectOption('Bex & Bogg');
  assert.ok((await box.locator('article h3').first().textContent()).startsWith('Bex & Bogg · '));
  await heroFilter.selectOption('other');
  assert.ok(await box.locator('article').filter({hasText:'Augment Cleanser'}).count());
  await heroFilter.selectOption('');
  assert.equal(await box.locator('output').textContent(),'835 / 835');
  const chooseType=key=>box.locator('[data-sb-type="'+key+'"]').click();
  for(const [key,count] of Object.entries({skill:557,souvenir:238,item:9,npc:20,eldritch:11})){
   await chooseType(key);
   assert.equal(await box.locator('output').textContent(),count+' / 835');
   assert.equal(await heroFilter.isVisible(),key==='skill');
  }
  await chooseType('skill');
  await heroFilter.selectOption('Axe');
  await find.fill('helix');
  assert.equal(await box.locator('article').count(),4);
  await find.fill('');
  await chooseType('item');
  assert.equal(await box.locator('[data-sb-type="tools"]').count(),0);
  assert.equal(await box.locator('article').count(),9);
  assert.equal(await box.locator('article code').filter({hasText:'socket_tool_'}).count(),4);
  assert.equal(await box.locator('article code').filter({hasText:'affix_'}).count(),5);
  await find.fill('cleanser');
  assert.equal(await box.locator('article code').textContent(),'dota_create_item item_dark_carnival_socket_tool_cleanse');
  await find.fill('');
  await chooseType('skill');
  assert.equal(await heroFilter.inputValue(),'Axe');
  await box.locator('[data-sb="0"]').click();
  await chooseType('rubick');
  assert.equal(await box.locator('article').count(),2);
  await chooseType('antique');
  assert.equal(await box.locator('output').textContent(),'55 / 250');
  await find.fill('vambrace');
  assert.ok(await box.locator('article').filter({hasText:'item_dc_vambrace'}).count());
  await find.fill('');
  await box.locator('[data-sb="1"]').click();
  assert.ok(await box.locator('.sb-types').isHidden());
  assert.equal(await heroFilter.inputValue(),'');
  await heroFilter.selectOption('Axe');
  assert.equal(await box.locator('output').textContent(),'35 / 186');
  await chooseType('main');
  assert.equal(await box.locator('article').count(),16);
  await find.fill('aziyog');
  assert.equal(await box.locator('article code').textContent(),'dota_create_item item_dark_carnival_relic_dark_rift_scythe');
  await find.fill('');
  await chooseType('flex');
  assert.equal(await box.locator('article').count(),19);
  await box.locator('[data-sb="2"]').click();
  assert.equal(await heroFilter.inputValue(),'Axe');
  await heroFilter.selectOption('Kez');
  await box.locator('[data-sb="1"]').click();
  assert.equal(await heroFilter.inputValue(),'Axe');
  assert.equal(await box.locator('article').count(),19);
  await heroFilter.selectOption('');
  assert.equal(await box.locator('output').textContent(),'186 / 186');
  assert.ok(await box.locator('.sb-types').isHidden());
  await box.locator('[data-sb="0"]').click();
  assert.equal(await box.locator('output').textContent(),'55 / 250');
  await chooseType('all');
  await box.locator('[data-sb="2"]').click();
  await chooseType('all');
  assert.equal(await heroFilter.inputValue(),'');
  await find.fill('zzzzzzzzzz');
  assert.equal(await box.locator('article').count(),0);
  await find.fill('');
 }
 await page.locator('#navLibrary summary').click();await page.locator('[data-v16-page=augments]').click();
 assert.ok(await page.locator('.beta-augment .skill-art[data-skill-id]').count()>=36);
 assert.equal(await page.locator('.beta-augment').first().locator('[data-skill-id]').first().getAttribute('data-skill-id'),'hoodwink_acorn_shot');
 const augmentCard=page.locator('.beta-augment').first();assert.equal(await augmentCard.locator('select').count(),0);
 await augmentCard.locator('[data-aug-tier="2"]').first().click();assert.equal(await augmentCard.locator('[data-aug-tier="2"]').first().getAttribute('aria-pressed'),'true');assert.equal(await augmentCard.locator('[data-aug-tier="0"]').first().getAttribute('aria-pressed'),'false');
 assert.deepEqual(errors,[]);
 // One consent starts refresh, older pages, then enrichment without further clicks.
 const one=await browser.newPage({viewport:{width:1440,height:900}});
 await one.route('**/*',route=>route.request().url().startsWith(url)||route.request().url().startsWith('data:')?route.continue():route.abort());
 await one.goto(url,{waitUntil:'domcontentloaded'});
 const requests=[];
 const basic=(matchId,sequence)=>({matchId,sequence,hero:'Axe',result:'unknown',date:'2026-12-08T12:00:00Z',itemIds:[],source:'steam-history',classification:'event-history-lobby-12-four-player'});
 const b1=basic('301','1301'),b2=basic('300','1300');
 await one.route(configuredEndpoint,async route=>{
  const req=route.request().postDataJSON();requests.push(req);assert.equal(req.account,'45678');
  let response={schema:'midway-steam-runs-v1',accountId:'45678',checkedAt:new Date().toISOString(),warnings:[]};
  if(req.details){
   assert.deepEqual(req.details.map(r=>r.matchId).sort(),['300','301']);
   response={...response,mode:'details',attempted:req.details.map(r=>r.matchId),runs:[b1,b2].map(r=>({...r,result:'win',duration:1200,deaths:3,source:'steam-sequence',classification:'event-19-lobby-12-four-player'}))};
  }else if(req.cursor){assert.equal(req.cursor,'300');response={...response,runs:[b2],nextCursor:null};}
  else response={...response,runs:[b1],nextCursor:'300'};
  await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(response)});
 });
 await one.clock.install();
 await one.locator('#steamAccount').fill('45678');
 one.once('dialog',d=>d.accept());
 await one.locator('#ptSaveAccount').click();
 await one.waitForFunction(()=>document.querySelector('#ptStatus')?.textContent.includes('Finding older event matches'));
 assert.equal(requests.length,1);
 assert.equal(await one.locator('.pt-kpi').nth(0).locator('b').textContent(),'1');
 await one.clock.fastForward(65000);
 await one.waitForFunction(()=>document.querySelector('#ptStatus')?.textContent.includes('remaining in this pass'));
 assert.equal(requests.length,2);
 assert.equal(await one.locator('.pt-kpi').nth(0).locator('b').textContent(),'2');
 await one.clock.fastForward(65000);
 await one.waitForFunction(()=>document.querySelector('#ptStatus')?.textContent.includes('Sync pass finished'));
 assert.equal(requests.length,3);
 assert.equal(await one.locator('#ptDetailCount').textContent(),'2/2');
 assert.equal(await one.locator('#ptStopSync').count(),0);
 const oneProfile=await one.evaluate(()=>JSON.parse(localStorage.getItem('midway-steam-tracker-v1')).profiles['45678']);
 assert.equal(oneProfile.fullSyncEnabled,true);assert.equal(oneProfile.nextCursor,null);assert.equal(oneProfile.runs.length,2);
 await one.close();
 // New Worker capability accelerates batches; older mock above stays compatible.
 const fast=await browser.newPage({viewport:{width:1440,height:900}});
 await fast.route('**/*',route=>route.request().url().startsWith(url)||route.request().url().startsWith('data:')?route.continue():route.abort());
 await fast.goto(url,{waitUntil:'domcontentloaded'});
 const fastRows=Array.from({length:12},(_,i)=>basic(String(400+i),String(1400+i)));
 const fastRequests=[];
 let throttled=false;
 await fast.route(configuredEndpoint,async route=>{
  const req=route.request().postDataJSON();fastRequests.push(req);
  let response={schema:'midway-steam-runs-v1',accountId:'56789',maxDetailBatch:10,syncPace:2,checkedAt:new Date().toISOString(),warnings:[]};
  if(!req.details)response={...response,runs:fastRows,nextCursor:null};
  else if(!throttled){throttled=true;await route.fulfill({status:429,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({error:'Too many requests'})});return;}
  else response={...response,mode:'details',attempted:req.details.map(r=>r.matchId),retryable:null,runs:req.details.map(d=>({...fastRows.find(r=>r.matchId===d.matchId),result:'win',duration:900,deaths:2,source:'steam-sequence',classification:'event-19-lobby-12-four-player'}))};
  await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(response)});
 });
 await fast.clock.install();
 await fast.locator('#steamAccount').fill('56789');
 fast.once('dialog',d=>d.accept());
 await fast.locator('#ptSaveAccount').click();
 await fast.waitForFunction(()=>document.querySelector('#ptStatus')?.textContent.includes('remaining in this pass'));
 assert.equal(await fast.locator('#ptSyncProgress').getAttribute('max'),'12');
 assert.equal(await fast.locator('#ptSyncProgress').getAttribute('value'),'0');
 assert.ok((await fast.locator('#ptSyncTiming').textContent()).includes('Next request in'));
 assert.equal(fastRequests.length,1);
 await fast.clock.fastForward(22000);
 await fast.waitForFunction(()=>document.querySelector('#ptStatus')?.textContent.includes('retrying more slowly'));
 assert.equal(fastRequests[1].details.length,10);
 await fast.clock.fastForward(30000);
 assert.equal(fastRequests.length,2);
 await fast.clock.fastForward(35000);
 await fast.waitForFunction(()=>document.querySelector('#ptDetailCount')?.textContent==='10/12');
 await fast.waitForFunction(()=>document.querySelector('#ptSyncProgress')?.getAttribute('value')==='10');
 assert.deepEqual(fastRequests[1].details,fastRequests[2].details);
 await fast.clock.fastForward(22000);
 await fast.waitForFunction(()=>document.querySelector('#ptStatus')?.textContent.includes('Sync pass finished'));
 assert.equal(fastRequests[3].details.length,2);
 assert.equal(await fast.locator('#ptDetailCount').textContent(),'12/12');
 assert.equal(await fast.locator('#ptSyncProgress').count(),0);
 await fast.close();
 // All pending matches, including those previously checked without results, are queued.
 // Hiding the page and reloading preserve the same consent and bounded pass.
 const continuous=await browser.newPage({viewport:{width:1440,height:900}});
 await continuous.route('**/*',route=>route.request().url().startsWith(url)||route.request().url().startsWith('data:')?route.continue():route.abort());
 await continuous.goto(url,{waitUntil:'domcontentloaded'});
 const continuousRows=Array.from({length:3},(_,i)=>basic(String(600+i),String(1600+i)));
 await continuous.evaluate(runs=>localStorage.setItem('midway-steam-tracker-v1',JSON.stringify({account:'67891',profiles:{'67891':{runs,syncEnabled:true,fullSyncEnabled:true,detailAttempted:['600'],maxDetailBatch:10,lastSync:new Date().toISOString()}}})),continuousRows);
 await continuous.reload({waitUntil:'domcontentloaded'});
 await continuous.clock.install();
 const continuousRequests=[];
 await continuous.route(configuredEndpoint,async route=>{
  const req=route.request().postDataJSON();continuousRequests.push(req);
  assert.ok(req.details);
  const completed=req.details.filter(d=>continuousRequests.length>1||d.matchId!=='600');
  const response={schema:'midway-steam-runs-v1',accountId:'67891',maxDetailBatch:10,mode:'details',attempted:req.details.map(d=>d.matchId),retryable:null,warnings:[],runs:completed.map(d=>({...continuousRows.find(r=>r.matchId===d.matchId),result:'win',duration:900,deaths:2,source:'steam-sequence',classification:'event-19-lobby-12-four-player'}))};
  await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(response)});
 });
 continuous.once('dialog',d=>d.accept());
 await continuous.locator('#ptAdvanced summary').click();
 await continuous.locator('#ptAutoDetails').click();
 await continuous.waitForFunction(()=>document.querySelector('#ptStatus')?.textContent.includes('Second pass'));
 assert.equal(continuousRequests.length,1);assert.equal(continuousRequests[0].details.length,3);
 assert.equal(await continuous.locator('#ptDetailCount').textContent(),'2/3');
 await continuous.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
 await continuous.clock.fastForward(130000);
 assert.equal(continuousRequests.length,1);
 assert.ok((await continuous.locator('#ptStatus').textContent()).includes('Resumes automatically'));
 await continuous.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));});
 await continuous.waitForFunction(()=>document.querySelector('#ptDetailCount')?.textContent==='3/3');
 assert.equal(continuousRequests.length,2);
 assert.equal(continuousRequests[1].details.length,1);
 assert.equal(continuousRequests[1].details[0].matchId,'600');
 assert.equal(await continuous.evaluate(()=>sessionStorage.getItem('midway-active-sync-v1')),null);
 assert.equal(await continuous.locator('#ptAutoDetails').isEnabled(),false);
 // Restore an interrupted checkpoint without prompting or repeating completed matches.
 await continuous.evaluate(runs=>{
  const key='midway-steam-tracker-v1',s=JSON.parse(localStorage.getItem(key)),p=s.profiles['67891'];
  p.runs=runs;p.detailAttempted=[];p.lastSync=new Date().toISOString();localStorage.setItem(key,JSON.stringify(s));
  sessionStorage.setItem('midway-active-sync-v1',JSON.stringify({account:'67891',full:false,phase:'details',pages:0,cursors:[],remaining:runs.map(r=>r.matchId),round:0,failures:0,backoff:0,lastRequestAt:0}));
 },continuousRows);
 await continuous.reload({waitUntil:'domcontentloaded'});
 await continuous.waitForFunction(()=>document.querySelector('#ptDetailCount')?.textContent==='3/3');
 assert.equal(continuousRequests.length,3);
 assert.equal(await continuous.evaluate(()=>sessionStorage.getItem('midway-active-sync-v1')),null);
 await continuous.close();
 // Backfill already-detailed legacy matches that lack teammate IDs; preserve results.
 const recover=await browser.newPage({viewport:{width:1440,height:900}});
 await recover.route('**/*',route=>route.request().url().startsWith(url)||route.request().url().startsWith('data:')?route.continue():route.abort());
 await recover.goto(url,{waitUntil:'domcontentloaded'});
 const recoveryRows=Array.from({length:3},(_,i)=>({...basic(String(800+i),String(1800+i)),source:'steam-sequence',classification:'event-19-lobby-12-four-player',result:'win',duration:900,deaths:2,teammates:[]}));
 await recover.evaluate(runs=>localStorage.setItem('midway-steam-tracker-v1',JSON.stringify({account:'67892',profiles:{'67892':{runs,syncEnabled:true,fullSyncEnabled:true,maxDetailBatch:10,lastSync:new Date().toISOString()}}})),recoveryRows);
 await recover.reload({waitUntil:'domcontentloaded'});
 await recover.clock.install();
 const recoveryRequests=[];
 await recover.route(configuredEndpoint,async route=>{
  const req=route.request().postDataJSON();recoveryRequests.push(req);
  let response={schema:'midway-steam-runs-v1',accountId:'67892',teammateRecovery:1,maxDetailBatch:10,checkedAt:new Date().toISOString(),warnings:[]};
  if(!req.details)response={...response,runs:[],teamUpdates:[],nextCursor:null};
  else response={...response,mode:'details',attempted:req.details.map(r=>r.matchId),retryable:null,runs:req.details.map(d=>({...recoveryRows.find(r=>r.matchId===d.matchId),teammates:[{id:'87654',hero:'Axe'}]}))};
  await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(response)});
 });
 await recover.locator('#ptSaveAccount').click();
 await recover.waitForFunction(()=>document.querySelector('#ptStatus')?.textContent.includes('remaining in this pass'));
 await recover.clock.fastForward(32000);
 await recover.waitForFunction(()=>document.querySelector('#ptStatus')?.textContent.includes('Sync pass finished'));
 assert.equal(recoveryRequests.length,2);assert.equal(recoveryRequests[1].details.length,3);
 const recovered=await recover.evaluate(()=>JSON.parse(localStorage.getItem('midway-steam-tracker-v1')).profiles['67892']);
 assert.equal(recovered.runs.length,3);assert.equal(recovered.peerRecoveryAttempted.length,3);assert.ok(recovered.runs.every(r=>r.result==='win'&&r.teammates[0].id==='87654'));
 await recover.locator('#navGroup summary').click();await recover.locator('#navParty').click();assert.equal(await recover.locator('.peer-card').count(),1);assert.ok((await recover.locator('.peer-card').textContent()).includes('87654'));
 await recover.close();
 // Advanced metadata beta: consent, queue, provisional values, replay precedence and preservation.
 const meta=await browser.newPage({viewport:{width:1440,height:900}});const metaErrors=[];meta.on('pageerror',e=>metaErrors.push(e.message));
 await meta.route('**/*',route=>route.request().url().startsWith(url)||route.request().url().startsWith('data:')?route.continue():route.abort());
 await meta.goto(url,{waitUntil:'domcontentloaded'});
 const metaRows=[{...basic('901','1901'),source:'steam-sequence',classification:'event-19-lobby-12-four-player',result:'win',duration:900,deaths:2,teammates:[{id:'87654',hero:'Lina'}]},tracked('902','Lina','win',700,3,'2026-12-09T12:00:00Z'),{...basic('903','1903'),source:'steam-sequence',classification:'event-19-lobby-12-four-player',result:'loss',duration:900,deaths:2}];
 await meta.evaluate(runs=>localStorage.setItem('midway-steam-tracker-v1',JSON.stringify({account:'67893',profiles:{'67893':{runs,syncEnabled:true,fullSyncEnabled:true,metadataBeta:true,metadataEnabled:false,syncPace:2,maxDetailBatch:10,lastSync:new Date().toISOString()}}})),metaRows);
 await meta.reload({waitUntil:'domcontentloaded'});await meta.clock.install();const metaCalls=[];let shortQuota=true;
 await meta.route(configuredEndpoint,async route=>{const req=route.request().postDataJSON();metaCalls.push(req);if(!req.metadataMatch){assert.ok(!req.details);await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({schema:'midway-steam-runs-v1',accountId:'67893',metadataBeta:1,syncPace:2,maxDetailBatch:10,runs:[],nextCursor:null,checkedAt:new Date().toISOString(),warnings:[]})});return;}assert.ok(['901','903'].includes(req.metadataMatch));if(shortQuota){shortQuota=false;const retryAt=await meta.evaluate(()=>Date.now()+30000);await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({status:'metadata-paused',reason:'internal-budget',retryScope:'minute',retryAt,accountId:'67893',matchId:req.metadataMatch})});return;}const run={...metaRows.find(r=>r.matchId===req.metadataMatch),source:'midway-public-metadata',classification:'dark-carnival-metadata',metadataIntegrity:'provisional',metadataTransport:'http',stats:{damage:344,healing:87,bossDamage:0,damageTaken:50,kills:10,deaths:2,goldEarned:300},difficulty:2,items:[],souvenirs:[],augments:[],rounds:[]};await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({status:'decoded',accountId:'67893',matchId:req.metadataMatch,run})})});
 assert.equal(await meta.locator('#ptMetadataToggle').count(),0);assert.ok((await meta.locator('.pt-metadata-status').textContent()).includes('Resync includes public advanced stats'));
 assert.equal(metaCalls.length,0);await meta.locator('#ptSaveAccount').click();
 await meta.waitForFunction(()=>document.querySelector('.beta-sync-head')?.textContent.includes('Fetching advanced event stats'));
 assert.equal(metaCalls.length,1);assert.equal(metaCalls[0].metadataMatch,undefined);await meta.clock.fastForward(16000);
 await meta.waitForFunction(()=>document.querySelector('#ptMetadataCoverage')?.textContent.includes('Minute budget'));
 assert.equal(metaCalls.length,2);assert.equal(await meta.locator('#ptStopSync').count(),1);await meta.clock.fastForward(15000);assert.equal(metaCalls.length,2);await meta.clock.fastForward(17000);
 await meta.waitForFunction(()=>document.querySelector('#ptMetadataCoverage')?.textContent.includes('2/3'));
 assert.equal(metaCalls.length,3);assert.equal(metaCalls[1].metadataMatch,metaCalls[2].metadataMatch);await meta.clock.fastForward(16000);await meta.waitForFunction(()=>document.querySelector('#ptMetadataCoverage')?.textContent.includes('3/3'));assert.equal(metaCalls.length,4);const metaSaved=await meta.evaluate(()=>JSON.parse(localStorage.getItem('midway-steam-tracker-v1')).profiles['67893']);assert.equal(metaSaved.metadataEnabled,true);assert.equal(metaSaved.runs.find(r=>r.matchId==='901').stats.healing,87);assert.equal(metaSaved.runs.find(r=>r.matchId==='902').source,'midway-replay');assert.equal(metaSaved.runs.find(r=>r.matchId==='901').sequence,'1901');assert.equal(metaSaved.runs.find(r=>r.matchId==='901').teammates.length,1);
 await meta.locator('[data-pt-match="901"] > summary').click();assert.ok((await meta.locator('[data-pt-match="901"] .pt-run-detail').textContent()).includes('HTTP'));assert.ok((await meta.locator('[data-pt-match="901"] .pt-run-detail').textContent()).includes('344'));assert.deepEqual(metaErrors,[]);
 // New missing match: a quota pause stops the metadata phase and preserves previous scores.
 await meta.evaluate(r=>{const k='midway-steam-tracker-v1',s=JSON.parse(localStorage.getItem(k)),p=s.profiles[s.account];p.runs.push(r);localStorage.setItem(k,JSON.stringify(s))},{...basic('904','1904'),source:'steam-sequence',classification:'event-19-lobby-12-four-player',result:'win',duration:900,deaths:2});
 await meta.reload({waitUntil:'domcontentloaded'});await meta.unroute(configuredEndpoint);let limitedCalls=0;
 await meta.route(configuredEndpoint,async route=>{const req=route.request().postDataJSON();if(req.metadataMatch){limitedCalls++;await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({status:'metadata-paused',reason:'free-budget-paused',retryAt:Date.now()+3600000,accountId:'67893',matchId:req.metadataMatch})});return}await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({schema:'midway-steam-runs-v1',accountId:'67893',metadataBeta:1,syncPace:2,maxDetailBatch:10,runs:[],nextCursor:null,checkedAt:new Date().toISOString(),warnings:[]})})});
 await meta.locator('#ptSaveAccount').click();await meta.waitForFunction(()=>document.querySelector('.beta-sync-head')?.textContent.includes('Fetching advanced event stats'));await meta.clock.fastForward(16000);
 await meta.waitForFunction(()=>document.querySelector('#ptMetadataCoverage')?.textContent.includes('temporarily paused'));assert.equal(limitedCalls,1);await meta.clock.fastForward(120000);assert.equal(limitedCalls,1);
 const savedAfterPause=await meta.evaluate(()=>JSON.parse(localStorage.getItem('midway-steam-tracker-v1')).profiles['67893']);assert.equal(savedAfterPause.runs.length,4);assert.ok(savedAfterPause.metadataPausedUntil>0);assert.equal(savedAfterPause.runs.find(r=>r.matchId==='901').stats.healing,87);assert.deepEqual(metaErrors,[]);
 const coverageRows=Array.from({length:102},(_,i)=>{
  const id=String(80000+i);
  if(i>=91)return {...metaRows[0],matchId:id,sequence:String(90000+i)};
  const row=tracked(id,'Lina','win',700,3,'2026-12-09T12:00:00Z');
  if(i>=57)delete row.stats.goldEarned;
  return row;
 });
 await meta.evaluate(runs=>localStorage.setItem('midway-steam-tracker-v1',JSON.stringify({account:'67893',profiles:{'67893':{runs,metadataBeta:true,syncEnabled:false}}})),coverageRows);
 await meta.reload({waitUntil:'domcontentloaded'});
 assert.match(await meta.locator('.pt-sync-diagnostics').textContent(),/91\/102 · with all 5 stats.*0 partial · 11 history only/);
 assert.equal(await meta.locator('.pt-sync-meter').getAttribute('aria-valuenow'),'91');
 assert.deepEqual(metaErrors,[]);await meta.close();
 // Party import is separate from the existing player's local history.
 await page.evaluate(()=>{const k='midway-steam-tracker-v1',s=JSON.parse(localStorage.getItem(k)),p=s.profiles[s.account];if(p.runs.length<3)throw Error('Need three fixture runs');p.runs.slice(0,3).forEach((r,i)=>{r.teammates=[{id:'98765',hero:'Axe'},...(i<2?[{id:'98766',hero:'Lina'}]:[])]});p.teammateProfiles={'98765':{name:'Frequent fixture',avatar:null,at:Date.now()},'98766':{name:'Rare fixture',avatar:null,at:Date.now()}};localStorage.setItem(k,JSON.stringify(s))});
 const beforeParty=await page.evaluate(()=>localStorage.getItem('midway-steam-tracker-v1'));
 await page.locator('#navGroup summary').click();await page.locator('#navParty').click();
 await page.locator('#partyHub').waitFor();
 assert.ok(await page.getByRole('heading',{name:'Friends Scoreboard',exact:true}).isVisible());
 assert.equal(await page.locator('#partyAdvanced').count(),0);
 assert.equal(await page.locator('.peer-top').count(),1);
 assert.equal(await page.locator('.peer-card').count(),1);
 assert.ok((await page.locator('.peer-privacy').textContent()).includes('Expose Public Match Data'));
 assert.ok((await page.locator('.peer-card').textContent()).includes('Frequent fixture'));
 assert.ok(!(await page.locator('.peer-section').textContent()).includes('Rare fixture'));
 assert.equal(await page.locator('#peerMin').inputValue(),'3');
 assert.equal(await page.locator('#partyFile').count(),0);
 assert.equal(await page.locator('#versusRight').count(),0);
 assert.equal(await page.locator('.party-ranking-info').count(),0);
 assert.equal(await page.locator('.party-leaderboard,.party-member-chip,.party-ranking-coverage,#partyRankLoad').count(),0);
 assert.equal(await page.locator('#navPlanner[data-v16-page="builds"] + #navGroup').count(),1);
 assert.equal(await page.locator('#navParty').textContent(),'Friends Scoreboard');
 assert.equal(await page.locator('#navGroup #navParty + #navActivity').count(),1);
 assert.equal(await page.evaluate(()=>localStorage.getItem('midway-steam-tracker-v1')),beforeParty);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#partyHub').waitFor();
 assert.ok((await page.locator('.peer-card').textContent()).includes('Frequent fixture'));
 // Souvenir library keeps source values and local collection actions.
 
 await page.locator('#navLibrary summary').click();await page.locator('[data-v16-page=souvenirs]').click();
 assert.equal(await page.locator('#souvCards .souv-card').count(),184);
 await page.locator('#souvSearch').fill('staff');
 await page.locator('#souvHero18').click();
 assert.equal(await page.locator('#souvGallery [data-gallery-hero]').count(),32);
 await page.locator('#souvFindHero').fill('tech');
 assert.equal(await page.locator('#souvGallery [data-gallery-hero]:visible').count(),1);
 await page.locator('[data-gallery-hero="Techies"]').click();
 assert.equal(await page.locator('#souvSearch').inputValue(),'staff');
 assert.ok((await page.locator('#souvCards').innerText()).includes('Staff of the Scion'));
 await page.locator('#souvHero18').click();
 await page.locator('[data-gallery-hero=""]').click();
 await page.locator('#souvSearch').fill("Adept's Talon");
 assert.equal(await page.locator('#souvCards .souv-card').count(),1);
 await page.locator('.souv-aug summary').click();
 assert.deepEqual(await page.locator('.souv-rank small').allTextContents(),['Common','Uncommon','Rare','Legendary']);
 assert.deepEqual(await page.locator('.souv-rank b').allTextContents(),['0','0','30','45']);
 await page.locator('.souv-pools summary').click();
 assert.ok(await page.locator('.souv-hero-chip').first().isVisible());
 assert.ok((await page.locator('.souv-pools summary').textContent()).includes('Compatible heroes'));
 await page.locator('#midwayLanguage').selectOption('pt');
 assert.ok((await page.locator('.souv-pools summary').textContent()).includes('Heróis compatíveis'));
 await page.locator('#midwayLanguage').selectOption('en');
 assert.ok((await page.locator('.souv-pools summary').textContent()).includes('Compatible heroes'));
 await page.locator('[data-v17-souv-mode=collection]').click();
 await page.locator('#souvHero18').click();
 await page.keyboard.press('Escape');
 assert.ok(!await page.locator('#souvGallery').isVisible());
 const originalCollection=await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-run-planner-v1')).souvenirDone);
 await page.locator('[data-v17-own]').click();
 assert.notDeepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-run-planner-v1')).souvenirDone),originalCollection);
 await page.locator('[data-v17-own]').click();
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-run-planner-v1')).souvenirDone),originalCollection);
 assert.equal(await page.evaluate(()=>localStorage.getItem('midway-steam-tracker-v1')),beforeParty);
 assert.deepEqual(errors,[]);
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'});
 await mobile.route('**/*',route=>route.request().url().startsWith(url)||route.request().url().startsWith('data:')?route.continue():route.abort());
 await mobile.goto(url,{waitUntil:'domcontentloaded'});
 await mobile.locator('#midwayLanguage').waitFor();
 assert.equal(await mobile.locator('html').getAttribute('lang'),'en');
 assert.ok(await mobile.locator('#ptSaveAccount').isVisible());
 assert.equal(await mobile.locator('#replayImport').isVisible(),false);
 const sparse=await browser.newPage({viewport:{width:390,height:844}});
 await sparse.route('**/*',route=>route.request().url().startsWith(url)||route.request().url().startsWith('data:')?route.continue():route.abort());
 await sparse.addInitScript(()=>{
  const row={matchId:'9149937537',hero:'Muerta',result:'win',duration:2305,deaths:0,itemIds:[12299,13077,12422],source:'steam-sequence',classification:'event-19-lobby-12-four-player',date:'2026-12-17T14:00:00Z'};
  localStorage.setItem('midway-steam-tracker-v1',JSON.stringify({account:'12345',profiles:{'12345':{runs:[row]}}}));
 });
 await sparse.goto(url,{waitUntil:'domcontentloaded'});
 const oneMatch=sparse.locator('[data-pt-match="9149937537"]');
 await oneMatch.waitFor();
 assert.equal(await oneMatch.locator('summary .mc-gear-item').count(),2);
 await oneMatch.locator('summary').first().click();
 assert.equal(await oneMatch.locator('.pt-run-metrics .pt-kpi').count(),0);
 assert.equal(await oneMatch.locator('.pt-run-detail .mc-gear-item').count(),2);
 assert.ok((await oneMatch.locator('.pt-run-detail .mc-gear').textContent()).includes('Paladin Sword'));
 assert.equal(await sparse.locator('#ptHeroStats [data-hero-sort="damage"],#ptDifficultyOverview').count(),0);
 assert.equal(await sparse.locator('#ptPerformanceOverview').count(),0);
 assert.ok(await oneMatch.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
 await sparse.close();
 const overview=await browser.newPage({viewport:{width:1440,height:900}});
 await overview.route('**/*',route=>route.request().url().startsWith(url)||route.request().url().startsWith('data:')?route.continue():route.abort());
 await overview.addInitScript(()=>{const names=['Axe','Lina','Sniper','Mars','Dawnbreaker','Hoodwink','Ursa','Kunkka','Muerta','Marci'];const runs=names.map((hero,i)=>({matchId:String(600+i),hero,result:i%2?'loss':'win',difficulty:i%4+1,date:'2026-12-04T12:00:00Z',duration:1200,itemIds:[],source:'midway-replay',classification:'dark-carnival-metadata',stats:{damage:i*100,healing:200,kills:3,deaths:3},souvenirs:[],items:[],rounds:[]}));localStorage.setItem('midway-steam-tracker-v1',JSON.stringify({account:'12345',profiles:{'12345':{runs}}}));});
 await overview.goto(url,{waitUntil:'domcontentloaded'});await overview.locator('#ptExpandHeroes').waitFor();
 assert.equal(await overview.locator('#ptPerformanceOverview').count(),1);


 await overview.locator('#ptExpandHeroes').click();await overview.locator('#ptExpandHeroes').click();
 assert.equal(await overview.locator('#ptHeroStats tbody tr').count(),8);
 await overview.locator('#ptExpandHeroes').click();assert.equal(await overview.locator('#ptHeroStats tbody tr').count(),10);
 await overview.locator('#ptExpandHeroes').click();assert.equal(await overview.locator('#ptHeroStats tbody tr').count(),8);
 assert.equal(await overview.locator('#ptDifficultyOverview .pt-metric-card').count(),4);
 const heroPanel=await overview.locator('#ptHeroStats').boundingBox(),perfPanel=await overview.locator('#ptPerformanceOverview').boundingBox();
 assert.ok(Math.abs(heroPanel.y-perfPanel.y)<3&&perfPanel.x>heroPanel.x+heroPanel.width);
 assert.ok(Math.abs(heroPanel.height-perfPanel.height)<3);
 assert.equal(await overview.locator('#ptPerformanceOverview .pt-metric-card').count(),3);
 assert.ok(!(await overview.locator('#ptEventOverview').textContent()).includes('Tracked event matches'));
 assert.equal(await overview.locator('#ptEventOverview .pt-kpi').first().evaluate(el=>getComputedStyle(el).textAlign),'center');
 assert.ok(await overview.getByRole('heading',{name:'Best win rate',exact:true}).isVisible());
 assert.equal(await overview.locator('.beta-podiums h3').first().evaluate(el=>getComputedStyle(el).textAlign),'center');
 const cards=overview.locator('#ptPerformanceOverview .pt-metric-card');
 const first=await cards.nth(0).boundingBox(),second=await cards.nth(1).boundingBox(),third=await cards.nth(2).boundingBox();
 assert.ok(Math.abs(first.y-second.y)<3&&second.x>first.x&&third.y>first.y);
 assert.ok(third.width>first.width*1.8);
 assert.equal(await cards.nth(0).locator('.pt-measured').count(),0);
 assert.equal(await cards.nth(0).locator('.pt-metric-heading').getAttribute('title'),'10/10 measured runs');
 assert.equal(await cards.nth(0).locator('.pt-metric-heading').evaluate(e=>getComputedStyle(e).justifyContent),'center');
 assert.ok(!(await overview.locator('#ptDifficultyOverview').textContent()).includes('matches with known difficulty'));
 assert.equal(await cards.nth(0).locator('.pt-value-total b').evaluate(e=>getComputedStyle(e).whiteSpace),'nowrap');
 assert.deepEqual(await cards.nth(0).locator('.pt-metric-details b').allTextContents(),['450','900','4,500']);
 assert.equal(await cards.nth(0).locator('.pt-value-avg').textContent(),'Avg450');
 assert.equal(await cards.nth(0).locator('.pt-value-best').textContent(),'Best run900');
 assert.equal(await cards.nth(0).locator('.pt-value-total').textContent(),'Total4,500');
 assert.equal(await cards.nth(2).locator('.pt-value-best').textContent(),'Best run3');
 assert.ok(!(await cards.allTextContents()).join('').includes('—'));
 const valueBounds=await cards.nth(0).locator('.pt-metric-details span').evaluateAll(nodes=>nodes.map(n=>({x:n.offsetLeft,y:n.offsetTop})));
 assert.ok(valueBounds.every(v=>v.y===valueBounds[0].y)&&valueBounds[0].x<valueBounds[1].x&&valueBounds[1].x<valueBounds[2].x);
 assert.equal(await cards.nth(0).locator('.pt-value-avg').evaluate(n=>getComputedStyle(n).textAlign),'center');
 assert.equal(await cards.nth(0).locator('.pt-value-best').evaluate(n=>getComputedStyle(n).alignItems),'center');
 await overview.setViewportSize({width:390,height:844});assert.ok(await overview.locator('#ptPerformanceOverview .pt-metric-card').first().isVisible());
 const mobileHero=await overview.locator('#ptHeroStats').boundingBox(),mobilePerf=await overview.locator('#ptPerformanceOverview').boundingBox();
 assert.ok(mobilePerf.y>=mobileHero.y+mobileHero.height&&Math.abs(mobileHero.x-mobilePerf.x)<3);
 assert.ok(await overview.locator('#ptPerformanceOverview').evaluate(e=>e.scrollWidth<=e.clientWidth+2));
 // Import only exact catalog IDs from the active player's own scorecards. No additional API calls.
 await overview.setViewportSize({width:1440,height:900});
 await overview.evaluate(()=>{const k='midway-steam-tracker-v1',store=JSON.parse(localStorage.getItem(k)),runs=store.profiles['12345'].runs;const known=[{id:'item_dc_ballista',souvenir:false},{id:'item_dark_carnival_relic_eldwurms_heart',souvenir:true},{id:'item_dc_unknown',souvenir:false},{id:'item_dc_apex',souvenir:true}];runs[0].items=known;runs[1].items=known;runs[0].souvenirs=['item_dark_carnival_relic_eldwurms_heart'];store.profiles['99999']={runs:[{...runs[0],items:[{id:'item_dc_apex',souvenir:false}]}]};localStorage.setItem(k,JSON.stringify(store));window.midwayUnlockPlayedHeroes();});
 await overview.evaluate(()=>{egView(false);render();recordView();if(!state.poolConfigured&&!$('heroDialog').open)openPool()});if(await overview.locator('#heroDialog').evaluate(e=>e.open))await overview.locator('#poolSave').click();
 assert.ok((await overview.locator('#stats .stat').nth(0).textContent()).includes('1 / 26'));
 assert.ok((await overview.locator('#stats .stat').nth(1).textContent()).includes('1 / 184'));
 assert.ok(await overview.locator('#heroes [data-hero="Sniper"]').isVisible());
 await overview.locator('#heroes [data-hero="Sniper"]').click();
 const cardOrder=await overview.locator('#catalog [data-pin]').evaluateAll(bs=>bs.map(b=>b.dataset.pin));
 assert.ok(await overview.locator('#catalog .item').filter({has:overview.locator('[data-pin="ballista"]')}).locator('.owned-badge').isVisible());
 assert.equal(await overview.locator('#catalog .item').filter({has:overview.locator('[data-pin="apex"]')}).locator('.owned-badge').count(),0);
 assert.equal(await overview.locator('#catalog .chip.best').filter({hasText:'Boa opção'}).count(),0);
 await overview.locator('#allTab').click();
 await overview.locator('[data-collect="ballista"]').click();
 assert.ok((await overview.locator('#stats .stat').nth(0).textContent()).includes('0 / 26'));
 await overview.locator('#runTab').click();
 assert.deepEqual(await overview.locator('#catalog [data-pin]').evaluateAll(bs=>bs.map(b=>b.dataset.pin)),cardOrder);
 await overview.locator('#filter').selectOption('done');assert.equal(await overview.locator('#catalog [data-pin]').count(),0);
 await overview.locator('#filter').selectOption('all');
 await overview.locator('#allTab').click();await overview.locator('[data-collect="ballista"]').click();
 assert.ok((await overview.locator('#stats .stat').nth(0).textContent()).includes('1 / 26'));
 await overview.locator('#navLibrary summary').click();await overview.locator('[data-v16-page="antiques"]').click();
 assert.equal(await overview.locator('#antiqueIndexCards .item').count(),26);
 await overview.locator('#antiqueIndexFilter').selectOption('owned');
 assert.equal(await overview.locator('#antiqueIndexCards .item').count(),1);
 assert.ok((await overview.locator('#antiqueIndexCards').textContent()).includes('Ballista'));
 await overview.locator('#antiqueIndexFilter').selectOption('unowned');
 assert.equal(await overview.locator('#antiqueIndexCards .item').count(),25);
 await overview.locator('#antiqueIndexSearch').fill('Apex');
 assert.equal(await overview.locator('#antiqueIndexCards .item').count(),1);
 await overview.evaluate(()=>{egView(false);render();recordView();if(!state.poolConfigured&&!$('heroDialog').open)openPool()});
 await overview.locator('#runTab').click();
 await overview.locator('#catalog [data-pin="ballista"]').click();
 await overview.locator('#catalogStart').click();
 assert.ok(await overview.locator('#compactToggle').isVisible());
 assert.ok((await overview.locator('#compactToggle').textContent()).includes('Back to menu'));
 await overview.locator('#compactToggle').click();
 assert.ok(await overview.locator('#heroes').isVisible());
 assert.equal(await overview.locator('#catalog [data-pin="ballista"]').getAttribute('aria-pressed'),'true');
 await overview.locator('#navLibrary summary').click();await overview.locator('[data-v16-page="souvenirs"]').click();
 await overview.locator('#souvSearch').fill("Slyrak's Heart");
 assert.ok(await overview.locator('#souvCards .souv-owned').isVisible());
 await overview.locator('[data-v17-souv-mode="collection"]').click();
 await overview.locator('[data-v17-own]').click();
 assert.equal(await overview.locator('#souvCards .souv-owned').count(),0);
 await overview.locator('[data-v17-own]').click();
 assert.ok(await overview.locator('#souvCards .souv-owned').isVisible());
 await overview.locator('#navGuides summary').click();await overview.locator('[data-v16-page="bosses"]').click();assert.equal(await overview.locator('[data-bg-card]:visible').count(),13);
 assert.equal(await overview.locator('.bg-main:visible').count(),2);
 await overview.locator('[data-bg-filter=automaton]').click();assert.equal(await overview.locator('[data-bg-card]:visible').count(),6);
 await overview.locator('[data-bg-filter=captain]').click();assert.equal(await overview.locator('[data-bg-card]:visible').count(),5);
 await overview.locator('#bgClear').click();await overview.locator('#bgSearch').fill('Tombstone');assert.equal(await overview.locator('[data-bg-card]:visible').count(),1);
 await overview.locator('#bgSearch').fill('zzzzzzz');assert.ok(await overview.locator('#bgEmpty').isVisible());
 await overview.locator('#bgClear').click();await overview.locator('#bgTag').selectOption('burst');assert.equal(await overview.locator('[data-bg-card]:visible').count(),1);
 await overview.locator('#bgClear').click();await overview.setViewportSize({width:390,height:844});assert.ok(await overview.locator('.boss-guide').evaluate(e=>e.scrollWidth<=e.clientWidth+2));
 assert.ok(await overview.locator('.bg-main').first().isVisible());await overview.locator('#midwayLanguage').selectOption('pt');assert.equal(await overview.locator('.bg-section-heading h3').first().textContent(),'Bosses principais');
 await overview.locator('#midwayLanguage').selectOption('en');assert.equal(await overview.locator('.bg-section-heading h3').first().textContent(),'Main bosses');
 await overview.close();
 console.log('Browser smoke checks passed: EN/PT persistence, invalid backup preservation, valid backup recovery, mobile load.');
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
