/* Source 2 .dem / dark_carnival event result extraction.
 * No network, no external libraries. Parses only replay framing, protobuf envelopes,
 * raw Snappy and VBKV event metadata; never guesses statistics from combat logs.
 * Schemas: SteamTracking/GameTracking-Dota2 Protobufs/demo.proto,
 * dota_match_metadata.proto, dota_gcmessages_common.proto.
 */
(function(root){
'use strict';
const utf=new TextDecoder('utf-8',{fatal:true});
const maxFrame=64*1024*1024, offset=76561197960265728n;
const heroes={2:'Axe',5:'Crystal Maiden',9:'Mirana',21:'Windranger',23:'Kunkka',25:'Lina',35:'Sniper',40:'Venomancer',50:'Dazzle',55:'Dark Seer',70:'Ursa',71:'Spirit Breaker',72:'Gyrocopter',74:'Invoker',90:'Keeper of the Light',95:'Troll Warlord',98:'Timbersaw',104:'Legion Commander',105:'Techies',111:'Oracle',113:'Arc Warden',123:'Hoodwink',126:'Void Spirit',128:'Snapfire',129:'Mars',135:'Dawnbreaker',136:'Marci',138:'Muerta',145:'Kez',150:'Bex & Bogg',155:'Largo'};
function fail(s){throw Error(s)}
function num(n){if(n>BigInt(Number.MAX_SAFE_INTEGER))fail('Unsafe integer');return Number(n)}
function varint(b,p){let n=0n;for(let shift=0n;shift<70n;shift+=7n){if(p.i>=b.length)fail('Truncated varint');const c=b[p.i++];n|=BigInt(c&127)<<shift;if(c<128)return n;}fail('Invalid varint')}
function readN(b,p,n){if(n<0||p.i+n>b.length)fail('Truncated field');const v=b.subarray(p.i,p.i+n);p.i+=n;return v}
function pb(b){const p={i:0},out=new Map();while(p.i<b.length){const t=num(varint(b,p)),f=t>>>3,w=t&7;if(!f)fail('Invalid protobuf field');let v;if(w===0)v=varint(b,p);else if(w===2)v=readN(b,p,num(varint(b,p)));else if(w===1)v=readN(b,p,8);else if(w===5)v=readN(b,p,4);else fail('Unsupported protobuf wire type');if(!out.has(f))out.set(f,[]);out.get(f).push(v)}return out}
const first=(m,k)=>m.get(k)?.[0], all=(m,k)=>m.get(k)||[];
function required(m,k){const v=first(m,k);if(v===undefined)fail('Required replay field missing: '+k);return v}
function int(m,k){const v=first(m,k);return typeof v==='bigint'?num(v):null}
function str(m,k){const v=first(m,k);return v instanceof Uint8Array?utf.decode(v):null}
function snappy(b){const p={i:0},size=num(varint(b,p));if(size>maxFrame)fail('Snappy frame too large');const out=new Uint8Array(size);let i=0;while(p.i<b.length){const tag=b[p.i++],type=tag&3;let n,d;if(type===0){n=tag>>>2;if(n>=60){const k=n-59;n=0;for(let j=0;j<k;j++)n+=readN(b,p,1)[0]*2**(8*j)}n++;if(i+n>size)fail('Invalid Snappy literal');out.set(readN(b,p,n),i);i+=n;continue}
 if(type===1){n=4+((tag>>>2)&7);d=((tag&224)<<3)+readN(b,p,1)[0]}else{n=1+(tag>>>2);const k=type===2?2:4;d=0;for(let j=0;j<k;j++)d+=readN(b,p,1)[0]*2**(8*j)}
 if(!d||d>i||i+n>size)fail('Invalid Snappy copy');for(let j=0;j<n;j++,i++)out[i]=out[i-d]}
 if(i!==size)fail('Incomplete Snappy frame');return out}
class Bits{
 constructor(b){this.b=b;this.i=0}
 read(n){if(this.i+n>this.b.length*8)fail('Truncated packet');let v=0,m=1;while(n){const sh=this.i&7,k=Math.min(n,8-sh);v+=((this.b[this.i>>>3]>>>sh)&((1<<k)-1))*m;this.i+=k;n-=k;m*=2**k}return v}
 ubit(){const v=this.read(6),t=v&48;return t?(v&15)+16*this.read(t===16?4:t===32?8:28):v}
 var(){let n=0,m=1;for(let j=0;j<5;j++){const v=this.read(8);n+=(v&127)*m;if(v<128)return n;m*=128}fail('Invalid packet length')}
 bytes(n,copy){if(n>maxFrame||this.i+8*n>this.b.length*8)fail('Invalid packet size');if(!copy){this.i+=8*n;return null}const out=new Uint8Array(n);const sh=this.i&7,start=this.i>>>3;if(!sh)out.set(this.b.subarray(start,start+n));else for(let j=0;j<n;j++)out[j]=(this.b[start+j]>>>sh)|(this.b[start+j+1]<<(8-sh));this.i+=8*n;return out}
}
function vbkv(b){if(utf.decode(b.subarray(0,4))!=='VBKV'||b.length>16*1024*1024)fail('Unsupported event metadata format');let i=8,entries=0;
 function cstr(){const end=b.indexOf(0,i);if(end<0||end-i>1024*1024)fail('Invalid VBKV string');const s=utf.decode(b.subarray(i,end));i=end+1;return s}
 function number(n,kind){if(i+n>b.length)fail('Truncated VBKV value');const d=new DataView(b.buffer,b.byteOffset+i,n);i+=n;return kind==='f'?d.getFloat32(0,true):kind==='u64'?d.getBigUint64(0,true).toString():d.getInt32(0,true)}
 function obj(depth){if(depth>64)fail('VBKV too deep');const o=Object.create(null);while(i<b.length){if(++entries>1000000)fail('VBKV too large');const type=b[i++];if(type===11)return o;const key=cstr();if(Object.hasOwn(o,key))fail('Duplicate VBKV key');let v;if(type===0)v=obj(depth+1);else if(type===1)v=cstr();else if(type===2)v=number(4,'i');else if(type===3)v=number(4,'f');else if(type===7)v=number(8,'u64');else fail('Unsupported VBKV value type '+type);o[key]=v}fail('Incomplete VBKV object')}
 const o=obj(0);if(i!==b.length)fail('Unexpected VBKV tail');return o}
function account(s){s=String(s??'').trim();const m=s.match(/^https:\/\/steamcommunity\.com\/profiles\/(\d+)\/?$/i);if(m)s=m[1];if(!/^\d{1,20}$/.test(s))fail('Enter a numeric Steam ID');let n=BigInt(s);if(n>=offset)n-=offset;if(n<1n||n>=4294967295n)fail('Invalid account ID');return n.toString()}
const arr=v=>v&&typeof v==='object'?Object.values(v):[];
const safe=n=>Number.isSafeInteger(n)&&n>=0?n:null;
// VBKV uint64 and string fields can carry exact decimal integers. Never coerce blanks, fractions or unsafe values.
const exactCount=n=>typeof n==='string'&&/^(0|[1-9]\d{0,15})$/.test(n)?safe(Number(n)):safe(n);
function decodeResult(meta,details,footer,accountId){
 const md=pb(meta),match=pb(details),info=pb(required(pb(footer),4)),dota=pb(required(info,4));
 const mid=String(required(dota,1));if(String(required(md,2))!==mid||String(required(match,6))!==mid)fail('Replay match IDs do not agree');
 if(int(dota,2)!==19||int(match,31)!==19||int(match,16)!==12)fail('Not a supported Midway event match');
 const id=account(accountId),players=all(match,5).map(pb);
 if(players.length!==4)fail('Expected four event players');
 const player=players.find(p=>String(first(p,1))===id);if(!player)fail('This Steam account did not play in the replay');
 const hero=heroes[int(player,3)];if(!hero)fail('Unsupported hero ID');
 const fplayers=all(dota,4).map(pb);if(!fplayers.some(p=>String(first(p,4))===String(offset+BigInt(id))))fail('Steam account missing from replay footer');
 const slot=int(player,81)??int(player,2);if(slot===null||slot<0||slot>3)fail('Unsupported event player slot');
 const table=vbkv(required(pb(required(md,3)),5)).dark_carnival_event_metadata;
 if(table?.event_name!=='dark_carnival')fail('Replay does not contain Midway results');
 const p=table.player_list?.[String(slot)];if(!p)fail('Player result missing');
 if(int(player,15)!==null&&int(player,15)!==p.deaths)fail('Player slot verification failed');
 const duration=safe(table.game_time);if(duration===null||duration!==int(match,3))fail('Event and match duration differ');
 if(![0,1].includes(table.won_game))fail('Unknown event outcome');
 const start=required(match,4);if(!(start instanceof Uint8Array)||start.length!==4)fail('Match start time missing');
 const date=new Date(new DataView(start.buffer,start.byteOffset,4).getUint32(0,true)*1000).toISOString();
 return {matchId:mid,date,hero,heroId:int(player,3),itemIds:[4,5,6,7,8,9].map(k=>int(player,k)).filter(x=>x!==null&&x>0),source:'midway-replay',classification:'dark-carnival-metadata',resultBasis:'event won_game',...eventScorecard(table,p)};
}
function eventScorecard(table,p){
 const listKnown=v=>v!==null&&typeof v==='object';
 const items=listKnown(p.item_list)?arr(p.item_list).map(x=>({id:String(x.name),level:safe(x.level),slot:Number.isInteger(x.slot)?x.slot:null,souvenir:x.souvenir===1,augments:arr(x.affix_list).map(a=>({id:String(a.name),level:safe(a.level),bonusPct:safe(a.bonus_pct)}))})):null;
 const killParts=[p.creep_kills,p.captain_kills,p.elite_kills];
 const difficulty=safe(table.ascension_level);
 const stats={damage:safe(p.hero_damage),healing:safe(p.healing),bossDamage:safe(p.boss_damage),damageTaken:safe(p.damage_taken),goldEarned:exactCount(p.gold_earned),kills:killParts.every(x=>safe(x)!==null)?killParts.reduce((a,b)=>a+b,0):null,deaths:safe(p.deaths),roundsPlayed:safe(table.rounds_played),ticketsEarned:safe(p.tickets_earned),blessingPoints:safe(p.active_blessing_points)};
 return {result:table.won_game===1?'win':'loss',duration:safe(table.game_time),deaths:stats.deaths,difficulty:difficulty===null?null:difficulty+1,ascensionLevel:difficulty,stats,goldEvidence:stats.goldEarned!==null?'present':Object.hasOwn(p,'gold_earned')?'invalid':'absent',goldFieldNames:Object.keys(p).filter(k=>/^[a-zA-Z0-9_]{1,64}$/.test(k)&&/gold/i.test(k)).sort().slice(0,12),items,souvenirs:items?items.filter(x=>x.souvenir).map(x=>x.id):null,augments:items?items.flatMap(x=>x.augments):null,abilities:listKnown(p.ability_list)?arr(p.ability_list).map(a=>({id:String(a.name),level:safe(a.level)})):null,rounds:listKnown(table.round_list)?arr(table.round_list).map(r=>({round:safe(r.round),encounter:String(r.encounter_name),stars:Number.isInteger(r.stars_earned)?r.stars_earned:null,maxStars:safe(r.max_stars),gold:safe(r.gold_earned)})):null,reachedAghanim:[0,1].includes(table.reached_aghanim)?table.reached_aghanim===1:null,firstFormVictory:[0,1].includes(table.first_form_victory)?table.first_form_victory===1:null};
}
// Standalone public CDOTAMatchMetadataFile. No private_metadata access.
function parsePublicMetadata(bytes,match,accountId){
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
 if(!b.length||b.length>16*1024*1024)fail('Invalid public metadata size');
 const id=account(accountId),mid=String(match?.match_id??'');
 if(!/^\d{1,20}$/.test(mid)||match.game_mode!==19||match.lobby_type!==12||!Array.isArray(match.players)||match.players.length!==4)fail('Not a supported Midway match');
 const md=pb(b);if(String(required(md,2))!==mid)fail('Metadata match ID does not agree');
 const publicData=pb(required(md,3));
 return parseEventTable(required(publicData,5),match,id,mid);
}
function parseEventTable(bytes,match,accountId,tableMatchId){
 const id=account(accountId),mid=String(match?.match_id??'');
 if(!/^\d{1,16}$/.test(mid)||String(tableMatchId)!==mid||match.game_mode!==19||match.lobby_type!==12||!Array.isArray(match.players)||match.players.length!==4)fail('Invalid event match identity');
 const slots=match.players.map(p=>p.player_slot);
 if(slots.some(s=>!Number.isInteger(s)||s<0||s>3)||new Set(slots).size!==4)fail('Unsupported event player slots');
 const candidates=match.players.filter(p=>String(p.account_id)===id);
 if(candidates.length!==1)fail('Public account not uniquely identified');
 const player=candidates[0],hero=heroes[player.hero_id];
 if(!hero)fail('Unsupported hero ID');
 const table=vbkv(bytes).dark_carnival_event_metadata;
 if(table?.event_name!=='dark_carnival')fail('Public metadata does not contain Midway results');
 const row=table.player_list?.[String(player.player_slot)];
 if(!row||!Object.hasOwn(row,'deaths'))fail('Player result missing');
 if(safe(player.deaths)!==null&&player.deaths!==row.deaths)fail('Player slot verification failed');
 const duration=safe(table.game_time);
 if(duration===null||safe(match.duration)===null||duration!==match.duration)fail('Event and match duration differ');
 if(![0,1].includes(table.won_game))fail('Unknown event outcome');
 if(safe(match.start_time)===null||match.start_time<1)fail('Match start time missing');
 return {matchId:mid,date:new Date(match.start_time*1000).toISOString(),hero,heroId:player.hero_id,source:'midway-public-metadata',classification:'dark-carnival-metadata',resultBasis:'event won_game',...eventScorecard(table,row)};

}
async function readReplay(bytes,onProgress){
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);if(b.length<16||b.length>256*1024*1024||utf.decode(b.subarray(0,8))!=='PBDEMS2\0')fail('Expected a Source 2 .dem file (extract .bz2 first; max 256 MB)');
 const p={i:16},frames=[];let footer=null,header=null,meta=null,details=null;
 const frame=f=>{const v=b.subarray(f.start,f.end);return f.compressed?snappy(v):v};
 while(p.i<b.length){const cmd=num(varint(b,p)),tick=num(varint(b,p)),length=num(varint(b,p));if(length>maxFrame||p.i+length>b.length)fail('Truncated replay frame');const f={type:cmd&63,compressed:!!(cmd&64),tick,start:p.i,end:p.i+length};p.i+=length;if(f.type===1)header=frame(f);if(f.type===2)footer=frame(f);if([7,8,13].includes(f.type))frames.push(f);if(frames.length>1000000)fail('Too many replay frames')}
 if(!header||!footer||str(pb(header),10)!=='dark_carnival')fail('Not a complete Dark Carnival replay');
 for(let i=frames.length-1;i>=0;i--){let packet=frame(frames[i]);if(frames[i].type===13)packet=first(pb(packet),2);if(!packet)continue;const data=first(pb(packet),3);if(!data)continue;const r=new Bits(data);
  while(data.length*8-r.i>=8){const type=r.ubit(),n=r.var(),wanted=type===557||type===558;const v=r.bytes(n,wanted);if(type===557&&!meta)meta=v;if(type===558&&!details)details=v}
  if(meta&&details)break;
  if((frames.length-i)%250===0){onProgress(Math.round((frames.length-i)/frames.length*100));await new Promise(resolve=>setTimeout(resolve,0))}
 }
 if(!meta||!details)fail('No complete post-game event metadata found in replay');
 return {meta,details,footer};
}
async function parseParty(bytes,accountId,onProgress=()=>{}){
 return decodeParty(bytes,account(accountId),onProgress);
}
// A privileged importer can verify a group recording without the owner in it.
// Every returned seat must independently pass the same match and footer checks.
async function parseGroup(bytes,onProgress=()=>{}){
 return decodeParty(bytes,null,onProgress);
}
async function decodeParty(bytes,owner,onProgress){
 const {meta,details,footer}=await readReplay(bytes,onProgress);
 let own=owner?decodeResult(meta,details,footer,owner):null;
 const raw=required(pb(required(pb(meta),3)),5);
 if(raw.length>200000)fail('Event table too large');
 const seats=all(pb(details),5).map(pb),players=[];
 for(const seat of seats){
  const id=String(first(seat,1));
  if(!/^[1-9]\d{0,9}$/.test(id)||Number(id)>=4294967295)continue;
  if(seats.filter(p=>String(first(p,1))===id).length!==1)fail('Duplicate account');
  try{
   const run=id===owner?own:decodeResult(meta,details,footer,id);
   if(!own)own=run;
   players.push({account:id,slot:int(seat,81)??int(seat,2),heroId:run.heroId,deaths:run.deaths});
  }catch{ /* Unverified peers never receive a copy. */ }
 }
 if(new Set(players.map(p=>p.slot)).size!==players.length||!own||!players.length||(owner&&!players.some(p=>p.account===owner)))fail('Invalid replay slots');
 let binary='';for(let i=0;i<raw.length;i+=8192)binary+=String.fromCharCode(...raw.subarray(i,i+8192));
 onProgress(100);
 return {matchId:own.matchId,start:Date.parse(own.date)/1000,duration:own.duration,players,table:btoa(binary)};
}
async function parse(bytes,accountId,onProgress=()=>{}){
 const {meta,details,footer}=await readReplay(bytes,onProgress);
 const run=decodeResult(meta,details,footer,accountId);onProgress(100);
 return {schema:'midway-steam-runs-v1',accountId:account(accountId),checkedAt:new Date().toISOString(),runs:[run],warnings:[],coverage:'confirmed single replay; no automatic history discovery'};
}
// Valve Dark Carnival npc_ability_ids_custom.txt (SteamTracking ba87ffd5).
// Base npc_ability_ids.txt supplies 940. Only finished catalogue items count.
// 12422 is the generic activator and never identifies a souvenir.
const eventIds=Object.freeze({
 "940": "item_wand_of_the_brine",
 "12105": "item_dark_carnival_relic_flux_repulsor",
 "12299": "item_dc_paladin_sword",
 "12305": "item_dc_spell_prism",
 "12307": "item_dc_timeless_relic",
 "12311": "item_dc_elven_tunic",
 "12322": "item_watchers_gaze",
 "12326": "item_treads_of_ermacor",
 "12328": "item_dc_vambrace",
 "12330": "item_slippers_of_the_abyss",
 "12335": "item_necronomicon_4",
 "12340": "item_dc_penta_edged_sword",
 "12342": "item_dc_trickster_cloak",
 "12344": "item_dc_havoc_hammer",
 "12348": "item_dc_telescope",
 "12354": "item_dc_ballista",
 "12356": "item_dc_giants_ring",
 "12358": "item_dark_carnival_relic_eldwurms_heart",
 "12359": "item_dark_carnival_relic_oyo_malt_draught",
 "12360": "item_dark_carnival_relic_moon_glaive",
 "12361": "item_dark_carnival_relic_strygwyrs_tooth",
 "12362": "item_dark_carnival_relic_tether",
 "12363": "item_dark_carnival_relic_gummy_vitamin",
 "12364": "item_dark_carnival_relic_aggrons_lucky_tibia",
 "12365": "item_dark_carnival_relic_side_gunner",
 "12366": "item_dark_carnival_relic_clasureme_cloak",
 "12367": "item_dark_carnival_relic_gorgons_gem",
 "12368": "item_dark_carnival_relic_spectral_prowlers",
 "12369": "item_dark_carnival_relic_stormcrafters_armor",
 "12370": "item_dark_carnival_relic_trample_hooves",
 "12371": "item_dark_carnival_relic_gatling_core",
 "12373": "item_dark_carnival_relic_chaotic_sacrifice",
 "12374": "item_dark_carnival_relic_goblins_greed",
 "12375": "item_dark_carnival_relic_admirals_cutlass",
 "12376": "item_dark_carnival_relic_wild_raptors",
 "12377": "item_dark_carnival_relic_holy_persuasion",
 "12378": "item_dark_carnival_relic_overload",
 "12380": "item_dark_carnival_relic_mark",
 "12381": "item_dark_carnival_relic_healing_hammer",
 "12382": "item_dark_carnival_relic_tailwind",
 "12383": "item_dark_carnival_relic_kazurai_katana",
 "12384": "item_dark_carnival_relic_frostbite_skull",
 "12385": "item_dark_carnival_relic_veil_of_avernus",
 "12386": "item_dark_carnival_relic_nishai_totem",
 "12387": "item_dark_carnival_relic_old_pebble",
 "12388": "item_dark_carnival_relic_supernova",
 "12389": "item_dark_carnival_relic_shopkeepers_favor",
 "12390": "item_dark_carnival_relic_dark_rift_scythe",
 "12391": "item_dark_carnival_relic_jaw_of_the_vile",
 "12392": "item_dark_carnival_relic_tag_team",
 "12393": "item_dark_carnival_relic_purification",
 "12394": "item_dark_carnival_relic_arcane_bolt",
 "12395": "item_dark_carnival_relic_lightning_hands",
 "12396": "item_dark_carnival_relic_berserkers_blood",
 "12397": "item_dark_carnival_relic_blade_dance",
 "12398": "item_dark_carnival_relic_bone_guard",
 "12399": "item_dark_carnival_relic_seed_repeater",
 "12400": "item_dark_carnival_relic_sea_legs",
 "12401": "item_dark_carnival_relic_captains_wheel",
 "12402": "item_dark_carnival_relic_claddish_cutlass",
 "12403": "item_dark_carnival_relic_tiny_boat",
 "12404": "item_dark_carnival_relic_bandits_net",
 "12405": "item_dark_carnival_relic_conifer_caltrops",
 "12406": "item_dark_carnival_relic_squirrel_scope",
 "12407": "item_dark_carnival_relic_frosty_locket",
 "12408": "item_dark_carnival_relic_miniature_igloo",
 "12409": "item_dark_carnival_relic_pyrebrand",
 "12410": "item_dark_carnival_relic_bronze_legion_emblem",
 "12411": "item_dark_carnival_relic_stonehall_gauntlet",
 "12412": "item_dark_carnival_relic_chilling_cane",
 "12413": "item_dark_carnival_relic_commanders_warhorn",
 "12414": "item_dark_carnival_relic_arctic_coat",
 "12415": "item_dark_carnival_relic_counter_helix",
 "12416": "item_dark_carnival_relic_sun_beam",
 "12417": "item_dark_carnival_relic_caustic_finale",
 "12418": "item_dark_carnival_relic_runic_infusion",
 "12419": "item_dark_carnival_relic_curiosity",
 "12420": "item_dark_carnival_relic_kraken_shell",
 "12421": "item_dark_carnival_relic_bristleback",
 "12423": "item_dark_carnival_relic_proximity_mine",
 "12424": "item_dark_carnival_relic_deploy_turrets",
 "12425": "item_dark_carnival_relic_damathryx_belt",
 "12426": "item_dark_carnival_relic_quantum_knuckles",
 "12427": "item_dark_carnival_relic_ishkafels_kaleidoscope",
 "12428": "item_dark_carnival_relic_pocket_mirror",
 "12429": "item_dark_carnival_relic_rocket_rig",
 "12430": "item_dark_carnival_relic_aviators_radio",
 "12431": "item_dark_carnival_relic_napalm_array",
 "12432": "item_dark_carnival_relic_wingmans_badge",
 "12433": "item_dark_carnival_relic_dancing_dragon",
 "12434": "item_dark_carnival_relic_brightest_core",
 "12435": "item_dark_carnival_relic_smoldering_soul",
 "12436": "item_dark_carnival_relic_splintered_bolt",
 "12437": "item_dark_carnival_relic_whirlwind_rig",
 "12438": "item_dark_carnival_relic_adepts_talon",
 "12439": "item_dark_carnival_relic_lifeline_chain",
 "12440": "item_dark_carnival_relic_kraws_old_faithful",
 "12441": "item_dark_carnival_relic_resonant_uchigatana",
 "12442": "item_dark_carnival_relic_shadowhawks_charm",
 "12443": "item_dark_carnival_relic_warped_saw",
 "12444": "item_dark_carnival_relic_barbed_plate",
 "12512": "item_dark_carnival_relic_starcallers_sight",
 "12513": "item_dark_carnival_relic_fatal_bonds",
 "12657": "item_dc_minotaur_horn",
 "12692": "item_dark_carnival_relic_moonlit_fletching",
 "12693": "item_dark_carnival_relic_moonstrider_saddle",
 "12694": "item_dark_carnival_relic_sunburst_quiver",
 "12709": "item_dc_force_boots",
 "12724": "item_dc_khanda",
 "12761": "item_dc_princes_knife",
 "12784": "item_dark_carnival_relic_celestial_saddle",
 "12841": "item_dark_carnival_relic_miasma_fang",
 "12842": "item_dark_carnival_relic_serpent_locket",
 "12843": "item_dark_carnival_relic_nesting_urn",
 "12844": "item_dark_carnival_relic_spiteblood_gland",
 "12859": "item_dark_carnival_relic_wisp_spirits",
 "12861": "item_dark_carnival_relic_juxtapose",
 "12869": "item_dark_carnival_relic_unicycle",
 "12919": "item_dark_carnival_relic_sanctified_shroud",
 "12920": "item_dark_carnival_relic_prayer_beads",
 "12923": "item_dark_carnival_relic_wizards_staff",
 "13014": "item_dark_carnival_relic_healing_ward",
 "13015": "item_dark_carnival_relic_shadow_wave",
 "13016": "item_dark_carnival_relic_death_ward",
 "13017": "item_dark_carnival_relic_froglings",
 "13018": "item_dark_carnival_relic_fire_remnant",
 "13019": "item_dark_carnival_relic_red_mist_war_drum",
 "13020": "item_dark_carnival_relic_executioners_whetstone",
 "13033": "item_dark_carnival_relic_bloody_stew",
 "13037": "item_dark_carnival_relic_dezun_charm",
 "13038": "item_dark_carnival_relic_gravediggers_cloak",
 "13039": "item_dark_carnival_relic_hexbloom_orchid",
 "13040": "item_dark_carnival_relic_nothl_sigil",
 "13041": "item_dark_carnival_relic_frenzied_whistle",
 "13042": "item_dark_carnival_relic_imperators_regalia",
 "13043": "item_dark_carnival_relic_heavy_dice",
 "13044": "item_dark_carnival_relic_planeshifting_gauntlets",
 "13054": "item_dark_carnival_relic_revenant_charm",
 "13056": "item_dark_carnival_relic_deadeye_flintlocks",
 "13058": "item_dark_carnival_relic_restless_round",
 "13060": "item_dark_carnival_relic_veilwalkers_shroud",
 "13062": "item_dark_carnival_relic_medic_spring",
 "13064": "item_dark_carnival_relic_spare_coil",
 "13066": "item_dark_carnival_relic_cluster_charge",
 "13068": "item_dark_carnival_relic_bombastic_ordnance",
 "13072": "item_dark_carnival_relic_drum_magazine",
 "13074": "item_dark_carnival_relic_sawed_off_barrel",
 "13077": "item_dark_carnival_relic_training_scope",
 "13079": "item_dark_carnival_relic_flak_bombs",
 "13083": "item_dark_carnival_relic_spread_shooter",
 "13084": "item_dark_carnival_relic_sugarsnaps",
 "13085": "item_dark_carnival_relic_autocannon",
 "13086": "item_dark_carnival_relic_dragon_shells",
 "13091": "item_dark_carnival_relic_dimensional_blade",
 "13093": "item_dark_carnival_relic_rift_aid_kit",
 "13095": "item_dark_carnival_relic_reverberating_gloves",
 "13097": "item_dark_carnival_relic_aether_echoes",
 "13099": "item_dark_carnival_relic_bottomless_gullet",
 "13101": "item_dark_carnival_relic_frogling_flippers",
 "13103": "item_dark_carnival_relic_swan_song_score",
 "13105": "item_dark_carnival_relic_stomping_metronome",
 "13114": "item_dark_carnival_relic_trick_hatchets",
 "13115": "item_dark_carnival_relic_berserkers_kit",
 "13116": "item_dark_carnival_relic_rage_band",
 "13120": "item_dark_carnival_relic_hypnotic_salts",
 "13122": "item_dark_carnival_relic_raging_rotor",
 "13127": "item_dark_carnival_relic_porters_gauntlets",
 "13128": "item_dark_carnival_relic_springstep_boots",
 "13129": "item_dark_carnival_relic_royal_escort_sash",
 "13154": "item_dark_carnival_relic_shukuchi",
 "13167": "item_dark_carnival_relic_double_bubble",
 "13172": "item_dark_carnival_relic_blastfire_wraith",
 "13173": "item_dark_carnival_relic_attunement_core",
 "13174": "item_dark_carnival_relic_tempest_wraps",
 "13178": "item_dark_carnival_relic_whirling_death",
 "13187": "item_dark_carnival_relic_frostbound_compass",
 "13188": "item_dark_carnival_relic_resounding_gong",
 "13204": "item_dark_carnival_relic_rampage_paws",
 "13205": "item_dark_carnival_relic_bear_scouts_sash",
 "13206": "item_dark_carnival_relic_dirty_claws",
 "13207": "item_dark_carnival_relic_sharp_shredders",
 "13218": "item_dark_carnival_relic_emberfall_gauntlets",
 "13233": "item_dark_carnival_relic_meteoric_lodestone",
 "13239": "item_dark_carnival_relic_solar_mirror",
 "13244": "item_dc_trident",
 "13273": "item_dark_carnival_relic_wheel_of_fortune",
 "13274": "item_dark_carnival_relic_fatespinners_threads",
 "13275": "item_dark_carnival_relic_pyromancers_flint",
 "13276": "item_dark_carnival_relic_false_prophets_manuscripts",
 "13342": "item_dark_carnival_relic_sunbreeze_twine",
 "13343": "item_dark_carnival_relic_behemoths_sinew",
 "13344": "item_dark_carnival_relic_bladed_fletchettes",
 "13345": "item_dark_carnival_relic_scattering_prism",
 "13358": "item_dark_carnival_relic_boomstick",
 "13359": "item_dark_carnival_relic_total_rebuke",
 "13360": "item_dark_carnival_relic_legion_standard",
 "13361": "item_dark_carnival_relic_colosseum",
 "13404": "item_dc_devils_will",
 "13417": "item_dark_carnival_relic_gleaming_hammer",
 "13439": "item_dark_carnival_relic_sunward_armor",
 "13443": "item_dark_carnival_relic_pulsar_explosion",
 "13444": "item_dark_carnival_relic_solar_battery",
 "13450": "item_dc_apex",
 "13452": "item_dc_arcanists_armor",
 "13454": "item_dc_vindicators_axe",
 "13456": "item_dc_vermillion_robe",
 "13486": "item_dark_carnival_relic_bloated_bilesac",
 "13487": "item_dark_carnival_relic_fertile_wraps",
 "13488": "item_dark_carnival_relic_curse_whistle",
 "13489": "item_dark_carnival_relic_engorgers_orb"
});
const catalogue=new Set(Object.values(eventIds));
function collectionItems(run){
 const ids=new Set();
 for(const n of Array.isArray(run?.itemIds)?run.itemIds:[])if(Number.isSafeInteger(n)&&Object.hasOwn(eventIds,n))ids.add(eventIds[n]);
 for(const id of Array.isArray(run?.archivedItems)?run.archivedItems:[])if(catalogue.has(id))ids.add(id);
 return [...ids].map(id=>({id,souvenir:id.startsWith('item_dark_carnival_relic_')}));
}
// Only exact catalogue identifiers are evidence. Never infer a relic from the activator or hero.
function usedItems(run){
 const ids=new Set(collectionItems(run).map(x=>x.id));
 for(const i of Array.isArray(run?.items)?run.items:[]){
  if(catalogue.has(i?.id)&&(i.id.startsWith('item_dark_carnival_relic_')||i.souvenir===false))ids.add(i.id);
 }
 for(const id of Array.isArray(run?.souvenirs)?run.souvenirs:[])if(catalogue.has(id)&&id.startsWith('item_dark_carnival_relic_'))ids.add(id);
 return [...ids].map(id=>({id,souvenir:id.startsWith('item_dark_carnival_relic_')}));
}
root.MidwayReplay={parseGroup,parseParty,usedItems,parse,parsePublicMetadata,parseEventTable,collectionItems};
})(typeof globalThis!=='undefined'?globalThis:this);
