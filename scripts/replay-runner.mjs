// No Steam session, no paid key and no disk persistence. Never log job content.
import {pathToFileURL} from 'node:url';
import {fetchReplay,replayUrl} from './gc-replay-validation.mjs';
const endpoint='https://midway-history-sync.victor-emmanuel-silva97.workers.dev/api/replay-runner';
async function rpc(body){
 const u=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
 if(u.protocol!=='https:')throw Error('issuer');
 u.searchParams.set('audience',endpoint);
 const auth=await fetch(u,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!auth.ok)throw Error('issuer');
 const {value}=await auth.json();
 const response=await fetch(endpoint,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+value},body:JSON.stringify(body),signal:AbortSignal.timeout(35000)});
 if(!response.ok)throw Error('worker-'+response.status);
 const data=await response.json();
 if(data.error)throw Error('job');
 return data;
}
export async function recover(job,{request=fetch,download=fetchReplay,parse=globalThis.MidwayReplay.parseGroup}={}){
 const {id,ticket}=job;
 if(!/^[1-9]\d{0,15}$/.test(id)||typeof id!=='string')throw Error('invalid-id');
 const base={action:'result',id,ticket};
 let loc=job.locator,transport='https',bytes,publicUrl;
 if(loc&&loc.matchId!==id)return {...base,status:'invalid-replay'};
 try{
  if(!loc){
   const response=await request('https://api.opendota.com/api/matches/'+id+'?meta=true',{signal:AbortSignal.timeout(18000),redirect:'error'});
   if(!response.ok)return {...base,status:response.status===429?'provider-limit':'download-failed'};
   const m=await response.json();
   if(String(m.match_id)!==id||m.game_mode!==19||m.lobby_type!==12||m.players?.length!==4)return {...base,status:'invalid-replay'};
   publicUrl=m.replay_url;
   const url=typeof publicUrl==='string'&&publicUrl.match(/^https?:\/\/replay([1-9]\d{0,3})\.(?:valve\.net|dota2\.com\.cn)\/570\/([1-9]\d{0,15})_([1-9]\d{0,9})\.dem\.bz2$/);
   if(publicUrl&&(!url||url[2]!==id||m.cluster&&Number(url[1])!==m.cluster))return {...base,status:'invalid-replay'};
   loc={matchId:id,cluster:url?Number(url[1]):m.cluster,salt:url?Number(url[3]):m.replay_salt};
   if(!loc.salt||!loc.cluster)return {...base,status:'no-locator'};
  }
  const trusted=replayUrl(loc);
  try{bytes=await download(loc)}
  catch(error){
   if(!(error instanceof TypeError&&error.message==='fetch failed')||publicUrl!==trusted.replace('https:','http:'))throw error;
   transport='http';
   bytes=await download(loc,{fetchImpl:(_,opts)=>request(publicUrl,{signal:opts.signal,redirect:'error',credentials:'omit'})});
  }
 }catch(e){return {...base,status:/^replay-http-(404|410)$/.test(e.message)?'expired-replay':'download-failed'}}
 try{
  const packet=await parse(bytes);
  if(packet.matchId!==id||!packet.players.length)throw Error('identity');
  return {...base,packet,transport};
 }catch{return {...base,status:'invalid-replay'}}
}
async function main(){
 const {jobs}=await rpc({action:'jobs'});
 if(!Array.isArray(jobs)||jobs.length>3)throw Error('queue');
 console.log('Signed server check accepted.');
 for(const job of jobs){
  const payload=await recover(job);
  const result=await rpc(payload);
  if(result.status==='provider-limit')break;
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await main();console.log('Server pass complete. See Admin > Players for private results.')}catch(e){console.error('Recovery unavailable',/^(issuer|worker-\d{3}|queue|job)$/.test(e.message)?e.message:'connection');process.exitCode=1}
}
