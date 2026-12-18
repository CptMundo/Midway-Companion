// Opt-in local recorder. No game process access, external requests or Steam credentials.
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {mkdir,readFile,writeFile,rename,readdir,lstat,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {pathToFileURL} from 'node:url';
import '../replay-parser.js';

const port=37941;
export function parseGsi(raw){
 return JSON.parse(raw,(key,value,ctx)=>key==='steamid'&&typeof value==='number'&&/^\d{17}$/.test(ctx?.source)?ctx.source:value);
}
const auxiliary=name=>/^(?:seasonal_dark_carnival_|unicycle_race_|plus_high_five$|plus_guild_banner$)/.test(name);
export function inspectFrame(data,steam){
 const {map,player,hero,abilities}=data||{};
 const raw=String(map?.matchid??map?.match_id??'');
 const id=/^[1-9]\d{0,15}$/.test(raw)?raw:null;
 const all=Object.values(abilities||{}).filter(a=>typeof a?.name==='string'&&/^[a-z][a-z0-9_]{1,75}$/.test(a.name)&&Number.isInteger(a.level)&&a.level>0&&a.level<=100).slice(0,32);
 const camp=/(?:^|[\\/])camp(?:\.vmap(?:_c)?)?$/i.test(map?.name??'');
 const event=(camp&&all.some(a=>/^(seasonal_dark_carnival_|unicycle_race_)/.test(a.name)))||/(?:^|[\\/])camp2(?:\.vmap(?:_c)?)?$/i.test(map?.name??'')||all.some(a=>a.name.endsWith('_dc'));
 const skills=all.filter(a=>!auxiliary(a.name));
 const sid=String(player?.steamid??'');
 const account=String(player?.accountid??player?.account_id??'');
 const owner=/^\d{17}$/.test(steam)&&Boolean(sid||account)&&(!sid||sid===steam)&&(!account||account===String(BigInt(steam)-76561197960265728n));
 const validHero=typeof hero?.name==='string'&&/^npc_dota_hero_[a-z0-9_]{1,60}$/.test(hero.name);
 const reason=!map?'Waiting for map':!sid&&!account?'Missing player ID':!owner?'Different player':!validHero?'Missing hero':
  !id&&raw!==''&&raw!=='0'?'Invalid match ID':!event?'No Midway marker':!id?'Event without match ID':'Midway detected';
 return {reason,id,event,skills,ready:['Midway detected','Event without match ID','No Midway marker'].includes(reason)};
}
export function observe(data,steam,prev,allowCandidate=false){
 const {player,hero}=data||{};
 const {id,skills,event,ready}=inspectFrame(data,steam);
 if(!ready)return;
 const before=id&&prev?.matchId===id&&prev.hero===hero.name?prev:null;
 if(!before&&!event&&!(allowCandidate&&id&&skills.length))return;
 const levels=Object.fromEntries(Object.entries(before?.highestObserved||{}).filter(([name])=>!auxiliary(name)));
 for(const a of skills)levels[a.name]=Math.max(typeof levels[a.name]==='number'?levels[a.name]:0,a.level);
 if(Object.keys(levels).length>128)return;
 const out={matchId:id,hero:hero.name,highestObserved:levels};
 for(const k of ['kills','deaths','assists'])out[k]=Number.isSafeInteger(player[k])&&player[k]>=0?player[k]:before?.[k]??null;
 return out;
}
export function candidate(data,steam,previous){
 const {id,event,ready}=inspectFrame(data,steam);
 if(!id||!ready||event)return;
 const row=observe(data,steam,previous,true);
 if(!row)return;
 const name=data.map.name;
 return {...row,unverified:true,mapName:typeof name==='string'&&/^[a-z0-9_./-]{1,80}$/i.test(name)?name:null};
}
// Re-evaluate a local snapshot from the earlier recorder. Never a verified result.
export function restoreCandidate(row,steam){
 if(row?.unverified!==true||typeof row.matchId!=='string'||!(/^[1-9]\d{0,15}$/).test(row.matchId))return;
 const abilities=Object.entries(row.highestObserved||{}).map(([name,level])=>({name,level}));
 const frame={map:{name:row.mapName,matchid:row.matchId},hero:{name:row.hero},abilities,
  player:{steamid:steam,kills:row.kills,deaths:row.deaths,assists:row.assists}};
 return observe(frame,steam);
}
export function listen(token,accept){
 return createServer({requestTimeout:5000,headersTimeout:5000},async(req,res)=>{
  const end=code=>{res.writeHead(code,{Connection:'close'});res.end()};
  if(req.method!=='POST'||req.headers.host!=='127.0.0.1:'+port||req.headers.origin||req.url!=='/'+token)return end(403);
  try{
   let size=0;const chunks=[];
   for await(const b of req){size+=b.length;if(size>262144)return end(413);chunks.push(b)}
   await accept(parseGsi(Buffer.concat(chunks).toString('utf8')));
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
 let first=true,lastStatus='',lastFrame=0,pending=Promise.resolve();
 let lastEvent=null;
 const pendingFile=join(out,'candidate-latest.json');
 let latest=await load(pendingFile,null);
 const restored=restoreCandidate(latest,steam);
 if(restored){
  const file=join(out,restored.matchId+'.observed.json');
  if(!await load(file,null)){
   await save(file,restored);
   console.log('Recovered local Midway observation:',restored.hero,restored.highestObserved);
  }
 }
 const verified=new Set();
 function reportVerified(backup){
  for(const r of backup.runs)if(r.source==='midway-replay')verified.add(r.matchId);
  if(latest&&verified.has(latest.matchId)&&!latest.reported){
   console.log('Candidate matched a verified Midway replay:',latest.matchId);
   latest.reported=true;
  }
 }
 const server=listen(token,data=>{
  if(first){first=false;console.log('Dota connected. Waiting for event data.')}
  pending=pending.then(async()=>{
   const {id,ready,event,reason,skills}=inspectFrame(data,steam);
   const file=join(out,id?id+'.observed.json':'unlinked-latest.json');
   const prev=ready?await load(file,null):null;
   const current=observe(data,steam,prev??(event?latest:null));
   const sample=!current&&ready&&id?candidate(data,steam,latest):null;
   if(sample){
    const {observedAt,reported,...prior}=latest||{};
    if(JSON.stringify(prior)!==JSON.stringify(sample)){
     latest={...sample,observedAt:new Date().toISOString()};
     await save(pendingFile,latest);
     if(reported&&prior.matchId===id)latest.reported=true;
     console.log('Local sample only:',sample.mapName||'unknown map',sample.hero,sample.highestObserved);
    }
   }
   const status=[current&&id?'Tracking Midway':sample?(verified.has(id)?'Replay confirms Midway':'Unverified match saved locally'):reason,id?'match ID present':'no match ID',(current?Object.keys(current.highestObserved).length:skills.length)+' skills'].join(' | ');
   if(status!==lastStatus||Date.now()-lastFrame>60000){
    if(status!==lastStatus)console.log(status);
    lastFrame=Date.now();
    await save(join(out,'gsi-status.json'),{at:new Date(lastFrame).toISOString(),status,lastEvent:current?new Date(lastFrame).toISOString():lastEvent});
    if(current)lastEvent=new Date(lastFrame).toISOString();
    lastStatus=status;
   }
   if(current&&!id&&prev)delete prev.observedAt;
   if(current&&JSON.stringify(current)!==JSON.stringify(prev)){
    await save(file,id?current:{...current,observedAt:new Date().toISOString()});
    console.log(current.hero,current.highestObserved);
   }
  }).catch(()=>console.error('Could not save observation.'));
  return pending;
 });
 server.listen(port,'127.0.0.1',()=>console.log('Restart Dota with -gamestateintegration. Keep this window open. Output:',out));
 async function poll(){
  try{reportVerified(await scan(dir,out,account,seen))}catch{console.error('Replay scan failed. Check folder and backup.')}
  setTimeout(poll,30000);
 }
 await poll();
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
