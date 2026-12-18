// Opt-in local recorder. No game process access, external requests or Steam credentials.
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {mkdir,readFile,writeFile,rename,readdir,lstat,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {pathToFileURL} from 'node:url';
import '../replay-parser.js';

const port=37941;
export function observe(data,steam,prev){
 const {map,player,hero,abilities}=data||{};
 const id=String(map?.matchid??'');
 if(!/^[1-9]\d{0,15}$/.test(id)||String(player?.steamid)!==steam||!/^npc_dota_hero_[a-z0-9_]{1,60}$/.test(hero?.name))return;
 const before=prev?.matchId===id&&prev.hero===hero.name?prev:null;
 const skills=Object.values(abilities||{}).filter(a=>/^[a-z][a-z0-9_]{1,75}$/.test(a?.name)&&Number.isInteger(a.level)&&a.level>0&&a.level<=100).slice(0,32);
 if(!before&&map.name!=='camp2'&&!skills.some(a=>a.name.endsWith('_dc')))return;
 const levels={...before?.highestObserved};
 for(const a of skills)levels[a.name]=Math.max(typeof levels[a.name]==='number'?levels[a.name]:0,a.level);
 if(Object.keys(levels).length>128)return;
 const out={matchId:id,hero:hero.name,highestObserved:levels};
 for(const k of ['kills','deaths','assists'])out[k]=Number.isSafeInteger(player[k])&&player[k]>=0?player[k]:before?.[k]??null;
 return out;
}
export function listen(token,accept){
 return createServer({requestTimeout:5000,headersTimeout:5000},async(req,res)=>{
  const end=code=>{res.writeHead(code,{Connection:'close'});res.end()};
  if(req.method!=='POST'||req.headers.host!=='127.0.0.1:'+port||req.headers.origin||req.url!=='/'+token)return end(403);
  try{
   let size=0;const chunks=[];
   for await(const b of req){size+=b.length;if(size>262144)return end(413);chunks.push(b)}
   await accept(JSON.parse(Buffer.concat(chunks)));
   end(200);
  }catch{end(400)}
 });
}
async function save(file,data){
 const tmp=file+'.'+randomBytes(8).toString('hex');
 await writeFile(tmp,JSON.stringify(data,null,2),{flag:'wx',mode:0o600});
 await rename(tmp,file);
}
async function load(file,empty){
 try{return JSON.parse(await readFile(file,'utf8'))}catch(e){if(e.code==='ENOENT')return empty;throw e}
}
export async function scan(dir,out,account,seen){
 const file=join(out,'Midway.json');
 const backup=await load(file,{schema:'midway-steam-runs-v1',accountId:account,runs:[]});
 if(backup.accountId!==account||backup.schema!=='midway-steam-runs-v1'||!Array.isArray(backup.runs))throw Error('Unexpected backup');
 const ids=new Set(backup.runs.map(r=>r.matchId));
 let added=0;
 for(const name of await readdir(dir)){
  if(!/^[1-9]\d{0,15}\.dem$/.test(name)||ids.has(name.slice(0,-4)))continue;
  const path=join(dir,name);
  try{
   const s=await lstat(path);
   if(!s.isFile()||s.size>256*1024*1024||Date.now()-s.mtimeMs<15000||seen.get(name)===s.mtimeMs)continue;
   const {runs:[run]}=await MidwayReplay.parse(await readFile(path),account);
   if(run.matchId+'.dem'!==name||run.source!=='midway-replay')throw Error();
   backup.runs.push(run);added++;
  }catch{try{seen.set(name,(await lstat(path)).mtimeMs)}catch{}console.warn('Skipped unreadable or unrelated replay.')}
 }
 if(added){backup.checkedAt=new Date().toISOString();await save(file,backup);console.log('New verified replays:',added,'Total:',backup.runs.length)}
 return backup;
}
async function main(){
 const [root,account,mode]=process.argv.slice(2);
 if(!root||!/^[1-9]\d{0,9}$/.test(account)||Number(account)>=4294967295||!['--record','--remove','--once'].includes(mode))throw Error('Expected game/dota path, friend ID and --record, --once or --remove');
 const dir=resolve(root,'replays'),out=join(homedir(),'Midway-Local',account);
 const cfg=resolve(root,'cfg','gamestate_integration','gamestate_integration_midway.cfg');
 if(!(await lstat(dir)).isDirectory())throw Error('Check Dota folder');
 await mkdir(out,{recursive:true});
 const seen=new Map();
 if(mode==='--once')return scan(dir,out,account,seen);
 const tokenFile=join(out,'listener.json');
 const token=await load(tokenFile,null)??randomBytes(32).toString('hex');
 if(!/^[a-f0-9]{64}$/.test(token))throw Error('Check listener config');
 const config='"Midway Local"\n{\n "uri" "http://127.0.0.1:'+port+'/'+token+'"\n "timeout" "5.0"\n "buffer" "0.5"\n "throttle" "1.0"\n "heartbeat" "15.0"\n "data"\n {\n  "map" "1"\n  "hero" "1"\n  "player" "1"\n  "abilities" "1"\n }\n}\n';
 let exists=false;
 try{if(await readFile(cfg,'utf8')!==config)throw Error('Existing config differs. Left unchanged.');exists=true}catch(e){if(e.code!=='ENOENT')throw e}
 if(mode==='--remove'){if(exists)await unlink(cfg);return}
 if(!exists){
  await mkdir(resolve(root,'cfg','gamestate_integration'),{recursive:true});
  await save(tokenFile,token);
  await writeFile(cfg,config,{flag:'wx'});
 }
 const steam=String(76561197960265728n+BigInt(account));
 let first=true,pending=Promise.resolve();
 const server=listen(token,data=>{
  if(first){first=false;console.log('Dota connected. Waiting for event data.')}
  pending=pending.then(async()=>{
   const id=String(data?.map?.matchid??'');
   if(!/^[1-9]\d{0,15}$/.test(id))return;
   const file=join(out,id+'.observed.json'),prev=await load(file,null);
   const current=observe(data,steam,prev);
   if(current&&JSON.stringify(current)!==JSON.stringify(prev)){
    await save(file,current);
    console.log(current.hero,current.highestObserved);
   }
  }).catch(()=>console.error('Could not save observation.'));
  return pending;
 });
 server.listen(port,'127.0.0.1',()=>console.log('Restart Dota with -gamestateintegration. Keep this window open. Output:',out));
 async function poll(){
  try{await scan(dir,out,account,seen)}catch{console.error('Replay scan failed. Check folder and backup.')}
  setTimeout(poll,30000);
 }
 await poll();
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
