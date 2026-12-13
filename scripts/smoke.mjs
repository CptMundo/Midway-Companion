import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import { chromium } from 'playwright';

const files={'/':'index.html','/index.html':'index.html','/language.js':'language.js','/quality.js':'quality.js','/favicon.svg':'favicon.svg','/souvenirs.json':'souvenirs.json'};
const server=http.createServer(async(req,res)=>{
 const path=files[new URL(req.url,'http://localhost').pathname];
 if(!path){res.writeHead(404);res.end();return;}
 const type=path.endsWith('.js')?'text/javascript':path.endsWith('.svg')?'image/svg+xml':path.endsWith('.json')?'application/json':'text/html; charset=utf-8';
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
 assert.equal(await page.locator('#manageHeroes').textContent(),'Manage heroes');
 await page.locator('#midwayLanguage').selectOption('pt');
 assert.equal(await page.locator('#manageHeroes').textContent(),'Gerir heróis');
 await page.reload({waitUntil:'domcontentloaded'});
 assert.equal(await page.locator('html').getAttribute('lang'),'pt-PT');
 await page.locator('#midwayLanguage').selectOption('en');
 // Initialize/confirm the hero pool if the first-run modal opens.
 if(await page.locator('#heroDialog').evaluate(e=>e.open)) await page.locator('#poolSave').click();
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
 assert.deepEqual(errors,[]);
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'});
 await mobile.route('**/*',route=>route.request().url().startsWith(url)||route.request().url().startsWith('data:')?route.continue():route.abort());
 await mobile.goto(url,{waitUntil:'domcontentloaded'});
 await mobile.locator('#midwayLanguage').waitFor();
 assert.equal(await mobile.locator('html').getAttribute('lang'),'en');
 console.log('Browser smoke checks passed: EN/PT persistence, invalid backup preservation, valid backup recovery, mobile load.');
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
