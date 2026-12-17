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
// Only IDs already visible in public match data; omit anonymous/private sentinel IDs.
const teamHeroes=m=>m.players.map(p=>HEROES[p.hero_id]??null);
const teammates=(m,account)=>[...new Map(m.players.filter(p=>Number.isInteger(p.account_id)&&p.account_id>0&&p.account_id<4294967295&&id(p.account_id)!==account).map(p=>[id(p.account_id),{id:id(p.account_id),hero:HEROES[p.hero_id]??null}])).values()].slice(0,3);
export function finalInventory(p){
 const keys=['item_0','item_1','item_2','item_3','item_4','item_5','backpack_0','backpack_1','backpack_2'];
 return keys.map(k=>integer(p[k])).filter(x=>x!==null&&x>0);
}
export function normalizeMatch(m,account){
 if(m.game_mode!==19||m.lobby_type!==12||!Number.isFinite(m.start_time)||m.start_time<EVENT_START)return null;
 if(!Array.isArray(m.players)||m.players.length!==4)return null;
 const p=m.players.find(x=>id(x.account_id)===account);if(!p||!matchId(m.match_id)||!HEROES[p.hero_id])return null;
 const team=integer(p.player_slot),win=typeof m.radiant_win==='boolean'&&team!==null&&team<=255?(m.radiant_win===(team<128)?'win':'loss'):'unknown';
 return {matchId:matchId(m.match_id),sequence:matchId(m.match_seq_num),date:new Date(m.start_time*1000).toISOString(),hero:HEROES[p.hero_id],heroId:p.hero_id,teamHeroes:teamHeroes(m),teammates:teammates(m,account),result:win,duration:integer(m.duration),deaths:integer(p.deaths),itemIds:finalInventory(p),difficulty:null,souvenirs:null,augments:null,source:'steam-sequence',classification:'event-19-lobby-12-four-player',resultBasis:win==='unknown'?null:'team win flag'};
}
// GetMatchHistory is already sufficient for a provisional event record.
// Its game_mode filter is supplied by the caller, not necessarily echoed in each row.
export function normalizeHistory(m,account){
 if(m.lobby_type!==12||!Number.isFinite(m.start_time)||m.start_time<EVENT_START||!Array.isArray(m.players)||m.players.length!==4)return null;
 if(m.game_mode!==undefined&&m.game_mode!==19)return null;
 const p=m.players.find(x=>id(x.account_id)===account);
 if(!p||!matchId(m.match_id)||!HEROES[p.hero_id])return null;
 return {matchId:matchId(m.match_id),sequence:matchId(m.match_seq_num),date:new Date(m.start_time*1000).toISOString(),hero:HEROES[p.hero_id],heroId:p.hero_id,teamHeroes:teamHeroes(m),teammates:teammates(m,account),result:'unknown',duration:null,deaths:null,itemIds:[],difficulty:null,souvenirs:null,augments:null,source:'steam-history',classification:'event-history-lobby-12-four-player',resultBasis:null};
}
class SteamRequestError extends Error{
 constructor(stage,reason){super('Steam '+stage+': '+reason);this.name='SteamRequestError';this.stage=stage;this.reason=reason;}
}
export function safeSteamError(e){return e instanceof SteamRequestError?{stage:e.stage,reason:e.reason}:null;}
export const MAX_DETAIL_BATCH=10;
const DETAIL_BUDGET_MS=25000;
export function validateDetailRequests(rows){
 if(!Array.isArray(rows)||rows.length<1||rows.length>MAX_DETAIL_BATCH)throw Error('Invalid detail batch');
 const seen=new Set();
 return rows.map(r=>{
  if(!r||typeof r.matchId!=='string'||typeof r.sequence!=='string'||!matchId(r.matchId)||!matchId(r.sequence)||seen.has(r.matchId))throw Error('Invalid detail record');
  seen.add(r.matchId);return {matchId:r.matchId,sequence:r.sequence};
 });
}
export async function syncSteam({account,apiKey,cursor=null,known=[],details=null,fetchImpl=null,maxLookups=12}){
 account=accountId(account);if(!/^[a-fA-F0-9]{32}$/.test(String(apiKey??''))&&fetchImpl===null)throw new SteamRequestError('history','invalid-key-format');
 if(cursor!==null&&!matchId(cursor))throw Error('Invalid history cursor.');
 const request=fetchImpl??((url,options)=>globalThis.fetch(url,options));
 const seen=new Set(known.map(String));const warnings=[];let calls=0;
 async function api(method,params,timeoutMs=15000){
  const stage=method==='GetMatchHistory'?'history':'sequence';
  const url=new URL('https://api.steampowered.com/IDOTA2Match_570/'+method+'/v1/');
  url.searchParams.set('key',apiKey);for(const [k,v] of Object.entries(params))url.searchParams.set(k,String(v));
  let r;calls++;const signal=AbortSignal.timeout(timeoutMs);
  // Workers with older compatibility dates reject redirect:'error' before I/O.
  // Manual redirects are never followed, including on Node; do not expose the Location.
  try{r=await request(url.toString(),{signal,redirect:'manual'});}catch(e){
   const reason=signal.aborted?'timeout':e?.name==='TypeError'?'fetch-type-error':'network-error';
   throw new SteamRequestError(stage,reason);
  }
  if(r.status>=300&&r.status<400)throw new SteamRequestError(stage,'redirect-blocked');
  if(!r.ok)throw new SteamRequestError(stage,'http-'+r.status);
  let result;try{result=(await r.json())?.result;}catch{throw new SteamRequestError(stage,'invalid-json');}
  if(!result||typeof result!=='object')throw new SteamRequestError(stage,'invalid-response');
  if(result.status!==undefined&&result.status!==1)throw new SteamRequestError(stage,'api-status-'+(Number.isInteger(result.status)?result.status:'unknown'));
  return result;
 }
 // Explicit backfill: validate each exact match/sequence and player before returning it.
 // No global sequence scan or arbitrary upstream URL; at most four lookups per request.
 if(details!==null){
  const batch=validateDetailRequests(details),runs=[],attempted=[];let inspected=0,retryable=null;
  const deadline=Date.now()+DETAIL_BUDGET_MS;
  for(const target of batch.slice(0,Math.min(MAX_DETAIL_BATCH,maxLookups))){
   const budget=deadline-Date.now();if(budget<1000)break;
   inspected++;attempted.push(target.matchId);
   try{
    const result=await api('GetMatchHistoryBySequenceNum',{start_at_match_seq_num:target.sequence,matches_requested:1},Math.min(8000,budget));
    const exact=(Array.isArray(result.matches)?result.matches:[]).find(m=>id(m.match_id)===target.matchId&&id(m.match_seq_num)===target.sequence);
    const normalized=exact&&normalizeMatch(exact,account);
    if(normalized)runs.push(normalized);
    else warnings.push('Exact event detail unavailable for '+target.matchId);
   }catch(e){const reason=safeSteamError(e)?.reason||'unexpected-error';retryable=target.matchId;warnings.push('Detail lookup failed ('+reason+'); existing records retained.');break;}
  }
  return {schema:'midway-steam-runs-v1',mode:'details',accountId:account,checkedAt:new Date().toISOString(),runs,attempted,retryable,maxDetailBatch:MAX_DETAIL_BATCH,inspected,enriched:runs.length,calls,warnings,coverage:'partial; sequence details only'};
 }
 const history=await api('GetMatchHistory',{account_id:account,game_mode:19,matches_requested:100,...(cursor?{start_at_match_id:cursor}:{})});
 if(!Array.isArray(history.matches))throw new SteamRequestError('history','missing-matches');
 const candidates=history.matches;
 if(!candidates.length)warnings.push('No event candidates returned. This does not prove you have no Midway runs; the history endpoint may omit event matches.');
 const runs=[],teamUpdates=[];let inspected=0,last=null,cutoff=false,detailUnavailable=false,eligible=0,enriched=0;
 for(const m of candidates){
  const mid=matchId(m.match_id);if(!mid)continue;
  last=mid;
  if(Number.isFinite(m.start_time)&&m.start_time<EVENT_START){cutoff=true;break;}
  const basic=normalizeHistory(m,account);if(!basic)continue;
  eligible++;
  if(seen.has(mid)){if(basic.teamHeroes.some(Boolean))teamUpdates.push({matchId:mid,hero:basic.hero,teamHeroes:basic.teamHeroes,teammates:basic.teammates});continue;}
  let run=basic;
  if(basic.sequence&&inspected<maxLookups&&!detailUnavailable){
   inspected++;
   try{
    const detailed=await api('GetMatchHistoryBySequenceNum',{start_at_match_seq_num:basic.sequence,matches_requested:1});
    const exact=(Array.isArray(detailed.matches)?detailed.matches:[]).find(x=>id(x.match_id)===mid&&id(x.match_seq_num)===basic.sequence);
    const normalized=exact&&normalizeMatch(exact,account);
    if(normalized){run=normalized;enriched++;}
    else warnings.push('Sequence detail unavailable for '+mid+'; basic record retained.');
   }catch(e){detailUnavailable=true;warnings.push('Sequence lookup failed ('+(safeSteamError(e)?.reason||'unexpected-error')+'); basic history retained.');}
  }
  runs.push(run);seen.add(mid);
 }
 const nextCursor=!cutoff&&last&&Number(history.results_remaining)>0&&BigInt(last)>1n?(BigInt(last)-1n).toString():null;
 return {schema:'midway-steam-runs-v1',accountId:account,checkedAt:new Date().toISOString(),runs,teamUpdates,nextCursor,maxDetailBatch:MAX_DETAIL_BATCH,discovered:candidates.length,eligible,enriched,inspected,calls,warnings,coverage:'partial; event candidates filtered by date, lobby, four players and account; basic records may lack details'};
}
