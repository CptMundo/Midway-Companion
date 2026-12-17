// Read only. No Companion session, writes, OpenDota requests or sync triggers.
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {readStratz} from '../backend/stratz.mjs';
import {decodeMetadata} from '../backend/metadata.mjs';

async function secret(){
 if(!process.stdin.isTTY)throw Error('Run from an interactive terminal');
 const output=new Writable({write(chunk,encoding,done){done()}});
 const rl=createInterface({input:process.stdin,output,terminal:true,historySize:0});
 process.stdout.write('Cola o token STRATZ (oculto) e prime Enter ');
 try{return (await rl.question('')).trim()}finally{rl.close();console.log()}
}
async function check(id,m){
 const url='https://replay'+m.clusterId+'.valve.net/570/'+id+'_'+m.replaySalt+'.meta.bz2';
 const signal=AbortSignal.timeout(12000);
 let res;
 try{res=await fetch(url,{redirect:'error',signal})}
 catch{if(signal.aborted)return 'timeout';res=await fetch(url.replace('https:','http:'),{redirect:'error',signal})}
 if(!res.ok){await res.body?.cancel();return 'Valve HTTP '+res.status}
 const chunks=[];let n=0;
 for await(const chunk of res.body){n+=chunk.length;if(n>4194304)return 'size-limit';chunks.push(chunk)}
 const bytes=await decodeMetadata(Buffer.concat(chunks),signal);
 // The three fixed IDs below are previously identified Midway matches in lobby 12.
 const match={match_id:Number(id),game_mode:19,lobby_type:12,start_time:m.startDateTime,duration:m.durationSeconds,
  players:m.players.map(p=>({player_slot:p.playerSlot,account_id:p.steamAccountId,hero_id:p.heroId,deaths:p.deaths}))};
 let decoded=0,level=null,combat=0;
 for(const p of match.players){
  if(!Number.isSafeInteger(p.account_id)||p.account_id<=0||p.account_id>=4294967295)continue;
  try{
   const run=globalThis.MidwayReplay.parsePublicMetadata(bytes,match,String(p.account_id));
   decoded++;level=run.difficulty;
   if(['damage','healing','bossDamage','damageTaken'].every(k=>Number.isSafeInteger(run.stats[k])))combat++;
  }catch{}
 }
 return 'Valve '+(res.url.startsWith('https:')?'HTTPS':'HTTP provisório')+' | jogadores validados '+decoded+'/4 | dificuldade '+(level??'?')+' | combate '+combat+'/4';
}
const token=await secret();
if(!token){console.error('Token vazio. Nenhum pedido enviado.');process.exit(1);}
for(const id of ['9148263188','9126980857','9141775582']){
 const r=await readStratz(id,token);
 if(r.reason){console.log(id,r.reason);if(['stratz-auth','stratz-limit','stratz-query-error'].includes(r.reason))break;continue}
 const publicPlayers=r.match.players.filter(p=>Number.isSafeInteger(p.steamAccountId)&&p.steamAccountId>0&&p.steamAccountId<4294967295).length;
 console.log(id,'cluster='+r.coordinates.cluster,'replaySalt='+r.coordinates.salt,'IDs públicos='+publicPlayers+'/4');
 if(!r.hasLocator)continue;
 try{console.log(id,await check(id,r.match))}catch{console.log(id,'Valve download or decode failed')}
}
