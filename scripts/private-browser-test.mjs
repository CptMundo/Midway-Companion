import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
import {appCSP} from '../backend/private-routes.mjs';
const origin='https://private-test.workers.dev',html=await fs.readFile(new URL('../index.html',import.meta.url),'utf8'),csp=await appCSP(html);
const assets=new Set(['quality.js','language.js','replay-parser.js','player-stats.js','tracker.js','party-core.js','party.js','augment-data.js','augments.js','v20.css','favicon.svg','souvenirs.json']);
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],calls=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.origin!==origin)return route.abort();
  if(u.pathname==='/app/')return route.fulfill({status:200,contentType:'text/html; charset=utf-8',headers:{'Content-Security-Policy':csp,'Referrer-Policy':'same-origin'},body:html});
  if(u.pathname==='/app/history-config.js')return route.fulfill({status:200,contentType:'text/javascript',body:'window.MidwayHistoryEndpoint=location.origin+"/api/steam-sync";window.MidwayPrivateAccount="123";window.MidwayPrivateMode=true;window.MidwayPrivateAdmin=true;window.MidwayPrivateDaily={used:0,limit:15};window.MidwayPrivateMetadataMode="paid";'});
  if(u.pathname==='/api/steam-sync'){
   const b=req.postDataJSON(),h=await req.allHeaders();assert.equal(h.origin,origin);assert.equal(b.account,'123');assert.match(h['x-midway-run'],/^[a-f0-9]{64}$/);calls.push(b);
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({schema:'midway-steam-runs-v1',accountId:'123',runs:[],metadataBeta:1,syncPace:2,maxDetailBatch:10,privateSync:{used:1,limit:15},checkedAt:new Date().toISOString(),nextCursor:null,warnings:[]})});
  }
  if(u.pathname==='/auth/logout'){assert.equal(req.method(),'POST');assert.equal((await req.allHeaders()).origin,origin);return route.fulfill({status:200,contentType:'text/plain',body:'Signed out fixture'})}
  const file=u.pathname.slice(5);if(!u.pathname.startsWith('/app/')||!assets.has(file))return route.abort();
  return route.fulfill({status:200,contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':'image/svg+xml',body:await fs.readFile(new URL('../'+file,import.meta.url))});
 });
 await page.addInitScript(()=>{if(!sessionStorage.getItem('pause-fixture')){sessionStorage.setItem('pause-fixture','1');localStorage.setItem('midway-steam-tracker-v1',JSON.stringify({account:'123',profiles:{'123':{runs:[],metadataPausedUntil:Date.now()+3600000,metadataPauseMode:'free'}}}))}});
 await page.goto(origin+'/app/',{waitUntil:'domcontentloaded'});
 await page.locator('#steamTracker').waitFor();assert.ok((await page.locator('.pt-private-bar').textContent()).includes('0/15 Resyncs'));
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('midway-steam-tracker-v1')).profiles['123'].metadataPausedUntil),0);
 assert.equal(await page.locator('#steamAccount').evaluate(el=>el.readOnly),true);assert.equal(await page.locator('#ptChangeAccount').count(),0);assert.equal(calls.length,0);
 assert.equal(await page.locator('.pt-private-bar a').getAttribute('href'),'/admin');
 await page.evaluate(()=>{const s=document.createElement('script');s.textContent='window.unapprovedScriptExecuted=true';document.body.append(s)});assert.equal(await page.evaluate(()=>window.unapprovedScriptExecuted),undefined);
 page.once('dialog',d=>d.accept());await page.locator('#ptSaveAccount').click();
 await page.waitForFunction(()=>document.querySelector('.pt-private-bar')?.textContent.includes('1/15 Resyncs'));assert.equal(calls.length,1);
 await page.locator('#navPlanner').click();assert.ok(await page.locator('#manageHeroes').isVisible());assert.deepEqual(errors,[]);
 if(await page.locator('#heroDialog').evaluate(e=>e.open))await page.locator('#poolCancel').click();await page.locator('#navTracker').click();await page.locator('.pt-private-bar form button').click();await page.waitForURL(origin+'/auth/logout');assert.ok((await page.locator('body').textContent()).includes('Signed out fixture'));
 console.log('Private browser app renders under hashed CSP, blocks unapproved inline script, and sends one account-bound explicit Resync.');
}finally{await browser.close()}
