(()=>{'use strict';
const data=window.MidwaySkillAugments, E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),t=(en,pt)=>document.documentElement.lang==='pt-PT'?pt:en;
let kind='skill',hero='all',query='',limit=36;const rarityChoices=new Map();
const rank=()=>[t('Common','Comum'),t('Uncommon','Incomum'),t('Rare','Raro'),t('Legendary','Lendário')];
const human=s=>String(s).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
const all=()=>[...data.records.map(r=>({...r,kind:'skill',groups:r.abilities.map(a=>({id:a.id,name:human(a.id),values:a.values}))})),...V18_DATA.flatMap(s=>s.augments.map(a=>({id:s.id+'/'+a.id,kind:'souvenir',name:human(a.id),souvenir:s.name,image:s.image,groups:[{name:s.name,values:a.values}]})))];
const selected=()=>Array.isArray(state.runAugments)?state.runAugments:[];
const tiles=(v,id)=>'<div class="souv-modifier"><span>'+E(explain(v))+'</span><div class="souv-ranks">'+v.tiers.map((x,i)=>'<button type="button" class="souv-rank rank-'+i+' aug-rarity" data-aug-tier="'+i+'" aria-pressed="'+((rarityChoices.get(id)??0)===i)+'" aria-label="'+E(rank()[i]+' · '+human(v.stat)+' · '+x)+'"><small>'+E(rank()[i])+'</small><b>'+E(x)+'</b></button>').join('')+'</div></div>';
function skillArt(g){const icon=data.skillIcons?.[g.id];if(!icon)return '';return '<span class="skill-art" data-skill-id="'+E(g.id)+'" title="'+E(g.name)+'"><span aria-hidden="true">?</span><img loading="lazy" alt="'+E(g.name)+'" src="https://cdn.cloudflare.steamstatic.com'+E(icon.path)+'"></span>'}
function card(a){const eligible=a.kind==='skill'?a.hero===state.hero:true;return '<article class="v16card beta-augment" data-aug-card="'+E(a.id)+'"><div class="souv-head">'+(a.image?'<img class="souv-icon" loading="lazy" src="'+E(a.image)+'" alt="">':'')+'<div><small>'+E(a.hero||a.souvenir)+'</small><h3>'+E(a.name)+'</h3></div></div>'+a.groups.map(g=>'<div><div class="augment-skill-heading">'+skillArt(g)+'<small>'+E(g.name)+'</small></div>'+g.values.map(v=>tiles(v,a.id)).join('')+'</div>').join('')+'<div class="toolbar"><button data-aug-add="'+E(a.id)+'" '+(!eligible?'disabled':'')+'>'+t('Add to plan','Adicionar ao plano')+'</button></div></article>'}
function add(id,tier){const a=all().find(x=>x.id===id);if(!a||!Number.isInteger(tier)||tier<0||tier>3||(a.kind==='skill'&&a.hero!==state.hero))return;state.runAugments=[...selected(),{id,tier}].slice(0,60);save();drawPlanner();}
function bind(host){for(const img of host.querySelectorAll('.skill-art img')){const failed=()=>img.remove();img.addEventListener('error',failed,{once:true});if(img.complete&&!img.naturalWidth)failed()}for(const b of host.querySelectorAll('[data-aug-tier]'))b.onclick=()=>{const card=b.closest('[data-aug-card]'),tier=Number(b.dataset.augTier);rarityChoices.set(card.dataset.augCard,tier);for(const cell of card.querySelectorAll('[data-aug-tier]'))cell.setAttribute('aria-pressed',String(Number(cell.dataset.augTier)===tier));const addButton=card.querySelector('[data-aug-add]');if(addButton)addButton.textContent=t('Add to plan','Adicionar ao plano')};for(const b of host.querySelectorAll('[data-aug-add]'))b.onclick=()=>{add(b.dataset.augAdd,rarityChoices.get(b.dataset.augAdd)??0);b.textContent=t('Added','Adicionado');};}
function draw(el){if(!el)return;const heroes=[...new Set(data.records.map(x=>x.hero))].sort(),rows=all().filter(a=>a.kind===kind&&(kind!=='skill'||hero==='all'||a.hero===hero)&&JSON.stringify(a).toLowerCase().includes(query.toLowerCase()));
 el.innerHTML='<section class="party-hero"><h2>'+t('Augment Index','Índice de augments')+'</h2><p>'+t('Explore skill and souvenir upgrades. Select a rarity directly in the table to plan it. Values are raw modifiers.','Explora melhorias de skills e souvenirs. Seleciona a raridade na tabela para planear. Os valores são modificadores brutos.')+'</p></section><div class="toolbar"><button id="augSkill" class="'+(kind==='skill'?'on':'')+'">'+t('Skill augments','Augments de skills')+'</button><button id="augSouv" class="'+(kind==='souvenir'?'on':'')+'">'+t('Souvenir augments','Augments de souvenirs')+'</button><select id="augHero" '+(kind!=='skill'?'hidden':'')+'><option value="all">'+t('All heroes','Todos os heróis')+'</option>'+heroes.map(h=>'<option '+(hero===h?'selected':'')+' value="'+E(h)+'">'+E(h)+'</option>').join('')+'</select><input id="augSearch" class="search" placeholder="'+t('Search augment or skill','Pesquisar augment ou skill')+'" value="'+E(query)+'"></div><p class="notice">'+rows.length+' '+t('augments · source snapshot','augments · dados de referência')+' · <a href="'+E(data.source)+'" target="_blank" rel="noopener">Game data</a></p><div class="v16grid">'+rows.slice(0,limit).map(card).join('')+'</div>'+(rows.length>limit?'<button id="augMore">'+t('Show more','Mostrar mais')+'</button>':'');
 const g=id=>el.querySelector('#'+id);g('augSkill').onclick=()=>{kind='skill';limit=36;draw(el)};g('augSouv').onclick=()=>{kind='souvenir';limit=36;draw(el)};g('augHero').onchange=e=>{hero=e.target.value;limit=36;draw(el)};g('augSearch').oninput=e=>{query=e.target.value;limit=36;draw(el);g('augSearch').focus();g('augSearch').setSelectionRange(query.length,query.length)};if(g('augMore'))g('augMore').onclick=()=>{limit+=36;draw(el)};bind(el);}
function drawPlanner(){const host=document.getElementById('betaAugmentPlanner');if(!host)return;const catalog=all(),choices=catalog.filter(a=>a.kind==='skill'?a.hero===state.hero:state.runSouvenirs?.includes(a.souvenir)||state.runGuide?.goals?.includes(a.souvenir));host.innerHTML='<div class="toolbar"><select id="runAugChoice" aria-label="'+t('Augment','Augment')+'"><option value="">'+t('Choose an augment','Escolher augment')+'</option>'+choices.map(a=>'<option value="'+E(a.id)+'">'+E((a.souvenir||a.hero)+' · '+a.name)+'</option>').join('')+'</select><select id="runAugRank" aria-label="'+t('Rarity','Raridade')+'">'+rank().map((r,i)=>'<option value="'+i+'">'+E(r)+'</option>').join('')+'</select><button id="runAugAdd">'+t('Add','Adicionar')+'</button></div><p class="notice">'+t('Plan your upgrades. Socket and stacking rules are not validated yet.','Planeia melhorias. Regras de sockets e acumulação ainda não validadas.')+'</p>'+selected().map((r,i)=>{const a=catalog.find(x=>x.id===r.id);return a?'<div class="line"><div><b>'+E(a.name)+'</b><br><small>'+E(buildRanks()[r.tier]||'—')+'</small></div><button data-aug-remove="'+i+'">'+t('Remove','Remover')+'</button></div>':''}).join('');
 drawRunImpact();
 host.querySelector('#runAugAdd').onclick=()=>add(host.querySelector('#runAugChoice').value,Number(host.querySelector('#runAugRank').value));for(const b of host.querySelectorAll('[data-aug-remove]'))b.onclick=()=>{state.runAugments=selected().filter((_,i)=>i!==Number(b.dataset.augRemove));save();drawPlanner()};}

// Dota Antiques /items · 16 Dec 2026. Only regular shop offers and base prices.
const shop={"items":[["Aghanim's Scepter",4200,"ultimate_scepter"],["Aghanim's Shard",1400,"aghanims_shard"],["Arcane Blink",6800,"arcane_blink"],["Assault Cuirass",5125,"assault"],["Battle Fury",3900,"bfury"],["Black King Bar",4050,"black_king_bar"],["Bloodstone",4700,"bloodstone"],["Bloodthorn",6250,"bloodthorn"],["Boots of Bearing",4225,"boots_of_bearing"],["Butterfly",5000,"butterfly"],["Caduceus",5400,"caduceus"],["Crella's Crozier",4800,"crellas_crozier"],["Daedalus",5200,"greater_crit"],["Ethereal Blade",5200,"ethereal_blade"],["Eye of Skadi",5900,"skadi"],["Gleipnir",4650,"gungir"],["Guardian Greaves",4350,"guardian_greaves"],["Harpoon",4700,"harpoon"],["Hurricane Pike",4550,"hurricane_pike"],["Hydra's Breath",5900,"hydras_breath"],["Kaya and Sange",4000,"kaya_and_sange"],["Manta Style",4550,"manta"],["Mjollnir",5500,"mjollnir"],["Monkey King Bar",5000,"monkey_king_bar"],["Moon Shard",4000,"moon_shard"],["Octarine Core",5100,"octarine_core"],["Overwhelming Blink",6800,"overwhelming_blink"],["Parasma",5975,"devastator"],["Refresher Orb",5000,"refresher"],["Ristul's Devotion",3800,"ristuls_devotion"],["Sabatons of Mordiggian",5950,"berserkers_sabatons"],["Sange and Yasha",4000,"sange_and_yasha"],["Satanic",5050,"satanic"],["Shiva's Guard",4500,"shivas_guard"],["Starforge",6000,"starforge"],["Swift Blink",6800,"swift_blink"],["Wind Waker",6800,"wind_waker"],["Yasha and Kaya",4000,"yasha_and_kaya"]],"heroes":{"Arc Warden":[0,1,5,9,10,12,14,15,18,19,21,22,32,34,35,36],"Axe":[0,1,3,5,17,26,29,30,31,32,33,36],"Bex & Bogg":[0,1,2,3,5,6,8,11,16,25,26,29,33,34,36],"Crystal Maiden":[0,1,2,5,6,8,10,11,15,16,20,25,33,34,36],"Dark Seer":[0,1,2,3,5,6,8,11,16,20,25,26,29,33,34,36],"Dawnbreaker":[0,1,3,5,12,16,17,23,26,29,30,31,32,33],"Dazzle":[0,1,2,5,8,10,12,16,18,25,34,36],"Gyrocopter":[0,1,5,9,12,14,18,19,20,22,23,24,25,30,32,33,34,35,36],"Hoodwink":[0,1,5,9,10,11,12,15,16,18,19,22,25,34,35,36,37],"Invoker":[0,1,2,5,6,7,10,11,13,15,16,18,25,26,28,33,34,36],"Keeper of the Light":[0,1,2,5,6,8,11,15,16,25,29,33,34,36],"Kez":[0,1,4,5,9,12,14,17,21,22,24,25,29,30,32,35,36],"Kunkka":[0,1,3,4,5,12,14,17,25,26,29,30,32,33,36],"Largo":[0,1,3,5,6,8,10,16,20,25,29,33,34,36],"Legion Commander":[0,1,3,4,5,9,12,17,26,29,30,31,32],"Lina":[0,1,2,5,6,9,11,12,15,16,18,19,22,24,25,27,32,34,36,37],"Marci":[0,1,5,9,12,17,22,24,25,26,29,30,31,32,36],"Mars":[0,1,3,5,17,26,29,30,31,32,33,36],"Mirana":[0,1,5,9,12,16,18,19,21,22,24,25,32,34,35,36],"Muerta":[0,1,5,6,10,11,12,18,19,22,25,27,34,35,36,37],"Oracle":[0,1,2,5,6,8,10,11,13,16,25,33,34,36],"Snapfire":[0,1,5,6,10,12,15,18,19,20,22,25,32,34,36],"Sniper":[0,1,5,9,12,14,18,19,20,22,23,24,30,32,35,36],"Spirit Breaker":[0,1,3,5,25,26,29,30,33,34,36],"Techies":[0,1,2,5,6,8,10,11,15,16,25,33,34,36],"Timbersaw":[0,1,2,3,5,6,11,16,20,25,26,33,34,36],"Troll Warlord":[0,1,4,5,9,12,14,17,19,22,24,29,30,31,32,35,36],"Ursa":[0,1,4,5,9,12,14,17,22,24,29,30,31,32,35,36],"Venomancer":[0,1,5,6,8,10,15,16,19,25,27,33,34,36],"Void Spirit":[0,1,2,5,6,9,11,12,15,16,22,24,25,27,32,34,36],"Windranger":[0,1,5,12,14,18,19,22,23,24,25,32,34,35,36]}};
let heroPick='',page=0,search='',book={},key='',warning='';
const current=()=>book[heroPick],plan=()=>current().plans[current().index];
const blank=n=>({name:'Build '+n,picks:[]});
function saveBuild(){
 try{localStorage.setItem(key,JSON.stringify({heroPick,book}));warning=''}
 catch{warning=t('Local save failed','Falha ao guardar no browser')}
}
function choose(h){
 if(!Object.hasOwn(shop.heroes,h))return;
 heroPick=h;page=0;search='';
 const b=current();
 if(!Array.isArray(b?.plans)||!Number.isInteger(b.index)||!b.plans[b.index]||
 !b.plans.every(p=>typeof p?.name==='string'&&Array.isArray(p.picks)&&p.picks.every(x=>typeof x==='string')))
 book[h]={index:0,plans:[blank(1)]};
}
// Base stats and effect summaries for the regular event pool, keyed by item slug.
const shopDetails={"ultimate_scepter":["+10 All Attributes; +175 Health; +175 Mana","","Upgrades the ultimate or other hero abilities."],"aghanims_shard":["","","Adds or improves a hero ability."],"arcane_blink":["+25 Intelligence","Arcane Blink · Blink 1400, restore 250 HP and 100 mana. CD 9s.",""],"assault":["+30 Attack Speed; +10 Armor","","Assault Aura · Allies +30 attack speed and +5 armor, enemies −5 armor within 1200."],"bfury":["+50 Damage; +7.5 Health Regeneration; +2.75 Mana Regeneration","Chop Tree · CD 3s.","Quell · +10 melee or +5 ranged damage vs non-heroes. Cleave · 60% melee splash, 40% vs creeps."],"black_king_bar":["+10 Strength; +24 Damage","Avatar · Basic dispel, debuff immunity, 60% magic resistance and protection from reflected and pure damage for 9/8/7s. CD 95s.",""],"bloodstone":["+625 Health; +450 Mana; +15 Intelligence; +20% Spell Lifesteal","Bloodpact · 70% spell lifesteal for 5s. CD 30s.","Spell Weakness Aura · Enemies within 1200 take 8% more spell damage."],"bloodthorn":["+25 Intelligence; +70 Attack Speed; +4 Mana Regeneration; +20 Damage","Soul Rend · Silence for 5s, true strike and +50 hero or +20 creep damage per hit. Repeats 60% of damage as magic. CD 15s.",""],"boots_of_bearing":["+8 Strength; +65 Movement Speed; +18 Health Regeneration","Endurance · Allies +50 attack speed, +15% move speed for 6s and slow immunity for 1.5s. CD 30s.","Swiftness Aura · +15 move speed and +2.5 HP regen within 1200."],"butterfly":["+30 Agility; +30% Evasion; +30 Attack Speed; +30 Damage","",""],"caduceus":["+8 Strength; +8 Agility; +20 Intelligence; +175 Health; +6 Health Regeneration; +3 Mana Regeneration","Force · Push 600 and apply Empower Spell. CD 19s.","Empower Spell · Targeted spells add 175 damage and 40% slow or 200 healing and 20% haste for 2s."],"crellas_crozier":["+6 All Attributes; +450 Health; +450 Mana","Rite of Rumusque · Ghost form for 4s, steals 6% move speed per second and redirects 90% health restoration. CD 20s.","Putrefaction Aura · −30% enemy health restoration within 900."],"greater_crit":["+88 Damage","","Critical Strike · 30% chance for 225% damage."],"ethereal_blade":["+25 All Attributes","Ether Blast · Ethereal for 4s, +30% magic damage taken. Enemies suffer 80% slow and damage equal to all attributes +50. CD 20s.",""],"skadi":["+32 All Attributes","","Cold Attack · For 3s, −20% melee or −40% ranged move speed, −25% attack speed and −50% health restoration."],"gungir":["+450 Health; +200 Mana; +20 Intelligence; +60 Area of Effect","Eternal Chains · Root for 2s in a 400 radius. CD 17s.",""],"guardian_greaves":["+55 Movement Speed; +5 Armor; +150 Mana; +1 Mana Regeneration","Mend · Restore 325 HP and 200 mana to allies and dispel yourself. CD 45s.","Guardian Aura · +2.5 HP regen and +1.5 mana regen within 1200."],"harpoon":["+25 Damage; +30 Strength; +15 Agility; +25 Attack Range (Melee Only); +2.5 Mana Regeneration","Draw Forth · Pull towards a tree or enemy, closing to melee distance for melee heroes.","Echo Strike · Double melee hit with 100% slow for 1s. CD 5s."],"hurricane_pike":["+15 Intelligence; +200 Health; +20 Agility; +15 Strength; +130 Attack Range (Ranged Only)","Hurricane Thrust · Push apart by 425 for five unlimited attack range hits with +100 attack speed in 5s, or push allies 600. CD 19s.",""],"hydras_breath":["+15 Strength; +30 Agility; +25 Damage; +150 Attack Range (Ranged Only)","","Miasma · Poison for 2.5% max HP per second for 3s. Polycephaly · 30% chance of up to 3 extra shots at 75% damage +20."],"kaya_and_sange":["+16 Strength; +16 Intelligence; +25% Slow Resistance; +25% Mana Regen Amplification; +10% Spell Amplification; +20% Health Restoration; +25% Mana Cost/Mana Loss Reduction","",""],"manta":["+10 Strength; +26 Agility; +10 Intelligence; +15 Attack Speed; +6% Movement Speed","Mirror Image · Dispel and create 2 illusions for 18s with 33% melee or 25% ranged damage. CD 34s.",""],"mjollnir":["+25 Damage; +90 Attack Speed","Static Charge · 12s shield with 20% chance to shock up to 5 enemies for 225 damage. CD 35s.","Chain Lightning · 25% chance to hit up to 12 targets for 180 magic damage each, piercing evasion."],"monkey_king_bar":["+55 Damage; +50 Attack Speed","","Pierce · 80% chance to bypass evasion and add 70 magic damage, or 30 for illusions."],"moon_shard":["+140 Attack Speed; +400 Bonus Night Vision","Consume once · Permanently gain 60 attack speed and 200 night vision.","Shade Sight · Bonus night vision."],"octarine_core":["+450 Health; +450 Mana; +20% Cooldown Reduction; +6 Mana Regeneration","",""],"overwhelming_blink":["+25 Strength","Blink 1200 · Deal 100 + 50% STR and another 100% STR over time. Slow movement by 35% and attack speed by 70 for 4.5s. CD 15s.",""],"devastator":["+40 Intelligence; +40 Attack Speed; +7 Armor; +1.5 Mana Regeneration; +300 Projectile Speed","","Witch Blade · True strike and poison for 0.85× INT per second with 25% slow for 4s. Magic Corruption · −15% magic resistance for 4s."],"refresher":["+14 Health Regeneration; +7 Mana Regeneration","Reset Cooldowns · Refresh all abilities. CD 180s, 325 mana.",""],"ristuls_devotion":["+8 Armor; +1 Mana Regeneration","","Ristul’s Aura · Allies within 1200 gain 20% lifesteal, 18% spell lifesteal, 18% damage, +1 mana regen and +2 armor."],"berserkers_sabatons":["+45 Move Speed (Ranged Heroes); +55 Move Speed (Melee Heroes); +40 Damage; +30 Attack Speed; +10 Armor; +5 Health Regeneration","Mordiggian’s Oath · Toggle for +40 damage, +30 STR, +5 armor, phasing, 20% melee or 10% ranged move speed and up to 40% slow resistance. Costs 45 HP/s.",""],"sange_and_yasha":["+16 Strength; +16 Agility; +16% Status Resistance; +20 Attack Speed; +10% Movement Speed; +20% Health Restoration; +30% Slow Resistance","",""],"satanic":["+25 Strength; +25 Damage; +25% Lifesteal","Unholy Rage · Basic dispel and 175% lifesteal for 6s. CD 40s.","Lifesteal · Physical attacks restore health."],"shivas_guard":["+17 Armor; +60 Area of Effect","Arctic Blast · 225 magic damage and 30% slow for 4s. CD 27s.","Freezing Aura · −40 enemy attack speed within 1200."],"starforge":["+24 Strength; +24 Agility; +40 Intelligence; +6% Spell Amplification; +20% Mana Regen Amplification","Meteor Hammer · Channel 2s, stun for 0.75s, deal 150 damage and burn for 60/s for 6s. Non-buildings take another 15% max HP and 15% slow. CD 24s.","Celestial Flare · After a disable, burn for 60/s and slow by 15% for 3s."],"swift_blink":["+25 Agility","Blink 1200 · +40% phased move speed and +35 agility for 6s. CD 15s.",""],"wind_waker":["+25 Movement Speed; +3 Mana Regeneration; +35 Intelligence","Cyclone · Invulnerability for 2.5s, basic dispel, movable on self. Enemies take 50 magic damage on landing. CD 19s.",""],"yasha_and_kaya":["+16 Agility; +16 Intelligence; +20 Attack Speed; +25% Mana Regen Amplification; +10% Movement Speed; +10% Spell Amplification; +25% Cast Speed Bonus","",""]};
function normalize(v){
 return v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9%+]+/g,' ')
 .replace(/life\s*steal|roubo de vida/g,'lifesteal').replace(/alcance de ataque/g,'attack range').replace(/alcance de (magias|feiticos)/g,'cast range').replace(/alcance/g,'range').trim();
}
function statColor(x){
 if(/strength|\bstr\b|health|\bhp\b|lifesteal/i.test(x))return 'health';
 if(/agility|\bagi\b|evasion|move(?:ment)? speed/i.test(x))return 'agility';
 if(/intelligence|\bint\b|mana/i.test(x))return 'mana';
 if(/spell|cooldown|cast|area of effect|aoe|debuff/i.test(x))return 'magic';
 if(/damage|attack|crit/i.test(x))return 'attack';
 return 'other';
}
function effects(stats,lines){
 const html=stats?'<div class="bp-stats">'+stats.split('; ').map(x=>'<span class="bp-'+statColor(x)+'">'+E(x)+'</span>').join(' ')+'</div>':'';
 return html+lines.filter(x=>x.text).map(x=>'<div class="bp-effect '+x.kind+'"><b>'+ (x.kind==='active'?t('Active','Ativa'):t('Passive','Passiva'))+'</b> '+E(x.text)+'</div>').join('');
}
// Midway Wiki data/items.json (18 Dec). Cross-checked via recipe leaves, excluding scrolls.
// The event's dc_boots_of_bearing maps to the shop icon slug. Shard is consumed.
const shopCapacity={"ultimate_scepter":4,"aghanims_shard":0,"arcane_blink":2,"assault":3,"bfury":5,"black_king_bar":2,"bloodstone":6,"bloodthorn":7,"boots_of_bearing":7,"butterfly":3,"caduceus":5,"crellas_crozier":4,"greater_crit":3,"ethereal_blade":2,"skadi":3,"gungir":4,"guardian_greaves":5,"harpoon":5,"hurricane_pike":4,"hydras_breath":5,"kaya_and_sange":4,"manta":3,"mjollnir":3,"monkey_king_bar":3,"moon_shard":2,"octarine_core":4,"overwhelming_blink":2,"devastator":5,"refresher":2,"ristuls_devotion":6,"berserkers_sabatons":6,"sange_and_yasha":4,"satanic":3,"shivas_guard":3,"starforge":4,"swift_blink":2,"wind_waker":4,"yasha_and_kaya":4};
const rarityMarker=['⚪','🟢','🔵','🟡','🟠'];
const buildRanks=()=>[...rank(),'Ancient'];
const rootId=id=>id.startsWith('u:')?id.replace(/#\d+$/,''):id;
const copyLabel=(id,rows)=>id.startsWith('u:')&&rows.some(x=>x.id!==id&&rootId(x.id)===rootId(id))?' #'+(id.split('#')[1]||1):'';
function buildValue(v,i){
 if(i<4||v.tiers.length>4)return Number(v.tiers[i]);
 if(v.stat==='additional_levels')return NaN;
 return Number((2*v.tiers[3]-v.tiers[2]).toFixed(6));
}
const socketTypes=[
 {key:'stats',label:()=>t('Stats & passives','Stats e passivas'),values:[25,50,75,100,125]},
 {key:'active',label:()=>t('Active ability','Habilidade ativa'),values:[30,55,80,105,130]},
 {key:'amp',label:()=>t('Augment Amplifier','Amplificador de augments'),values:[0,15,25,35,45]},
 {key:'charge',label:()=>t('Extra charge','Carga extra'),values:[0,0,0,1,2]}
];
// Numeric ability and relic fields from local Valve data, with event overrides applied.
const abilityBases={"hoodwink_acorn_shot":{"bounce_count":[5,6,7,8],"acorn_shot_damage":[45,90,135,180],"base_damage_pct":80,"AbilityCooldown":[16,14,12,10],"AbilityManaCost":[70,80,90,100]},"hoodwink_bushwhack":{"trap_radius":275,"total_damage":[90,180,270,360],"AbilityCooldown":[15,14,13,12],"AbilityManaCost":[90,100,110,120]},"hoodwink_scurry":{"movement_speed_pct":[20,24,28,32],"duration":[3.5,4,4.5,5]},"hoodwink_sharpshooter":{"max_damage":[550,875,1200],"AbilityCooldown":35,"AbilityManaCost":[150,200,250]},"hoodwink_mistwoods_wayfarer":{"redirect_chance":10},"hoodwink_hunters_boomerang":{"damage":200,"spell_amp":15,"AbilityCooldown":20,"AbilityManaCost":125},"hoodwink_decoy":{"AbilityCooldown":30,"AbilityManaCost":60,"sharpshooter_damage_pct":60,"decoy_detonate_radius":250},"muerta_the_calling":{"num_revenants":4,"speed_max":1,"dead_zone_distance":340,"damage":[45,90,135,180],"AbilityCooldown":[20,18,16,14],"AbilityManaCost":[135,150,165,180]},"muerta_dead_shot":{"AbilityCooldown":[13,12,11,10],"AbilityManaCost":[100,120,140,160],"damage":[100,175,250,325],"radius":150,"ricochet_radius_start":115,"ricochet_radius_end":115},"muerta_gunslinger":{"double_shot_chance":[20,30,40,50],"bonus_damage":0},"muerta_pierce_the_veil":{"AbilityCooldown":[60,50,40],"AbilityManaCost":[150,250,350],"duration":8,"base_damage_percent":[30,45,60]},"muerta_supernatural_dc":{"spell_amp_per_round":2},"muerta_spectral_blast":{"AbilityCooldown":12,"AbilityManaCost":75,"damage":150,"knockback_distance":250},"techies_sticky_bomb":{"AbilityCooldown":[12,10,8,6],"AbilityManaCost":[100,115,130,145],"damage":[95,170,245,320],"radius":300,"explosion_radius":350},"techies_reactive_tazer_dc":{"duration":6,"damage":[60,110,160,210],"bonus_ms":[18,22,26,30]},"techies_suicide":{"radius":400,"damage":[200,300,400,500],"AbilityCooldown":[20,18,16,14],"AbilityManaCost":[100,125,150,175]},"techies_land_mines":{"radius":500,"AbilityCharges":3,"AbilityManaCost":[125,175,225],"damage":[400,550,700]},"techies_mutually_assured_destruction":{"bonus_mana_as_mana_regen":0.1},"legion_commander_overwhelming_odds_dc":{"AbilityCooldown":[16,15,14,13],"AbilityManaCost":[90,105,120,135],"damage_per_unit":[14,16,18,20],"damage_per_hero":[40,70,100,130],"bonus_attack_speed":[50,75,100,125]},"legion_commander_press_the_attack":{"duration":5,"move_speed":[13,16,19,22],"hp_regen":[24,36,48,60],"radius":0},"legion_commander_moment_of_courage_dc":{"hp_leech_percent":[55,65,75,85],"secondary_attack_damage":100},"legion_commander_gladiators_unite":{"radius":625,"duration":12,"bonus_damage_per_unit":1,"bonus_damage_per_captain":[4,8,12],"permanent_bonus_damage_max":[6,9,12],"AbilityCooldown":[70,65,60],"AbilityManaCost":[100,125,150]},"legion_commander_outfight_them":{"armor":1},"kez_echo_slash":{"katana_strikes":2,"katana_echo_damage":[30,45,60,75],"AbilityCooldown":[18,16,14,12],"AbilityManaCost":[75,90,105,120]},"kez_falcon_rush":{"AbilityCooldown":[18,16,14,12],"AbilityManaCost":[85,90,95,100],"duration":[3.75,4.5,5.25,6],"base_echo_damage":[30,35,40,45]},"kez_grappling_claw":{"AbilityCastRange":[650,750,850,950],"grapple_speed":1800,"AbilityCooldown":[13,11,9,7],"AbilityManaCost":40},"kez_talon_toss":{"AbilityCooldown":[13,11,9,7],"AbilityManaCost":[60,65,70,75],"damage":[80,140,200,260],"bounces":[1,2,3,4]},"kez_kazurai_katana":{"katana_bleed_attack_damage_pct":[3,6,9,12],"AbilityCooldown":[12,10,8,6],"AbilityManaCost":40},"kez_shodo_sai":{"base_crit_pct":[125,150,175,200],"sai_proc_vuln_chance":[22,23,24,25],"AbilityCooldown":[12,10,8,6],"AbilityManaCost":[30,20,10,0]},"kez_raptor_dance":{"strikes":4,"radius":425,"AbilityCooldown":[40,35,30],"AbilityManaCost":[100,125,150]},"kez_ravens_veil":{"buff_duration":[8,10,12],"bonus_ms":[15,25,35],"AbilityCooldown":[40,35,30],"AbilityManaCost":[100,125,150]},"venomancer_venomous_gale":{"AbilityCooldown":[21,20,19,18],"AbilityManaCost":[95,105,115,125],"AbilityCastRange":800,"speed":1200,"strike_damage":[25,50,75,100],"tick_damage":[10,40,70,100]},"venomancer_snakekiss":{"base_heal":[40,70,100,130],"tick_heal":[10,20,30,40],"bonus_movement_speed":[15,20,25,30],"bonus_attack_speed":[35,50,65,80],"duration":7},"venomancer_plague_ward":{"AbilityCooldown":5,"AbilityManaCost":[24,26,28,30],"ward_base_damage":[16,26,36,46],"ward_max_health":[150,250,350,450]},"venomancer_poison_sting":{"damage":9},"venomancer_noxious_plague":{"AbilityCooldown":[60,50,40],"AbilityManaCost":[200,250,300],"spread_count":2,"impact_damage":[150,200,250],"flat_damage_per_second":[80,120,160]},"largo_encore":{"buff_amplification":15},"largo_dc_catchy_lick":{"dispel_hp_regen":[4,7,10,13],"damage":[85,170,255,340],"AbilityCooldown":[13,11,9,7],"AbilityManaCost":[80,85,90,95],"AbilityCastRange":700,"pull_distance":375,"pull_distance_ally":375},"largo_frogstomp":{"radius":350,"damage_per_stomp":[36,48,60,72],"total_ticks":[4,5,6,7],"AbilityCooldown":[15,14,13,12],"AbilityManaCost":[85,95,105,115]},"largo_croak_of_genius":{"mana_cost_reduction":15,"damage_portion_pct":[30,35,40,45]},"largo_song_fight_song":{"burst_damage":[24,37,50]},"largo_song_good_vibrations":{"heal_burst":[30,55,80]},"largo_song_double_time":{"movespeed_bonus_burst":[16,20,24]},"snapfire_boomstick":{"damage_amp_max":35},"snapfire_scatterblast":{"damage":[100,160,220,280],"AbilityCastRange":800,"point_blank_range":450,"blast_width_end":400,"AbilityCooldown":[17,14,11,8],"AbilityManaCost":[85,90,95,100]},"snapfire_firesnap_cookie":{"impact_damage":[60,130,200,270],"impact_radius":300,"AbilityCooldown":[17,16,15,14],"AbilityManaCost":105},"snapfire_lil_shredder":{"damage":[20,35,50,65],"damage_pct":[45,55,65,75],"buffed_attacks":[4,5,6,7],"AbilityCooldown":[17,15,13,11],"AbilityManaCost":[60,65,70,75]},"snapfire_mortimer_kisses":{"damage_per_impact":[180,250,320],"burn_damage":[60,80,100],"burn_ground_duration":3.5,"impact_radius":275,"projectile_count":8,"AbilityCooldown":[70,60,50],"AbilityManaCost":[125,150,175]},"mirana_celestial_quiver_dc":{"AbilityCooldown":4,"bonus_damage":20},"mirana_starfall_dc":{"damage":[75,150,225,300],"starfall_radius":675,"starfall_secondary_radius":675,"AbilityCooldown":[12,12,12,12],"AbilityManaCost":[80,90,100,110]},"mirana_arrow":{"arrow_bonus_damage":180,"AbilityCooldown":[19,18,17,16],"AbilityManaCost":90},"mirana_leap":{"AbilityCharges":2,"leap_speedbonus":[6,12,18,24],"leap_speedbonus_as":[25,50,75,100]},"mirana_solar_flare":{"max_attack_speed_increase":[70,110,150],"max_damage_increase":[70,110,150],"duration":12,"AbilityCooldown":[80,70,60],"AbilityManaCost":125},"lina_slow_burn":{"burn_damage_pct":64},"lina_dragon_slave_dc":{"dragon_slave_damage":[65,125,185,245],"dragon_slave_width_initial":275,"dragon_slave_width_end":200,"AbilityCooldown":[11,10,9,8],"AbilityManaCost":[90,100,110,120]},"lina_light_strike_array":{"light_strike_array_damage":[80,125,170,215],"light_strike_array_aoe":250,"light_strike_array_stun_duration":[1.2,1.6,2,2.4],"AbilityCooldown":[13,11,9,7],"AbilityManaCost":[100,110,120,130]},"lina_fiery_soul":{"fiery_soul_max_stacks":7,"fiery_soul_attack_speed_bonus":[7,14,21,28],"fiery_soul_move_speed_bonus":[1,1.5,2,2.5]},"lina_laguna_blade":{"damage":[450,600,750],"AbilityCooldown":[60,50,40],"AbilityManaCost":[150,300,450]},"lina_flame_cloak":{"flame_cloak_duration":8,"spell_amp":30,"magic_resistance":40},"crystal_maiden_glacial_guard":{"mana_multiplier":30},"crystal_maiden_crystal_nova":{"nova_damage":[110,160,210,260],"radius":425,"movespeed_slow":[-20,-30,-40,-50],"AbilityCooldown":[11,10,9,8],"AbilityManaCost":[115,135,155,175]},"crystal_maiden_frostbite_dc":{"damage_per_second":100,"duration":[1.5,2,2.5,3],"AbilityCooldown":[9,8,7,6],"AbilityManaCost":[125,135,145,155]},"crystal_maiden_brilliance_aura_dc":{"base_mana_regen":[1,1.5,2,2.5],"mana_amount":[150,225,300,375],"AbilityCooldown":[13,12,11,10]},"crystal_maiden_freezing_field_dc":{"radius":810,"attack_slow":[-80,-120,-160],"movespeed_slow":-40,"damage":[115,170,225],"num_explosions":100,"AbilityCooldown":[80,70,60],"AbilityManaCost":[200,400,600]},"sniper_keen_scope":{"bonus_damage_for_range":1.5},"sniper_shrapnel":{"shrapnel_damage":[30,45,60,75],"radius":[400,425,450,475],"AbilityChargeRestoreTime":[25,23,21,19],"AbilityManaCost":75},"sniper_headshot_dc":{"damage":[20,50,80,110],"knockback_distance":50,"proc_chance":40},"sniper_take_aim_dc":{"active_attack_range_bonus":[75,150,225,300],"passive_attack_range_bonus":[160,240,320,400],"duration":4},"sniper_assassinate_dc":{"damage":[300,400,500],"AbilityCooldown":[20,15,10],"AbilityManaCost":175},"sniper_concussive_grenade":{"damage":200,"knockback_distance":475,"radius":375,"slow":50,"debuff_duration":3},"shredder_exposure_therapy":{"mana_restore":4},"shredder_whirling_death_dc":{"whirling_radius":325,"attribute_per_unit":[0.5,1,1.5,2],"whirling_damage":[90,150,210,270],"tree_damage_scale":[9,16,23,30],"AbilityCooldown":[7,6,5,4],"AbilityManaCost":100},"shredder_timber_chain_dc":{"AbilityCastRange":[750,900,1050,1200],"speed":[2200,2400,2600,2800],"radius":225,"damage":[45,105,165,225],"AbilityCooldown":4,"AbilityManaCost":[60,70,80,90]},"shredder_reactive_armor_dc":{"bonus_armor":[0.4,0.5,0.6,0.7],"bonus_hp_regen":[0.5,0.6,0.7,0.8],"stack_limit":[10,15,20,25],"stack_duration":[6,7,8,9]},"shredder_chakram":{"radius":200,"pass_damage":[125,200,275],"damage_per_second":[100,125,150]},"shredder_flamethrower":{"damage_per_second":70,"width":275,"length":400,"duration":8},"gyrocopter_afterburner":{"bonus_movement_speed_per_hit":1,"bonus_movement_speed_per_hit_creep":0.5},"gyrocopter_rocket_barrage_dc":{"radius":400,"rockets_per_second":10,"AbilityCooldown":[7,6.5,6,5.5],"AbilityManaCost":75},"gyrocopter_homing_missile_dc":{"damage_amp_pct":[4,6,8,10],"damage_amp_duration":5,"hit_damage":[90,180,270,360],"AbilityChargeRestoreTime":[26,23,20,17],"AbilityManaCost":60},"gyrocopter_flak_cannon":{"max_attacks":[4,5,6,7],"additional_targets":[4,5,6,7],"AbilityCooldown":[22,20,18,16],"AbilityManaCost":[50,60,70,80]},"gyrocopter_call_down":{"radius":425,"slow":60,"total_strikes":3,"damage":[200,350,500],"AbilityCooldown":[60,50,40],"AbilityManaCost":[150,200,250]},"gyrocopter_side_gunner_spawn_ability_dc":{"num_sidegunners":1,"sidegunner_fire_rate":1.3},"troll_warlord_switch_stance":{"armor_per_interval":1},"troll_warlord_whirling_axes_ranged":{"axe_damage":[60,80,100,120],"axe_range":950,"axe_slow_duration":[2.5,3,3.5,4],"AbilityCooldown":9},"troll_warlord_whirling_axes_melee":{"damage":[75,120,165,210],"max_range":450,"blind_duration":5,"AbilityCooldown":9},"troll_warlord_fervor":{"max_stacks":10,"attack_speed":[15,20,25,30]},"troll_warlord_berserkers_rage":{"ensnare_chance":20,"maim_chance":20,"ensnare_duration":[0.8,1.2,1.6,2],"maim_duration":[0.8,1.2,1.6,2],"maim_damage":[10,15,20,25],"maim_attack_slow":[8,16,24,32],"maim_slow":[8,16,24,32],"bonus_move_speed":[15,20,25,30]},"troll_warlord_battle_trance":{"trance_duration":6.5,"lifesteal":[40,60,80],"attack_speed":[140,170,200],"AbilityCooldown":[90,80,70],"AbilityManaCost":150},"kunkka_admirals_rum":{"ghostship_absorb":18,"AbilityCooldown":50.5},"kunkka_torrent":{"torrent_damage":[110,180,250,320],"radius":250,"movespeed_bonus":-40,"AbilityCooldown":[16,14,12,10],"AbilityManaCost":90},"kunkka_tidebringer":{"damage_bonus":[35,70,105,140],"cleave_damage":150,"cleave_distance":[650,775,900,1025],"AbilityCooldown":[13,10,7,4]},"kunkka_x_marks_the_spot_dc":{"return_damage":[150,225,300,375],"ally_ms":[10,15,20,25],"ally_armor":[4,6,8,10]},"kunkka_ghostship":{"AbilityDamage":[350,450,550],"ghostship_width":450,"stun_duration":1.2,"AbilityCooldown":[50,40,30],"AbilityManaCost":[125,175,225],"num_cannon_volleys":3},"kunkka_tidal_wave":{"damage":180,"radius":750,"duration":1},"dark_seer_aggrandize":{"int_to_atkspd":1},"dark_seer_vacuum_dc":{"radius":[400,450,500,550],"damage":[100,180,260,340],"AbilityCooldown":[15,14,13,12],"AbilityManaCost":[60,90,120,150]},"dark_seer_ion_shell":{"radius":275,"damage_per_second":[20,40,60,80],"AbilityCooldown":[9,8.5,8,7.5],"AbilityManaCost":[100,110,120,130]},"dark_seer_surge_dc":{"duration":[3,4,5,6],"speed_boost":550,"AbilityCooldown":[24,19,14,9],"AbilityManaCost":50,"trail_radius":0},"dark_seer_wall_of_replica_dc":{"replica_damage_outgoing":[0,25,50],"tooltip_outgoing":[100,125,150],"duration":[15,18,21],"wall_damage":[25,40,55],"slow_duration":1,"AbilityCooldown":[100,100,100],"AbilityManaCost":[125,250,375]},"dark_seer_normal_punch_dc":{"max_damage":400,"max_stun":1.25,"knockback_distance":350},"axe_one_man_army_dc":{"armor_pct_as_strength":50},"axe_berserkers_call_dc":{"bonus_armor":[12,13,14,15],"self_attack_speed":[30,45,60,75],"radius":315,"duration":[2.4,2.7,3,3.3],"AbilityCooldown":[18,16,14,12],"AbilityManaCost":[90,100,110,120]},"axe_battle_hunger_dc":{"AbilityCastRange":[600,700,800,900],"duration":9,"lifesteal_percent":[13,16,19,21],"heal_per_second":[12,16,20,24],"AbilityCooldown":[18,14,10,6],"AbilityManaCost":[50,60,70,80]},"axe_counter_helix_dc":{"attacks_to_helix":[6,5,4,3],"damage":[100,120,140,160],"radius":275},"axe_culling_blade_dc":{"leap_distance":[700,800,900],"AbilityCastRange":[500,600,700],"damage":[150,250,350],"speed_bonus":40,"speed_duration":6},"void_spirit_intrinsic_edge_dc":{"secondary_stat_bonus_pct":30,"damage_stat_bonus_pct":15},"void_spirit_aether_remnant_dc":{"impact_damage":[90,180,270,360],"pull_duration":[1,1.2,1.4,1.6],"remnant_watch_distance":450,"remnant_watch_radius":130,"AbilityCooldown":[17,15,13,11],"AbilityManaCost":[75,80,85,90]},"void_spirit_dissimilate":{"AbilityDamage":[105,185,265,345],"AbilityCooldown":[20,17,14,11],"AbilityManaCost":110},"void_spirit_resonant_pulse_dc":{"damage":[75,150,225,300],"base_absorb_amount":[25,50,75,100],"absorb_per_hero_hit":[50,70,90,110],"absorb_per_unit_hit":[10,15,20,25],"AbilityCooldown":18,"AbilityManaCost":[115,120,125,130]},"void_spirit_astral_step":{"max_travel_distance":[800,900,1000],"bonus_potency":25,"pop_damage":[130,230,330],"movement_slow_pct":[40,60,80],"AbilityChargeRestoreTime":[20,17,14],"AbilityManaCost":90},"invoker_cold_snap_dc":{"AbilityCooldown":15,"AbilityManaCost":90,"freeze_damage":[28,36,44,52,60,68,76,84,92],"duration":[3,3.4,3.8,4.2,4.6,5,5.4,5.8,6.2]},"invoker_ghost_walk":{"AbilityCooldown":25,"AbilityManaCost":125,"self_slow":[-20,-15,-10,-5,0,5,10,15,20],"health_regen":[2,4,6,8,10,12,14,16,18]},"invoker_tornado_dc":{"AbilityCooldown":17,"AbilityManaCost":100,"base_damage":50,"travel_distance":[1500,1800,2100,2400,2700,3000,3300,3600,3900]},"invoker_emp_dc":{"AbilityCooldown":16,"AbilityManaCost":80,"mana_restore_per_unit":5,"mana_restore_per_captain":50,"damage":[100,140,180,220,260,300,340,380,420],"area_of_effect":675},"invoker_alacrity":{"AbilityCooldown":15,"AbilityManaCost":75,"bonus_attack_speed":[10,22,34,46,58,70,82,94,106],"bonus_damage":[10,22,34,46,58,70,82,94,106],"duration":9},"invoker_chaos_meteor_dc":{"AbilityCooldown":20,"AbilityManaCost":200,"main_damage":[55,75,95,115,135,155,175,195,215],"burn_dps":[12,16,20,24,28,32,36,40,44],"travel_distance":[465,615,780,930,1095,1245,1410,1575,1725]},"invoker_sun_strike_dc":{"AbilityCooldown":12,"AbilityManaCost":100,"area_of_effect":175,"damage":[175,225,275,325,375,425,475,525,575]},"invoker_forge_spirit":{"AbilityCooldown":18,"AbilityManaCost":75,"spirit_damage":[20,30,40,50,60,70,80,90,100],"spirit_hp":[300,400,500,600,700,800,900,1000,1100],"extra_spirit_count_quas":[1,1,1,2,2,2,2,3,3],"extra_spirit_count_exort":[1,1,1,2,2,2,2,3,3]},"invoker_ice_wall":{"AbilityCooldown":18,"AbilityManaCost":125,"damage_per_second":[30,36,42,48,54,60,66,72,78],"duration":[3,4,5,6,7,8,9,10,11]},"invoker_deafening_blast":{"AbilityCooldown":25,"AbilityManaCost":150,"damage":[70,110,150,190,230,270,310,350,390],"knockback_duration":[1.1,1.2,1.3,1.4,1.5,1.6,1.7,1.8,1.9]},"marci_grapple_dc":{"impact_damage":[100,200,300,400],"debuff_duration":3,"movement_slow_pct":[20,30,40,50],"landing_radius":300,"AbilityCooldown":[12,11,10,9],"AbilityManaCost":80},"marci_companion_run":{"impact_damage":[75,150,225,300],"debuff_duration":[0.8,1.1,1.4,1.7],"AbilityCastRange":[450,550,650,750],"max_jump_distance":[450,550,650,750],"AbilityCooldown":[15,13,11,9],"AbilityManaCost":[70,80,90,100]},"marci_bodyguard_dc":{"lifesteal_pct":[12,18,24,30],"bonus_damage":[12,18,24,30],"shared_barrier":[120,180,240,300],"bodyguard_duration":7},"marci_unleash":{"duration":12,"charges_per_flurry":5,"pulse_radius":800,"pulse_damage":[50,100,150],"AbilityCooldown":[60,50,40],"AbilityManaCost":[100,125,150]},"marci_special_delivery_dc":{"radius":200,"damage":100},"dazzle_poison_touch":{"targets":[6,12,18,24],"damage":[16,28,40,52],"AbilityCooldown":[16,14,12,10],"AbilityManaCost":[125,130,135,140]},"dazzle_shallow_grave":{"duration":[4,4.5,5,5.5],"heal_amplify":[3,5,7,9],"AbilityCooldown":[30,26,22,18],"AbilityManaCost":[90,100,110,120]},"dazzle_shadow_wave_dc":{"damage":[100,125,150,175],"max_targets":[3,4,5,6],"tooltip_max_targets_inc_dazzle":[4,5,6,7],"AbilityCooldown":[10,9,8,7],"AbilityManaCost":90},"dazzle_nothl_projection_dc":{"AbilityCastRange":450,"max_duration":12,"AbilityCooldown":[60,50,40],"AbilityManaCost":[100,150,200]},"dazzle_innate_weave":{"armor_change":1},"spirit_breaker_charge_of_darkness_dc":{"movement_speed":[275,325,375,425],"AbilityCooldown":[22,19,16,13],"AbilityManaCost":[80,90,100,110]},"spirit_breaker_bulldoze":{"movement_speed":[8,12,16,20],"duration":7,"AbilityCooldown":[22,20,18,16],"AbilityManaCost":[30,40,50,60],"damage_barrier":0},"spirit_breaker_greater_bash_dc":{"chance_pct":17,"damage":[24,28,32,36],"debuff_immune_bonus_damage_pct":50},"spirit_breaker_nether_strike_dc":{"AbilityCastRange":700,"damage":[150,250,350],"AbilityCooldown":[40,30,20],"AbilityManaCost":[125,150,175]},"spirit_breaker_bull_rush":{"hero_movespeed_percent":8,"creep_movespeed_percent":2},"ursa_maul":{"health_as_damage_pct":1.75},"ursa_earthshock":{"AbilityCooldown":[14,12,10,8],"AbilityManaCost":95,"shock_radius":385,"hop_distance":250,"movement_slow":[-16,-24,-32,-40],"AbilityDamage":[80,160,240,320]},"ursa_overpower":{"AbilityCooldown":[12,11,10,9],"AbilityManaCost":[45,50,55,60],"max_attacks":[3,4,5,6],"attack_speed_bonus_pct":400},"ursa_fury_swipes_dc":{"damage_per_stack":[12,20,28,36],"max_swipe_stack":[5,6,7,8],"bonus_reset_time":8,"bonus_reset_time_roshan":14},"ursa_enrage":{"AbilityCooldown":[45,40,35],"damage_reduction":[30,40,50],"duration":[4,4.5,5]},"arc_warden_summon_runes_dc":{"rune_duration":9,"num_runes":2},"arc_warden_flux_dc":{"duration":6,"damage_per_second":[25,40,55,70],"AbilityCooldown":12,"AbilityManaCost":75},"arc_warden_magnetic_field_dc":{"attack_speed_bonus":[30,60,90,120],"radius":300,"duration":[4,5,6,7],"AbilityCooldown":[18,17,16,15],"AbilityManaCost":[60,70,80,90]},"arc_warden_spark_wraith_dc":{"spark_damage_base":[100,170,240,310],"damage_radius":225,"radius":375,"AbilityCooldown":3,"AbilityManaCost":50,"ministun_duration":[0.7,0.8,0.9,1],"maximum_targets":1},"arc_warden_tempest_double_dc":{"duration":[16,18,20],"AbilityCooldown":[55,50,45],"AbilityCastRange":700},"oracle_diviners_deck_dc":{"card_bonus_pct":0},"oracle_fortunes_end_dc":{"damage":[100,160,220,280],"minimum_purge_duration":0.75,"maximum_purge_duration":2.75,"radius":400,"AbilityCooldown":[9,8,7,6],"AbilityManaCost":80},"oracle_fates_edict_dc":{"damage_reduction_pct":[14,16,18,20],"duration":[3,3.5,4,4.5],"AbilityChargeRestoreTime":[15,14,13,12],"AbilityCastRange":700,"AbilityManaCost":70},"oracle_purifying_flames_dc":{"damage":[90,180,270,360],"heal_per_second":[15,25,35,45],"total_heal_tooltip":[150,250,350,450],"AbilityCooldown":2.5,"AbilityManaCost":[60,65,70,75]},"oracle_false_promise_dc":{"duration":[7,8,9],"heal_amp_pct":100,"AbilityCooldown":[80,70,60],"AbilityManaCost":[125,175,225]},"oracle_rain_of_destiny_dc":{"damage":30,"duration":7,"radius":650,"AbilityCooldown":30,"AbilityManaCost":150},"keeper_of_the_light_illuminate":{"total_damage":[185,290,395,500],"range":1550,"AbilityCooldown":13,"AbilityManaCost":[100,125,150,175]},"keeper_of_the_light_blinding_light":{"damage":[90,140,190,240],"duration":4,"AbilityCooldown":[24,21,18,15],"AbilityManaCost":[120,130,140,150]},"keeper_of_the_light_chakra_magic":{"mana_restore":[125,200,275,350],"cooldown_reduction":[2.5,3.5,4.5,5.5],"AbilityCooldown":[24,20,16,12]},"keeper_of_the_light_spirit_form":{"duration":[30,35,40],"cast_range":[100,150,200],"illuminate_heal":60,"AbilityCooldown":[60,50,40],"AbilityManaCost":[75,125,175]},"keeper_of_the_light_will_o_wisp":{"wisp_damage":85},"keeper_of_the_light_bright_speed_dc":{"movement_speed_bonus":1},"windrunner_tailwind_dc":{"duration":2.5,"movespeed_bonus":35,"max_movespeed":600},"windrunner_shackleshot_dc":{"stun_duration":[1.75,2.25,2.75,3.25],"AbilityCooldown":[13,12,11,10],"AbilityManaCost":[70,80,90,100],"damage":[75,125,175,225]},"windrunner_powershot_dc":{"powershot_damage":[170,270,370,470],"arrow_width":[125,125,125,125],"slow":[22,28,34,40],"slow_duration":3,"AbilityCooldown":[11,10,9,8],"AbilityManaCost":[90,100,110,120]},"windrunner_windrun_dc":{"movespeed_bonus_pct":50,"AbilityDuration":[3,4,5,6],"AbilityCooldown":[14,13,12,11],"AbilityManaCost":50},"windrunner_focusfire_dc":{"focusfire_damage_reduction":-25,"AbilityDuration":[16,16,16],"AbilityCooldown":[60,50,40],"AbilityManaCost":[75,100,125]},"mars_spear_dc":{"damage":[100,175,250,325],"stun_duration":[1.3,1.6,1.9,2.2],"spear_width":125,"AbilityCooldown":[14,13,12,11],"AbilityManaCost":[90,100,110,120],"max_impale_captains":2},"mars_gods_rebuke_dc":{"crit_mult":[160,200,240,280],"bonus_damage_vs_heroes":[50,100,150,200],"AbilityCooldown":[14,12,10,8],"AbilityManaCost":90},"mars_bulwark_dc":{"physical_damage_reduction":[20,30,40,50],"physical_damage_reduction_side":[20,25,30,35],"redirect_speed_penatly":18,"bonus_armor":0},"mars_dauntless_dc":{"regen_pct_per_unit":1,"regen_pct_per_captain":7.5,"regen_pct_per_boss":25},"mars_arena_of_blood_dc":{"spear_damage":[80,170,260],"health_regen":[80,120,160],"AbilityCooldown":[55,50,45],"AbilityManaCost":[150,200,250],"arena_kill_buff_damage_pct":0,"arena_kill_buff_heal_pct":0},"dawnbreaker_fire_wreath":{"swipe_damage":[20,35,50,65],"smash_damage":[20,35,50,65],"swipe_radius":300,"smash_radius":300,"smash_stun_duration":[0.6,0.8,1,1.2],"AbilityCooldown":[17,15,13,11],"AbilityManaCost":90},"dawnbreaker_celestial_hammer":{"hammer_damage":[50,80,110,140],"burn_damage":[20,30,40,50],"flare_debuff_duration":[2.5,3,3.5,4],"range":[700,900,1100,1300],"flare_radius":200,"AbilityCooldown":[18,16,14,12],"AbilityManaCost":[80,90,100,110]},"dawnbreaker_luminosity_dc":{"heal_pct":[18,20,23,25],"heal_pct_from_units":[9,10,12,13],"heal_radius":650,"bonus_damage":[125,150,175,200]},"dawnbreaker_break_of_dawn_dc":{"dmg_pct_per_stack":0.5},"dawnbreaker_solar_guardian":{"base_heal":[45,70,95],"base_damage":[30,50,70],"radius":500,"land_stun_duration":[1.2,1.4,1.6],"land_damage":[130,160,190],"AbilityCooldown":[60,50,40],"AbilityManaCost":[125,175,225]},"bex_cosmic_horrors":{"impact_damage":[50,75,100,125],"impact_radius":275,"root_duration":[1,1.5,2,2.5],"horror_health":[110,160,210,260],"horror_damage_tooltip":[18,24,30,36],"horror_damage_min":[16,22,28,34],"horror_damage_max":[20,26,32,38],"horror_speed":[350,360,370,380],"AbilityCooldown":16,"AbilityManaCost":[90,110,130,150]},"bex_eldritch_grasp":{"damage_per_second":[10,15,20,25],"pull_damage":[60,90,120,150],"tentacle_range":[425,475,525,575],"latch_range":[650,700,750,800],"slow_pct":[25,30,35,40],"pull_break_distance":425,"AbilityCooldown":[26,22,18,14],"AbilityManaCost":[80,90,100,110]},"bex_shriek":{"damage":[10,20,30,40],"projectile_count":20,"projectile_width_end":300,"radial_blast_radius":550,"AbilityCooldown":[21,18,15,12],"AbilityManaCost":[100,110,120,130]},"bex_howling_mass":{"duration":[12,13,14],"shield_base":[600,1200,1800],"damage_per_second":[100,140,180],"damage_radius":250,"AbilityCooldown":[75,65,55],"AbilityManaCost":[200,275,350],"horror_release_threshold":275},"bex_engorge":{"engorge_damage":[150,225,300],"AbilityCooldown":35,"AbilityManaCost":100},"bex_madness":{"bonus_magic_damage":20,"absolute_no_cc_damage":100},"bex_tendril":{"damage":350,"attack_rate_tooltip":1.5,"attack_range":800,"slow_duration":0.25},"item_dark_carnival_relic_eldwurms_heart":{"duration":15,"ranged_splash_radius":275,"ranged_splash_damage_pct":35},"item_dark_carnival_relic_oyo_malt_draught":{"health_threshold":25,"status_resist":20,"max_hp_regen":2,"max_speed":25},"item_dark_carnival_relic_moon_glaive":{"bounces":3,"damage_reduction_percent":50,"range":500},"item_dark_carnival_relic_strygwyrs_tooth":{"max_health_on_kill":1,"blood_rite_damage":150,"AbilityCooldown":10},"item_dark_carnival_relic_tether":{"movespeed":8,"tether_heal_amp":40,"tether_mana_amp":40,"max_tethers":1,"auto_tether_radius":600,"radius":1000},"item_dark_carnival_relic_gummy_vitamin":{"zombie_count":1,"zombie_duration":4,"zombie_damage":20,"zombie_damage_strength_pct":10},"item_dark_carnival_relic_aggrons_lucky_tibia":{"refresh_pct":25},"item_dark_carnival_relic_side_gunner":{"num_sidegunners":1,"sidegunner_fire_rate":1.5},"item_dark_carnival_relic_clasureme_cloak":{"dodge_chance_pct":20,"speed_duration":1.5,"movement_speed":1000},"item_dark_carnival_relic_gorgons_gem":{"mana_leech_from_spells":15},"item_dark_carnival_relic_spectral_prowlers":{"bonus_movement_speed_pct":20,"damage_per_second":20,"damage_agility_pct":50},"item_dark_carnival_relic_stormcrafters_armor":{"invulnerability_duration":0.4,"bonus_knockback_distance":50,"damage_pct":100,"int_damage_pct":300},"item_dark_carnival_relic_trample_hooves":{"attack_reduction":60,"radius":300,"step_distance":350},"item_dark_carnival_relic_gatling_core":{"attack_speed_per_stack":20,"max_stacks":10},"item_dark_carnival_relic_chaotic_sacrifice":{"golem_hp":500,"golem_health_regen":5,"golem_dmg":50,"golem_armor":8},"item_dark_carnival_relic_goblins_greed":{"min_bonus_gold":2,"max_bonus_gold":5},"item_dark_carnival_relic_admirals_cutlass":{"damage_bonus":35,"cleave_damage":150,"cleave_distance":775,"cleave_ending_width":550},"item_dark_carnival_relic_wild_raptors":{"hawk_count":2,"dive_damage":5,"dive_damage_strength_pct":75},"item_dark_carnival_relic_holy_persuasion":{"bonus_health":25,"bonus_move_speed":20,"duration":10},"item_dark_carnival_relic_overload":{"max_mana_pct_damage":10,"overload_aoe":300,"charges_per_cast":3},"item_dark_carnival_relic_mark":{"base_crit_pct":175,"stun_duration":0.6,"splash_radius":250},"item_dark_carnival_relic_healing_hammer":{"heal_percent":75,"bonus_pure_damage_pct":20},"item_dark_carnival_relic_tailwind":{"movespeed_bonus":6,"evasion_per_stack":3,"duration":6},"item_dark_carnival_relic_kazurai_katana":{"katana_bleed_attack_damage_pct":4},"item_dark_carnival_relic_frostbite_skull":{"slow_pct":3,"duration":4,"base_damage":10,"int_damage_pct":10},"item_dark_carnival_relic_veil_of_avernus":{"health_to_barrier_pct":20,"AbilityCooldown":22,"explosion_damage_pct":80,"explosion_radius":675},"item_dark_carnival_relic_nishai_totem":{"stun_duration":1.1,"aftershock_damage":90,"body_damage":100,"body_str_damage_pct":50},"item_dark_carnival_relic_old_pebble":{"bonus_armor":1,"move_speed":4,"bonus_damage":20},"item_dark_carnival_relic_supernova":{"burn_damage_per_second":40,"stun_duration":1.5,"egg_attacks":8},"item_dark_carnival_relic_shopkeepers_favor":{"free_rerolls":2},"item_dark_carnival_relic_dark_rift_scythe":{"distance_per_kill":35,"stack_duration":8,"cleave_damage_pct":40},"item_dark_carnival_relic_jaw_of_the_vile":{"lifesteal_pct":18,"health_per_captain_kill":10,"health_per_creep_kills":1},"item_dark_carnival_relic_tag_team":{"movement_slow_pct":10,"kick_crit_pct":150,"physical_damage_amp_pct":10,"attack_speed_slow":40},"item_dark_carnival_relic_purification":{"heal_to_damage_pct":75,"radius":450},"item_dark_carnival_relic_arcane_bolt":{"base_damage":25,"int_damage_pct":150,"AbilityCooldown":1.2},"item_dark_carnival_relic_lightning_hands":{"base_damage":10,"int_damage_pct":50,"proc_chance_pct":50,"jump_count":6,"radius":450},"item_dark_carnival_relic_berserkers_blood":{"burn_damage_per_stack":12,"health_regen_per_strength_pct":4},"item_dark_carnival_relic_blade_dance":{"crit_chance":15,"agility_crit_multiplier":1,"swiftslash_attack_speed":50,"AbilityCooldown":15},"item_dark_carnival_relic_bone_guard":{"warrior_health":200,"warrior_damage":30,"archer_health":150,"archer_damage":25},"item_dark_carnival_relic_seed_repeater":{"acorn_shot_chance_pct":24},"item_dark_carnival_relic_sea_legs":{"torrent_power_pct":60},"item_dark_carnival_relic_captains_wheel":{"torrent_storm_duration":3},"item_dark_carnival_relic_claddish_cutlass":{"bonus_pct_per_stack":4,"max_stacks":10},"item_dark_carnival_relic_tiny_boat":{"boat_factor_pct":20},"item_dark_carnival_relic_bandits_net":{"tree_duration":9,"pulse_interval":3},"item_dark_carnival_relic_conifer_caltrops":{"tree_distance":400,"acorn_bounce_pct":25},"item_dark_carnival_relic_squirrel_scope":{"spell_amp_per_captain":1,"max_spell_amp_per_round":5},"item_dark_carnival_relic_frosty_locket":{"nova_damage_pct":50},"item_dark_carnival_relic_miniature_igloo":{"bonus_duration":1,"heal_pct":50,"counter_duration_pct":50},"item_dark_carnival_relic_pyrebrand":{"burn_regen_pct":100,"max_health_regen_pct":1},"item_dark_carnival_relic_bronze_legion_emblem":{"odds_factor_pct":25,"AbilityCooldown":3},"item_dark_carnival_relic_stonehall_gauntlet":{"courage_chance_pct":25},"item_dark_carnival_relic_chilling_cane":{"bonus_damage_pct":20,"bonus_manacost_pct":20},"item_dark_carnival_relic_commanders_warhorn":{"trooper_count":3},"item_dark_carnival_relic_arctic_coat":{"cast_range":800,"center_move_speed":400},"item_dark_carnival_relic_counter_helix":{"damage_pct":50,"radius":275},"item_dark_carnival_relic_sun_beam":{"beam_duration":3,"damage_per_second":60,"heal_per_second":30,"str_damage_pct":100,"str_heal_pct":50},"item_dark_carnival_relic_caustic_finale":{"explosion_pct":20,"radius":400},"item_dark_carnival_relic_runic_infusion":{"AbilityCooldown":50,"rune_effectiveness":100},"item_dark_carnival_relic_curiosity":{"curiosity_modifier_amp":0.5,"curiosity_aoe_bonus":2,"curiosity_per_cast":1,"curiosity_per_captain_kill":1},"item_dark_carnival_relic_kraken_shell":{"damage_block":20,"damage_cleanse":600,"fish_damage_block":2,"fish_attack_range":5},"item_dark_carnival_relic_bristleback":{"side_damage_reduction":10,"back_damage_reduction":25,"quill_base_damage":40,"quill_stack_damage":15},"item_dark_carnival_relic_proximity_mine":{"mine_damage":200,"magic_resist_reduction":10,"distance_per_mine":1000},"item_dark_carnival_relic_deploy_turrets":{"turret_count":2,"turret_duration":9,"missile_damage":40,"missile_spawn_interval":1},"item_dark_carnival_relic_damathryx_belt":{"heal_amount":1},"item_dark_carnival_relic_quantum_knuckles":{"int_per_enemy":3,"cleave_pct":30},"item_dark_carnival_relic_ishkafels_kaleidoscope":{"movement_slow_pct":20},"item_dark_carnival_relic_pocket_mirror":{"illusion_duration":12},"item_dark_carnival_relic_rocket_rig":{"bonus_duration":1},"item_dark_carnival_relic_aviators_radio":{"call_down_power_pct":60},"item_dark_carnival_relic_napalm_array":{"attack_damage_pct":40,"trail_duration":4,"napalm_volleys":1},"item_dark_carnival_relic_wingmans_badge":{"wingman_count":2},"item_dark_carnival_relic_dancing_dragon":{"bonus_cast_range":100,"light_strike_array_pct":50},"item_dark_carnival_relic_brightest_core":{"projectile_count":5},"item_dark_carnival_relic_smoldering_soul":{"burn_power_pct_per_stack":3},"item_dark_carnival_relic_splintered_bolt":{"additional_targets":2},"item_dark_carnival_relic_adepts_talon":{"lifesteal_pct":50},"item_dark_carnival_relic_lifeline_chain":{"barrier_pct":100,"barrier_duration":10},"item_dark_carnival_relic_kraws_old_faithful":{"lifesteal_pct":100,"image_radius_pct":25},"item_dark_carnival_relic_resonant_uchigatana":{"katana_radius":10},"item_dark_carnival_relic_shadowhawks_charm":{"cooldown_reduction":3,"invis_duration":3},"item_dark_carnival_relic_warped_saw":{"shredder_twisted_chakram.min_target_distance":600,"shredder_twisted_chakram.max_target_distance":600,"shredder_twisted_chakram.max_throw_duration":0.5},"item_dark_carnival_relic_barbed_plate":{"damage_pct":50},"item_dark_carnival_relic_whirlwind_rig":{"whirling_death_pct":40},"item_dark_carnival_relic_revenant_charm":{"base_attack_time":2.25},"item_dark_carnival_relic_deadeye_flintlocks":{"bounce_strength_pct":50},"item_dark_carnival_relic_restless_round":{"revenant_duration":4,"revenant_hits":1},"item_dark_carnival_relic_veilwalkers_shroud":{"captain_kill_extension":2,"kill_extension":0.1},"item_dark_carnival_relic_medic_spring":{"heal_pct":50,"bonus_cast_range":400},"item_dark_carnival_relic_spare_coil":{"attack_rate":1},"item_dark_carnival_relic_cluster_charge":{"extra_bombs":2},"item_dark_carnival_relic_bombastic_ordnance":{"aoe_pct":100},"item_dark_carnival_relic_drum_magazine":{"attack_speed_per_attack":50},"item_dark_carnival_relic_sawed_off_barrel":{"headshot_multiplier":10,"distance":600},"item_dark_carnival_relic_training_scope":{"captain_agility_gain":3,"cone_damage_pct":60,"captain_damage_gain":30,"cast_point_reduction_pct":5},"item_dark_carnival_relic_flak_bombs":{"damage_pct":50,"stun_duration":1},"item_dark_carnival_relic_spread_shooter":{"extra_targets":2},"item_dark_carnival_relic_sugarsnaps":{"bonus_movement_speed":40,"duration":2},"item_dark_carnival_relic_autocannon":{"AbilityCooldown":1},"item_dark_carnival_relic_dragon_shells":{"bonus_charges":2},"item_dark_carnival_relic_dimensional_blade":{"cleave_distance":700,"cleave_ending_width":500,"cleave_attacks":3},"item_dark_carnival_relic_rift_aid_kit":{"heal_pct":50},"item_dark_carnival_relic_reverberating_gloves":{"attack_speed_pct":50},"item_dark_carnival_relic_aether_echoes":{"remnant_effectiveness_pct":70},"item_dark_carnival_relic_bottomless_gullet":{"strength_per_kill":0.5,"barrier_strength_multiplier":5},"item_dark_carnival_relic_frogling_flippers":{"damage_pct_per_strength_step":1},"item_dark_carnival_relic_swan_song_score":{"explosion_pct":50},"item_dark_carnival_relic_stomping_metronome":{"frogstomp_damage_pct":30},"item_dark_carnival_relic_starcallers_sight":{"cast_range":800,"max_channel_time":4},"item_dark_carnival_relic_moonlit_fletching":{"damage_per_kill_pct":3},"item_dark_carnival_relic_moonstrider_saddle":{"magic_resistance":20},"item_dark_carnival_relic_sunburst_quiver":{"quiver_bonus_pct":50},"item_dark_carnival_relic_miasma_fang":{"magic_resist_reduction":15,"AbilityCooldown":5},"item_dark_carnival_relic_serpent_locket":{"burst_damage_pct":40,"dispel_count":1},"item_dark_carnival_relic_nesting_urn":{"health_pct":85,"damage_pct":85},"item_dark_carnival_relic_spiteblood_gland":{"plague_damage_pct":50,"health_loss_pct":30},"item_dark_carnival_relic_trick_hatchets":{"radius_bonus_pct":0,"axe_count":1,"AbilityCooldown":3},"item_dark_carnival_relic_berserkers_kit":{"rage_effect_pct":50},"item_dark_carnival_relic_rage_band":{"rage_attack_damage_pct":50},"item_dark_carnival_relic_hypnotic_salts":{"duration_per_kill":0.1,"duration_per_captain_kill":2},"item_dark_carnival_relic_raging_rotor":{"frenzy_duration":3},"item_dark_carnival_relic_red_mist_war_drum":{"active_duration":7,"armor_per_taunt":0.5},"item_dark_carnival_relic_executioners_whetstone":{"damage_per_creep":20},"item_dark_carnival_relic_bloody_stew":{"ally_heal_pct":50,"ally_heal_radius":600},"item_dark_carnival_relic_fatal_bonds":{"damage_share_pct":15,"bond_duration":8},"item_dark_carnival_relic_wisp_spirits":{"spirit_count":3,"explosion_damage":125,"explosion_damage_attributes_pct":20},"item_dark_carnival_relic_juxtapose":{"max_illusions":6,"proc_chance_pct":40,"illusion_damage_out_pct":-60,"tooltip_illusion_damage":40},"item_dark_carnival_relic_unicycle":{"damage":200,"max_speed":750},"item_dark_carnival_relic_shukuchi":{"damage":150,"duration":4},"item_dark_carnival_relic_whirling_death":{"whirling_damage":100,"tree_damage_scale":16,"armor_per_stack":1,"hp_regen_per_stack":0.5},"item_dark_carnival_relic_healing_ward":{"heal_pct":4,"aura_radius":400},"item_dark_carnival_relic_shadow_wave":{"damage":125,"armor_change":4,"max_targets":5},"item_dark_carnival_relic_death_ward":{"damage":75,"max_bounces":6,"ward_duration":7},"item_dark_carnival_relic_froglings":{"burst_damage":30,"movespeed_bonus_burst":12,"heal_burst":40},"item_dark_carnival_relic_fire_remnant":{"remnant_primary_pct":500,"immolation_primary_pct":50},"item_dark_carnival_relic_porters_gauntlets":{"grab_radius":250,"bonus_throw_range":600,"damage_per_thrown_enemy":20},"item_dark_carnival_relic_springstep_boots":{"fury_effectiveness_pct":50,"unleash_extend_duration":3},"item_dark_carnival_relic_royal_escort_sash":{"barrier_multiplier":175},"item_dark_carnival_relic_tempest_wraps":{"pulse_cooldown_reduction":2},"item_dark_carnival_relic_flux_repulsor":{"push_damage_multiplier":2,"bonus_knockback_radius":75},"item_dark_carnival_relic_double_bubble":{"bonus_damage":50,"bonus_attack_range":50},"item_dark_carnival_relic_blastfire_wraith":{"spark_damage_pct":100},"item_dark_carnival_relic_attunement_core":{"additional_duration":6,"arc_warden_tempest_double_dc.AbilityCooldown":[55,50,45]},"item_dark_carnival_relic_dezun_charm":{"barrier_per_weave_stack":10},"item_dark_carnival_relic_gravediggers_cloak":{"max_health_heal_pct":1},"item_dark_carnival_relic_hexbloom_orchid":{"trigger_chance":25},"item_dark_carnival_relic_nothl_sigil":{"soul_attack_speed":50,"soul_lifesteal_pct":20},"item_dark_carnival_relic_frenzied_whistle":{"max_charges":2},"item_dark_carnival_relic_imperators_regalia":{"bash_effectiveness_pct":50},"item_dark_carnival_relic_heavy_dice":{"rebash_chance_pct":60},"item_dark_carnival_relic_planeshifting_gauntlets":{"bonus_attack_speed":75},"item_dark_carnival_relic_rampage_paws":{"AbilityCooldown":1},"item_dark_carnival_relic_bear_scouts_sash":{"cub_swipes_modifier":35},"item_dark_carnival_relic_dirty_claws":{"stacks_applied":1,"spell_lifesteal_pct":30},"item_dark_carnival_relic_sharp_shredders":{"base_stacks":1},"item_dark_carnival_relic_frostbound_compass":{"icicle_damage_pct":100,"icicle_distance":800,"ice_wall_damage_pct":50},"item_dark_carnival_relic_resounding_gong":{"confusion_duration_pct":150,"confusion_attack_speed":100,"confusion_damage_pct":25},"item_dark_carnival_relic_emberfall_gauntlets":{"attack_damage_pct":100,"bonus_burn_duration":0,"bonus_alacrity_duration":3},"item_dark_carnival_relic_meteoric_lodestone":{"bonus_meteors":2},"item_dark_carnival_relic_solar_mirror":{"sun_strike_bonus_radius":200,"meteor_burn_pct":100},"item_dark_carnival_relic_wheel_of_fortune":{"crit_multiplier":400},"item_dark_carnival_relic_fatespinners_threads":{"reflect_damage_pct":300},"item_dark_carnival_relic_pyromancers_flint":{"efficacy_pct":90},"item_dark_carnival_relic_false_prophets_manuscripts":{"bonus_damage_amp_pct":20},"item_dark_carnival_relic_celestial_saddle":{"solar_bind_duration":4,"move_speed_duration":4},"item_dark_carnival_relic_sanctified_shroud":{"barrier_pct":75},"item_dark_carnival_relic_prayer_beads":{"additional_heroes":1},"item_dark_carnival_relic_wizards_staff":{"empower_pct":50,"empower_duration":6},"item_dark_carnival_relic_sunbreeze_twine":{"buff_duration":8},"item_dark_carnival_relic_behemoths_sinew":{"damage_per_marked_kill":8},"item_dark_carnival_relic_bladed_fletchettes":{"attack_damage_pct":70},"item_dark_carnival_relic_scattering_prism":{"attacks_per_second":[10,11,12]},"item_dark_carnival_relic_boomstick":{"explosion_damage_pct":150},"item_dark_carnival_relic_total_rebuke":{"bonus_radius":0},"item_dark_carnival_relic_legion_standard":{"scepter_bonus_damage":75},"item_dark_carnival_relic_colosseum":{"bonus_duration":0},"item_dark_carnival_relic_gleaming_hammer":{"solar_guardian_pct":40},"item_dark_carnival_relic_sunward_armor":{"counter_chance":17},"item_dark_carnival_relic_pulsar_explosion":{"hammer_count":8,"break_of_dawn_duration":8},"item_dark_carnival_relic_solar_battery":{"duration":5,"attack_speed":100},"item_dark_carnival_relic_bloated_bilesac":{"impact_pct":100,"slow_duration":0.2},"item_dark_carnival_relic_fertile_wraps":{"spawn_chance":50},"item_dark_carnival_relic_curse_whistle":{"lifesteal_pct":40},"item_dark_carnival_relic_engorgers_orb":{"aoe_per_kill":1}};
const reductions=new Set(["gyrocopter_side_gunner_spawn_ability_dc.sidegunner_fire_rate","bex_howling_mass.horror_release_threshold","bex_tendril.attack_rate_tooltip","item_dark_carnival_relic_moon_glaive.damage_reduction_percent","item_dark_carnival_relic_side_gunner.sidegunner_fire_rate","item_dark_carnival_relic_trample_hooves.step_distance","item_dark_carnival_relic_bandits_net.pulse_interval","item_dark_carnival_relic_conifer_caltrops.tree_distance","item_dark_carnival_relic_chilling_cane.bonus_manacost_pct","item_dark_carnival_relic_kraken_shell.damage_cleanse","item_dark_carnival_relic_proximity_mine.distance_per_mine","item_dark_carnival_relic_deploy_turrets.missile_spawn_interval","item_dark_carnival_relic_revenant_charm.base_attack_time","item_dark_carnival_relic_spare_coil.attack_rate"]);
// Axe event fields from dark_carnival/scripts/npc/npc_abilities_custom.txt (trigger_attacks is the raw counter).
// Normal levels only. Invoker's ninth scaling entry is beyond the normal orb cap.
// https://dotaantiques.com/augments/{quas,wex,exort,amphibian-rhapsody}
function normalMax(key){
 if(key==='largo_amphibian_rhapsody')return 3;
 const length=Math.max(0,...Object.values(abilityBases[key]||{}).map(v=>Array.isArray(v)?v.length:0));
 if(/^invoker_(quas|wex|exort)$/.test(key)||key.startsWith('invoker_')&&length===9)return 8;
 return length;
}
// Keep the level-only projection independent of item and direct stat bonuses.
function levelImpact(key,level,end){
 const labels={
  damage:key==='axe_counter_helix_dc'?t('Pure damage per spin','Dano puro por rotação'):t('Damage','Dano'),
  attacks_to_helix:t('Attacks per spin','Ataques por rotação'),
  AbilityCooldown:'Cooldown',AbilityManaCost:t('Mana cost','Custo de mana'),AbilityCastRange:t('Cast range','Alcance'),
  AbilityChargeRestoreTime:t('Recharge time','Tempo de recarga'),duration:t('Duration','Duração'),
  bonus_armor:t('Bonus armor','Armadura extra'),self_attack_speed:t('Attack speed','Velocidade de ataque'),
  heal_per_second:t('Heal per second','Cura por segundo'),lifesteal_percent:'Lifesteal'
 };
 const fmt=n=>Number(n.toFixed(4)).toLocaleString(document.documentElement.lang,{maximumFractionDigits:4});
 const rows=[],unknown=[];
 for(const [stat,values] of Object.entries(abilityBases[key]||{})){
  if(!Array.isArray(values)||values.length<level||!values.every(Number.isFinite)||new Set(values).size===1)continue;
  const label=labels[stat]||human(stat).replace(/ (pct|percent)$/i,'');
  const base=values[level-1],step=values[1]-values[0];
  const linear=level>=3&&values.slice(0,level).every((x,i)=>Math.abs(x-values[0]-i*step)<1e-6);
  const estimate=base+(end-level)*step;
  // Avoid invented caps, non-linear series, zero attack counts and negative timers.
  if(!linear||!Number.isFinite(estimate)||estimate<=0||stat==='attacks_to_helix'||/chance|reduction|resistance/i.test(stat)&&estimate>100){
   unknown.push(E(label));continue;
  }
  const unit=/Cooldown|RestoreTime|duration|interval/.test(stat)?'s':/(_pct|_percent|_chance)$/.test(stat)?'%':'';
  const delta=estimate-base;
  rows.push('<div class="bp-impact-line"><div>'+E(label)+'</div><div>'+fmt(base)+unit+' → <strong>≈ '+fmt(estimate)+unit+'</strong><small>'+(delta>0?'+':'')+fmt(delta)+unit+'</small></div></div>');
 }
 const note=rows.length?t('Estimate if normal scaling continues.','Estimativa se a progressão normal se mantiver.'):'';
 const missing=unknown.length?t('Unconfirmed: ','Por confirmar: ')+unknown.join(', '):!rows.length?t('No verified scaling beyond the normal maximum.','Sem dados confirmados acima do máximo normal.'):'';
 return '<div class="bp-level-impact"><b>'+t('Extra levels only','Só níveis extra')+'</b>'+(note?'<p>'+note+'</p>':'')+rows.join('')+(missing?'<p>'+missing+'</p>':'')+'</div>';
}
// Skill and souvenir augments are standalone picks. Item sockets only affect items.
 function impactPanel(impact){
  const blocks=[...impact.values()].filter(x=>x.lines.length||x.levelLine);
  if(!blocks.length)return '';
  function render(souvenir){
   const list=blocks.filter(x=>x.souvenir===souvenir);
   if(!list.length)return '';
   return '<div class="bp-impact-group"><h4>'+(souvenir?'Souvenirs':t('Skills','Habilidades'))+'</h4><div class="bp-impact-grid">'+
    list.map(x=>'<article><div class="bp-impact-name">'+x.art+'<b>'+E(x.name)+'</b>'+
     (x.level?'<small>'+t('Max Lv. ','Nív. máx. ')+x.level+'</small>':'')+'</div>'+(x.levelLine||'')+(x.levelDetails||'')+
     (x.levelLine&&x.lines.length?'<div class="bp-direct-impact">'+t('Other augments · normal base','Outros augments · base normal')+'</div>':'')+x.lines.join('')+'</article>').join('')+'</div></div>';
  }
  return '<section class="bp-impact"><h3>'+t('Skill impact & souvenirs','Impacto nas habilidades e souvenirs')+'</h3><p>'+
   t('Base → with augments · ≈ estimated','Base → com augments · ≈ estimativa')+'</p>'+render(false)+render(true)+'</section>';

 }
function stackEffects(copies,impact){
 const r=copies[0],skill=r.group===3,tiers=copies.map(x=>x.liveTier??chosenRank(x,x.id).i);
 const fmt=x=>Number(x.toFixed(4)).toLocaleString(document.documentElement.lang,{maximumFractionDigits:4});
 const signed=x=>(x>0?'+':'')+fmt(x);
 const gains=copies.map(()=>[]),summary=[];
 const names=r.name.split(' - ')[0].split('/');
 for(const [index,g] of r.groups.entries()){
  const key=g.id||'item_dark_carnival_relic_'+r.parent.slice(2);
  const target=r.parent||key;
  const name=r.parent?r.info:(names.length===r.groups.length?names[index].trim():human(key.replace(/_dc$/,'').replace(/^[^_]+_/,'')));
  const level=skill?normalMax(key):0;
  if(!impact.has(target))impact.set(target,{name,art:skill?skillArt(g):r.art,level,souvenir:!skill,lines:[]});
  const block=impact.get(target);
  for(const v of g.values){
   const stat=v.stat.split('.').pop(),levels=stat==='additional_levels';
   const values=tiers.map(i=>buildValue(v,i));
   const base=abilityBases[key]?.[v.stat];
   const start=levels?(level||undefined):Array.isArray(base)?base[Math.min(level||1,base.length)-1]:base;
   const reduction=['AbilityCooldown','AbilityManaCost','AbilityChargeRestoreTime'].includes(stat)||reductions.has(key+'.'+v.stat);
   const unit=/Cooldown|RestoreTime|duration|interval/.test(stat)?'s':/(_pct|_percent|_chance)$/.test(stat)?'%':'';
   const title=levels?t('Ability level','Nível da habilidade'):(({AbilityCooldown:'Cooldown',AbilityManaCost:t('Mana cost','Custo de mana'),AbilityChargeRestoreTime:t('Recharge time','Tempo de recarga'),int_damage_pct:t('Damage from INT','Dano por INT')})[stat]||statName(stat));
   const label=(r.groups.length>1?name+' · ':'')+title;
   const bonus=x=>signed(reduction?-x:x)+(reduction?'%':unit);
   const approx=tiers.includes(4)?'≈ ':'';
   values.forEach((x,i)=>{
    if(!Number.isFinite(x)||!x)return;
    const what=levels?(x===1?t('level','nível'):t('levels','níveis')):label;
    gains[i].push((tiers[i]===4?'≈ ':'')+bonus(x)+' '+E(what));
   });
   const sum=values.reduce((n,x)=>n+x,0);
   if(sum===0&&values.every(x=>x===0))continue;
   const valid=Number.isFinite(sum),known=Number.isFinite(start);
   const result=known&&valid?(reduction?Math.max(0,start*(1-sum/100)):start+sum):null;
   const delta=known&&valid?signed(result-start)+unit:'';
   const gain=valid?approx+bonus(sum):t('Unknown','Desconhecido');
   summary.push('<span class="bp-gain"><span>'+E(label)+'</span><b>'+gain+'</b>'+(reduction&&delta?'<small>'+delta+'</small>':'')+'</span>');
   const line='<div class="bp-impact-line" data-source="'+E(rootId(r.id))+'"><div>'+E(title)+'</div><div>'+
    (result===null?'<strong>'+gain+'</strong>':fmt(start)+unit+' → <strong>'+approx+fmt(result)+unit+'</strong><small>'+delta+'</small>')+'</div></div>';
   if(levels){
    block.levelLine=line;
    if(result!==null)block.levelDetails=levelImpact(key,level,result);
   }else block.lines.push(line);
  }
 }
 return {summary,gains};
}
function augmentEditor(r,bonuses){
 const tiers=availableRanks(r),tier=chosenRank(r,r.id).i;
 const remove=t('Remove augment','Remover augment')+' · '+r.name+' · '+buildRanks()[tier];
 return '<section class="bp-mod bp-skill-mod" data-mod="'+E(r.id)+'"><div class="bp-augment-line"><select data-config="tier" aria-label="'+E(r.name)+' · '+t('Rarity','Raridade')+'" data-rank="'+tier+'">'+tiers.map(x=>'<option data-rank="'+x.i+'" value="'+x.i+'" '+(x.i===tier?'selected':'')+'>'+rarityMarker[x.i]+' '+E(x.name)+'</option>').join('')+'</select>'+
  '<strong>'+bonuses.join(' · ')+'</strong><button type="button" data-remove="'+E(r.id)+'" title="'+E(remove)+'" aria-label="'+E(remove)+'">×</button></div></section>';
}

function socketState(r){
 const saved=plan().sockets?.[r.id],manual=saved?.count,custom=Number.isInteger(manual)&&manual>=0&&manual<=32;
 const count=custom?manual:r.slots;
 const choices=socketTypes.filter(x=>x.key==='stats'||x.key==='amp'||(r.active&&(x.key==='charge'||scalable[r.id]?.active))).flatMap(x=>x.values.flatMap((v,i)=>v?[{id:x.key+i,tier:i,type:x.key,amount:v,label:rarityMarker[i]+' '+x.label()+' · '+buildRanks()[i]+(i===4?' ≈ +':' +')+v+(x.key==='charge'?'':'%')}]:[]));
 const slots=Array.from({length:count},(_,i)=>{
  const v=saved?.slots?.[i];
  return choices.find(x=>x.id===v)?.id||'';
 });
 const label=custom?count+' '+t('manual','manual'):String(count);
 return {count,choices,slots,label,custom};
}
// Only Valve apply_stat_bonus / apply_active_bonus fields with known level-one bases.
// Source: dark_carnival/scripts/npc/npc_items_levels_override.txt, npc_items_custom.txt,
// Midway Wiki data/items.json. Keep per-use sequences (e.g. Avatar) distinct.
const scalable={"i:ultimate_scepter":{"stats":[["bonus_all_stats",10],["bonus_health",175],["bonus_mana",175]]},"i:aghanims_shard":{},"i:arcane_blink":{"active":[["blink_range",1400],["blink_range_clamp",1120],["heal_amount",250],["mana_amount",100]],"stats":[["bonus_intellect",25]]},"i:assault":{"stats":[["bonus_attack_speed",30],["bonus_armor",10],["aura_radius",1200],["aura_attack_speed",30],["aura_positive_armor",5],["aura_negative_armor",-5]]},"i:bfury":{"stats":[["bonus_damage",50],["bonus_health_regen",7.5],["bonus_mana_regen",2.75],["cleave_damage_percent",60],["cleave_damage_percent_creep",40],["quelling_bonus",10],["quelling_bonus_ranged",5],["cleave_starting_width",150],["cleave_ending_width",360],["cleave_distance",650],["upgraded_cleave_bonus",25],["upgraded_damage_bonus",15]]},"i:black_king_bar":{"stats":[["bonus_strength",10],["bonus_damage",24]],"active":[["spell_reduce",60],["duration",[9,8,7]]]},"i:bloodstone":{"stats":[["bonus_health",625],["bonus_mana",450],["bonus_intellect",15],["spell_lifesteal",20,1],["aura_spell_vulnerability",8],["aura_radius",1200]],"active":[["spell_lifesteal_while_active",70],["buff_duration",5]]},"i:bloodthorn":{"stats":[["bonus_intellect",25],["bonus_attack_speed",70],["bonus_mana_regen",4],["bonus_damage",20]],"active":[["silence_damage_percent",60],["spell_amp_debuff",35],["proc_damage_heroes",50],["proc_damage_creeps",20],["silence_duration",5],["duration",6]]},"i:boots_of_bearing":{"stats":[["aura_movement_speed",15],["aura_health_regen",2.5],["bonus_str",8],["bonus_movement_speed",65],["bonus_health_regen",18],["radius",1200]],"active":[["bonus_attack_speed_pct",50],["bonus_movement_speed_pct",15],["duration",6],["bonus_ms_duration",1.5],["heal_amount",400]]},"i:butterfly":{"stats":[["bonus_agility",30],["bonus_evasion",30,1],["bonus_attack_speed",30],["bonus_damage",30]]},"i:caduceus":{"stats":[["bonus_strength",8],["bonus_agility",8],["bonus_intellect",20],["bonus_health",175],["bonus_health_regen",6],["bonus_mana_regen",3],["bonus_spell_damage",175],["slow",40],["slow_duration",2],["bonus_heal",200],["haste",20],["haste_duration",2]],"active":[["push_length",600],["enemy_cast_range",850]]},"i:crellas_crozier":{"stats":[["bonus_all_stats",6],["bonus_health",450],["bonus_mana",450],["radius",900],["health_steal",30]],"active":[["active_radius",900],["movespeed_steal_pct",6],["active_health_steal",90],["duration",4],["stack_duration",2]]},"i:greater_crit":{"stats":[["bonus_damage",88],["crit_chance",30],["crit_multiplier",225]]},"i:ethereal_blade":{"stats":[["bonus_agility",25],["bonus_strength",25],["bonus_intellect",25]],"active":[["blast_movement_slow",-80],["blast_stat_multiplier",1],["blast_damage_base",50],["ethereal_damage_bonus",-30],["projectile_speed",1400],["duration",4],["duration_ally",4]]},"i:skadi":{"stats":[["bonus_all_stats",32],["cold_slow_melee",-20],["cold_attack_slow_melee",-25],["cold_slow_ranged",-40],["cold_attack_slow_ranged",-25],["restoration_reduction",50],["cold_duration",3]]},"i:gungir":{"stats":[["bonus_hp",450],["bonus_mana",200],["bonus_intellect",20],["bonus_aoe",60]],"active":[["radius",340],["duration",2],["active_damage",200],["travel_damage_radius",150]]},"i:guardian_greaves":{"stats":[["bonus_movement",55],["bonus_armor",5],["bonus_mana",150],["mana_regen",1],["aura_health_regen",2.5],["aura_mana_regen",1.5],["aura_radius",1200]],"active":[["replenish_health",325],["replenish_mana",200],["replenish_radius",1200]]},"i:harpoon":{"stats":[["bonus_damage",25],["bonus_strength",30],["bonus_agility",15],["base_attack_range_melee",25],["bonus_mana_regen",2.5],["movement_slow",100],["slow_duration",1]],"active":[["pull_distance_pct",35],["min_distance",100],["max_distance",1000],["cast_range_enemy",700],["push_length",600],["projectile_speed",2000],["pull_duration",0.3]]},"i:hurricane_pike":{"stats":[["bonus_intellect",15],["bonus_health",200],["bonus_agility",20],["bonus_strength",15],["base_attack_range",130],["bonus_attack_speed",100]],"active":[["push_length",600],["enemy_length",425],["cast_range_enemy",425],["max_attacks",5],["range_duration",5]]},"i:hydras_breath":{"stats":[["strength",15],["agility",30],["damage",25],["count",3],["secondary_target_range_bonus",150],["secondary_target_angle",120],["proc_chance",30],["proc_dmg_pct",75],["base_proc_dmg",20],["base_attack_range",150],["poison_base_damage",60],["poison_duration",3]]},"i:kaya_and_sange":{"stats":[["bonus_strength",16],["bonus_intellect",16],["slow_resistance",25,1],["mana_regen_multiplier",25,1],["spell_amp",10,1],["hp_regen_amp",20,1],["manacost_reduction",25,1]]},"i:manta":{"stats":[["bonus_strength",10],["bonus_agility",26],["bonus_intellect",10],["bonus_attack_speed",15],["bonus_movement_speed",6,1]],"active":[["images_count",2],["illusion_effectiveness",35],["illusion_duration",18],["invuln_duration",0.1],["vision_radius",1000]]},"i:mjollnir":{"stats":[["bonus_damage",25],["bonus_attack_speed",90],["chain_chance",25],["chain_damage",180],["chain_strikes",12],["chain_radius",650],["illusion_multiplier_pct",100]],"active":[["static_chance",20],["static_strikes",4],["static_damage",225],["static_primary_radius",600],["static_seconary_radius",900],["static_radius",900],["static_duration",12]]},"i:monkey_king_bar":{"stats":[["bonus_damage",55],["bonus_attack_speed",50],["bonus_chance",80],["bonus_chance_damage",70],["bonus_chance_damage_illu",30]]},"i:moon_shard":{"stats":[["bonus_attack_speed",140],["bonus_night_vision",400]],"active":[["consumed_bonus",60],["consumed_bonus_night_vision",200]]},"i:octarine_core":{"stats":[["bonus_health",450],["bonus_mana",450],["bonus_mana_regen",6],["bonus_cooldown",20,1]]},"i:overwhelming_blink":{"active":[["blink_range",1200],["blink_range_clamp",960],["radius",800],["movement_slow",35],["attack_slow",70],["damage_base",100],["damage_pct_instant",50],["damage_pct_over_time",100],["duration",4.5]],"stats":[["bonus_strength",25]]},"i:devastator":{"stats":[["bonus_intellect",40],["bonus_attack_speed",40],["bonus_armor",7],["bonus_mana_regen",1.5],["projectile_speed",300],["int_damage_multiplier",0.85],["slow",25],["active_mres_reduction",15],["slow_duration",4],["reduction_duration",4]]},"i:refresher":{"stats":[["bonus_health_regen",14],["bonus_mana_regen",7]]},"i:ristuls_devotion":{"stats":[["armor",8],["mana_regen",1],["armor_aura",2],["mana_regen_aura",1],["lifesteal_aura",20],["spell_lifesteal_aura",18],["damage_aura",18],["aura_radius",1200],["lifesteal_creeps_tooltip",12]]},"i:berserkers_sabatons":{"stats":[["bonus_movement_speed_ranged",45],["bonus_movement_speed_melee",55],["bonus_damage",40],["bonus_attack_speed",30],["bonus_armor",10],["bonus_health_regen",5]],"active":[["phase_movement_speed",20],["phase_movement_speed_range",10],["unholy_bonus_damage",40],["unholy_bonus_strength",30],["unholy_bonus_armor",5],["unholy_bonus_slow_resistance",40]]},"i:sange_and_yasha":{"stats":[["bonus_strength",16],["bonus_agility",16],["status_resistance",16,1],["bonus_attack_speed",20],["movement_speed_percent_bonus_melee",10],["movement_speed_percent_bonus",10,1],["hp_regen_amp",20,1],["slow_resistance",30,1]]},"i:satanic":{"stats":[["bonus_strength",25],["bonus_damage",25],["lifesteal_percent",25,1]],"active":[["unholy_lifesteal_percent",145],["unholy_duration",6]]},"i:shivas_guard":{"stats":[["bonus_armor",17],["bonus_aoe",60],["aura_radius",1200],["aura_attack_speed",-40]],"active":[["blast_damage",225],["blast_movement_speed",-30],["blast_radius",840],["blast_speed",400],["blast_debuff_duration",4]]},"i:starforge":{"stats":[["bonus_strength",24],["bonus_agility",24],["bonus_intellect",40],["spell_amp",6,1],["mana_regen_multiplier",20,1],["passive_debuff_duration",3],["slow_pct",15],["burn_per_second",60]],"active":[["burn_dps_units",60],["burn_slow",15],["burn_duration",6],["stun_duration",0.75],["impact_radius",400],["impact_damage_units",300],["building_damage_pct",75]]},"i:swift_blink":{"active":[["blink_range",1200],["blink_range_clamp",960],["bonus_agi_active",35],["duration",6]],"stats":[["bonus_agility",25],["bonus_movement",40]]},"i:wind_waker":{"stats":[["bonus_movement_speed",25],["bonus_mana_regen",3],["bonus_intellect",35]],"active":[["tornado_speed",300],["cyclone_duration",2.5],["tooltip_drop_damage",50]]},"i:yasha_and_kaya":{"stats":[["bonus_agility",16],["bonus_intellect",16],["bonus_attack_speed",20],["mana_regen_multiplier",25,1],["movement_speed_percent_bonus_melee",10],["movement_speed_percent_bonus",10,1],["spell_amp",10,1],["cast_speed_pct",25,1]]},"a:vambrace":{"stats":[["bonus_primary_stat",15],["bonus_secondary_stat",10],["bonus_health",175],["bonus_health_regen",3],["bonus_max_mana_percentage",10],["bonus_mana_regen",3],["bonus_armor",6],["bonus_attack_speed",20]]},"a:apex":{"stats":[["bonus_primary_stat",15],["bonus_secondary_stat",10],["bonus_health",175],["bonus_health_regen",3],["bonus_max_mana_percentage",10],["bonus_mana_regen",3],["bonus_armor",6],["bonus_attack_speed",20],["primary_stat",75],["primary_stat_universal",40]]},"a:treads":{"stats":[["bonus_movement_speed",70],["bonus_attack_speed",30],["bonus_all_stats",12],["bonus_selected_stat",30],["bonus_selected_health",275],["bonus_selected_health_regen",5],["bonus_selected_max_mana_percentage",12],["bonus_selected_mana_regen",5],["bonus_selected_armor",8],["bonus_selected_attack_speed",40]]},"a:prism":{"stats":[["bonus_all_stats",15],["bonus_cooldown",20,1],["bonus_health_regen",8],["bonus_mana_regen",4]]},"a:timeless":{"stats":[["bonus_health",225],["bonus_intellect",35],["spell_amp",15,1],["debuff_amp",15,1]]},"a:telescope":{"stats":[["bonus_mana",325],["bonus_mana_regen",4],["bonus_intellect",20],["bonus_agility",15],["bonus_strength",15],["self_cast_range",150],["attack_range",150],["cast_range",150],["aura_range",1200]]},"a:wand":{"stats":[["bonus_intellect",50],["spell_amp",10,1],["mana_regen_multiplier",20,1]],"active":[["bubble_heal_per_tick",130],["bubble_duration",3],["AbilityCastRange",700]]},"a:force":{"stats":[["bonus_movement_speed",115],["hp_regen",30],["bonus_health",175],["bonus_intellect",10],["bonus_mana",300],["bonus_mana_regen",2.5],["cast_range_bonus",200]],"active":[["push_length",750],["AbilityCastRange",750]]},"a:cloak":{"stats":[["bonus_armor",10],["bonus_move_speed",35],["bonus_magical_armor",25,1],["bonus_health",225],["bonus_mana",225]],"active":[["active_movement_speed",20],["target_armor",5.5],["target_attack_speed",60],["target_movement_speed",25],["barrier_block",550],["duration",7],["AbilityCastRange",800]]},"a:devil":{"stats":[["bonus_all_stats",11],["bonus_health",250],["bonus_mana",475],["cast_range_bonus",210],["cast_range_bonus_per_level",30]],"active":[["damage",900],["damage_per_level",100],["AbilityCastRange",640]]},"a:book":{"stats":[["bonus_strength",35],["bonus_intellect",45]],"active":[["summon_duration",65],["warrior_health_tooltip",1600],["warrior_damage_tooltip",134],["warrior_mana_break_tooltip",50],["explosion",800],["archer_health_tooltip",1300],["archer_damage_tooltip",131],["archer_move_speed",9]]},"a:armor":{"stats":[["bonus_all_stats",5],["bonus_health",250],["barrier_per_stack",120],["health_regen",15],["magic_resistance",30,1],["armor",5],["bonus_aoe_radius",1200],["bonus_aoe_armor",5],["bonus_aoe_mres",10]],"active":[["barrier_block",425],["barrier_block_creep",425],["active_reflection_pct",25],["barrier_duration",8],["barrier_radius",1200],["AbilityCastRange",1200]]},"a:giant":{"stats":[["bonus_strength",40],["bonus_health_regen",5],["pct_str_damage_per_second",100],["damage_radius",100]]},"a:minotaur":{"stats":[["bonus_strength",20],["slow_resistance",25,1],["bonus_health",350],["bonus_health_regen",6],["bonus_movement_speed",25]],"active":[["movement_speed",900],["stun_duration",1.5],["knockback_distance",150],["bash_radius",250],["vision_radius",400],["vision_duration",0.94],["movement_speed_damage_multiplier",25],["debuff_immune_duration",3]]},"a:havoc":{"stats":[["bonus_damage",35],["bonus_strength",35],["aoe_bonus",60]],"active":[["range",400],["slow",55],["slow_duration",3],["pull_distance",100],["nuke_base_dmg",195],["nuke_str_dmg",1.65],["knockback_duration",0.2]]},"a:paladin":{"stats":[["bonus_damage",45],["bonus_strength",20],["slow_resistance",30,1],["hp_regen_amp",15,1],["attack_lifesteal",20,1],["spell_lifesteal",10,1]]},"a:robe":{"stats":[["bonus_health",300],["bonus_health_regen",10],["bonus_armor",6],["block_damage_melee",75],["block_damage_ranged",50],["block_chance",60],["armor_aura_radius",1200],["bonus_damage",60],["evasion",25,1],["aura_damage",75],["aura_damage_illusions",35],["aura_radius",650]],"active":[["block_damage_active",70],["block_chance_active",100],["max_hp_pct",2],["duration",7],["bonus_aoe_radius",1200],["nuke_base_damage",200],["nuke_max_hp_pct",10],["AbilityCastRange",1200]]},"a:elven":{"stats":[["bonus_armor",6],["bonus_move_speed",30],["bonus_evasion",30,1],["bonus_attack_speed",60]]},"a:slippers":{"stats":[["bonus_movement_speed",65],["bonus_damage_melee",50],["bonus_damage_range",25],["bonus_armor",6],["lifesteal_percent",25,1],["bonus_evasion",20,1]],"active":[["phase_movement_speed",30],["phase_movement_speed_range",15],["berserk_bonus_attack_speed",110],["berserk_slow_resist_melee",30],["berserk_slow_resist",15],["sprint_duration",4],["AbilityCastRange",100]]},"a:penta":{"stats":[["damage",87],["bonus_armor",7],["melee_attack_range",100],["crit_multiplier",185],["maim_slow_movement",40],["maim_slow_attack",60],["maim_duration",3]]},"a:watcher":{"stats":[["bonus_damage",80],["corruption_armor",-8],["bonus_damage_per_kill",2],["max_damage",35],["bonus_armor",8],["bonus_regen",8],["corruption_duration",7]],"active":[["bonus_physical_damage",25],["cone_angle",60],["radius",800],["stone_duration",4],["AbilityCastRange",100]]},"a:prince":{"stats":[["bonus_health",200],["bonus_magical_armor",18,1],["bonus_health_regen",5.5],["bonus_mana_regen",4.3],["bonus_damage",26],["hex_duration",1.5],["cc_immune_damage",200],["burn_dps",35],["burn_duration",3],["spell_amp_debuff",40],["dps",35],["mage_slayer_duration",3]]},"a:khanda":{"stats":[["bonus_all_stats",6],["bonus_health_regen",5.5],["bonus_mana_regen",2.25],["bonus_damage",32],["bonus_spell_damage",150],["attack_damage_pct",60],["crit_chance",30],["crit_multiplier",200]]},"a:ballista":{"stats":[["bonus_attack_damage",15],["bonus_agility",15],["bonus_strength",10],["bonus_intellect",10],["attack_range_bonus",400],["active_bonus_attack_range",350],["certain_strike_damage",250],["knockback_distance",50],["bonus_damage",65],["knockback_duration",0.2]]},"a:vindicator":{"stats":[["bonus_damage",60],["bonus_attack_speed",30],["lifesteal_percent",22,1],["bonus_agility",20],["movement_speed_percent_bonus",9,1],["vengeance_bonus_damage",30],["vengeance_bonus_armor",20]],"active":[["berserk_bonus_attack_speed",100],["berserk_bonus_movement_speed_melee",12],["berserk_bonus_movement_speed",6],["berserk_slow_resist_melee",30],["berserk_slow_resist",15],["berserk_duration",6]]},"a:trident":{"stats":[["bonus_strength",30],["bonus_agility",30],["bonus_intellect",30],["bonus_damage",30],["status_resistance",30,1],["slow_resistance",30,1],["hp_regen_amp",30,1],["bonus_attack_speed",30],["movement_speed_percent_bonus",15,1],["spell_amp",15,1],["mana_regen_multiplier",30,1],["cast_speed_pct",30,1]]}};
function itemProjection(r,assigned){
 const summary=[];
 const values=scalable[r.id];
 if(!values||!assigned.some(Boolean))return summary;
 const fmt=v=>Number(v.toFixed(2)).toLocaleString(document.documentElement.lang,{maximumFractionDigits:2});
 const amplifiers=assigned.filter(x=>x?.type==='amp');
 const boost=amplifiers.length===1?1+amplifiers[0].amount/100:1;
 const total=k=>assigned.reduce((n,x)=>n+(x?.type===k?x.amount:0),0);
 for(const k of ['stats','active']){
  const extra=total(k)*boost;
  if(!extra)continue;
  const heading=k==='active'?t('Active ability','Habilidade ativa'):t('Stats & passives','Stats e passivas');
  summary.push('<span class="bp-gain"><span>'+heading+'</span><b>≈ +'+fmt(extra)+'%</b></span>');
  if(!values[k]){summary.push('<small>'+t('No scalable field confirmed','Sem valor escalável confirmado')+'</small>');continue}
  for(const [key,base,pct] of values[k]){
   const names={push_length:t('Push distance','Distância do empurrão'),AbilityCastRange:t('Cast range','Alcance de lançamento'),cast_range_bonus:t('Bonus cast range','Alcance adicional'),bonus_all_stats:t('All attributes','Todos os atributos'),bonus_intellect:t('Intelligence','Inteligência'),bonus_health:t('Health','Vida'),bonus_movement_speed:t('Move speed','Velocidade de movimento'),unholy_lifesteal_percent:t('Bonus lifesteal','Roubo de vida adicional'),spell_reduce:t('Magic resistance','Resistência mágica')};
   const label=names[key]||human(key.replace(/^bonus_/,'').replace(/_tooltip$/,'').replace(/_(percent|pct)$/,'')).replace(/\bhp\b/gi,'HP').replace(/\bao[eE]\b/gi,'AoE');
   const unit=pct||/(?:pct|percent|chance)$|^crit_multiplier$|^spell_reduce$/.test(key)?'%':/duration/.test(key)?'s':'';
   const show=f=>[base].flat().map(v=>fmt(v*f)+unit).join(' / ');
   summary.push('<span class="bp-item-line"><span>'+E(label)+'</span><span>'+show(1)+' → <b>'+show(1+extra/100)+'</b></span></span>');
  }
 }
 const charges=total('charge');
 if(charges)summary.push('<span class="bp-gain">'+t('Extra charge','Carga extra')+' <b>+'+charges+'</b></span>');
 return summary;
}
function sockets(r,open,rows){
 if(r.group>1||r.slots===0)return '';
 const {count,choices,slots,label,custom}=socketState(r);
 const id=E(r.id);
 const assigned=slots.map(v=>choices.find(c=>c.id===v));
 const amplifiers=assigned.filter(c=>c?.type==='amp');
 const preview=amplifiers.length===1?assigned.map((c,i)=>{
  if(!c||!['stats','active'].includes(c.type))return '';
  const boosted=Number((c.amount*(100+amplifiers[0].amount)/100).toFixed(2));
  return '<div>Socket '+(i+1)+' · +'+c.amount+'% → <b>+'+boosted+'%</b></div>';
 }).join(''):'';
 const hint=amplifiers.length?'<div class="bp-amplified"><b>'+E(t('Augment Amplifier','Amplificador de augments'))+'</b><small>'+t('Boosts other augments in this item.','Melhora os outros augments deste item.')+'</small>'+
  (amplifiers.length>1?'<small>'+t('Combined bonus not verified.','Bónus combinado por confirmar.')+'</small>':preview?'<small>'+t('Estimated bonuses','Bónus estimados')+'</small>'+preview:'')+'</div>':'';
 const summary=itemProjection(r,assigned);
 if(amplifiers.length===1)summary.push('<span class="bp-gain">Amplifier <b>+'+amplifiers[0].amount+'%</b></span>');
 if(amplifiers.length>1)summary.push('<small>'+t('Multiple amplifiers excluded','Vários amplificadores excluídos')+'</small>');
 return (summary.length?'<div class="bp-item-gains">'+summary.join('')+'</div>':'')+'<details class="bp-sockets" data-sockets="'+id+'" '+(open?'open':'')+'><summary>'+t('Item augments','Augments do item')+' · '+(count?slots.filter(Boolean).length+' / ':'')+label+'</summary>'+
 (r.group===0?'<details class="bp-adjust"><summary>'+t('Adjust sockets','Ajustar sockets')+' · '+t('Default','Base')+' '+r.slots+'</summary><label>'+t('Sockets shown in game','Sockets no jogo')+'<input data-cap="'+id+'" type="number" min="0" max="32" placeholder="'+r.slots+'" value="'+(custom?count:'')+'"></label><small>'+t('Clear to restore the catalog value.','Apaga o número para repor o valor do catálogo.')+'</small></details>':'')+
 slots.map((value,i)=>'<label><span>'+(i+1)+'</span><select data-rank="'+(value?value.slice(-1):'empty')+'" data-slot="'+i+'" aria-label="'+E(r.name)+' · Socket '+(i+1)+'"><option value="">'+t('Empty','Livre')+'</option>'+choices.map(c=>'<option data-rank="'+c.tier+'" value="'+c.id+'" '+(c.id===value?'selected':'')+'>'+E(c.label)+'</option>').join('')+'</select></label>').join('')+hint+'</details>';
}
function statName(s){
 const labels={AbilityCooldown:t('Cooldown reduction','Redução de cooldown'),AbilityManaCost:t('Mana cost reduction','Redução do custo de mana'),AbilityChargeRestoreTime:t('Charge recovery time reduction','Redução do tempo de recarga'),additional_levels:t('Extra ability levels','Níveis extra'),max_travel_distance:t('Extra travel distance','Distância adicional'),bonus_potency:t('Bonus item potency','Potência extra do item'),max_hp_regen:t('Maximum HP regeneration','Regeneração máxima de vida'),max_speed:t('Maximum speed','Velocidade máxima'),bounce_count:t('Extra bounces','Saltos extra'),AbilityCastRange:t('Cast range','Alcance da habilidade')};
 return labels[s]||human(s).replace(/\b(pct|percent)\b/gi,'%').replace(/\bhp\b/gi,'HP').replace(/\bnum\b/gi,'Number of').replace(/\bms\b/gi,'move speed');
}
function explain(v){
 const key=v.stat;
 const descriptions={
  max_travel_distance:t('Travel farther with each cast','Aumenta a distância percorrida'),
  bonus_potency:t('Increase item potency','Aumenta a potência dos itens'),
  AbilityCooldown:t('Reduce the wait between casts','Reduz a espera entre utilizações'),
  AbilityManaCost:t('Spend less mana per cast','Gasta menos mana por utilização'),
  AbilityChargeRestoreTime:t('Recover charges faster','Recupera cargas mais depressa'),
  additional_levels:t('Gain extra ability levels','Ganha níveis adicionais na habilidade'),
  max_speed:t('Raise the speed limit','Aumenta a velocidade máxima'),
  max_hp_regen:t('Raise maximum health regeneration','Aumenta a regeneração máxima de vida'),
  bounce_count:t('Bounce to additional targets','Salta para mais alvos'),
  max_charges:t('Store more charges','Permite guardar mais cargas'),
  pop_damage:t('Deal more damage on detonation','Causa mais dano ao explodir'),
  base_absorb_amount:t('Absorb more damage with the barrier','A barreira absorve mais dano'),
  absorb_per_hero_hit:t('Extra barrier per hero hit','Barreira extra por herói atingido'),
  absorb_per_unit_hit:t('Extra barrier per unit hit','Barreira extra por unidade atingida'),
  movement_slow_pct:t('Slow enemy movement (%)','Reduz a velocidade dos inimigos (%)'),
  damage:t('Deal additional damage','Causa dano adicional'),
  AbilityDamage:t('Deal extra ability damage','Causa mais dano com a habilidade'),
  duration:t('Extend the effect duration','Prolonga a duração do efeito'),
  heal:t('Restore more health','Recupera mais vida')
 };
 const start=v.tiers.findIndex(x=>Number(x)!==0);
 return (descriptions[key]||statName(key))+(start>0?' · '+t('From ','A partir de ')+rank()[start]:'');
}
const availableRanks=r=>buildRanks().map((name,i)=>({name:name+(i===4?' ≈':''),i})).filter(({i})=>r.groups.some(g=>g.values.some(v=>!!buildValue(v,i))));
function chosenRank(r,id){
 const ranks=availableRanks(r);
 return ranks.find(x=>x.i===plan().modifiers?.[id]?.tier)??ranks[0];
}
function comparison(a,ids=[],selected){
 const ranks=availableRanks(a),counts=[0,0,0,0,0];
 for(const id of ids){
  const tier=ranks.find(x=>x.i===plan().modifiers?.[id]?.tier)??ranks[0];
  if(tier)counts[tier.i]++;
 }
 let row=0;
 return '<div class="bp-compare">'+a.groups.map(g=>
 (a.groups.length>1?'<b>'+E(g.name)+'</b>':'')+
 g.values.map(v=>{
  const index=row++;
  return '<div class="bp-measure">'+E(explain(v))+'</div><div class="souv-ranks">'+buildRanks().map((name,i)=>{
   const value=buildValue(v,i),enabled=ranks.some(x=>x.i===i);
   const label=t('Select ','Selecionar ')+a.name+' · '+name+' · '+explain(v);
   const number=Number.isFinite(value)?(i===4&&v.tiers.length===4?'≈':'')+E(value):'—';
   return '<button type="button" class="souv-rank rank-'+i+'" aria-pressed="'+(selected===i)+'" data-add-tier="'+i+'" data-effect="'+index+'" data-count="'+counts[i]+'" '+(enabled?'':'disabled ')+
    'aria-label="'+E(enabled?label:name+' · '+t('Unavailable','Indisponível'))+' · '+number+' · ×'+counts[i]+'">'+
    '<small>'+E(name)+'</small><b>'+number+'</b><em>'+(counts[i]?'×'+counts[i]:enabled?(selected===i?'✓':''):'—')+'</em></button>';
  }).join('')+'</div>';
 }).join('')).join('')+'</div>';
}
const shopIndex=new Map(shop.items.map(([name,cost,slug])=>['i:'+slug,{name,cost,slug}]));
for(const {name,slug} of shopIndex.values())slugs[name]=slug;
window.midwayShopItem=id=>{
 const entry=shopIndex.get(id);if(!entry)return null;
 const {name,slug}=entry,[stats,active,passive]=shopDetails[slug];
 const details=effects(stats,[{kind:'active',text:active},{kind:'passive',text:passive}]);
 return {id,name,shop:true,details};
};
function shopRecipe(name){
 const recipe=shopComponents[name];
 if(!recipe)return '<div class="bp-effect">'+t('Buy directly','Compra direta')+'</div>';
 const rows=recipe.parts.map(part=>'<div>'+E(part)+' · '+gold(recipeTree({shop:true,id:'preview',name:part}).root.price)+'</div>');
 if(recipe.scroll)rows.push('<div>'+t('Recipe','Receita')+' · '+gold(recipe.scroll)+'</div>');
 return '<details><summary>'+t('Recipe','Receita')+'</summary>'+rows.join('')+'</details>';
}
function catalog(h,only=-1){

 const list=[],souvenirs=new Map(V18_DATA.filter(s=>!h||v18Pool(s.name,h)).map(s=>[s.name,s]));
 function add(group,id,name,art,cost=0,info='',more='',parent=''){
  const terms=normalize([name,info,more.replace(/<[^>]*>/g,' ')].join(' '));
  const slug=id.slice(2),slots=group===0?shopCapacity[slug]:group===1?items.find(x=>x.id===slug)?.slots:null;
  const active=group===0?!!shopDetails[slug][1]:group===1&&ANTIQUE_EFFECTS[slug].some(x=>x.kind==='active');

  list.push({group,id,name,art,cost,info,more,parent,terms,slots,active})
 }
 if(only<1)for(const index of h?shop.heroes[h]:shop.items.keys()){
  const [name,cost,slug]=shop.items[index], [stats,active,passive]=shopDetails[slug];
  add(0,'i:'+slug,name,'<img class="icon" loading="lazy" alt="" src="https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/'+slug+'.png">',cost,'',effects(stats,[{kind:'active',text:active},{kind:'passive',text:passive}])+shopRecipe(name));
 }
 if(only===0)return list;
 const local=v=>t(window.midwayBuildEnglish?.(v)||v,v);
 if(only<0||only===1)for(const a of items.filter(i=>!h||i.heroes.includes(h)))add(1,'a:'+a.id,a.name,icon(a.name),a.total,done(a)?t('Owned','Adquirido'):'',
  effects(a.stats.map(local).join('; '),ANTIQUE_EFFECTS[a.id].map(x=>({...x,text:local(x.text)})))+
  '<details><summary>'+t('Recipe','Receita')+'</summary>'+a.routes.map(r=>'<p>'+r.map(E).join(' + ')+' + '+E(a.scroll)+' '+t('scroll','receita')+'</p>').join('')+'</details>');
 if(only<0||only===2)for(const s of souvenirs.values())add(2,'s:'+s.id,s.name,v17Art(s.name),0,(!h?'':s.main.includes(h)?t('Main','Principal'):'Flex')+(state.souvenirDone?.includes(s.name)?' · ✓':''),
  '<div class="bp-effect">'+E(s.effect)+'</div>');
 if(only===1||only===2)return list;
 for(const a of all()){
  const skill=a.kind==='skill',s=souvenirs.get(a.souvenir);
  if((skill?h&&a.hero!==h:!s)||(only===3&&!skill)||(only===4&&skill))continue;
  const more=only<0?comparison(a):'';
  add(skill?3:4,'u:'+a.id,a.name,skill?skillArt(a.groups[0]):v17Art(s.name),0,skill?(h?'':a.hero):s.name,more,skill?'':'s:'+s.id);list[list.length-1].owner=a.hero;
  list[list.length-1].groups=a.groups;
 }
 return list;
}
function compatible(r,h){
 if(r.group===0)return shop.heroes[h].some(i=>'i:'+shop.items[i][2]===r.id);
 if(r.group===1)return byId[r.id.slice(2)].heroes.includes(h);
 if(r.group===3)return r.owner===h;
 return !!v18Pool(r.group===2?r.name:r.info,h);
}
function browseCards(host,h,group,q,select){
 const words=normalize(q).split(' ').filter(Boolean);
 const rows=catalog(h,group).filter(r=>words.every(w=>r.terms.includes(w)));
 const guide=h&&state.runGuide?.hero===h?state.runGuide:null;
 host.innerHTML='<div class="bp-grid" data-no-i18n>'+rows.map(r=>{
  const on=!!h&&(r.group===0?guide?.shop.some(p=>p.key===r.id):r.group===2?guide?.goals.includes(r.name):selected().some(x=>x.id===r.id.slice(2)));
  const meta=[r.info,r.cost?r.cost.toLocaleString(document.documentElement.lang)+' '+t('gold','ouro'):'',r.group<=1?'Sockets · '+r.slots:''].filter(Boolean);
  const ranks=r.groups?availableRanks(r):[];
  const tiers=ranks.length?'<div class="bp-effect"><select style="max-width:100%" aria-label="'+E(t('Rarity','Raridade')+' · '+r.name)+'">'+ranks.map(({name,i})=>'<option value="'+i+'">'+E(name+' · '+r.groups.flatMap(g=>g.values.map(v=>explain(v)+' '+buildValue(v,i))).join(' / '))+'</option>').join('')+'</select></div>':'';
  const action=!h?t('See heroes','Ver heróis'):on?t('✓ Remove','✓ Retirar'):t('+ Add','+ Adicionar');
  return '<article><button data-shop-key="'+E(r.id)+'" aria-pressed="'+!!on+'">'+r.art+'<span><b>'+E(r.name)+'</b><small>'+E(meta.join(' · '))+'</small></span><strong class="bp-add">'+action+'</strong></button>'+tiers+r.more+'</article>';
 }).join('')+'</div>'+(rows.length?'':'<p data-no-i18n>'+t('No matches','Sem resultados')+'</p>');
 for(const btn of host.querySelectorAll('[data-shop-key]'))btn.onclick=()=>{
  const r=rows.find(x=>x.id===btn.dataset.shopKey);
  if(r)select(r,Number(btn.parentElement.querySelector('select')?.value||0));
 };
}
function addChoice(r,tier){
 const p=plan();
 if(r.parent&&!p.picks.includes(r.parent))p.picks.push(r.parent);
 let id=r.id;
 if(r.groups){
  let n=2;while(p.picks.includes(id))id=r.id+'#'+n++;
  (p.modifiers??={})[id]={tier};
 }
 if(!p.picks.includes(id))p.picks.push(id);
}
function heroStrip(host,rows,onPick,onReset){
 const unlocked=heroes.filter(h=>state.unlocked.includes(h));
 const matches=unlocked.filter(h=>rows.every(r=>compatible(r,h)));
 host.innerHTML='<div class="bp-strip-head"><b>'+t('Your heroes','Os teus heróis')+' · '+matches.length+'/'+unlocked.length+'</b>'+
  (rows.length?'<button id="bpReset" type="button">'+t('Reset filter','Limpar filtro')+'</button>':'')+
  '<button id="bpManage" type="button">'+t('Manage heroes','Gerir heróis')+'</button></div>'+
  '<div class="bp-roster">'+matches.map(h=>'<button type="button" data-pick-hero="'+E(h)+'" aria-pressed="'+(heroPick===h)+'" title="'+E(missingAntiques(h))+'">'+icon(h)+'<span>'+E(h)+'</span></button>').join('')+'</div>'+
  (matches.length?'':'<small>'+t('No unlocked hero matches all selections.','Nenhum herói desbloqueado é compatível com todas as escolhas.')+'</small>');
 host.querySelector('#bpManage').onclick=openPool;
 const reset=host.querySelector('#bpReset');
 if(reset)reset.onclick=onReset;
 host.onclick=e=>{const btn=e.target.closest('[data-pick-hero]');if(btn)onPick(btn.dataset.pickHero)};
}
function browseBeforeHero(get,body,pick){
 const grid=get('Roster'),choices=new Map();
 let group=1;

 body.insertAdjacentHTML('beforeend','<div class="toolbar" id="bpBrowse">'+['Antiques',t('Regular items','Itens normais'),'Souvenirs',t('Skill augments','Augments de skills'),t('Souvenir augments','Augments de souvenirs')].map((name,i)=>'<button data-browse="'+[1,0,2,3,4][i]+'">'+name+'</button>').join('')+'</div><input type="search" class="search" id="bpFind" placeholder="'+t('Search the catalog','Pesquisar no catálogo')+'"><div id="bpResults"></div>');
 function update(){
  const selected=[...choices.values()];
  heroStrip(grid,selected.map(x=>x.r),h=>pick(h,selected),()=>{choices.clear();update()});
  if(selected.length){
   grid.insertAdjacentHTML('beforeend','<div id="bpMatch" class="toolbar">'+selected.map(({r})=>'<button data-drop="'+E(r.id)+'">'+E(r.name)+' ×</button>').join('')+'</div>');
   get('Match').onclick=e=>{const b=e.target.closest('[data-drop]');if(b){choices.delete(b.dataset.drop);update()}};
  }
  for(const button of get('Results').querySelectorAll('[data-shop-key]')){
   const chosen=choices.has(button.dataset.shopKey);
   button.setAttribute('aria-pressed',String(chosen));
   button.querySelector('.bp-add').textContent=chosen?t('✓ Added','✓ Na lista'):t('+ Add','+ Adicionar');
  }
 }
 function paint(){
  for(const b of get('Browse').querySelectorAll('button')){
   const active=Number(b.dataset.browse)===group;
   b.classList.toggle('primary',active);b.setAttribute('aria-pressed',String(active));
  }
  browseCards(get('Results'),'',group,get('Find').value,(r,tier)=>{
   if(choices.has(r.id))choices.delete(r.id);else choices.set(r.id,{r,tier});
   update();grid.scrollIntoView({block:'start'});
  });
  update();
 }
 get('Results').onchange=e=>{
  const id=e.target.closest('article')?.querySelector('[data-shop-key]')?.dataset.shopKey;
  if(choices.has(id))choices.get(id).tier=Number(e.target.value);
 };
 get('Browse').onclick=e=>{const b=e.target.closest('[data-browse]');if(b){group=Number(b.dataset.browse);get('Find').value='';paint()}};
 get('Find').oninput=paint;
 paint();
}

function builds(el,picker=null){
 if(!el)return;
 const storage='midway-builds-v1-'+(window.MidwayPrivateAccount||'local');
 if(storage!==key){
  key=storage;heroPick='';book={};
  try{const saved=JSON.parse(localStorage.getItem(key));if(saved?.book&&typeof saved.book==='object'&&!Array.isArray(saved.book)){book=saved.book;choose(saved.heroPick)}}catch{}
  if(!heroPick&&state.hero)choose(state.hero);
 }
 if(heroPick&&!state.unlocked.includes(heroPick))heroPick='';
 el.innerHTML='<section class="bp" data-no-i18n><div class="bp-header">'+(heroPick?icon(heroPick):'')+'<div><h2>Run Planner</h2><small>'+t('Pick a hero or start with items.','Escolhe um herói ou começa pelos itens.')+'</small></div>'+(hasRunPlan()?'<button id="bpResume">'+t('Resume','Retomar')+' · '+E(state.hero)+'</button>':'')+(heroPick?'<button id="bpStart" class="primary" disabled></button><button id="bpGrid">'+t('Browse all','Ver catálogo completo')+'</button>':'')+'</div><section id="bpRoster"></section><p id="bpWarning" role="alert"></p><div id="bpBody"></div></section>';
 const get=id=>el.querySelector('#bp'+id),body=get('Body');
 function showRun(){
  tab='run';egView(false);render();startRunFocus();recordView();
 }
 if(get('Resume'))get('Resume').onclick=showRun;
 function redraw(){saveBuild();builds(el)}
 function pick(h,choices=[]){
  if(!state.unlocked.includes(h)||!choices.every(x=>compatible(x.r,h)))return;
  const exists=Array.isArray(book[h]?.plans);
  choose(h);
  if(picker==='new'&&exists){const b=current();b.index=b.plans.push(blank(b.plans.length+1))-1}
  for(const {r,tier} of choices){addChoice(r,tier);page=r.group}
  redraw();
 }
 if(get('Grid'))get('Grid').onclick=()=>builds(el,'switch');

 if(!heroPick||picker){
  body.innerHTML='<div class="bp-picker"><h3>'+ (picker==='new'?t('New build · Choose a hero','Nova build · Escolhe um herói'):t('Choose a hero','Escolhe um herói'))+'</h3>'+(heroPick?'<button id="bpBack">'+t('Back to build','Voltar à build')+'</button>':'')+'</div>';

  if(get('Back'))get('Back').onclick=()=>builds(el);
  if(get('Grid'))get('Grid').remove();get('Start')?.remove();
  browseBeforeHero(get,body,pick);
  return;
 }
 const selections=new Map();
 function actions(r,ids){
  const tier=selections.get(r.id),rank=availableRanks(r).find(x=>x.i===tier);
  const matches=rank?ids.filter(id=>chosenRank(r,id)?.i===tier):[];
  const last=matches.at(-1);
  return '<div class="bp-actions"><span aria-live="polite">'+(rank?E(rank.name)+' · ×'+matches.length:t('Select a rarity','Seleciona a raridade'))+'</span>'+
   '<button type="button" data-less '+(last?'':'disabled')+'>'+t('− Remove','− Remover')+'</button>'+
   '<button type="button" data-confirm-tier '+(rank?'':'disabled')+'>'+t('+ Add','+ Adicionar')+'</button></div>';
 }
 function augmentCard(copies,expanded,impact){
  const first=copies[0],counts=new Map(),{summary,gains}=stackEffects(copies,impact);
  const controls=copies.map((r,i)=>{
   const rank=chosenRank(r,r.id).i;
   counts.set(rank,(counts.get(rank)||0)+1);
   return augmentEditor(r,gains[i]);

  }).join('');
  const grades=[...counts].sort(([a],[b])=>b-a).map(([rank,n])=>'<span class="bp-grade rank-'+rank+'">'+E(buildRanks()[rank])+' ×'+n+'</span>').join(' ');
  const last=copies.at(-1);
  return '<div class="bp-entry"><div class="bp-pick"><div><b>'+E(first.parent?first.name:first.name.split(' - ').slice(1).join(' - ')||first.name)+'</b></div><button data-decrement="'+E(last.id)+'" aria-label="'+E(t('Remove one','Remover uma')+' · '+first.name)+'">−</button></div>'+
   '<div class="bp-grades">'+grades+'</div><div class="bp-bonuses">'+summary.join('')+'</div>'+
   '<details class="bp-edit" data-sockets="'+E(rootId(first.id))+'" '+(expanded.get(rootId(first.id))!==false?'open':'')+'><summary><b>'+t('Edit augments','Editar augments')+'</b></summary>'+controls+'</details></div>';
 }
 function editor(r,rows,expanded,impact){
  if(r.group===2)return r.more;
  if(r.group<2){
   const base=r.more.split('<details>')[0];
   return '<div class="bp-base"><small>'+t('Base','Base')+'</small>'+base+'</div>'+sockets(r,expanded.get(r.id),rows);
  }

 }
 const b=current(),entries=catalog(heroPick),lookup=new Map(entries.map(x=>[x.id,x]));
 const resolve=id=>{const r=lookup.get(rootId(id));return r&&r.id!==id?{...r,id}:r};
 const sameRun=()=>state.hero===heroPick&&!!plan().runId&&state.runGuide?.id===plan().runId;
 get('Start').onclick=()=>{
  const rows=plan().picks.map(resolve).filter(Boolean);
  if(!rows.length)return;
  const update=sameRun();
  if(!state.unlocked.includes(heroPick)&&!confirm(t('Add this hero to your available heroes?','Adicionar este herói aos teus heróis disponíveis?')))return;
  if(!update&&(hasRunPlan()||state.runSouvenirs?.length||state.runAugments?.length||Object.keys(state.freeInventory||{}).length||state.shopOffers?.length||state.shopGold||state.rerollGold)&&!confirm(t('Replace the current run and clear its purchases? Saved builds are kept.','Substituir a run atual e limpar as compras? As builds guardadas ficam intactas.')))return;
  const pins=rows.filter(r=>r.group===1).map(r=>r.id.slice(2));
  const shop=rows.filter(r=>r.group===0).map(r=>({key:r.id,n:r.name,price:r.cost}));
  const goals=rows.filter(r=>r.group===2).map(r=>r.name);
  const upgrades=rows.filter(r=>r.group>=3).map(r=>({id:rootId(r.id).slice(2),tier:chosenRank(r,r.id).i}));
  if(!update){clearRunExtras();state.checked=[];collapsedTargets.clear()}
  else state.checked=state.checked.filter(k=>pins.includes(k.split(':')[0])||shop.some(r=>r.key===k||k.startsWith(r.key+':')));
  if(!state.unlocked.includes(heroPick))state.unlocked.push(heroPick);
  state.hero=heroPick;state.pins=pins;state.runAugments=upgrades;
  plan().runId??=crypto.randomUUID();
  state.runGuide={id:plan().runId,hero:heroPick,shop,goals,selection:JSON.stringify([plan().picks,plan().modifiers])};
  saveBuild();showRun();
 };
 const groups=[t('Shop','Loja'),'Antiques','Souvenirs',t('Skill augments','Augments de skills'),t('Souvenir augments','Augments de Souvenirs')];
 const options=b.plans.map((p,i)=>'<option value="'+i+'" '+(i===b.index?'selected':'')+'>'+E(p.name||'Build '+(i+1))+'</option>').join('');
 body.innerHTML='<div class="bp-layout"><aside><div class="bp-tools"><div class="bp-order">'+t('My builds','As minhas builds')+'</div><div class="bp-row"><select id="bpPlans" aria-label="Build">'+options+'</select><button id="bpNew">+ '+t('New build','Nova build')+'</button></div><label class="bp-rename">'+t('Build name','Nome da build')+'<input id="bpName" maxlength="48" aria-label="'+t('Build name','Nome da build')+'" value="'+E(plan().name)+'"></label><div class="bp-row"><button id="bpCopy">'+t('Duplicate','Duplicar')+'</button><button id="bpDelete">'+t('Delete','Apagar')+'</button></div></div><div id="bpList"></div></aside><div class="bp-catalog"><div id="bpTabs"></div><input type="search" aria-label="'+t('Search by name or effect','Pesquisar por nome ou efeito')+'" id="bpSearch" placeholder="'+t('Search by name or effect · range, lifesteal, armor…','Pesquisar por nome ou efeito · alcance, lifesteal, armor…')+'" value="'+E(search)+'"><div class="bp-grid" id="bpCards"></div><p class="notice">'+t('Base prices before discounts. Regular shop pool','Preços base antes de descontos. Itens normais da loja')+' · <a href="https://dotaantiques.com/items" target="_blank" rel="noopener noreferrer">Dota Antiques</a> · 16/12/2026 · <a href="https://midwaywiki.com/items" target="_blank" rel="noopener noreferrer">Sockets · Midway Wiki</a></p></div></div>';
 const budget=window.midwayBuildBudget?.()||{count:0,amount:35000};
 const category=r=>r.group<2?0:r.group;

 function loadout(rows,expanded,gold){
  const impact=new Map();

  if(!rows.length)return '<p class="notice">'+t('Choose an item, souvenir or augment below.','Escolhe um item, souvenir ou augment em baixo.')+'</p>';
  function section(group){
   const picks=rows.filter(r=>category(r)===group);
   if(!picks.length)return '';
   const title=group===0?t('Items','Itens'):groups[group];
   const stacks=new Map();
   if(group>=3)for(const r of picks){
    const key=rootId(r.id);
    if(!stacks.has(key))stacks.set(key,[]);
    stacks.get(key).push(r);
   }
   if(group>=3){
    const families=new Map();
    for(const copies of stacks.values()){
     const r=copies[0],key=r.parent||r.groups.map(g=>g.id).join('/');
     if(!families.has(key))families.set(key,{art:r.art,name:r.parent?r.info:r.name.split(' - ')[0],cards:[]});
     families.get(key).cards.push(augmentCard(copies,expanded,impact));
    }
    const cards=[...families.values()].map(x=>'<article class="bp-family"><div class="bp-impact-name">'+x.art+'<b>'+E(x.name)+'</b></div>'+x.cards.join('')+'</article>');
    return '<section class="bp-category" data-category="'+group+'"><h3>'+E(title)+' <span>'+picks.length+'</span></h3><div class="bp-loadout">'+cards.join('')+'</div></section>';
   }
   return '<section class="bp-category" data-category="'+group+'"><h3>'+E(title)+' <span>'+picks.length+'</span></h3><div class="bp-loadout">'+picks.map((r,i)=>{

    const meta=group===0?groups[r.group]+' · '+gold(r.cost):r.parent?r.info:'';
    const name=r.name+copyLabel(r.id,rows);
    const move=t('Move earlier','Antecipar')+' · '+name;
    const remove=t('Remove','Remover')+' · '+name;
    return '<div class="bp-entry"><div class="bp-pick">'+(group===0?'<span class="bp-num">'+(i+1)+'</span>':'')+r.art+
     '<div><b>'+E(name)+'</b>'+(meta?'<small>'+E(meta)+'</small>':'')+'</div>'+
     (picks.length>1?'<button data-move="'+E(r.id)+'" '+(!i?'disabled':'')+' aria-label="'+E(move)+'" title="'+E(move)+'">←</button>':'')+
     '<button data-remove="'+E(r.id)+'" aria-label="'+E(remove)+'" title="'+E(remove)+'">×</button></div>'+editor(r,rows,expanded,impact)+'</div>';
   }).join('')+'</div></section>';
  }
  const items=section(0),others=section(2)+section(3)+section(4);
  const panel=impactPanel(impact);
  return '<div class="bp-sections">'+items+(others?'<div class="bp-extras">'+others+'</div>':'')+'</div>'+panel;

 }
 function paint(){
  get('Warning').textContent=warning;
  const picks=plan().picks,rows=picks.map(resolve).filter(Boolean);
  const clear=()=>heroStrip(get('Roster'),[],pick,clear);
  heroStrip(get('Roster'),rows,pick,clear);
  const unchanged=sameRun()&&state.runGuide.selection===JSON.stringify([plan().picks,plan().modifiers]);
  get('Start').hidden=unchanged;
  if(get('Resume')){
   get('Resume').hidden=sameRun()&&!unchanged&&rows.length>0;
   get('Resume').classList.toggle('primary',unchanged);
  }
  get('Start').disabled=!rows.length;
  get('Start').textContent=sameRun()?t('Update run','Atualizar run'):t('Start run','Iniciar run');
  const gold=n=>n.toLocaleString(document.documentElement.lang)+' '+t('gold','ouro');
  const total=rows.reduce((n,r)=>n+r.cost,0),left=budget.amount-total;
  const guide='<div class="bp-guide'+(left<0?' over':'')+'" role="status"><div><b>'+t('Target','Objetivo')+'</b><b>'+gold(budget.amount)+'</b></div><progress max="'+Math.max(1,budget.amount)+'" value="'+Math.min(total,budget.amount)+'"></progress><b>'+gold(Math.abs(left))+' '+(left<0?t('over budget','acima do orçamento'):t('left','disponível'))+'</b><small>'+
    (budget.count>=5?t('Median gold earned across '+budget.count+' recorded matches.','Mediana do ouro ganho em '+budget.count+' partidas com dados.'):t('Estimate from 4 replays. Personal median after 5 matches with gold data.','Estimativa de 4 replays. Mediana pessoal após 5 partidas com ouro registado.'))+' '+t('Before discounts and other purchases.','Antes de descontos e outras compras.')+'</small></div>';
  const expanded=new Map([...body.querySelectorAll('details[data-sockets]')].map(d=>[d.dataset.sockets,d.open]));
  get('Cards').dataset.page=page;
  get('List').innerHTML='<div class="bp-balance"><div class="bp-total"><b>'+E(heroPick)+'</b><strong>'+gold(total)+'</strong></div>'+guide+'</div>'+loadout(rows,expanded,gold);
  const inPool=(x,i)=>x.group===i;
  get('Tabs').innerHTML=groups.map((g,i)=>'<button data-pool="'+i+'" aria-pressed="'+(page===i)+'">'+(i===0?t('Regular items','Itens normais'):E(g))+' · '+entries.filter(x=>inPool(x,i)).length+'</button>').join('');
  const words=normalize(search).match(/(?:attack|cast) range|\S+/g)||[];
  const subset=entries.filter(x=>inPool(x,page)&&words.every(w=>w==='range'?/\b(?:attack|cast) range\b/.test(x.terms):x.terms.includes(w)));
  get('Cards').innerHTML=subset.map(r=>{
   const ids=picks.filter(id=>rootId(id)===r.id),on=ids.length>0;
   if(r.group>=3)return '<article data-build-id="'+E(r.id)+'" class="bp-augment'+(on?' has-copies':'')+'"><div class="bp-aug-head">'+r.art+'<div><b>'+E(r.name)+'</b>'+(r.info?'<small>'+E(r.info)+'</small>':'')+'</div><small aria-live="polite">'+(on?'×'+ids.length+t(' in build',' na build'):'')+'</small></div>'+comparison(r,ids,selections.get(r.id))+actions(r,ids)+'</article>';
   return '<article><button data-build-id="'+E(r.id)+'" aria-pressed="'+on+'">'+r.art+'<span><b>'+E(r.name)+'</b><small>'+(r.cost?gold(r.cost):'')+(r.cost&&r.info?' · ':'')+E(r.info)+'</small>'+(r.group<=1?'<small class="bp-cap">Sockets · '+socketState(r).label+'</small>':'')+'</span><strong class="bp-add">'+(on?t('✓ Added','✓ Na build'):t('+ Add','+ Adicionar'))+'</strong></button>'+r.more+'</article>';

  }).join('')||'<p>'+t('No matches','Sem resultados')+'</p>';
  for(const img of body.querySelectorAll('img')){img.addEventListener('error',()=>img.remove(),{once:true});if(img.complete&&!img.naturalWidth)img.remove()}
 }
 get('Plans').onchange=e=>{b.index=Number(e.target.value);redraw()};
 get('Name').oninput=e=>{plan().name=e.target.value;get('Plans').selectedOptions[0].textContent=plan().name||'Build '+(b.index+1);saveBuild();get('Warning').textContent=warning};
 get('New').onclick=()=>{builds(el,'new');el.scrollIntoView({block:'start'})};
 get('Copy').onclick=()=>{b.index=b.plans.push({name:plan().name.slice(0,44)+' (2)',picks:[...plan().picks],sockets:structuredClone(plan().sockets||{}),modifiers:structuredClone(plan().modifiers||{})})-1;redraw()};
 get('Delete').onclick=()=>{if(!confirm(t('Delete this build? ','Apagar esta build? ')+plan().name))return;b.plans.splice(b.index,1);if(!b.plans.length)b.plans.push(blank(1));b.index=0;redraw()};
 function detach(id){
  for(const x of Object.values(plan().sockets||{}))if(Array.isArray(x?.slots))x.slots=x.slots.map(v=>v===id?'':v);
 }
 body.onchange=e=>{
  const target=e.target,mod=target.closest('[data-mod]');
  if(mod){
   const id=mod.dataset.mod,field=target.dataset.config;
   if(field!=='tier')return;
   ((plan().modifiers??={})[id]??={}).tier=Number(target.value);

   saveBuild();paint();
   Array.from(body.querySelectorAll('[data-mod]')).find(x=>x.dataset.mod===id)?.querySelector('[data-config="'+field+'"]')?.focus({preventScroll:true});
   return;
  }
  const box=target.closest('.bp-sockets');if(!box)return;
  const r=lookup.get(box.dataset.sockets);if(!r)return;
  const {slots,choices,custom,count}=socketState(r);
  let cap=custom?count:null;
  if(target.hasAttribute('data-cap')){
   if(!target.validity.valid){target.reportValidity();return}
   cap=target.value===''?null:target.valueAsNumber;
   if(slots.slice(cap??r.slots).some(Boolean)&&!confirm(t('Remove augments above this limit?','Remover os augments acima deste limite?'))){target.value=custom?count:'';return}
   slots.length=Math.min(slots.length,cap??r.slots);
  }else if(target.hasAttribute('data-slot')){
   const i=Number(target.dataset.slot);
   if(i>=slots.length||target.value&&!choices.some(c=>c.id===target.value))return;
   slots[i]=target.value;
  }else return;
  (plan().sockets??={})[r.id]={count:cap,slots};
  saveBuild();paint();
  if(target.hasAttribute('data-cap'))get('List').querySelector('[data-sockets="'+r.id+'"] .bp-adjust').open=true;
  get('List').querySelector('[data-sockets="'+r.id+'"] '+(target.hasAttribute('data-cap')?'input':'[data-slot="'+target.dataset.slot+'"]'))?.focus({preventScroll:true});
 };
 get('Search').oninput=e=>{search=e.target.value;paint()};
 body.onclick=e=>{
  const btn=e.target.closest('button');if(!btn)return;
  const d=btn.dataset;

  if(d.pool!==undefined){page=Number(d.pool);search='';get('Search').value='';paint();return}
  const card=btn.closest(".bp-augment"),id=card?.dataset.buildId||d.buildId||d.remove||d.decrement||d.move,r=id&&resolve(id);if(!r)return;
  const p=plan().picks,top=btn.getBoundingClientRect().top;
  if(card&&d.addTier!==undefined){
   const tier=Number(d.addTier);
   if(!availableRanks(r).some(x=>x.i===tier))return;
   selections.set(id,tier);
   const ids=p.filter(k=>rootId(k)===id);
   card.querySelector('.bp-compare').outerHTML=comparison(r,ids,tier);
   card.querySelector('.bp-actions').outerHTML=actions(r,ids);
   card.querySelector('[data-add-tier="'+tier+'"][data-effect="'+d.effect+'"]').focus({preventScroll:true});
   return;
  }
  const removeId=card&&d.less!==undefined?p.findLast(k=>rootId(k)===id&&chosenRank(r,k)?.i===selections.get(id)):id;
  const i=p.indexOf(removeId);
  if(card&&d.confirmTier!==undefined){
   const tier=selections.get(id);
   if(!availableRanks(r).some(x=>x.i===tier))return;
   if(r.parent&&!p.includes(r.parent))p.push(r.parent);
   const previous=p.findLast(key=>rootId(key)===id);
   let key=id,n=2;
   while(p.includes(key))key=id+'#'+n++;
   (plan().modifiers??={})[key]={...plan().modifiers?.[previous],tier};
   p.push(key);
  }else if(d.move){
   const j=p.findLastIndex((key,index)=>index<i&&resolve(key)&&category(resolve(key))===category(r));
   if(j>=0)[p[j],p[i]]=[p[i],p[j]];
  }
  else if(i>=0){
   const linked=p.filter(k=>resolve(k)?.parent===removeId);
   if(linked.length&&!confirm(t('Remove the associated augments too?','Remover também os Augments associados?')))return;
   for(const key of [removeId,...linked])if(key.startsWith('u:')){detach(key);if(plan().modifiers)delete plan().modifiers[key]}
   if(plan().sockets)delete plan().sockets[removeId];
   plan().picks=p.filter(k=>k!==removeId&&!linked.includes(k));
  }else if(!card){if(r.parent&&!p.includes(r.parent))p.push(r.parent);p.push(id)}
  saveBuild();paint();
  if(card||d.buildId){
   const next=Array.from(get('Cards').querySelectorAll('[data-build-id]')).find(x=>x.dataset.buildId===id);
   const action=card?next?.querySelector(d.less!==undefined?'[data-less]':'[data-confirm-tier]'):next;
   if(action){
    window.scrollBy({top:action.getBoundingClientRect().top-top,behavior:'instant'});
    (action.disabled?next.querySelector('[data-confirm-tier]'):action).focus({preventScroll:true});
   }
  }
 };
 paint();
}
function drawRunImpact(){
 const target=document.getElementById('runImpact');
 if(!target)return;
 const impact=new Map(),stacks=new Map();
 if(state.hero&&selected().length){
  const rows=new Map([...catalog(state.hero,3),...catalog(state.hero,4)].map(r=>[r.id,r]));
  for(const {id,tier} of selected()){
   const r=rows.get('u:'+id);
   if(!r||!availableRanks(r).some(x=>x.i===tier))continue;
   if(!stacks.has(id))stacks.set(id,[]);
   stacks.get(id).push({...r,liveTier:tier});
  }
  for(const stack of stacks.values())stackEffects(stack,impact);
 }
 target.innerHTML=impactPanel(impact);
 target.hidden=!target.innerHTML;
}
let pending=null;
function preview(r,tier=0){
 pending=r?{r,tier}:null;
 render();
 if(r)document.getElementById('heroMatch').scrollIntoView({block:'center'});
}
window.midwayPreviewAntique=id=>preview({group:1,id:'a:'+id,name:byId[id].name});
window.midwayHeroList=()=>{
 const host=document.getElementById('heroMatch');
 if(!pending||state.hero){host.hidden=true;return state.unlocked}
 const {r}=pending,choices=state.unlocked.filter(h=>compatible(r,h));
 host.hidden=false;
 host.innerHTML='<b>'+E(r.name)+'</b><span>'+ (choices.length?t('Choose a compatible hero','Escolhe um herói compatível'):t('No available heroes. Check Manage heroes.','Sem heróis disponíveis. Verifica Gerir heróis.'))+'</span><button>'+t('Clear filter','Limpar filtro')+'</button>';
 host.querySelector('button').onclick=()=>preview(null);
 return choices;
};
function toggleGoal(r,tier){
 const h=state.hero;
 const guide=state.runGuide?.hero===h?state.runGuide:{hero:h,goals:[],shop:[]};
 const id=r.id.slice(2);
 if(r.group===1){if(!state.pins.includes(id))state.pins.push(id);return}
 if(r.group===0){
  if(guide.shop.some(p=>p.key===r.id)){
   guide.shop=guide.shop.filter(p=>p.key!==r.id);state.checked=state.checked.filter(k=>k!==r.id&&!k.startsWith(r.id+':'));
  }else guide.shop.push({key:r.id,n:r.name,price:r.cost});
 }else if(r.group===2){
  if(guide.goals.includes(r.name)){
   guide.goals=guide.goals.filter(n=>n!==r.name);
   state.runAugments=selected().filter(x=>!x.id.startsWith(id+'/'));
  }else guide.goals.push(r.name);
 }else{
  if(selected().some(x=>x.id===id))state.runAugments=selected().filter(x=>x.id!==id);
  else{
   if(r.parent&&!guide.goals.includes(r.info))guide.goals.push(r.info);
   state.runAugments=[...selected(),{id,tier}];
  }
 }
 if(guide.shop.length||guide.goals.length||selected().length||guide.id)state.runGuide=guide;else delete state.runGuide;
}
window.midwayAcceptChoice=h=>{
 const choice=pending;pending=null;
 if(choice&&compatible(choice.r,h))toggleGoal(choice.r,choice.tier);
};
window.midwayShopDraw=(host,h,q)=>{
 const group={shop:0,relics:2,skills:3,upgrades:4}[tab];
 browseCards(host,h,group,q,(r,tier)=>{
  if(!h){preview(r,tier);return}
  toggleGoal(r,tier);render();
  Array.from(host.querySelectorAll('[data-shop-key]')).find(b=>b.dataset.shopKey===r.id)?.focus({preventScroll:true});
 });
};
render();
document.getElementById('midwayLanguage')?.addEventListener('change',()=>render());
window.midwayBuildDraw=builds;
window.midwayEditRun=()=>{
 const b=book[state.hero],index=b?.plans?.findIndex?.(p=>p?.runId===state.runGuide?.id)??-1;
 if(index<0)return;
 choose(state.hero);current().index=index;saveBuild();builds(document.getElementById('extraContent'));
};
if(extraPage==='builds')builds(document.getElementById('extraContent'));
document.getElementById('midwayLanguage')?.addEventListener('change',()=>{if(extraPage==='builds')builds(document.getElementById('extraContent'))});

window.midwayAugmentDraw=draw;window.midwayAugmentPlanner=drawPlanner;
document.getElementById('midwayLanguage')?.addEventListener('change',()=>{if(extraPage==='augments')draw(document.getElementById('extraContent'));drawPlanner()});
drawPlanner();if(extraPage==='augments')draw(document.getElementById('extraContent'));
})();
