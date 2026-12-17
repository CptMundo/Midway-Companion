// Read public match data only. No parse jobs, player searches or provider-supplied URLs.
const query = `query Midway($id: Long!) {
  match(id: $id) {
    id gameMode startDateTime durationSeconds clusterId replaySalt
    players { playerSlot heroId steamAccountId deaths }
  }
}`;
const uint=(value,max)=>Number.isSafeInteger(value)&&value>0&&value<=max;
const publicId=id=>uint(id,4294967294);

// Some GraphQL Long serializers return decimal text. Never guess a salt or accept partial numbers.
function coordinate(raw,max){
 if(raw==null)return {status:'missing'};
 const n=typeof raw==='string'&&/^[1-9][0-9]{0,9}$/.test(raw)?Number(raw):raw;
 if(n===0||raw==='0')return {status:'zero'};
 if(!uint(n,max))return {status:'invalid'};
 return {value:n,status:typeof raw==='string'?'decimal-text':'ok'};
}

export async function readStratz(id,token,fetchImpl=globalThis.fetch){
 if(!/^[1-9]\d{0,15}$/.test(id)||!uint(Number(id),Number.MAX_SAFE_INTEGER)||!token?.trim())return {reason:'stratz-disabled'};
 try{
  const response=await fetchImpl('https://api.stratz.com/graphql',{
   method:'POST',redirect:'manual',signal:AbortSignal.timeout(5000),
   headers:{'Content-Type':'application/json','User-Agent':'STRATZ_API',Authorization:'Bearer '+token.trim()},
   body:JSON.stringify({query,variables:{id:Number(id)}})
  });
  if(!response.ok){
   await response.body?.cancel();
   return {reason:[401,403].includes(response.status)?'stratz-auth':response.status===429?'stratz-limit':'stratz-http-error'};
  }
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let size=0,raw='';
  try{
   for(;;){
    const {done,value}=await reader.read();if(done)break;
    size+=value.length;if(size>32768)return {reason:'stratz-invalid'};
    raw+=decoder.decode(value,{stream:true});
   }
  }finally{await reader.cancel().catch(()=>{});}
  const result=JSON.parse(raw+decoder.decode());
  if(result.errors?.length)return {reason:'stratz-query-error'};
  const m=result.data?.match;
  if(!m)return {reason:'stratz-not-found'};
  if(String(m.id)!==id||m.gameMode!=='EVENT'||!uint(m.startDateTime,4294967295)||!uint(m.durationSeconds,86400)||
     !Array.isArray(m.players)||m.players.length!==4||!m.players.every(p=>Number.isInteger(p?.playerSlot)&&p.playerSlot>=0&&p.playerSlot<4&&uint(p.heroId,10000))||
     new Set(m.players.map(p=>p.playerSlot)).size!==4)return {reason:'stratz-invalid'};
  const cluster=coordinate(m.clusterId,9999),salt=coordinate(m.replaySalt,4294967295);
  return {match:{...m,clusterId:cluster.value,replaySalt:salt.value},
   hasLocator:!!cluster.value&&!!salt.value,coordinates:{cluster:cluster.status,salt:salt.status}};
 }catch{return {reason:'stratz-unavailable'};}
}

// Retain the original validated mode, lobby and slots. Never assign stats by hero alone.
export function supplementMatch(base,result,allowed){
 const m=result.match;
 if(!m)return result;
 if(String(base.match_id)!==String(m.id)||base.game_mode!==19||base.lobby_type!==12||
    m.startDateTime!==base.start_time||m.durationSeconds!==base.duration||
    base.players.length!==4||new Set(base.players.map(p=>p.player_slot)).size!==4)return {reason:'stratz-conflict'};
 const players=[];
 for(const p of base.players){
  const peer=m.players.find(v=>v.playerSlot===p.player_slot);
  if(!peer||peer.heroId!==p.hero_id||
     (publicId(p.account_id)&&publicId(peer.steamAccountId)&&p.account_id!==peer.steamAccountId)||
     (Number.isInteger(p.deaths)&&Number.isInteger(peer.deaths)&&p.deaths!==peer.deaths))return {reason:'stratz-conflict'};
  const id=peer.steamAccountId;
  if(!publicId(p.account_id)&&publicId(id)&&allowed.has(String(id))&&m.players.filter(q=>q.steamAccountId===id).length===1)
   players.push({...p,account_id:id});
  else players.push(p);
 }
 const ids=players.map(p=>p.account_id).filter(publicId);
 if(ids.length!==new Set(ids).size)return {reason:'stratz-conflict'};
 // Combine only a verified salt with the cluster already supplied for this exact match.
 const cluster=m.clusterId??(['missing','zero'].includes(result.coordinates?.cluster)?base.cluster:null);
 const usable=uint(cluster,9999)&&uint(m.replaySalt,4294967295);
 return {match:{...base,players,...(usable?{replay_url:null,cluster,replay_salt:m.replaySalt}:{})},
  reason:usable?'':'stratz-no-locator'};
}
