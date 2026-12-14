import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';

const files={'/':'index.html','/index.html':'index.html','/language.js':'language.js','/quality.js':'quality.js','/tracker.js':'tracker.js','/party.js':'party.js','/party-core.js':'party-core.js','/v20.css':'v20.css','/history-config.js':'history-config.js','/player-stats.js':'player-stats.js','/replay-parser.js':'replay-parser.js','/favicon.svg':'favicon.svg','/souvenirs.json':'souvenirs.json'};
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
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#midwayLanguage').waitFor();
 assert.equal(await page.locator('html').getAttribute('lang'),'en');
 assert.ok(await page.locator('#steamTracker').getByText('Player Dashboard',{exact:true}).isVisible());
 assert.ok(await page.locator('#ptFirstImport').isVisible());
 assert.equal(await page.locator('#heroDialog').evaluate(e=>e.open),false);
 assert.equal(await page.locator('#appNav button').first().getAttribute('id'),'navTracker');
 await page.locator('#navPlanner').click();
 if(await page.locator('#heroDialog').evaluate(e=>e.open)) await page.locator('#poolSave').click();
 assert.equal(await page.locator('#manageHeroes').textContent(),'Manage heroes');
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
 await page.locator('#navPlanner').click();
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
 assert.equal(await page.locator('#ptSaveAccount').textContent(),'Save & sync history');
 page.once('dialog',d=>d.dismiss());
 await page.locator('#ptSaveAccount').click();
 assert.ok((await page.locator('#ptStatus').textContent()).includes('sync was not enabled'));
 assert.ok(await page.locator('#ptDrop').isVisible());
 const tracked=(matchId,hero,result,damage,difficulty,date)=>({matchId,hero,result,difficulty,date,duration:1200,itemIds:[],source:'midway-replay',classification:'dark-carnival-metadata',stats:{damage,healing:200,deaths:3},souvenirs:[],items:[],rounds:[]});
 const backup={schema:'midway-steam-runs-v1',accountId:'12345',runs:[tracked('100','Axe','win',500,2,'2026-12-04T12:00:00Z'),tracked('101','Lina','loss',700,3,'2026-12-05T12:00:00Z')]};
 const importFile=()=>page.locator('#steamFile').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
 await importFile();
 await page.waitForFunction(()=>document.querySelectorAll('[data-pt-delete]').length===2);
 assert.equal(await page.locator('.pt-kpi').nth(0).locator('b').textContent(),'2');
 assert.equal(await page.locator('#ptDrop').count(),0);
 assert.ok(await page.locator('.pt-chart').isVisible());
 assert.equal(await page.locator('.pt-kpi').nth(3).locator('b').textContent(),'50.0%');
 await importFile();
 await page.waitForFunction(()=>document.querySelector('#steamFile').value==='');
 assert.equal(await page.locator('[data-pt-delete]').count(),2);
 await page.locator('#ptHero').selectOption('Axe');
 assert.equal(await page.locator('[data-pt-delete]').count(),1);
 assert.equal(await page.locator('.pt-kpi').nth(3).locator('b').textContent(),'100.0%');
 await page.locator('#ptMetric').selectOption('winRate');
 assert.equal(await page.locator('.pt-chart circle').count(),1);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('[data-pt-delete]').first().waitFor();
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

  await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({schema:'midway-steam-runs-v1',accountId:'12345',checkedAt:new Date().toISOString(),runs:[{matchId:'102',hero:'Axe',result:'win',difficulty:null,date:'2026-12-06T12:00:00Z',duration:1200,deaths:2,itemIds:[],source:'steam-sequence',classification:'event-19-lobby-12-four-player'},{matchId:'103',sequence:'1003',hero:'Axe',result:'unknown',difficulty:null,date:'2026-12-07T12:00:00Z',duration:null,deaths:null,itemIds:[],source:'steam-history',classification:'event-history-lobby-12-four-player'},{matchId:'100',hero:'Axe',result:'unknown',date:'2026-12-04T12:00:00Z',itemIds:[],source:'steam-history',classification:'event-history-lobby-12-four-player'}],nextCursor:'99',warnings:[]})});
 });
 page.once('dialog',d=>d.accept());
 await page.locator('#ptSync').click();
 await page.waitForFunction(()=>document.querySelectorAll('[data-pt-delete]').length===4);
 assert.equal(await page.locator('.pt-kpi').nth(0).locator('b').textContent(),'4');
 assert.ok((await page.locator('#steamTracker').textContent()).includes('Steam history candidate'));
 assert.equal(await page.locator('#ptOlder').isEnabled(),true);
 assert.ok((await page.locator('#steamTracker').textContent()).includes('result and detailed stats unavailable'));
 assert.ok((await page.locator('#steamTracker').textContent()).includes('1 unknown results'));
 assert.equal(await page.locator('.pt-kpi').nth(3).locator('b').textContent(),'66.7%');
 assert.equal(await page.locator('#ptDetailCount').textContent(),'3/4');
 await page.locator('#ptEnrich').click();
 await page.waitForFunction(()=>document.querySelector('#ptDetailCount')?.textContent==='4/4');
 assert.equal(await page.locator('[data-pt-delete]').count(),4);
 assert.equal(await page.locator('.pt-kpi').nth(3).locator('b').textContent(),'50.0%');
 assert.equal(await page.locator('#ptOlder').isEnabled(),true);
 assert.equal(await page.locator('#ptEnrich').isEnabled(),false);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#ptDetailCount').waitFor();
 assert.equal(await page.locator('#ptDetailCount').textContent(),'4/4');
 // Auto enrichment is opt-in; use fake time and intercepted requests, not Steam.
 const basicRows=Array.from({length:5},(_,i)=>({matchId:String(200+i),sequence:String(1200+i),hero:'Axe',result:'unknown',date:'2026-12-08T12:00:00Z',itemIds:[],source:'steam-history',classification:'event-history-lobby-12-four-player'}));
 await page.locator('#steamFile').setInputFiles({name:'basic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema:'midway-steam-runs-v1',accountId:'12345',runs:basicRows}))});
 await page.waitForFunction(()=>document.querySelector('#ptDetailCount')?.textContent==='4/9');
 assert.equal(await page.locator('#ptMetric').inputValue(),'runs');
 assert.equal(await page.locator('.pt-chart circle').count(),9);
 assert.ok((await page.locator('.pt-kpi').nth(3).textContent()).includes('4/9 runs measured'));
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
 }finally{await fs.rm(folder,{recursive:true,force:true});}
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
  let response={schema:'midway-steam-runs-v1',accountId:'56789',maxDetailBatch:10,checkedAt:new Date().toISOString(),warnings:[]};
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
 assert.equal(fastRequests.length,1);
 await fast.clock.fastForward(32000);
 await fast.waitForFunction(()=>document.querySelector('#ptStatus')?.textContent.includes('retrying more slowly'));
 assert.equal(fastRequests[1].details.length,10);
 await fast.clock.fastForward(30000);
 assert.equal(fastRequests.length,2);
 await fast.clock.fastForward(35000);
 await fast.waitForFunction(()=>document.querySelector('#ptDetailCount')?.textContent==='10/12');
 assert.deepEqual(fastRequests[1].details,fastRequests[2].details);
 await fast.clock.fastForward(32000);
 await fast.waitForFunction(()=>document.querySelector('#ptStatus')?.textContent.includes('Sync pass finished'));
 assert.equal(fastRequests[3].details.length,2);
 assert.equal(await fast.locator('#ptDetailCount').textContent(),'12/12');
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
 // Party import is separate from the existing player's local history.
 const beforeParty=await page.evaluate(()=>localStorage.getItem('midway-steam-tracker-v1'));
 await page.locator('#navParty').click();
 await page.locator('#partyHub').waitFor();
 assert.ok(await page.getByText('Your party, your story.',{exact:true}).isVisible());
 const friend={schema:'midway-steam-runs-v1',accountId:'67890',runs:[tracked('200','Lina','win',800,3,'2026-12-08T12:00:00Z')]};
 page.once('dialog',d=>d.accept('Friend fixture'));
 await page.locator('#partyFile').setInputFiles({name:'friend.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(friend))});
 await page.waitForFunction(()=>document.querySelector('#partyStatus')?.textContent.includes('imported'));
 assert.ok((await page.locator('#partyHub').textContent()).includes('Friend fixture'));
 assert.ok((await page.locator('#partyHub').textContent()).includes('#200'));
 assert.equal(await page.evaluate(()=>localStorage.getItem('midway-steam-tracker-v1')),beforeParty);
 await page.locator('[data-party-tab=builds]').click();
 assert.ok(await page.getByText('Build Analytics',{exact:true}).last().isVisible());
 await page.locator('[data-party-tab=team]').click();
 assert.ok(await page.getByText('Smart Team Builder',{exact:true}).isVisible());
 await page.locator('[data-party-tab=records]').click();
 assert.ok(await page.getByText('Personal records & progression',{exact:true}).isVisible());
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#partyHub').waitFor();
 assert.ok((await page.locator('#partyHub').textContent()).includes('Friend fixture'));
 assert.deepEqual(errors,[]);
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'});
 await mobile.route('**/*',route=>route.request().url().startsWith(url)||route.request().url().startsWith('data:')?route.continue():route.abort());
 await mobile.goto(url,{waitUntil:'domcontentloaded'});
 await mobile.locator('#midwayLanguage').waitFor();
 assert.equal(await mobile.locator('html').getAttribute('lang'),'en');
 console.log('Browser smoke checks passed: EN/PT persistence, invalid backup preservation, valid backup recovery, mobile load.');
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
