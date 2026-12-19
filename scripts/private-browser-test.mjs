import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
import {appCSP,adminPage} from '../backend/private-routes.mjs';
const origin='https://private-test.workers.dev',html=await fs.readFile(new URL('../index.html',import.meta.url),'utf8'),csp=await appCSP(html);
const assets=new Set(['quality.js','language.js','replay-parser.js','player-stats.js','tracker.js','party-core.js','party.js','augment-data.js','augments.js','v20.css','favicon.svg','souvenirs.json']);
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],calls=[],runHeaders=[];let deltaStart=null,identityCalls=0,nearSync=true,quickFixture=false,quickDate='';const avatar='https://avatars.steamstatic.com/'+ 'a'.repeat(40)+'_medium.jpg';
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.href===avatar)return route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="purple"/></svg>'});if(u.origin!==origin)return route.abort();
  if(u.pathname==='/app/')return route.fulfill({status:200,contentType:'text/html; charset=utf-8',headers:{'Content-Security-Policy':csp,'Referrer-Policy':'same-origin'},body:html});
  if(u.pathname==='/app/history-config.js')return route.fulfill({status:200,contentType:'text/javascript',body:'window.MidwayHistoryEndpoint=location.origin+"/api/steam-sync";window.MidwayPrivateAccount="123";window.MidwayPrivateMode=true;window.MidwayPrivateAdmin=true;window.MidwayPrivateDaily={used:0,limit:15};window.MidwayPrivateMetadataMode="paid";window.MidwayPrivateMetadataIntervalMs=6000;window.MidwayPrivateMetadataBatchSize=3;'});
  if(u.pathname==='/api/auto-delta')deltaStart=req.postDataJSON().after;
  if(u.pathname==='/api/auto-delta')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({account:'123',runs:[],revision:quickFixture?84:0,more:false,auto:{enabled:true,optedIn:nearSync||quickFixture,lastAt:0,nextAt:Date.now()+(quickFixture?3600000:120000)}})});
  if(u.pathname==='/api/cloud-restore')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({account:'123',runs:[],next:null,autoRevision:quickFixture?84:0,auto:{enabled:true,optedIn:nearSync||quickFixture,lastAt:0,nextAt:Date.now()+(quickFixture?3600000:120000)}})});
  if(u.pathname==='/api/cloud-save')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,count:req.postDataJSON().runs.length})});
  if(u.pathname==='/api/party-activity')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({collections:[{account:'123',label:'Owner',tracked:4,decoded:2,antiques:['item_dc_vambrace','item_dc_apex'],souvenirs:['item_dark_carnival_relic_eldwurms_heart']},{account:'456',label:'Fixture friend',tracked:3,decoded:1,antiques:['item_dc_vambrace'],souvenirs:[]},{account:'789',label:'Fixture third',tracked:1,decoded:0,antiques:[],souvenirs:[]}],matches:[{matchId:'555',date:'2026-12-08T12:00:00Z',result:'win',difficulty:4,scores:[{account:'456',hero:'Lina',label:'Fixture friend',decoded:true,stats:{damage:200}},{account:'789',hero:'Muerta',label:'Fixture third',decoded:true,stats:{damage:300}}]}],next:null})});
  if(u.pathname==='/api/me'){identityCalls++;assert.equal(req.method(),'POST');assert.equal((await req.allHeaders()).origin,origin);return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({account:'123',name:'Fixture owner',avatar})})}
  if(u.pathname==='/api/steam-sync'){
   const b=req.postDataJSON(),h=await req.allHeaders();assert.equal(h.origin,origin);assert.equal(b.account,'123');assert.match(h['x-midway-run'],/^[a-f0-9]{64}$/);calls.push(b);runHeaders.push(h['x-midway-run']);
   if(quickFixture){
    assert.ok(!b.cursor,'Recent Sync must not retrieve old Steam details or pages');
    const run={matchId:'99999',hero:'Axe',source:'steam-history',classification:'event-history-lobby-12-four-player',result:'unknown',date:quickDate,sequence:'999999',itemIds:[]};
    if(b.details){
     assert.deepEqual(b.details,[{matchId:'99999',sequence:'999999'}]);
     return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({schema:'midway-steam-runs-v1',accountId:'123',mode:'details',metadataBeta:1,syncPace:2,maxDetailBatch:10,attempted:['99999'],runs:[{...run,source:'steam-sequence',classification:'event-19-lobby-12-four-player',result:'win',duration:900}],checkedAt:new Date().toISOString(),warnings:[]})});
    }
    if(b.metadataMatches){assert.deepEqual(b.metadataMatches,['99999']);return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({accountId:'123',results:[{accountId:'123',matchId:'99999',status:'decoded',run:{...run,source:'midway-public-metadata',classification:'dark-carnival-metadata',metadataIntegrity:'provisional',metadataTransport:'https',result:'unknown',duration:null,difficulty:4,items:[],souvenirs:[],augments:[],stats:{damage:1200,healing:0,bossDamage:0,damageTaken:20,kills:2,deaths:0}}}],privateSync:{used:3,limit:15,metadataMode:'paid',metadataIntervalMs:6000,metadataBatchSize:3}})});}
    assert.ok(!b.metadataMatch);return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({schema:'midway-steam-runs-v1',accountId:'123',runs:[run],metadataBeta:1,syncPace:2,maxDetailBatch:10,privateSync:{used:3,limit:15,metadataMode:'paid',metadataIntervalMs:6000,metadataBatchSize:3},checkedAt:new Date().toISOString(),nextCursor:null,warnings:[]})});
   }
   if(b.metadataMatches){const first=calls.filter(c=>c.metadataMatches).length===1,retryAt=await page.evaluate(()=>Date.now()+30000);const results=b.metadataMatches.map((matchId,i)=>({accountId:'123',matchId,metadataMode:'paid',...(first&&i===0?{status:'decoded',run:{matchId,hero:'Axe',source:'midway-public-metadata',classification:'dark-carnival-metadata',metadataIntegrity:'provisional',metadataTransport:'https',result:'win',date:'2026-12-08T12:00:00Z',duration:900,difficulty:4,itemIds:[],items:[],souvenirs:[],augments:[],stats:{damage:1200,healing:40,bossDamage:0,damageTaken:20,kills:2,deaths:0,goldEarned:300}}}:first&&i===2?{status:'metadata-paused',reason:'internal-budget',retryScope:'minute',retryAt}:!first&&i===1?{status:'metadata-busy'}:{status:'metadata-unavailable',reason:'valve-http-404'})}));return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({accountId:'123',results,privateSync:{used:2,limit:15,metadataMode:'paid',metadataIntervalMs:6000,metadataBatchSize:3}})})}
   if(b.metadataMatch)return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({accountId:'123',matchId:b.metadataMatch,status:'metadata-unavailable',reason:'valve-http-404',metadataMode:'paid',privateSync:{used:2,limit:15,metadataMode:'paid',metadataIntervalMs:6000}})});
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({schema:'midway-steam-runs-v1',accountId:'123',runs:[],metadataBeta:1,syncPace:2,maxDetailBatch:10,privateSync:{used:1,limit:15,metadataMode:'paid',metadataIntervalMs:6000,metadataBatchSize:3},checkedAt:new Date().toISOString(),nextCursor:null,warnings:[]})});
  }
  if(u.pathname==='/api/party-compare'){const b=req.postDataJSON();assert.equal(b.group,true);assert.deepEqual(b.players,['123','456','789']);assert.ok(b.matches.length>0&&b.matches.length<=20);assert.equal((await req.allHeaders()).origin,origin);return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({matches:b.matches.map(matchId=>({matchId,scores:[{account:'123',hero:'Axe',stats:{damage:100,deaths:3}},{account:'456',hero:'Lina',stats:{damage:200,deaths:1}},{account:'789',hero:'Muerta',stats:{damage:150,deaths:2}}]}))})})}
  if(u.pathname==='/auth/logout'){assert.equal(req.method(),'POST');assert.equal((await req.allHeaders()).origin,origin);return route.fulfill({status:200,contentType:'text/plain',body:'Signed out fixture'})}
  const file=u.pathname.slice(5);if(!u.pathname.startsWith('/app/')||!assets.has(file))return route.abort();
  return route.fulfill({status:200,contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':'image/svg+xml',body:await fs.readFile(new URL('../'+file,import.meta.url))});
 });
 await page.addInitScript(()=>{if(!sessionStorage.getItem('pause-fixture')){sessionStorage.setItem('pause-fixture','1');localStorage.setItem('midway-steam-tracker-v1',JSON.stringify({account:'123',profiles:{'123':{runs:[],metadataPausedUntil:Date.now()+3600000,metadataPauseMode:'free'}}}))}});
 await page.goto(origin+'/app/',{waitUntil:'domcontentloaded'});
 assert.equal(await page.locator('#ptIncremental').count(),0);
 await page.locator('#steamIdentity img').waitFor();assert.equal(await page.locator('#steamIdentity b').textContent(),'Fixture owner');assert.equal(await page.locator('#midwayLanguage + #steamIdentity').count(),1);assert.equal(identityCalls,1);
 await page.locator('#steamTracker').waitFor();assert.ok((await page.locator('.pt-private-bar').textContent()).includes('0/15 Resyncs'));
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-steam-tracker-v1')).profiles['123'].metadataPausedUntil),0);
 assert.equal(await page.locator('#steamAccount').evaluate(el=>el.readOnly),true);assert.equal(await page.locator('#ptChangeAccount').count(),0);assert.equal(calls.length,0);
 assert.equal(await page.locator('.pt-private-bar a').getAttribute('href'),'/admin');
 await page.locator('#ptNextAuto').waitFor();assert.ok(await page.locator('#ptWelcome').isVisible());assert.equal(calls.length,0);
 assert.equal(await page.locator('#steamAccount').isVisible(),false);assert.equal(await page.locator('#ptSaveAccount').textContent(),'Sync now');
 await page.locator('#ptSaveAccount').click();await page.locator('#ptWaitForAuto').waitFor();
 assert.ok((await page.locator('#ptWaitMessage').textContent()).includes('Queres esperar'));
 assert.equal(await page.locator('#ptWaitYes').textContent(),'Sim, esperar');assert.equal(await page.locator('#ptWaitNo').textContent(),'Não, sincronizar agora');
 await page.locator('#ptWaitYes').click();await page.locator('#ptWaitForAuto').waitFor({state:'detached'});assert.equal(calls.length,0);
 await page.locator('#ptSaveAccount').click();await page.locator('#ptWaitForAuto').waitFor();await page.keyboard.press('Escape');await page.locator('#ptWaitForAuto').waitFor({state:'detached'});assert.equal(calls.length,0);
 await page.locator('#ptSaveAccount').click();await page.locator('#ptWaitForAuto').waitFor();const continued=page.waitForEvent('dialog').then(async d=>{assert.ok(d.message().includes('Sync your public Midway history'));await d.dismiss()});
 await page.locator('#ptWaitNo').click();await continued;await page.locator('#ptWaitForAuto').waitFor({state:'detached'});assert.equal(calls.length,0);
 await page.evaluate(()=>{window.showDirectoryPicker=async()=>null});
 await page.locator('#ptWelcomeContinue').click();assert.equal(await page.locator('#ptWelcome').count(),0);
 assert.equal(await page.locator('#linkRecorder').isVisible(),false);
 assert.equal(await page.locator('#ptLocalSync').isVisible(),false);
 await page.locator('#ptAdvanced summary').first().click();
 await page.locator('#partyReplayPanel summary').click();
 const replayCalls=[];
 await page.route('**/api/owner-replay',route=>{
  const x=route.request().postDataJSON();replayCalls.push(x);
  return route.fulfill({json:x.preview?{accounts:['123']}:{matchId:x.matchId,updated:1,unchanged:0,failed:0}});
 });
 await page.evaluate(()=>{window.MidwayReplay.parseGroup=async()=>({matchId:'777',start:123,duration:100,players:[{account:'123'},{account:'999'}],table:'fixture'})});
 const selectDemo=()=>page.locator('#partyReplayFile').setInputFiles({name:'777.dem',mimeType:'application/octet-stream',buffer:Buffer.from('local only')});
 page.once('dialog',d=>d.dismiss());await selectDemo();
 await page.waitForFunction(()=>document.querySelector('#partyReplayStatus')?.textContent.includes('Cancelled'));
 assert.deepEqual(replayCalls,[{preview:true,matchId:'777',start:123,duration:100}]);
 page.once('dialog',d=>d.accept());await selectDemo();
 await page.waitForFunction(()=>document.querySelector('#partyReplayStatus')?.textContent.includes('1 updated'));
 assert.equal(replayCalls.length,3);assert.deepEqual(replayCalls[2].players,[{account:'123'}]);
 assert.ok(await page.locator('#ptLocalSync').isVisible());
 const demos=['777','778'].map(name=>({name:name+'.dem',mimeType:'application/octet-stream',buffer:Buffer.from(name)}));
 await page.evaluate(()=>{window.MidwayReplay.parseGroup=async bytes=>({matchId:new TextDecoder().decode(bytes),start:123,duration:100,players:[{account:'123'},{account:'999'}],table:'fixture'})});
 page.once('dialog',d=>d.dismiss());
 await page.locator('#partyReplayFile').setInputFiles(demos);
 assert.equal(replayCalls.length,3);
 page.once('dialog',d=>d.accept());
 await page.locator('#partyReplayFile').setInputFiles(demos);
 await page.waitForFunction(()=>document.querySelector('#partyReplayStatus')?.textContent.includes('2 matches updated'),null,{timeout:27000});
 assert.deepEqual(replayCalls.slice(3).map(x=>x.matchId),['777','777','778','778']);
 assert.deepEqual(replayCalls.at(-1).players,[{account:'123'}]);
 await page.unroute('**/api/owner-replay');
 await page.evaluate(()=>{
  window.recorderReads=[];
  window.showDirectoryPicker=async()=>({name:'123',async *keys(){yield 'listener.json';yield '777.observed.json';yield 'candidate-latest.json'},
   async getFileHandle(name){window.recorderReads.push(name);if(name==='Midway.json')throw new DOMException('missing','NotFoundError');
    return {getFile:async()=>new File([JSON.stringify({matchId:'777',hero:'npc_dota_hero_axe',highestObserved:{axe_counter_helix:6}})],name)};}});
 });
 page.once('dialog',d=>d.accept());
 await page.locator('#linkRecorder').click({timeout:4000});
 await page.waitForFunction(()=>document.getElementById('recorderNote')?.textContent.includes('0/1'),null,{timeout:4000});
 assert.deepEqual(await page.evaluate(()=>window.recorderReads),['777.observed.json','Midway.json']);
 await page.locator('#linkRecorder').click();
 nearSync=false;await page.reload({waitUntil:'domcontentloaded'});await page.locator('#ptSaveAccount').waitFor();assert.equal(await page.locator('#ptWelcome').count(),0);assert.equal(calls.length,0);
 await page.evaluate(()=>{const s=document.createElement('script');s.textContent='window.unapprovedScriptExecuted=true';document.body.append(s)});assert.equal(await page.evaluate(()=>window.unapprovedScriptExecuted),undefined);
 await page.evaluate(()=>{egView(false);render();recordView();if(!state.poolConfigured&&!$('heroDialog').open)openPool()});
 if(await page.locator('#heroDialog').evaluate(e=>e.open))await page.locator('#poolSave').click();
 await page.locator('#heroes [data-hero="Legion Commander"]').click();await page.locator('#catalog [data-pin]').first().click();
 const beforeFinish=await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-run-planner-v1')));
 await page.locator('#finish').click();assert.ok(await page.locator('#privateFinishDialog').isVisible());assert.equal(await page.locator('#finishDialog').isVisible(),false);
 await page.locator('#privateFinishCancel').click();assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-run-planner-v1')).pins),beforeFinish.pins);
 await page.locator('#finish').click();page.once('dialog',d=>d.accept());await page.locator('#privateFinishSync').click();
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-run-planner-v1')).history),beforeFinish.history);
 assert.equal(await page.locator('#privateFinishDialog').isVisible(),false);assert.ok(await page.locator('#ptSaveAccount').isVisible());
 await page.waitForFunction(()=>document.querySelector('.pt-private-bar')?.textContent.includes('1/15 Resyncs'));assert.equal(calls.length,1);
 // Four missing matches: Turbo persists partial success and retries only the paused match plus remaining work.
 await page.evaluate(()=>{const k='midway-steam-tracker-v1',s=JSON.parse(localStorage.getItem(k)),p=s.profiles['123'];p.runs=['101','102','103','104'].map(matchId=>({matchId,hero:'Axe',source:'steam-sequence',classification:'event-19-lobby-12-four-player',result:'win',date:'2026-12-08T12:00:00Z',duration:900,itemIds:[]}));p.metadataEnabled=true;p.metadataBeta=true;p.fullSyncEnabled=true;p.syncPace=2;localStorage.setItem(k,JSON.stringify(s));});
 await page.reload({waitUntil:'domcontentloaded'});await page.clock.install();await page.locator('#ptSaveAccount').click();
 await page.waitForFunction(()=>document.querySelector('.beta-sync-head')?.textContent.includes('Fetching advanced event stats'));assert.equal(calls.length,2);
 await page.clock.fastForward(3000);assert.equal(calls.length,2);await page.clock.fastForward(3100);
 await page.waitForFunction(()=>document.querySelector('#ptMetadataCoverage')?.textContent.includes('1/4')&&document.querySelector('#ptMetadataCoverage')?.textContent.includes('Minute budget'));assert.equal(calls.length,3);assert.equal(calls[2].metadataMatches.length,3);
 await page.clock.fastForward(15000);assert.equal(calls.length,3);await page.clock.fastForward(17000);await page.waitForFunction(()=>document.querySelector('.beta-sync')?.textContent.includes('Safe pace after a temporary batch error'));assert.equal(calls.length,4);assert.equal(runHeaders[1],runHeaders[2]);assert.equal(runHeaders[2],runHeaders[3]);assert.equal(calls[3].metadataMatches.length,2);assert.ok(calls[3].metadataMatches.includes(calls[2].metadataMatches[2]));assert.ok(!calls[3].metadataMatches.includes(calls[2].metadataMatches[0]));assert.ok(!calls[3].metadataMatches.includes(calls[2].metadataMatches[1]));await page.clock.fastForward(66000);await page.waitForFunction(()=>document.querySelector('.pt-metadata-status')?.textContent.includes('3 history only (3 unavailable)'));assert.equal(calls.length,5);assert.equal(calls[4].metadataMatch,calls[3].metadataMatches[1]);assert.equal(runHeaders[4],runHeaders[3]);assert.ok((await page.locator('#ptMetadataCoverage').textContent()).includes('1/4'));
 await page.evaluate(()=>{const k='midway-steam-tracker-v1',s=JSON.parse(localStorage.getItem(k)),p=s.profiles['123'];p.runs.forEach(r=>r.teammates=[{id:'456',hero:'Lina'},{id:'789',hero:'Axe'}]);p.teammateProfiles={'456':{name:'Fixture friend',at:Date.now()},'789':{name:'Third player',at:Date.now()}};localStorage.setItem(k,JSON.stringify(s))});
 assert.match(await page.locator('.pt-metadata-status').textContent(),/Difficulty: 1\/4.*Damage: 1\/4.*Healing: 1\/4.*Kills: 1\/4.*Damage taken: 1\/4/);
 await page.locator('#navGroup summary').click();await page.locator('#navParty').click();
 await page.locator('.party-collection-card').first().waitFor();
 assert.equal(await page.locator('.party-leaderboard,.party-award').count(),0);
 // Retain regression coverage of the paused ranking code.
 await page.evaluate(()=>{MidwayStats.showCombat=true;window.midwayPartyDraw()});
 await page.waitForFunction(()=>document.querySelector('.party-ranking-coverage')?.textContent.includes('5/5'));await page.locator('.party-award').first().waitFor();
 assert.equal(await page.locator('#navParty').textContent(),'Friends Scoreboard');
 await page.locator('.party-collection-card').first().waitFor();assert.equal(await page.locator('.party-collection-card').count(),2);assert.ok((await page.locator('.party-collection-card').first().locator('.party-collection-value').first().textContent()).startsWith('2 / '));assert.equal(await page.locator('.party-collection-card').first().locator('.party-collection-value').last().textContent(),'—');await page.locator('.party-collection-card').first().locator('details summary').first().click();assert.equal(await page.locator('.party-collection-card').first().locator('details[open] .party-collection-item').count(),2);assert.equal(await page.locator('.party-collection-card').first().locator('.party-collection-player.rank-1 .party-medal').textContent(),'1');assert.equal(await page.locator('.party-collection-card').first().locator('.party-collection-row .peer-avatar').first().evaluate(el=>getComputedStyle(el).width),'30px');
 assert.ok(await page.getByRole('heading',{name:'Friends Scoreboard',exact:true}).isVisible());
 assert.equal(await page.locator('.party-award-head').first().evaluate(el=>getComputedStyle(el).justifyContent),'center');
 assert.equal(await page.locator('.party-award-head small').first().evaluate(el=>getComputedStyle(el).textAlign),'center');
 await page.locator('[data-party-mode=best]').click();assert.equal(await page.locator('[data-party-mode=best]').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('.party-award-head small').first().textContent(),'Best in one run');assert.equal(await page.locator('.party-award').first().locator('.rank-1 .party-record-hero').getAttribute('title'),'Muerta');assert.equal(await page.locator('.party-award').first().locator('.rank-1 .party-record-hero img').count(),1);assert.ok((await page.locator('.party-award').first().locator('.rank-1').textContent()).includes('Third player'));assert.equal(calls.length,5);
 await page.locator('[data-party-mode=average]').click();assert.equal(await page.locator('.party-award-head small').first().textContent(),'Average damage');assert.equal(await page.locator('.party-record-hero').count(),0);assert.equal(await page.locator('.party-ranking-coverage').isVisible(),false);assert.ok(await page.getByRole('heading',{name:'Performance Rankings',exact:true}).isVisible());
 assert.equal(await page.locator('.party-activity').count(),0);assert.equal(await page.locator('.party-rank-more').count(),0);
 await page.locator('#navGroup summary').click();await page.locator('#navActivity').click();assert.equal(await page.locator('#navActivity').textContent(),'Party Activity');assert.equal(await page.locator('.party-leaderboard').count(),0);assert.equal(await page.locator('.party-activity').count(),1);assert.ok(page.url().endsWith('#activity'));
 await page.locator('[data-activity-mode=without]').click();await page.locator('.party-activity-match').first().waitFor();assert.equal(await page.locator('.party-activity-match').count(),1);assert.ok((await page.locator('.party-activity-match').first().textContent()).includes('Fixture friend'));await page.locator('[data-activity-mode=all]').click();
 await page.locator('[data-activity-day="2026-12-08"]').click();assert.ok(await page.locator('#partyActivityClear').isVisible());await page.locator('#partyActivityClear').click();
 // Party Activity: compact desktop grid, accessible filters, mobile without horizontal overflow.
 assert.equal(await page.locator('.party-activity-kpi').count(),4);
 assert.equal(await page.locator('#partyDifficulty').count(),0);await page.locator('[data-party-difficulty="4"]').click();assert.equal(await page.locator('.party-activity-match').count(),2);assert.deepEqual(await page.locator('.party-match-difficulty').allTextContents(),['D4','D4']);await page.locator('[data-party-difficulty="unknown"]').click();assert.equal(await page.locator('.party-activity-match').count(),3);await page.locator('[data-party-difficulty="unknown"]').click();
 assert.equal(await page.locator('.party-highlight').count(),3);
 assert.equal(await page.locator('.party-match-result').first().textContent(),'Win');
 const desktopCalendar=await page.locator('.party-activity-calendar-panel').boundingBox(),desktopHistory=await page.locator('.party-activity-history-panel').boundingBox();
 assert.ok(desktopHistory.x>desktopCalendar.x+desktopCalendar.width-1);assert.ok(Math.abs(desktopHistory.y-desktopCalendar.y)<2);
 assert.ok(Math.abs(desktopCalendar.height-desktopHistory.height)<2);
 await page.locator('[data-activity-mode=with]').click();assert.equal(await page.locator('.party-activity-match').count(),4);
 await page.locator('[data-activity-mode=all]').click();assert.equal(await page.locator('.party-activity-match').count(),5);
 await page.setViewportSize({width:390,height:844});
 const mobileCalendar=await page.locator('.party-activity-calendar-panel').boundingBox(),mobileHistory=await page.locator('.party-activity-history-panel').boundingBox();
 assert.ok(mobileHistory.y>=mobileCalendar.y+mobileCalendar.height-1);
 assert.ok(await page.locator('.party-activity').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await page.locator('[data-activity-mode=without]').click();assert.equal(await page.locator('.party-activity-match').count(),1);
 await page.locator('[data-activity-mode=all]').click();await page.setViewportSize({width:1440,height:900});
 await page.goBack();await page.locator('.party-award').first().waitFor();assert.equal(await page.locator('.party-activity').count(),0);await page.goForward();await page.locator('.party-activity').waitFor();await page.locator('#navGroup summary').click();await page.locator('#navParty').click();await page.locator('.party-award').first().waitFor();await page.locator('.party-collection-card').first().waitFor();
 const rankingBoxes = () => page.locator('.party-collection-card').evaluateAll(cards =>
   cards.map(card => card.getBoundingClientRect().toJSON()));
 const [leftCard, rightCard] = await rankingBoxes();
 assert.ok(Math.abs(leftCard.top-rightCard.top)<=1 && rightCard.left>=leftCard.right-1,
   'Collection rankings should be side by side at 1440px');
 await page.setViewportSize({width:390,height:844});
 const [topCard, bottomCard] = await rankingBoxes();
 assert.ok(bottomCard.top>=topCard.bottom-1 && Math.abs(topCard.left-bottomCard.left)<=1,
   'Collection rankings should stack at 390px');
 assert.ok(await page.locator('.party-collections').evaluate(el=>el.scrollWidth<=el.clientWidth+1),
   'Mobile collection rankings should fit without horizontal scrolling');
 await page.setViewportSize({width:1440,height:900});
 assert.equal(await page.locator('.party-award').count(),2,'Only damage and deaths are measured in the shared scores');assert.equal(await page.locator('.party-member-chip').count(),3);assert.equal(await page.locator('.party-member-chip').first().locator('b').textContent(),'Fixture owner');assert.equal(await page.locator('.party-member-chip').first().locator('img').getAttribute('src'),avatar);assert.equal(identityCalls,1);assert.equal(await page.locator('.party-award').first().locator('.party-podium-place').count(),3);assert.ok((await page.locator('.party-award').first().locator('.rank-1').textContent()).includes('Fixture friend'));assert.ok((await page.locator('.party-ranking-coverage').textContent()).includes('5/5'));assert.equal(calls.length,5);
 assert.equal(await page.locator('.party-podium-place small').count(),0);
 assert.equal(await page.locator('.party-member-chip small').count(),0);
 assert.equal(await page.locator('.party-ranking-info').count(),0);
 assert.ok((await page.locator('.peer-section').boundingBox()).y<(await page.locator('.party-leaderboard').boundingBox()).y);
 // All history, not just the newest 200: the older 205 scorecards must be queried too.
 await page.evaluate(()=>{const k='midway-steam-tracker-v1',s=JSON.parse(localStorage.getItem(k)),p=s.profiles['123'],sample=p.runs[0];for(let i=0;i<205;i++)p.runs.push({...sample,matchId:String(1000+i),date:'2026-12-04T12:00:00Z'});localStorage.setItem(k,JSON.stringify(s));window.midwayPartyDraw()});
 await page.waitForFunction(()=>document.querySelector('.party-ranking-coverage')?.textContent.includes('210/210'));
 assert.equal(await page.locator('.party-award').count(),2,'Only damage and deaths are measured in the shared scores');
 assert.equal(calls.length,5);
 await page.evaluate(()=>{egView(false);render();recordView();if(!state.poolConfigured&&!$('heroDialog').open)openPool()});assert.ok(await page.locator('#manageHeroes').isVisible());assert.deepEqual(errors,[]);
 if(await page.locator('#heroDialog').evaluate(e=>e.open))await page.locator('#poolCancel').click();
 // A routine Auto Sync-enabled player has an old Steam-only match and one newly discovered match.
 // Old Steam detail retries must not block the new match's metadata, even when it is still Steam-basic.
 quickFixture=true;quickDate=await page.evaluate(()=>new Date(Date.now()-60000).toISOString());
 await page.evaluate(()=>{const k='midway-steam-tracker-v1',s=JSON.parse(localStorage.getItem(k)),p=s.profiles['123'];p.runs=[{matchId:'90000',sequence:'900000',hero:'Axe',source:'steam-history',classification:'event-history-lobby-12-four-player',result:'unknown',date:'2026-12-01T12:00:00Z',itemIds:[]}];p.lastSync=new Date().toISOString();p.nextCursor=null;p.syncEnabled=true;p.fullSyncEnabled=true;p.metadataEnabled=true;p.metadataBeta=true;p.metadataAttempts={};p.metadataPausedUntil=0;localStorage.setItem(k,JSON.stringify(s));});
 await page.reload({waitUntil:'domcontentloaded'});await page.locator('#navTracker').click();await page.waitForFunction(()=>document.querySelector('.pt-cloud-line')?.textContent.includes('Cloud saved')&&document.querySelector('#ptNextAuto'));
 for(let i=0;i<50&&deltaStart!==84;i++)await new Promise(resolve=>setTimeout(resolve,20));assert.equal(deltaStart,84);
 const beforeQuick=calls.length;await page.locator('#ptSaveAccount').click();await page.waitForFunction(()=>document.querySelector('.beta-sync-head')?.textContent.includes('Checking match details'));assert.equal(calls.length,beforeQuick+1);
 await page.clock.fastForward(23000);await page.waitForFunction(()=>document.querySelector('.beta-sync-head')?.textContent.includes('Fetching advanced event stats'));assert.equal(calls.length,beforeQuick+2);assert.equal(runHeaders.at(-1),runHeaders.at(-2));
 await page.clock.fastForward(7000);await page.waitForFunction(()=>document.querySelector('.pt-sync-caption')?.textContent.includes('2 matches saved')&&!document.querySelector('#ptStopSync'));assert.equal(calls.length,beforeQuick+3);assert.deepEqual(calls.at(-1).metadataMatches,['99999']);assert.equal(runHeaders.at(-1),runHeaders.at(-2));assert.ok((await page.locator('#ptMetadataCoverage').textContent()).includes('1/2'));assert.ok((await page.locator('#steamTracker').textContent()).includes('Recent match check finished'));
 const repaired=await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-steam-tracker-v1')).profiles['123'].runs.find(r=>r.matchId==='99999'));
 assert.deepEqual([repaired.result,repaired.duration,repaired.difficulty],['win',900,4]);
  assert.equal(repaired.stats.goldEarned??null,null);
  assert.match(await page.locator('.pt-sync-diagnostics').textContent(),/1\/2 · with all 5 stats.*0 partial · 1 history only/);
  assert.equal(await page.locator('.pt-sync-meter').getAttribute('aria-valuenow'),'1');
  assert.match(await page.locator('[data-pt-match="99999"] .pt-run-metrics').textContent(),/DifficultyD4.*Damage1,200.*Healing0.*Kills2.*Damage taken20/);
 // A temporary limiter leaves the cloud lane available and uses one run token.
 await page.reload({waitUntil:'domcontentloaded'});await page.locator('#navTracker').click();
 await page.waitForFunction(()=>document.querySelector('.pt-cloud-line')?.textContent.includes('Cloud saved')&&document.querySelector('#ptNextAuto'));
 const retryRuns=[];
 await page.route('**/api/auto-delta',route=>route.fulfill({json:{account:'123',revision:85,more:false,auto:{enabled:true,optedIn:true},runs:[{matchId:'90000',sequence:'900000',hero:'Axe',source:'steam-sequence',classification:'event-19-lobby-12-four-player',result:'loss',date:'2026-12-01T12:00:00Z',duration:1100,itemIds:[]}]}}));
 await page.route('**/api/steam-sync',async route=>{
  retryRuns.push((await route.request().allHeaders())['x-midway-run']);
  if(retryRuns.length===1)return route.fulfill({status:429,json:{reason:'companion-rate-limit',error:'Companion request limit'}});
  return route.fulfill({json:{schema:'midway-steam-runs-v1',accountId:'123',runs:[],syncPace:2,checkedAt:new Date().toISOString()}});
 });
 await page.locator('#ptSaveAccount').click();
 await page.waitForFunction(()=>document.querySelector('#ptSyncTiming')?.textContent.includes('Companion request limit')&&JSON.parse(localStorage.getItem('midway-steam-tracker-v1')).profiles['123'].runs.some(r=>r.matchId==='90000'&&r.result==='loss'),null,{timeout:5000});
 await page.clock.fastForward(66000);
 await page.waitForFunction(()=>!document.querySelector('#ptStopSync'),null,{timeout:5000});
 assert.equal(retryRuns.length,2);assert.equal(retryRuns[0],retryRuns[1]);
 await page.unroute('**/api/steam-sync');await page.unroute('**/api/auto-delta');
 // Exercise the actual private planner, with authenticated fixture and hashed CSP.
 await page.locator('[data-v16-page=builds]').click();
 await page.locator('#bpManage').click();
 await page.locator('#poolAll').click();
 await page.locator('#poolSave').click();
 if(await page.locator('#bpGrid').isVisible())await page.locator('#bpGrid').click();
 await page.locator('[data-browse="3"]').click();
 const firstAxe=page.locator('#bpResults [data-shop-key^="u:item_dark_carnival_affix_axe_"]').first();
 const choice=await firstAxe.getAttribute('data-shop-key');
 await firstAxe.click();
 assert.equal(await page.locator('[data-pick-hero]').count(),1);
 await page.locator('[data-pick-hero="Axe"]').click();
 assert.ok(await page.locator('[data-mod="'+choice+'"]').isVisible());
 await page.locator('[data-mod="'+choice+'"] button').last().click();
 await page.locator('[data-pool="0"]').click();
 assert.equal(await page.locator('[data-build-id^="i:"]').count(),12);
 await page.locator('[data-pool="1"]').click();
 assert.equal(await page.locator('[data-build-id^="a:"]').count(),13);
 assert.equal(await page.locator('[data-build-id^="i:"]').count(),0);
 await page.locator('[data-pool="3"]').click();
 async function addAxeAugment(suffix,tier){
  const row=page.locator('[data-build-id="u:item_dark_carnival_affix_axe_'+suffix+'"]');
  await row.locator('[data-add-tier="'+tier+'"]').first().click();
  await row.locator('[data-confirm-tier]').click();
 }
 await addAxeAugment('counter_helix_dc_level',3);
 await addAxeAugment('counter_helix_dc_level',2);
 assert.match(await page.locator('#bpList .bp-impact').innerText(),/4\s*→\s*7/);
 await addAxeAugment('battle_hunger_dc_lifesteal_percent',2);
 await addAxeAugment('battle_hunger_dc_lifesteal_percent',0);
 assert.equal(await page.locator('#bpList .bp-edit[open]').count(),2);
 const maxImpact=page.locator('#bpList .bp-impact');
 assert.equal(await maxImpact.locator('article').count(),2);
 assert.match(await maxImpact.innerText(),/Counter Helix/);
 assert.equal(await page.locator('#bpList [data-config=slot]').count(),0);
 assert.match(await maxImpact.innerText(),/21%\s*→\s*31%/);
 assert.match(await maxImpact.innerText(),/24\s*→\s*42/);
 assert.match(await maxImpact.innerText(),/160\s*→\s*≈ 220/);
 await addAxeAugment('battle_hunger_dc_level',3);
 assert.match(await maxImpact.innerText(),/Other augments/);
 assert.match(await maxImpact.innerText(),/24\s*→\s*≈ 32/);
 assert.match(await maxImpact.innerText(),/24\s*→\s*42/);
 assert.equal(await page.locator('#bpList [data-config=level]').count(),0);
 assert.deepEqual(errors,[]);
 await page.locator('#navTracker').click();
 await page.locator('.pt-private-bar form button').click();await page.waitForURL(origin+'/auth/logout');assert.ok((await page.locator('body').textContent()).includes('Signed out fixture'));
 console.log('Private browser app renders under hashed CSP, blocks unapproved inline script, and sends one account-bound explicit Resync.');
 const admin=await browser.newPage({viewport:{width:1440,height:900}});
 const day=Math.floor(Date.now()/86400000),fixture={members:[{account:'123',label:'Owner',admin:true,syncs:2,daily:15,calls:262},{account:'456',label:'Friend',admin:false,syncs:1,daily:15,calls:20}],cap:15000,used:282,enabled:true,keyConfigured:true,cacheHits:39,paidDaily:[{day:day-1,calls:220},{day,calls:62}],auto:{enabled:true,players:[{account:'123',enabled:1,source:'admin-on',status:'ok',last_at:Date.now()}],totals:{calls:3},limit:510,cycles:[],usage:[{day,calls:3}],recovery:{pending:9,recovered:4,unavailable:1},nextAt:Date.now()+3600000}};
 try{
  fixture.auto.progress={status:'partial',forced:true,started:Date.now()-12000,ended:Date.now(),percent:100,steam:{total:1,processed:1,calls:1},advanced:{total:1,processed:1,paidRequests:2},report:{before:{complete:44,total:104},after:{complete:44,total:104},counts:{complete:0,partial:1,unchanged:0},waiting:56,blocked:0,total:1,rows:[{id:'9130687828',reason:'parse-rejected-unclassified-http-400',gained:['duration'],missing:['goldEarned','advancedSource'],paid:2,retry:Date.now()+60000,state:'partial'}]}};
  await admin.route('**/admin?*',async route=>{const res=adminPage(null,fixture,null,new URL(route.request().url()).searchParams.get('tab'));return route.fulfill({status:200,headers:Object.fromEntries(res.headers),body:await res.text()})});
  await admin.goto(origin+'/admin?tab=overview');
  assert.equal(await admin.locator('.admin-nav a').count(),6);assert.equal(await admin.locator('.admin-nav [aria-current=page]').count(),1);assert.equal(await admin.locator('.admin-chart .day').count(),14);
  assert.equal(await admin.locator('input[name=cap]').count(),0);
  await admin.getByRole('link',{name:'Players Access & sync'}).click();assert.equal(await admin.locator('.admin-player').count(),2);assert.equal(await admin.locator('input[name=confirmed]').count(),1);
  await admin.getByRole('link',{name:'Budget Costs & limits'}).click();assert.equal(await admin.locator('input[name=cap][type=number]').inputValue(),'15000');assert.equal(await admin.locator('.admin-chart .day').count(),28);
  await admin.setViewportSize({width:390,height:844});
  for(const tab of ['overview','players','access','sync','budget','system']){
   await admin.locator('.admin-nav a[href="/admin?tab='+tab+'"]').click();assert.equal(await admin.locator('#admin-content').getAttribute('data-tab'),tab);
   if(tab==='sync'){
    assert.ok(await admin.locator('.cycle-report details').evaluate(e=>e.open));
    assert.ok(await admin.locator('.cycle-entry').isVisible());
    assert.match(await admin.locator('.cycle-entry').innerText(),/Recovered: Duration/);
    assert.equal(await admin.getByRole('switch').count(),3);
    const history=admin.getByRole('switch',{name:'Full History Recovery'});
    assert.ok(await history.isVisible());assert.equal(await history.getAttribute('aria-checked'),'false');
    assert.equal(await history.innerText(),'OFF');assert.ok(await history.isDisabled());
   }
   assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),tab+' mobile horizontal overflow');
  }
  await admin.locator('.admin-diagnostics summary').click();assert.ok(await admin.locator('input[name=matchId]').isVisible());
  await admin.goBack();assert.equal(await admin.locator('#admin-content').getAttribute('data-tab'),'budget');
 }finally{await admin.close()}
 console.log('Admin desktop and mobile navigation, charts and isolated forms passed.');

}finally{await browser.close()}
