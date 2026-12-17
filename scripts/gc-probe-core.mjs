// Minimal public GC match-details proof, not an authenticated web service.
// Field numbers: SteamTracking/GameTracking-Dota2 Protobufs:
// gcsdk_gcmessages.proto, dota_gcmessages_msgid.proto,
// dota_gcmessages_client.proto and dota_gcmessages_common.proto.
export const GC={app:570,hello:4006,welcome:4004,request:7095,response:7096};
export function varint(value){
 let n=BigInt(value);if(n<0n||n>18446744073709551615n)throw Error('Invalid unsigned integer');
 const b=[];while(n>=128n){b.push(Number(n&127n)|128);n>>=7n;}b.push(Number(n));return Buffer.from(b);
}
export function matchRequest(id){
 if(!/^\d{1,20}$/.test(String(id))||BigInt(id)<1n)throw Error('Invalid match ID');
 return Buffer.concat([Buffer.from([8]),varint(id)]);
}
export const helloPayload=()=>Buffer.from([56,1]); // field 7, Source2 enum 1
function fields(input){
 const b=Buffer.from(input),m=new Map();let pos=0;
 if(b.length>8*1024*1024)throw Error('GC message too large');
 function readVar(){let n=0n;for(let i=0;i<10;i++){if(pos>=b.length)throw Error('Truncated GC field');const v=b[pos++];if(i===9&&v>1)throw Error('Invalid GC varint');n|=BigInt(v&127)<<BigInt(i*7);if(v<128)return n;}throw Error('Invalid GC varint');}
 function take(n){if(!Number.isSafeInteger(n)||n<0||n>b.length-pos)throw Error('Invalid GC field length');const x=b.subarray(pos,pos+n);pos+=n;return x;}
 while(pos<b.length){
  const tag=Number(readVar()),f=Math.floor(tag/8),w=tag%8;if(!f||!Number.isSafeInteger(tag))throw Error('Invalid GC tag');
  let value;if(w===0)value=readVar();else if(w===2)value=take(Number(readVar()));else if(w===5)value=BigInt(take(4).readUInt32LE());else if(w===1)value=take(8);else throw Error('Unsupported GC wire type');
  if(!m.has(f))m.set(f,[]);m.get(f).push(value);
 }
 return m;
}
const first=(m,f)=>m.get(f)?.[0];
const int=(m,f)=>typeof first(m,f)==='bigint'?Number(first(m,f)):null;
const text=(m,f)=>typeof first(m,f)==='bigint'?String(first(m,f)):null;
export function inspectMatchResponse(payload,expected,onLocator=null){
 const response=fields(payload),result=int(response,1),raw=first(response,2);
 if(result!==1||!Buffer.isBuffer(raw))return {status:'unavailable',result};
 const m=fields(raw);if(text(m,6)!==String(expected))return {status:'identity-mismatch'};
 const mode=int(m,31),lobby=int(m,16),playerCount=(m.get(5)||[]).length;
 if(mode!==19||lobby!==12||playerCount!==4)return {status:'not-event',mode,lobby,playerCount};
 const cluster=int(m,10),salt=int(m,13),state=int(m,34);
 const locator=Number.isInteger(cluster)&&cluster>0&&cluster<=9999&&Number.isInteger(salt)&&salt>0&&salt<=4294967295&&(state===null||state===0);
 if(locator&&typeof onLocator==='function'){
  // Keep the provider's public player slots in memory for the metadata identity check.
  // Never read the private metadata key or infer an anonymous player's ID.
  const players=m.get(5).map(buf=>{
   if(!Buffer.isBuffer(buf))throw Error('Invalid GC player');
   const p=fields(buf);
   return {account_id:int(p,1),player_slot:int(p,2),hero_id:int(p,3),deaths:int(p,15)};
  });
  const match={match_id:String(expected),game_mode:mode,lobby_type:lobby,
   duration:int(m,3),start_time:int(m,4),players};
  onLocator({matchId:String(expected),cluster,salt},match);
 }
 // Never return salt, URL, raw GC payload, private metadata key or other player IDs.
 return {status:locator?'locator-found':'locator-unavailable',mode,lobby,playerCount,reason:locator?'available':state===1?'not-recorded':state===2?'expired':state!==null&&state!==0?'unknown-state':!cluster||cluster>9999?'invalid-cluster':'invalid-salt',replayState:state,clusterPresent:cluster!==null,saltPresent:salt!==null,locator:!!locator};
}
