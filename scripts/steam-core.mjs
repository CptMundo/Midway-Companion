// Read-only Steam integration. The API key never leaves the Node process.
export const HEROES={2:'Axe',5:'Crystal Maiden',9:'Mirana',21:'Windranger',23:'Kunkka',25:'Lina',35:'Sniper',40:'Venomancer',50:'Dazzle',55:'Dark Seer',70:'Ursa',71:'Spirit Breaker',72:'Gyrocopter',74:'Invoker',90:'Keeper of the Light',95:'Troll Warlord',98:'Timbersaw',104:'Legion Commander',105:'Techies',111:'Oracle',113:'Arc Warden',123:'Hoodwink',126:'Void Spirit',128:'Snapfire',129:'Mars',135:'Dawnbreaker',136:'Marci',138:'Muerta',145:'Kez',150:'Bex & Bogg',155:'Largo'};
export const EVENT_START=Date.parse('2026-12-03T00:00:00Z')/1000;
const OFFSET=76561197960265728n;
export function accountId(input){
 let s=String(input??'').trim();
 const profile=s.match(/^https:\/\/steamcommunity\.com\/profiles\/(\d+)\/?$/i);if(profile)s=profile[1];
 if(!/^\d{1,20}$/.test(s))throw Error('Enter a numeric SteamID64 or Dota account ID (not a vanity URL).');
 let n=BigInt(s);if(n>=OFFSET)n-=OFFSET;
 if(n<1n||n>=4294967295n)throw Error('Invalid account ID.');
 return n.toString();
}
const id=x=>String(x??'');
const integer=x=>Number.isSafeInteger(x)&&x>=0?x:null;
function matchId(x){const s=id(x);return /^\d{1,20}$/.test(s)?s:null;}
export function normalizeMatch(m,account){
 if(m.game_mode!==19||m.lobby_type!==12||!Number.isFinite(m.start_time)||m.start_time<EVENT_START)return null;
 if(!Array.isArray(m.players)||m.players.length!==4)return null;
 const p=m.players.find(x=>id(x.account_id)===account);if(!p||!matchId(m.match_id)||!HEROES[p.hero_id])return null;
 const team=integer(p.player_slot),win=typeof m.radiant_win==='boolean'&&team!==null&&team<=255?(m.radiant_win===(team<128)?'win':'loss'):'unknown';
 return {matchId:matchId(m.match_id),sequence:matchId(m.match_seq_num),date:new Date(m.start_time*1000).toISOString(),hero:HEROES[p.hero_id],heroId:p.hero_id,result:win,duration:integer(m.duration),deaths:integer(p.deaths),itemIds:Array.from({length:6},(_,i)=>integer(p['item_'+i])).filter(x=>x!==null&&x>0),difficulty:null,souvenirs:null,augments:null,source:'steam-sequence',classification:'event-19-lobby-12-four-player',resultBasis:win==='unknown'?null:'team win flag'};
}
export async function syncSteam({account,apiKey,cursor=null,known=[],fetchImpl=fetch,maxLookups=12}){
 account=accountId(account);if(!apiKey)throw Error('STEAM_API_KEY is not configured on the server.');
 if(cursor!==null&&!matchId(cursor))throw Error('Invalid history cursor.');
 const seen=new Set(known.map(String));const warnings=[];let calls=0;
 async function api(method,params){
  const url=new URL('https://api.steampowered.com/IDOTA2Match_570/'+method+'/v1/');
  url.searchParams.set('key',apiKey);for(const [k,v] of Object.entries(params))url.searchParams.set(k,String(v));
  let r;try{r=await fetchImpl(url,{signal:AbortSignal.timeout(15000),redirect:'error'});}catch{throw Error('Steam API request failed or timed out.');}
  if(!r.ok)throw Error('Steam API HTTP '+r.status+'. Check server key and rate limits.');
  const payload=await r.json();const result=payload?.result;
  if(!result||typeof result!=='object')throw Error('Unexpected Steam API response.');
  if(result.status===15)throw Error('Match history is private. Enable Expose Public Match Data in Dota 2.');
  if(result.status!==undefined&&result.status!==1)throw Error('Steam API status '+String(result.status));
  calls++;return result;
 }
 const history=await api('GetMatchHistory',{account_id:account,game_mode:19,matches_requested:25,...(cursor?{start_at_match_id:cursor}:{})});
 const candidates=Array.isArray(history.matches)?history.matches:[];
 if(!candidates.length)warnings.push('No event candidates returned. This does not prove you have no Midway runs; the history endpoint may omit event matches.');
 const runs=[];let inspected=0,last=null,stopped=false;
 for(const m of candidates){
  const mid=matchId(m.match_id);if(!mid)continue;
  if(inspected>=maxLookups){stopped=true;break;}
  last=mid;
  if(seen.has(mid))continue;
  if(m.start_time&&m.start_time<EVENT_START){last=null;break;}
  if(m.lobby_type!==undefined&&m.lobby_type!==12)continue;
  const sequence=matchId(m.match_seq_num);if(!sequence){warnings.push('Missing sequence for '+mid);continue;}
  inspected++;
  const detailed=await api('GetMatchHistoryBySequenceNum',{start_at_match_seq_num:sequence,matches_requested:1});
  const exact=(detailed.matches||[]).find(x=>id(x.match_id)===mid&&id(x.match_seq_num)===sequence);
  if(!exact){warnings.push('Exact sequence record unavailable for '+mid);continue;}
  const run=normalizeMatch(exact,account);if(run){runs.push(run);seen.add(mid);}
  else warnings.push('Record '+mid+' did not satisfy the Midway candidate checks.');
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 const more=last&&(stopped||Number(history.results_remaining)>0);
 const nextCursor=more&&BigInt(last)>1n?(BigInt(last)-1n).toString():null;
 return {schema:'midway-steam-runs-v1',accountId:account,checkedAt:new Date().toISOString(),runs,nextCursor,discovered:candidates.length,inspected,calls,warnings,coverage:'partial; event history discovery and classification are not guaranteed complete'};
}
