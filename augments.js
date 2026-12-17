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
 const choices=socketTypes.filter(x=>x.key==='stats'||x.key==='amp'||(r.active&&(x.key==='charge'||scalable[r.id]?.active))).flatMap(x=>x.values.flatMap((v,i)=>v?[{id:x.key+i,tier:i,type:x.key,amount:v,label:rarityMarker[i]+' '+x.label()+' · '+rank()[i]+' +'+v+(x.key==='charge'?'':'%')}]:[]));
 const slots=Array.from({length:count},(_,i)=>choices.find(x=>x.id===saved?.slots?.[i])?.id||'');
 const label=custom?count+' '+t('manual','manual'):String(count);
 return {count,choices,slots,label,custom};
}
// Only Valve apply_stat_bonus / apply_active_bonus fields with known level-one bases.
// Source: dark_carnival/scripts/npc/npc_items_levels_override.txt, npc_items_custom.txt,
// Midway Wiki data/items.json. Keep per-use sequences (e.g. Avatar) distinct.
const scalable={"i:ultimate_scepter":{"stats":[["bonus_all_stats",10],["bonus_health",175],["bonus_mana",175]]},"i:aghanims_shard":{},"i:arcane_blink":{"active":[["blink_range",1400],["blink_range_clamp",1120],["heal_amount",250],["mana_amount",100]],"stats":[["bonus_intellect",25]]},"i:assault":{"stats":[["bonus_attack_speed",30],["bonus_armor",10],["aura_radius",1200],["aura_attack_speed",30],["aura_positive_armor",5],["aura_negative_armor",-5]]},"i:bfury":{"stats":[["bonus_damage",50],["bonus_health_regen",7.5],["bonus_mana_regen",2.75],["cleave_damage_percent",60],["cleave_damage_percent_creep",40],["quelling_bonus",10],["quelling_bonus_ranged",5],["cleave_starting_width",150],["cleave_ending_width",360],["cleave_distance",650],["upgraded_cleave_bonus",25],["upgraded_damage_bonus",15]]},"i:black_king_bar":{"stats":[["bonus_strength",10],["bonus_damage",24]],"active":[["spell_reduce",60],["duration",[9,8,7]]]},"i:bloodstone":{"stats":[["bonus_health",625],["bonus_mana",450],["bonus_intellect",15],["spell_lifesteal",20,1],["aura_spell_vulnerability",8],["aura_radius",1200]],"active":[["spell_lifesteal_while_active",70],["buff_duration",5]]},"i:bloodthorn":{"stats":[["bonus_intellect",25],["bonus_attack_speed",70],["bonus_mana_regen",4],["bonus_damage",20]],"active":[["silence_damage_percent",60],["spell_amp_debuff",35],["proc_damage_heroes",50],["proc_damage_creeps",20],["silence_duration",5],["duration",6]]},"i:boots_of_bearing":{"stats":[["aura_movement_speed",15],["aura_health_regen",2.5],["bonus_str",8],["bonus_movement_speed",65],["bonus_health_regen",18],["radius",1200]],"active":[["bonus_attack_speed_pct",50],["bonus_movement_speed_pct",15],["duration",6],["bonus_ms_duration",1.5],["heal_amount",400]]},"i:butterfly":{"stats":[["bonus_agility",30],["bonus_evasion",30,1],["bonus_attack_speed",30],["bonus_damage",30]]},"i:caduceus":{"stats":[["bonus_strength",8],["bonus_agility",8],["bonus_intellect",20],["bonus_health",175],["bonus_health_regen",6],["bonus_mana_regen",3],["bonus_spell_damage",175],["slow",40],["slow_duration",2],["bonus_heal",200],["haste",20],["haste_duration",2]],"active":[["push_length",600],["enemy_cast_range",850]]},"i:crellas_crozier":{"stats":[["bonus_all_stats",6],["bonus_health",450],["bonus_mana",450],["radius",900],["health_steal",30]],"active":[["active_radius",900],["movespeed_steal_pct",6],["active_health_steal",90],["duration",4],["stack_duration",2]]},"i:greater_crit":{"stats":[["bonus_damage",88],["crit_chance",30],["crit_multiplier",225]]},"i:ethereal_blade":{"stats":[["bonus_agility",25],["bonus_strength",25],["bonus_intellect",25]],"active":[["blast_movement_slow",-80],["blast_stat_multiplier",1],["blast_damage_base",50],["ethereal_damage_bonus",-30],["projectile_speed",1400],["duration",4],["duration_ally",4]]},"i:skadi":{"stats":[["bonus_all_stats",32],["cold_slow_melee",-20],["cold_attack_slow_melee",-25],["cold_slow_ranged",-40],["cold_attack_slow_ranged",-25],["restoration_reduction",50],["cold_duration",3]]},"i:gungir":{"stats":[["bonus_hp",450],["bonus_mana",200],["bonus_intellect",20],["bonus_aoe",60]],"active":[["radius",340],["duration",2],["active_damage",200],["travel_damage_radius",150]]},"i:guardian_greaves":{"stats":[["bonus_movement",55],["bonus_armor",5],["bonus_mana",150],["mana_regen",1],["aura_health_regen",2.5],["aura_mana_regen",1.5],["aura_radius",1200]],"active":[["replenish_health",325],["replenish_mana",200],["replenish_radius",1200]]},"i:harpoon":{"stats":[["bonus_damage",25],["bonus_strength",30],["bonus_agility",15],["base_attack_range_melee",25],["bonus_mana_regen",2.5],["movement_slow",100],["slow_duration",1]],"active":[["pull_distance_pct",35],["min_distance",100],["max_distance",1000],["cast_range_enemy",700],["push_length",600],["projectile_speed",2000],["pull_duration",0.3]]},"i:hurricane_pike":{"stats":[["bonus_intellect",15],["bonus_health",200],["bonus_agility",20],["bonus_strength",15],["base_attack_range",130],["bonus_attack_speed",100]],"active":[["push_length",600],["enemy_length",425],["cast_range_enemy",425],["max_attacks",5],["range_duration",5]]},"i:hydras_breath":{"stats":[["strength",15],["agility",30],["damage",25],["count",3],["secondary_target_range_bonus",150],["secondary_target_angle",120],["proc_chance",30],["proc_dmg_pct",75],["base_proc_dmg",20],["base_attack_range",150],["poison_base_damage",60],["poison_duration",3]]},"i:kaya_and_sange":{"stats":[["bonus_strength",16],["bonus_intellect",16],["slow_resistance",25,1],["mana_regen_multiplier",25,1],["spell_amp",10,1],["hp_regen_amp",20,1],["manacost_reduction",25,1]]},"i:manta":{"stats":[["bonus_strength",10],["bonus_agility",26],["bonus_intellect",10],["bonus_attack_speed",15],["bonus_movement_speed",6,1]],"active":[["images_count",2],["illusion_effectiveness",35],["illusion_duration",18],["invuln_duration",0.1],["vision_radius",1000]]},"i:mjollnir":{"stats":[["bonus_damage",25],["bonus_attack_speed",90],["chain_chance",25],["chain_damage",180],["chain_strikes",12],["chain_radius",650],["illusion_multiplier_pct",100]],"active":[["static_chance",20],["static_strikes",4],["static_damage",225],["static_primary_radius",600],["static_seconary_radius",900],["static_radius",900],["static_duration",12]]},"i:monkey_king_bar":{"stats":[["bonus_damage",55],["bonus_attack_speed",50],["bonus_chance",80],["bonus_chance_damage",70],["bonus_chance_damage_illu",30]]},"i:moon_shard":{"stats":[["bonus_attack_speed",140],["bonus_night_vision",400]],"active":[["consumed_bonus",60],["consumed_bonus_night_vision",200]]},"i:octarine_core":{"stats":[["bonus_health",450],["bonus_mana",450],["bonus_mana_regen",6],["bonus_cooldown",20,1]]},"i:overwhelming_blink":{"active":[["blink_range",1200],["blink_range_clamp",960],["radius",800],["movement_slow",35],["attack_slow",70],["damage_base",100],["damage_pct_instant",50],["damage_pct_over_time",100],["duration",4.5]],"stats":[["bonus_strength",25]]},"i:devastator":{"stats":[["bonus_intellect",40],["bonus_attack_speed",40],["bonus_armor",7],["bonus_mana_regen",1.5],["projectile_speed",300],["int_damage_multiplier",0.85],["slow",25],["active_mres_reduction",15],["slow_duration",4],["reduction_duration",4]]},"i:refresher":{"stats":[["bonus_health_regen",14],["bonus_mana_regen",7]]},"i:ristuls_devotion":{"stats":[["armor",8],["mana_regen",1],["armor_aura",2],["mana_regen_aura",1],["lifesteal_aura",20],["spell_lifesteal_aura",18],["damage_aura",18],["aura_radius",1200],["lifesteal_creeps_tooltip",12]]},"i:berserkers_sabatons":{"stats":[["bonus_movement_speed_ranged",45],["bonus_movement_speed_melee",55],["bonus_damage",40],["bonus_attack_speed",30],["bonus_armor",10],["bonus_health_regen",5]],"active":[["phase_movement_speed",20],["phase_movement_speed_range",10],["unholy_bonus_damage",40],["unholy_bonus_strength",30],["unholy_bonus_armor",5],["unholy_bonus_slow_resistance",40]]},"i:sange_and_yasha":{"stats":[["bonus_strength",16],["bonus_agility",16],["status_resistance",16,1],["bonus_attack_speed",20],["movement_speed_percent_bonus_melee",10],["movement_speed_percent_bonus",10,1],["hp_regen_amp",20,1],["slow_resistance",30,1]]},"i:satanic":{"stats":[["bonus_strength",25],["bonus_damage",25],["lifesteal_percent",25,1]],"active":[["unholy_lifesteal_percent",145],["unholy_duration",6]]},"i:shivas_guard":{"stats":[["bonus_armor",17],["bonus_aoe",60],["aura_radius",1200],["aura_attack_speed",-40]],"active":[["blast_damage",225],["blast_movement_speed",-30],["blast_radius",840],["blast_speed",400],["blast_debuff_duration",4]]},"i:starforge":{"stats":[["bonus_strength",24],["bonus_agility",24],["bonus_intellect",40],["spell_amp",6,1],["mana_regen_multiplier",20,1],["passive_debuff_duration",3],["slow_pct",15],["burn_per_second",60]],"active":[["burn_dps_units",60],["burn_slow",15],["burn_duration",6],["stun_duration",0.75],["impact_radius",400],["impact_damage_units",300],["building_damage_pct",75]]},"i:swift_blink":{"active":[["blink_range",1200],["blink_range_clamp",960],["bonus_agi_active",35],["duration",6]],"stats":[["bonus_agility",25],["bonus_movement",40]]},"i:wind_waker":{"stats":[["bonus_movement_speed",25],["bonus_mana_regen",3],["bonus_intellect",35]],"active":[["tornado_speed",300],["cyclone_duration",2.5],["tooltip_drop_damage",50]]},"i:yasha_and_kaya":{"stats":[["bonus_agility",16],["bonus_intellect",16],["bonus_attack_speed",20],["mana_regen_multiplier",25,1],["movement_speed_percent_bonus_melee",10],["movement_speed_percent_bonus",10,1],["spell_amp",10,1],["cast_speed_pct",25,1]]},"a:vambrace":{"stats":[["bonus_primary_stat",15],["bonus_secondary_stat",10],["bonus_health",175],["bonus_health_regen",3],["bonus_max_mana_percentage",10],["bonus_mana_regen",3],["bonus_armor",6],["bonus_attack_speed",20]]},"a:apex":{"stats":[["bonus_primary_stat",15],["bonus_secondary_stat",10],["bonus_health",175],["bonus_health_regen",3],["bonus_max_mana_percentage",10],["bonus_mana_regen",3],["bonus_armor",6],["bonus_attack_speed",20],["primary_stat",75],["primary_stat_universal",40]]},"a:treads":{"stats":[["bonus_movement_speed",70],["bonus_attack_speed",30],["bonus_all_stats",12],["bonus_selected_stat",30],["bonus_selected_health",275],["bonus_selected_health_regen",5],["bonus_selected_max_mana_percentage",12],["bonus_selected_mana_regen",5],["bonus_selected_armor",8],["bonus_selected_attack_speed",40]]},"a:prism":{"stats":[["bonus_all_stats",15],["bonus_cooldown",20,1],["bonus_health_regen",8],["bonus_mana_regen",4]]},"a:timeless":{"stats":[["bonus_health",225],["bonus_intellect",35],["spell_amp",15,1],["debuff_amp",15,1]]},"a:telescope":{"stats":[["bonus_mana",325],["bonus_mana_regen",4],["bonus_intellect",20],["bonus_agility",15],["bonus_strength",15],["self_cast_range",150],["attack_range",150],["cast_range",150],["aura_range",1200]]},"a:wand":{"stats":[["bonus_intellect",50],["spell_amp",10,1],["mana_regen_multiplier",20,1]],"active":[["bubble_heal_per_tick",130],["bubble_duration",3],["AbilityCastRange",700]]},"a:force":{"stats":[["bonus_movement_speed",115],["hp_regen",30],["bonus_health",175],["bonus_intellect",10],["bonus_mana",300],["bonus_mana_regen",2.5],["cast_range_bonus",200]],"active":[["push_length",750],["AbilityCastRange",750]]},"a:cloak":{"stats":[["bonus_armor",10],["bonus_move_speed",35],["bonus_magical_armor",25,1],["bonus_health",225],["bonus_mana",225]],"active":[["active_movement_speed",20],["target_armor",5.5],["target_attack_speed",60],["target_movement_speed",25],["barrier_block",550],["duration",7],["AbilityCastRange",800]]},"a:devil":{"stats":[["bonus_all_stats",11],["bonus_health",250],["bonus_mana",475],["cast_range_bonus",210],["cast_range_bonus_per_level",30]],"active":[["damage",900],["damage_per_level",100],["AbilityCastRange",640]]},"a:book":{"stats":[["bonus_strength",35],["bonus_intellect",45]],"active":[["summon_duration",65],["warrior_health_tooltip",1600],["warrior_damage_tooltip",134],["warrior_mana_break_tooltip",50],["explosion",800],["archer_health_tooltip",1300],["archer_damage_tooltip",131],["archer_move_speed",9]]},"a:armor":{"stats":[["bonus_all_stats",5],["bonus_health",250],["barrier_per_stack",120],["health_regen",15],["magic_resistance",30,1],["armor",5],["bonus_aoe_radius",1200],["bonus_aoe_armor",5],["bonus_aoe_mres",10]],"active":[["barrier_block",425],["barrier_block_creep",425],["active_reflection_pct",25],["barrier_duration",8],["barrier_radius",1200],["AbilityCastRange",1200]]},"a:giant":{"stats":[["bonus_strength",40],["bonus_health_regen",5],["pct_str_damage_per_second",100],["damage_radius",100]]},"a:minotaur":{"stats":[["bonus_strength",20],["slow_resistance",25,1],["bonus_health",350],["bonus_health_regen",6],["bonus_movement_speed",25]],"active":[["movement_speed",900],["stun_duration",1.5],["knockback_distance",150],["bash_radius",250],["vision_radius",400],["vision_duration",0.94],["movement_speed_damage_multiplier",25],["debuff_immune_duration",3]]},"a:havoc":{"stats":[["bonus_damage",35],["bonus_strength",35],["aoe_bonus",60]],"active":[["range",400],["slow",55],["slow_duration",3],["pull_distance",100],["nuke_base_dmg",195],["nuke_str_dmg",1.65],["knockback_duration",0.2]]},"a:paladin":{"stats":[["bonus_damage",45],["bonus_strength",20],["slow_resistance",30,1],["hp_regen_amp",15,1],["attack_lifesteal",20,1],["spell_lifesteal",10,1]]},"a:robe":{"stats":[["bonus_health",300],["bonus_health_regen",10],["bonus_armor",6],["block_damage_melee",75],["block_damage_ranged",50],["block_chance",60],["armor_aura_radius",1200],["bonus_damage",60],["evasion",25,1],["aura_damage",75],["aura_damage_illusions",35],["aura_radius",650]],"active":[["block_damage_active",70],["block_chance_active",100],["max_hp_pct",2],["duration",7],["bonus_aoe_radius",1200],["nuke_base_damage",200],["nuke_max_hp_pct",10],["AbilityCastRange",1200]]},"a:elven":{"stats":[["bonus_armor",6],["bonus_move_speed",30],["bonus_evasion",30,1],["bonus_attack_speed",60]]},"a:slippers":{"stats":[["bonus_movement_speed",65],["bonus_damage_melee",50],["bonus_damage_range",25],["bonus_armor",6],["lifesteal_percent",25,1],["bonus_evasion",20,1]],"active":[["phase_movement_speed",30],["phase_movement_speed_range",15],["berserk_bonus_attack_speed",110],["berserk_slow_resist_melee",30],["berserk_slow_resist",15],["sprint_duration",4],["AbilityCastRange",100]]},"a:penta":{"stats":[["damage",87],["bonus_armor",7],["melee_attack_range",100],["crit_multiplier",185],["maim_slow_movement",40],["maim_slow_attack",60],["maim_duration",3]]},"a:watcher":{"stats":[["bonus_damage",80],["corruption_armor",-8],["bonus_damage_per_kill",2],["max_damage",35],["bonus_armor",8],["bonus_regen",8],["corruption_duration",7]],"active":[["bonus_physical_damage",25],["cone_angle",60],["radius",800],["stone_duration",4],["AbilityCastRange",100]]},"a:prince":{"stats":[["bonus_health",200],["bonus_magical_armor",18,1],["bonus_health_regen",5.5],["bonus_mana_regen",4.3],["bonus_damage",26],["hex_duration",1.5],["cc_immune_damage",200],["burn_dps",35],["burn_duration",3],["spell_amp_debuff",40],["dps",35],["mage_slayer_duration",3]]},"a:khanda":{"stats":[["bonus_all_stats",6],["bonus_health_regen",5.5],["bonus_mana_regen",2.25],["bonus_damage",32],["bonus_spell_damage",150],["attack_damage_pct",60],["crit_chance",30],["crit_multiplier",200]]},"a:ballista":{"stats":[["bonus_attack_damage",15],["bonus_agility",15],["bonus_strength",10],["bonus_intellect",10],["attack_range_bonus",400],["active_bonus_attack_range",350],["certain_strike_damage",250],["knockback_distance",50],["bonus_damage",65],["knockback_duration",0.2]]},"a:vindicator":{"stats":[["bonus_damage",60],["bonus_attack_speed",30],["lifesteal_percent",22,1],["bonus_agility",20],["movement_speed_percent_bonus",9,1],["vengeance_bonus_damage",30],["vengeance_bonus_armor",20]],"active":[["berserk_bonus_attack_speed",100],["berserk_bonus_movement_speed_melee",12],["berserk_bonus_movement_speed",6],["berserk_slow_resist_melee",30],["berserk_slow_resist",15],["berserk_duration",6]]},"a:trident":{"stats":[["bonus_strength",30],["bonus_agility",30],["bonus_intellect",30],["bonus_damage",30],["status_resistance",30,1],["slow_resistance",30,1],["hp_regen_amp",30,1],["bonus_attack_speed",30],["movement_speed_percent_bonus",15,1],["spell_amp",15,1],["mana_regen_multiplier",30,1],["cast_speed_pct",30,1]]}};
function itemProjection(r,assigned){
 const values=scalable[r.id];
 if(!values||!assigned.some(Boolean))return '';
 const fmt=v=>Number(v.toFixed(2)).toLocaleString(document.documentElement.lang,{maximumFractionDigits:2});
 const amplifiers=assigned.filter(x=>x?.type==='amp');
 const boost=amplifiers.length===1?1+amplifiers[0].amount/100:1;
 const total=k=>assigned.reduce((n,x)=>n+(x?.type===k?x.amount:0),0);
 const sections=['stats','active'].map(k=>{
  const extra=total(k)*boost;
  if(!extra)return '';
  const heading=k==='active'?t('Active ability','Habilidade ativa'):t('Stats & passives','Stats e passivas');
  if(!values[k])return '<small>'+heading+' · '+t('No scalable field confirmed','Sem valor escalável confirmado')+'</small>';
  const rows=values[k].map(([key,base,pct])=>{
   const names={push_length:t('Push distance','Distância do empurrão'),AbilityCastRange:t('Cast range','Alcance de lançamento'),cast_range_bonus:t('Bonus cast range','Alcance adicional'),bonus_all_stats:t('All attributes','Todos os atributos'),bonus_intellect:t('Intelligence','Inteligência'),bonus_health:t('Health','Vida'),bonus_movement_speed:t('Move speed','Velocidade de movimento'),unholy_lifesteal_percent:t('Bonus lifesteal','Roubo de vida adicional'),spell_reduce:t('Magic resistance','Resistência mágica')};
   const label=names[key]||human(key.replace(/^bonus_/,'').replace(/_tooltip$/,'').replace(/_(percent|pct)$/,'')).replace(/\bhp\b/gi,'HP').replace(/\bao[eE]\b/gi,'AoE');
   const unit=pct||/(?:pct|percent|chance)$|^crit_multiplier$|^spell_reduce$/.test(key)?'%':/duration/.test(key)?'s':'';
   const show=f=>[base].flat().map(v=>fmt(v*f)+unit).join(' / ');
   return '<div class="bp-diff"><span>'+E(label)+'</span><span>'+show(1)+' → <b>'+show(1+extra/100)+'</b></span></div>';
  }).join('');
  return '<h4>'+heading+' · +'+fmt(extra)+'%</h4>'+rows;
 }).join('');
 const charges=total('charge');
 if(!sections&&!charges)return '';
 return '<section class="bp-results"><b>'+t('Estimated item values','Valores estimados do item')+'</b>'+sections+
 (charges?'<div class="bp-diff">'+t('Extra charge','Carga extra')+' <b>+1</b></div>':'')+
 '<small>'+t('Base → planned. Additive bonuses before game caps and rounding.','Base → planeado. Soma dos bónus antes dos limites e arredondamentos do jogo.')+
 (amplifiers.length>1?t(' Multiple amplifiers excluded.',' Vários amplificadores excluídos.'):'')+'</small></section>';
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
 slots.map((value,i)=>'<label><span>'+(i+1)+'</span><select data-rank="'+(value?value.slice(-1):'empty')+'" data-slot="'+i+'" aria-label="'+E(r.name)+' · Socket '+(i+1)+'"><option value="">'+t('Empty','Livre')+'</option>'+choices.map(c=>'<option data-rank="'+c.tier+'" value="'+c.id+'" '+(c.id===value?'selected':'')+'>'+E(c.label)+'</option>').join('')+'</select></label>').join('')+hint+itemProjection(r,assigned)+'</details>';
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
