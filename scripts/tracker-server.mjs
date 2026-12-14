// Local same-origin sync bridge. No public listener, no cross-origin access.
import http from 'node:http';
import fs from 'node:fs/promises';
import {syncSteam} from './steam-core.mjs';
const port=Number(process.env.PORT||8787),host='127.0.0.1';
const paths={'/':'index.html','/index.html':'index.html','/language.js':'language.js','/quality.js':'quality.js','/tracker.js':'tracker.js','/history-config.js':'history-config.js','/player-stats.js':'player-stats.js','/replay-parser.js':'replay-parser.js','/favicon.svg':'favicon.svg','/source-baseline.json':'source-baseline.json','/souvenirs.json':'souvenirs.json'};
let busy=false,last=0;
const server=http.createServer(async(req,res)=>{
 const send=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 if(req.headers.host!==host+':'+port){send(403,{error:'Invalid host'});return;}
 const url=new URL(req.url,'http://'+host+':'+port);
 if(url.pathname==='/api/steam-sync'){
  if(req.method!=='POST'||req.headers.origin!=='http://'+host+':'+port||req.headers['content-type']!=='application/json'){send(403,{error:'Same-origin JSON POST required'});return;}
  if(busy||Date.now()-last<5000){send(429,{error:'Sync already running or too soon. Try again shortly.'});return;}
  busy=true;last=Date.now();
  try{
   let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>200000)throw Error('Request too large');}
   const body=JSON.parse(raw);
   const result=await syncSteam({account:body.account,apiKey:process.env.STEAM_API_KEY,cursor:body.cursor??null,known:Array.isArray(body.known)?body.known.slice(0,5000):[],details:body.details??null,maxLookups:body.details!=null?10:4});
   send(200,result);
  }catch(e){send(400,{error:e.message});}finally{busy=false;}return;
 }
 const file=paths[url.pathname];if(!file||req.method!=='GET'){send(404,{error:'Not found'});return;}
 try{const data=await fs.readFile(new URL('../'+file,import.meta.url));const type=file.endsWith('.js')?'text/javascript':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.json')?'application/json':'text/html; charset=utf-8';res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(data);}catch{send(404,{error:'File not found'});}
});
server.listen(port,host,()=>console.log('Midway local tracker: http://'+host+':'+port));
