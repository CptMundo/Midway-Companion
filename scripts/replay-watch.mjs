// Run on the owner's PC. No listener, session keys, Steam login or paid calls.
import {readFile, writeFile, stat, lstat, mkdir, link, unlink, readdir} from 'node:fs/promises';
import {rename} from 'node:fs/promises';
import {readStratz,supplementMatch} from '../backend/stratz.mjs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';
import {fetchReplay,replayUrl} from './gc-replay-validation.mjs';
import {metadataLocator,validMetadataId} from '../backend/metadata.mjs';

export function queue(data,now=Date.now()){
 if(!Number.isSafeInteger(data?.at)||data.at>now+5000||now-data.at>120000||
    !/^[1-9]\d{0,9}$/.test(data.account)||typeof data.account!=='string'||Number(data.account)>=4294967295||
    !Array.isArray(data.ids)||data.ids.length>100)return [];
 return [...new Set(data.ids.filter(validMetadataId))];
}
export async function retrieve(id,account,{request=fetch,download=fetchReplay,parse=globalThis.MidwayReplay.parseParty,allowHttp=false,stratzToken=""}={}){
 if(!validMetadataId(id))throw Error('invalid-id');
 const res=await request('https://api.opendota.com/api/matches/'+id+'?meta=true',{redirect:'error',signal:AbortSignal.timeout(25000)});
 if(!res.ok)throw Error('provider-'+res.status);
 let m=await res.json(),url=metadataLocator(m,id);
 if(!url&&stratzToken){
  const other=await readStratz(id,stratzToken,request);
  if(other.match?.clusterId&&m.cluster&&m.cluster!==other.match.clusterId)throw Error('stratz-conflict');
  const checked=supplementMatch(m,other,new Set([account]));
  if(checked.reason)throw Error(checked.reason);
  m=checked.match;
  url=metadataLocator(m,id);
 }
 if(!url)throw Error('no-locator');
 const u=new URL(url);
 const loc={matchId:id,cluster:Number(u.hostname.match(/^replay(\d+)\./)[1]),salt:Number(u.pathname.split('_')[1].split('.')[0])};
 const https=replayUrl(loc),http=https.replace('https:','http:');
 if(https.replace('.dem.', '.meta.')!==url.replace(/^http:/,'https:')||
    (m.cluster!=null&&Number(m.cluster)!==loc.cluster))throw Error('invalid-locator');
 let transport='https',bytes;
 try{bytes=await download(loc)}
 catch(e){
  if(!allowHttp||m.replay_url!==http||!(e instanceof TypeError&&e.message==='fetch failed'))throw e;
  transport='http';
  bytes=await download(loc,{fetchImpl:(_,opts)=>request(http,{signal:opts.signal,redirect:'error',credentials:'omit'})});
 }
 const p=await parse(bytes,account);
 if(p.matchId!==id||p.start!==m.start_time||p.duration!==m.duration||!p.players.some(v=>v.account===account))throw Error('identity-mismatch');
 return {bytes,transport};
}
async function exists(path){
 try{await stat(path);return true}catch(e){if(e.code==='ENOENT')return false;throw e}
}
async function run(folder,allowHttp){
 const dir=join(folder,'Midway-Recovery');
 if(!(await stat(folder)).isDirectory())throw Error('folder');
 await mkdir(dir,{recursive:true});
 if((await lstat(dir)).isSymbolicLink())throw Error('unsafe-directory');
 console.log('Midway · Seleciona esta pasta no Dashboard:',folder,'· Ctrl+C para parar');
 const retry=new Map(),outcomes=new Map();
 let token=process.env.STRATZ_API_TOKEN?.trim()||'';
 console.log('OpenDota + Valve · STRATZ '+(token?'ativo':'desativado'));
 async function report(account,phase){
  const temp=join(dir,crypto.randomUUID()+'.tmp');
  const body=JSON.stringify({account,at:Date.now(),phase,attempts,stratz:!!token,results:Object.fromEntries(outcomes)});
  await writeFile(temp,body,{flag:'wx'});
  try{await rename(temp,join(dir,'status.json'))}catch(e){await unlink(temp);throw e}
 }
 let attempts=0;
 while(attempts<30){
  let data,delay=10000;
  try{
   const path=join(dir,'queue.json');
   if(await exists(path)){
    const info=await lstat(path);
    if(!info.isFile()||info.size>8192)throw Error('queue');
    data=JSON.parse(await readFile(path,'utf8'));
    const ids=queue(data);
    if(ids.length)await report(data.account,'ready');
    if(ids.length&&(await readdir(dir)).filter(n=>/^\d+\.dem$/.test(n)).length>=20){
     await report(data.account,'full');
     console.log('Limite de 20 replays na pasta de recuperação.');return;
    }
    for(const id of ids){
     if(retry.get(id)>Date.now()||await exists(join(folder,id+'.dem'))||await exists(join(dir,id+'.dem')))continue;
     attempts++;
     let status;
     try{
      await report(data.account,'fetching');
      const {bytes,transport}=await retrieve(id,data.account,{allowHttp,stratzToken:token});
      const tmp=join(dir,id+'.'+crypto.randomUUID()+'.part');
      await writeFile(tmp,bytes,{flag:'wx'});
      try{await link(tmp,join(dir,id+'.dem'))}finally{await unlink(tmp)}
      status='downloaded-'+transport;
     }catch(e){
      status=/^(no-locator|stratz-[a-z-]+|provider-\d+|replay-http-\d+|identity-mismatch|invalid-locator|size-limit)$/.test(e.message)?e.message:'download-or-validation-failed';
      if(['stratz-limit','stratz-auth'].includes(status))token='';
      retry.set(id,Date.now()+3600000);
      if(status==='provider-429')delay=3600000;
     }
     outcomes.set(id,status);
     console.log(id,status);
     await report(data.account,attempts>=30?'limit':delay===3600000?'cooldown':'ready');
     break;
    }
   }
  }catch{console.log('Verifica a fila e as permissões da pasta.')}
  await pause(delay);
 }
 console.log('Limite de 30 consultas nesta sessão.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(!process.argv[2]||process.argv[2].startsWith('--'))throw Error('Indica a pasta game/dota/replays.');
 await run(resolve(process.argv[2]),process.argv.includes('--allow-public-http'));
}
