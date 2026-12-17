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
function drawPlanner(){const host=document.getElementById('betaAugmentPlanner');if(!host)return;const catalog=all(),choices=catalog.filter(a=>a.kind==='skill'?a.hero===state.hero:state.runSouvenirs?.includes(a.souvenir));host.innerHTML='<div class="toolbar"><select id="runAugChoice" aria-label="'+t('Augment','Augment')+'"><option value="">'+t('Choose an augment','Escolher augment')+'</option>'+choices.map(a=>'<option value="'+E(a.id)+'">'+E((a.souvenir||a.hero)+' · '+a.name)+'</option>').join('')+'</select><select id="runAugRank" aria-label="'+t('Rarity','Raridade')+'">'+rank().map((r,i)=>'<option value="'+i+'">'+E(r)+'</option>').join('')+'</select><button id="runAugAdd">'+t('Add','Adicionar')+'</button></div><p class="notice">'+t('Plan your upgrades. Socket and stacking rules are not validated yet.','Planeia melhorias. Regras de sockets e acumulação ainda não validadas.')+'</p>'+selected().map((r,i)=>{const a=catalog.find(x=>x.id===r.id);return a?'<div class="line"><div><b>'+E(a.name)+'</b><br><small>'+E(rank()[r.tier]||'—')+'</small></div><button data-aug-remove="'+i+'">'+t('Remove','Remover')+'</button></div>':''}).join('');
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
const rarityMarker=['⚪','🟢','🔵','🟡'];
const socketTypes=[
 {key:'stats',label:()=>t('Stats & passives','Stats e passivas'),values:[25,50,75,100]},
 {key:'active',label:()=>t('Active ability','Habilidade ativa'),values:[30,55,80,105]},
 {key:'amp',label:()=>t('Augment Amplifier','Amplificador de augments'),values:[0,15,25,35]},
 {key:'charge',label:()=>t('Extra charge','Carga extra'),values:[0,0,0,1]}
];
function socketState(r){
 const saved=plan().sockets?.[r.id],manual=saved?.count,custom=Number.isInteger(manual)&&manual>=0&&manual<=32;
 const count=custom?manual:r.slots;
 const choices=socketTypes.filter(x=>x.key==='stats'||x.key==='amp'||r.active).flatMap(x=>x.values.flatMap((v,i)=>v?[{id:x.key+i,tier:i,type:x.key,amount:v,label:rarityMarker[i]+' '+x.label()+' · '+rank()[i]+' +'+v+(x.key==='charge'?'':'%')}]:[]));
 const slots=Array.from({length:count},(_,i)=>choices.find(x=>x.id===saved?.slots?.[i])?.id||'');
 const label=custom?count+' '+t('manual','manual'):String(count);
 return {count,choices,slots,label,custom};
}
function sockets(r,open){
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
 return '<details class="bp-sockets" data-sockets="'+id+'" '+(open?'open':'')+'><summary>'+t('Item augments','Augments do item')+' · '+(count?slots.filter(Boolean).length+' / ':'')+label+'</summary>'+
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
function comparison(a){
 return '<div class="bp-compare">'+a.groups.map(g=>
 (a.groups.length>1?'<b>'+E(g.name)+'</b>':'')+
 g.values.map(v=>'<div class="bp-measure">'+E(explain(v))+'</div><div class="souv-ranks">'+v.tiers.map((value,i)=>'<div class="souv-rank rank-'+i+'"><small>'+E(rank()[i])+'</small><b>'+E(value)+'</b></div>').join('')+'</div>').join('')).join('')+'</div>';
}
function catalog(h){

 const list=[],souvenirs=new Map(V18_DATA.filter(s=>v18Pool(s.name,h)).map(s=>[s.name,s]));
 function add(group,id,name,art,cost=0,info='',more='',parent=''){
  const terms=normalize([name,info,more.replace(/<[^>]*>/g,' ')].join(' '));
  const slug=id.slice(2),slots=group===0?shopCapacity[slug]:group===1?items.find(x=>x.id===slug)?.slots:null;
  const active=group===0?!!shopDetails[slug][1]:group===1&&ANTIQUE_EFFECTS[slug].some(x=>x.kind==='active');

  list.push({group,id,name,art,cost,info,more,parent,terms,slots,active})
 }
 for(const index of shop.heroes[h]){
  const [name,cost,slug]=shop.items[index], [stats,active,passive]=shopDetails[slug];
  add(0,'i:'+slug,name,'<img class="icon" loading="lazy" alt="" src="https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/'+slug+'.png">',cost,'',effects(stats,[{kind:'active',text:active},{kind:'passive',text:passive}]));
 }
 const local=v=>t(window.midwayBuildEnglish?.(v)||v,v);
 for(const a of items.filter(i=>i.heroes.includes(h)))add(1,'a:'+a.id,a.name,icon(a.name),a.total,done(a)?t('Owned','Adquirido'):'',
  effects(a.stats.map(local).join('; '),ANTIQUE_EFFECTS[a.id].map(x=>({...x,text:local(x.text)})))+
  '<details><summary>'+t('Recipe','Receita')+'</summary>'+a.routes.map(r=>'<p>'+r.map(E).join(' + ')+' + '+E(a.scroll)+' '+t('scroll','receita')+'</p>').join('')+'</details>');
 for(const s of souvenirs.values())add(2,'s:'+s.id,s.name,v17Art(s.name),0,(s.main.includes(h)?t('Main','Principal'):'Flex')+(state.souvenirDone?.includes(s.name)?' · ✓':''),
  '<div class="bp-effect">'+E(s.effect)+'</div>');
 for(const a of all()){
  const skill=a.kind==='skill',s=souvenirs.get(a.souvenir);
  if(skill?a.hero!==h:!s)continue;
  const more=comparison(a);
  add(skill?3:4,'u:'+a.id,a.name,skill?skillArt(a.groups[0]):v17Art(s.name),0,skill?'':s.name,more,skill?'':'s:'+s.id);
 }
 return list;
}
function builds(el,picker=null){
 if(!el)return;
 const storage='midway-builds-v1-'+(window.MidwayPrivateAccount||'local');
 if(storage!==key){
  key=storage;heroPick='';book={};
  try{const saved=JSON.parse(localStorage.getItem(key));if(saved?.book&&typeof saved.book==='object'&&!Array.isArray(saved.book)){book=saved.book;choose(saved.heroPick)}}catch{}
  if(!heroPick&&state.hero)choose(state.hero);
 }
 const opts=heroes.map(h=>'<option '+(h===heroPick?'selected':'')+' value="'+E(h)+'">'+E(h)+'</option>').join('');
 el.innerHTML='<section class="bp" data-no-i18n><div class="bp-header">'+(heroPick?icon(heroPick):'')+'<div><h2>Build Planner</h2><small>'+t('Saved in this browser · Separate from your active run','Guardado neste browser · Independente da run atual')+'</small></div>'+(heroPick?'<button id="bpGrid">'+t('Change hero','Mudar herói')+'</button>':'')+'<select id="bpHero" aria-label="'+t('Hero','Herói')+'"><option disabled '+(!heroPick?'selected':'')+'>'+t('Choose a hero','Escolhe um herói')+'</option>'+opts+'</select></div><p id="bpWarning" role="alert"></p><div id="bpBody"></div></section>';
 const get=id=>el.querySelector('#bp'+id),body=get('Body');
 function redraw(){saveBuild();builds(el)}
 function pick(h){
  const exists=Array.isArray(book[h]?.plans);
  choose(h);
  if(picker==='new'&&exists){const b=current();b.index=b.plans.push(blank(b.plans.length+1))-1}
  redraw();
 }
 if(get('Grid'))get('Grid').onclick=()=>builds(el,'switch');
 get('Hero').onchange=e=>pick(e.target.value);
 if(!heroPick||picker){
  body.innerHTML='<div class="bp-picker"><h3>'+ (picker==='new'?t('New build · Choose a hero','Nova build · Escolhe um herói'):t('Choose a hero','Escolhe um herói'))+'</h3>'+(heroPick?'<button id="bpBack">'+t('Back to build','Voltar à build')+'</button>':'')+'</div><div class="bp-grid bp-heroes">'+heroes.map(h=>'<button data-pick-hero="'+E(h)+'" aria-pressed="'+(heroPick===h)+'">'+icon(h)+'<span>'+E(h)+'</span></button>').join('')+'</div>';
  if(get('Back'))get('Back').onclick=()=>builds(el);
  if(get('Grid'))get('Grid').remove();
  body.onclick=e=>{const b=e.target.closest('[data-pick-hero]');if(b)pick(b.dataset.pickHero)};
  return;
 }
 const b=current(),entries=catalog(heroPick),lookup=new Map(entries.map(x=>[x.id,x]));
 const groups=[t('Shop','Loja'),'Antiques','Souvenirs',t('Skill augments','Augments de skills'),t('Souvenir augments','Augments de Souvenirs')];
 const options=b.plans.map((p,i)=>'<option value="'+i+'" '+(i===b.index?'selected':'')+'>'+E(p.name||'Build '+(i+1))+'</option>').join('');
 body.innerHTML='<div class="bp-layout"><aside><div class="bp-order">'+t('My builds','As minhas builds')+'</div><div class="bp-row"><select id="bpPlans" aria-label="Build">'+options+'</select><button id="bpNew">+ '+t('New','Nova')+'</button></div><label class="bp-rename">'+t('Build name','Nome da build')+'<input id="bpName" maxlength="48" aria-label="'+t('Build name','Nome da build')+'" value="'+E(plan().name)+'"></label><div class="bp-row"><button id="bpCopy">'+t('Duplicate','Duplicar')+'</button><button id="bpDelete">'+t('Delete','Apagar')+'</button></div><div id="bpList"></div></aside><div class="bp-catalog"><div id="bpTabs"></div><input type="search" aria-label="'+t('Search by name or effect','Pesquisar por nome ou efeito')+'" id="bpSearch" placeholder="'+t('Search by name or effect · range, lifesteal, armor…','Pesquisar por nome ou efeito · alcance, lifesteal, armor…')+'" value="'+E(search)+'"><div class="bp-grid" id="bpCards"></div><p class="notice">'+t('Base prices before discounts. Regular shop pool','Preços base antes de descontos. Itens normais da loja')+' · <a href="https://dotaantiques.com/items" target="_blank" rel="noopener noreferrer">Dota Antiques</a> · 16/12/2026 · <a href="https://midwaywiki.com/items" target="_blank" rel="noopener noreferrer">Sockets · Midway Wiki</a></p></div></div>';
 const budget=window.midwayBuildBudget?.()||{count:0,amount:35000};
 function paint(){
  get('Warning').textContent=warning;
  const picks=plan().picks,rows=picks.map(id=>lookup.get(id)).filter(Boolean);
  const gold=n=>n.toLocaleString(document.documentElement.lang)+' '+t('gold','ouro');
  const total=rows.reduce((n,r)=>n+r.cost,0),left=budget.amount-total;
  const guide='<div class="bp-guide'+(left<0?' over':'')+'" role="status"><div><b>'+t('Target','Objetivo')+'</b><b>'+gold(budget.amount)+'</b></div><progress max="'+Math.max(1,budget.amount)+'" value="'+Math.min(total,budget.amount)+'"></progress><b>'+gold(Math.abs(left))+' '+(left<0?t('over budget','acima do orçamento'):t('left','disponível'))+'</b><small>'+
    (budget.count>=5?t('Median gold earned across '+budget.count+' recorded matches.','Mediana do ouro ganho em '+budget.count+' partidas com dados.'):t('Estimate from 4 replays. Personal median after 5 matches with gold data.','Estimativa de 4 replays. Mediana pessoal após 5 partidas com ouro registado.'))+' '+t('Before discounts and other purchases.','Antes de descontos e outras compras.')+'</small></div>';
  const expanded=new Set([...body.querySelectorAll('.bp-sockets[open]')].map(d=>d.dataset.sockets));
  get('Cards').dataset.page=page;
  get('List').innerHTML='<div class="bp-total"><b>'+E(heroPick)+'</b><strong>'+gold(total)+'</strong></div>'+guide+'<div class="bp-order">'+t('Purchase order','Ordem de compra')+'</div>'+
   (rows.length?rows.map((r,i)=>'<div class="bp-pick">'+r.art+'<div><small>'+E(groups[r.group])+(r.parent?' · '+E(r.info):'')+'</small><b>'+E(r.name)+'</b></div><button data-move="'+E(r.id)+'" '+(!i?'disabled':'')+' aria-label="'+t('Move up','Subir')+' '+E(r.name)+'">↑</button><button data-remove="'+E(r.id)+'" aria-label="'+t('Remove','Remover')+' '+E(r.name)+'">×</button></div>'+sockets(r,expanded.has(r.id))).join(''):'<p class="notice">'+t('Pick items in purchase order. Add souvenirs and upgrades to plan the run.','Escolhe itens por ordem de compra. Acrescenta Souvenirs e melhorias para planear a run.')+'</p>');
  const inPool=(x,i)=>i===0?x.group<=1:x.group===i;
  get('Tabs').innerHTML=groups.map((g,i)=>i===1?'':'<button data-pool="'+i+'" aria-pressed="'+(page===i)+'">'+(i===0?t('Items','Itens'):E(g))+' · '+entries.filter(x=>inPool(x,i)).length+'</button>').join('');
  const words=normalize(search).match(/(?:attack|cast) range|\S+/g)||[];
  const subset=entries.filter(x=>inPool(x,page)&&words.every(w=>w==='range'?/\b(?:attack|cast) range\b/.test(x.terms):x.terms.includes(w)));
  get('Cards').innerHTML=(page===0?[0,1]:[page]).map(i=>{
   const section=subset.filter(x=>x.group===i);
   if(!section.length)return '';
   return (page===0?'<h3 class="bp-section">'+(i?'Antiques':t('Regular shop','Loja normal'))+' <span>'+section.length+'</span></h3>':'')+section.map(r=>{
   const on=picks.includes(r.id);
   return '<article><button data-build-id="'+E(r.id)+'" aria-pressed="'+on+'">'+r.art+'<span><b>'+E(r.name)+'</b><small>'+(r.cost?gold(r.cost):'')+(r.cost&&r.info?' · ':'')+E(r.info)+'</small>'+(r.group<=1?'<small class="bp-cap">Sockets · '+socketState(r).label+'</small>':'')+'</span><strong class="bp-add">'+(on?t('✓ Added','✓ Na build'):t('+ Add','+ Adicionar'))+'</strong></button>'+r.more+'</article>';
   }).join('');
  }).join('')||'<p>'+t('No matches','Sem resultados')+'</p>';
  for(const img of body.querySelectorAll('img')){img.addEventListener('error',()=>img.remove(),{once:true});if(img.complete&&!img.naturalWidth)img.remove()}
 }
 get('Plans').onchange=e=>{b.index=Number(e.target.value);redraw()};
 get('Name').oninput=e=>{plan().name=e.target.value;get('Plans').selectedOptions[0].textContent=plan().name||'Build '+(b.index+1);saveBuild();get('Warning').textContent=warning};
 get('New').onclick=()=>{builds(el,'new');el.scrollIntoView({block:'start'})};
 get('Copy').onclick=()=>{b.index=b.plans.push({name:plan().name.slice(0,44)+' (2)',picks:[...plan().picks],sockets:structuredClone(plan().sockets||{})})-1;redraw()};
 get('Delete').onclick=()=>{if(!confirm(t('Delete this build? ','Apagar esta build? ')+plan().name))return;b.plans.splice(b.index,1);if(!b.plans.length)b.plans.push(blank(1));b.index=0;redraw()};
 body.onchange=e=>{
  const target=e.target,box=target.closest('.bp-sockets');if(!box)return;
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
  const id=d.buildId||d.remove||d.move,r=lookup.get(id);if(!r)return;
  const p=plan().picks,i=p.indexOf(id);
  if(d.move){if(i>0)[p[i-1],p[i]]=[p[i],p[i-1]]}
  else if(i>=0){
   const linked=p.filter(k=>lookup.get(k)?.parent===id);
   if(linked.length&&!confirm(t('Remove the associated augments too?','Remover também os Augments associados?')))return;
   if(plan().sockets)delete plan().sockets[id];
   plan().picks=p.filter(k=>k!==id&&!linked.includes(k));
  }else{if(r.parent&&!p.includes(r.parent))p.push(r.parent);p.push(id)}
  saveBuild();paint();
 };
 paint();
}
window.midwayBuildDraw=builds;
if(extraPage==='builds')builds(document.getElementById('extraContent'));
document.getElementById('midwayLanguage')?.addEventListener('change',()=>{if(extraPage==='builds')builds(document.getElementById('extraContent'))});

window.midwayAugmentDraw=draw;window.midwayAugmentPlanner=drawPlanner;
document.getElementById('midwayLanguage')?.addEventListener('change',()=>{if(extraPage==='augments')draw(document.getElementById('extraContent'));drawPlanner()});
drawPlanner();if(extraPage==='augments')draw(document.getElementById('extraContent'));
})();
