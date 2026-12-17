(()=>{'use strict';
const data=window.MidwaySkillAugments, E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),t=(en,pt)=>document.documentElement.lang==='pt-PT'?pt:en;
let kind='skill',hero='all',query='',limit=36;const rarityChoices=new Map();
const rank=()=>[t('Common','Comum'),t('Uncommon','Incomum'),t('Rare','Raro'),t('Legendary','Lendário')];
const human=s=>String(s).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
const all=()=>[...data.records.map(r=>({...r,kind:'skill',groups:r.abilities.map(a=>({id:a.id,name:human(a.id),values:a.values}))})),...V18_DATA.flatMap(s=>s.augments.map(a=>({id:s.id+'/'+a.id,kind:'souvenir',name:human(a.id),souvenir:s.name,image:s.image,groups:[{name:s.name,values:a.values}]})))];
const selected=()=>Array.isArray(state.runAugments)?state.runAugments:[];
const tiles=(v,id)=>'<div class="souv-modifier"><span>'+E(human(v.stat))+'</span><div class="souv-ranks">'+v.tiers.map((x,i)=>'<button type="button" class="souv-rank rank-'+i+' aug-rarity" data-aug-tier="'+i+'" aria-pressed="'+((rarityChoices.get(id)??0)===i)+'" aria-label="'+E(rank()[i]+' · '+human(v.stat)+' · '+x)+'"><small>'+E(rank()[i])+'</small><b>'+E(x)+'</b></button>').join('')+'</div></div>';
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
function catalog(h){
 const list=[],souvenirs=new Map(V18_DATA.filter(s=>v18Pool(s.name,h)).map(s=>[s.name,s]));
 function add(group,id,name,art,cost=0,info='',more='',parent=''){list.push({group,id,name,art,cost,info,more,parent})}
 for(const index of shop.heroes[h]){
  const [name,cost,slug]=shop.items[index];
  add(0,'i:'+slug,name,'<img class="icon" loading="lazy" alt="" src="https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/'+slug+'.png">',cost);
 }
 for(const a of items.filter(i=>i.heroes.includes(h)))add(1,'a:'+a.id,a.name,icon(a.name),a.total,done(a)?t('Owned','Adquirido'):'',
  '<details><summary>'+t('Recipe','Receita')+'</summary>'+a.routes.map(r=>'<p>'+r.map(E).join(' + ')+' + '+E(a.scroll)+' '+t('scroll','receita')+'</p>').join('')+'</details>');
 for(const s of souvenirs.values())add(2,'s:'+s.id,s.name,v17Art(s.name),0,(s.main.includes(h)?t('Main','Principal'):'Flex')+(state.souvenirDone?.includes(s.name)?' · ✓':''),
  '<details><summary>'+t('Effect','Efeito')+'</summary><p>'+E(s.effect)+'</p></details>');
 for(const a of all()){
  const skill=a.kind==='skill',s=souvenirs.get(a.souvenir);
  if(skill?a.hero!==h:!s)continue;
  const more='<details><summary>'+t('Values by rarity','Valores por raridade')+'</summary>'+a.groups.map(g=>'<b>'+E(g.name)+'</b>'+g.values.map(v=>'<p>'+E(human(v.stat))+'</p><div class="souv-ranks">'+v.tiers.map((value,i)=>'<div class="souv-rank rank-'+i+'"><small>'+E(rank()[i])+'</small><b>'+E(value)+'</b></div>').join('')+'</div>').join('')).join('')+'</details>';
  add(skill?3:4,'u:'+a.id,a.name,skill?skillArt(a.groups[0]):v17Art(s.name),0,skill?'':s.name,more,skill?'':'s:'+s.id);
 }
 return list;
}
function builds(el){
 if(!el)return;
 const storage='midway-builds-v1-'+(window.MidwayPrivateAccount||'local');
 if(storage!==key){
  key=storage;heroPick='';book={};
  try{const saved=JSON.parse(localStorage.getItem(key));if(saved?.book&&typeof saved.book==='object'&&!Array.isArray(saved.book)){book=saved.book;choose(saved.heroPick)}}catch{}
  if(!heroPick&&state.hero)choose(state.hero);
 }
 const opts=heroes.map(h=>'<option '+(h===heroPick?'selected':'')+' value="'+E(h)+'">'+E(h)+'</option>').join('');
 el.innerHTML='<section class="bp" data-no-i18n><div class="bp-header">'+(heroPick?icon(heroPick):'')+'<div><h2>Build Planner</h2><small>'+t('Saved in this browser · Separate from your active run','Guardado neste browser · Independente da run atual')+'</small></div><select id="bpHero" aria-label="'+t('Hero','Herói')+'"><option disabled '+(!heroPick?'selected':'')+'>'+t('Choose a hero','Escolhe um herói')+'</option>'+opts+'</select></div><p id="bpWarning" role="alert"></p><div id="bpBody"></div></section>';
 const get=id=>el.querySelector('#bp'+id),body=get('Body');
 function redraw(){saveBuild();builds(el)}
 get('Hero').onchange=e=>{choose(e.target.value);redraw()};
 if(!heroPick){
  body.className='bp-grid';
  body.innerHTML=heroes.map(h=>'<button data-pick-hero="'+E(h)+'">'+icon(h)+' '+E(h)+'</button>').join('');
  body.onclick=e=>{const b=e.target.closest('[data-pick-hero]');if(b){choose(b.dataset.pickHero);redraw()}};
  return;
 }
 const b=current(),entries=catalog(heroPick),lookup=new Map(entries.map(x=>[x.id,x]));
 const groups=[t('Shop','Loja'),'Antiques','Souvenirs',t('Skill augments','Augments de skills'),t('Souvenir augments','Augments de Souvenirs')];
 const options=b.plans.map((p,i)=>'<option value="'+i+'" '+(i===b.index?'selected':'')+'>'+E(p.name||'Build '+(i+1))+'</option>').join('');
 body.innerHTML='<div class="bp-layout"><aside><div class="bp-row"><select id="bpPlans" aria-label="Build">'+options+'</select><button id="bpNew">+ '+t('New','Nova')+'</button></div><input id="bpName" maxlength="48" aria-label="'+t('Build name','Nome da build')+'" value="'+E(plan().name)+'"><div class="bp-row"><button id="bpCopy">'+t('Duplicate','Duplicar')+'</button><button id="bpDelete">'+t('Delete','Apagar')+'</button></div><div id="bpList"></div></aside><div class="bp-catalog"><div id="bpTabs"></div><input type="search" id="bpSearch" placeholder="'+t('Search this pool','Pesquisar nesta lista')+'" value="'+E(search)+'"><div class="bp-grid" id="bpCards"></div><p class="notice">'+t('Base prices before discounts. Regular shop pool','Preços base antes de descontos. Itens normais da loja')+' · <a href="https://dotaantiques.com/items" target="_blank" rel="noopener noreferrer">Dota Antiques</a> · 16/12/2026</p></div></div>';
 function paint(){
  get('Warning').textContent=warning;
  const picks=plan().picks,rows=picks.map(id=>lookup.get(id)).filter(Boolean);
  const gold=n=>n.toLocaleString(document.documentElement.lang)+' '+t('gold','ouro');
  get('List').innerHTML='<div class="bp-total"><b>'+E(heroPick)+'</b><strong>'+gold(rows.reduce((n,r)=>n+r.cost,0))+'</strong></div>'+
   (rows.length?rows.map((r,i)=>'<div class="bp-pick">'+r.art+'<div><small>'+E(groups[r.group])+(r.parent?' · '+E(r.info):'')+'</small><b>'+E(r.name)+'</b></div><button data-move="'+E(r.id)+'" '+(!i?'disabled':'')+' aria-label="'+t('Move up','Subir')+' '+E(r.name)+'">↑</button><button data-remove="'+E(r.id)+'" aria-label="'+t('Remove','Remover')+' '+E(r.name)+'">×</button></div>').join(''):'<p class="notice">'+t('Pick items in purchase order. Add souvenirs and upgrades to plan the run.','Escolhe itens por ordem de compra. Acrescenta Souvenirs e melhorias para planear a run.')+'</p>');
  get('Tabs').innerHTML=groups.map((g,i)=>'<button data-pool="'+i+'" aria-pressed="'+(page===i)+'">'+E(g)+' · '+entries.filter(x=>x.group===i).length+'</button>').join('');
  const subset=entries.filter(x=>x.group===page&&(x.name+' '+x.info).toLowerCase().includes(search.trim().toLowerCase()));
  get('Cards').innerHTML=subset.map(r=>{
   const on=picks.includes(r.id);
   return '<article><button data-build-id="'+E(r.id)+'" aria-pressed="'+on+'">'+r.art+'<span><b>'+E(r.name)+'</b><small>'+(r.cost?gold(r.cost):'')+(r.cost&&r.info?' · ':'')+E(r.info)+'</small></span><strong>'+(on?'✓':'+')+'</strong></button>'+r.more+'</article>';
  }).join('')||'<p>'+t('No matches','Sem resultados')+'</p>';
  for(const img of body.querySelectorAll('img')){img.addEventListener('error',()=>img.remove(),{once:true});if(img.complete&&!img.naturalWidth)img.remove()}
 }
 get('Plans').onchange=e=>{b.index=Number(e.target.value);redraw()};
 get('Name').oninput=e=>{plan().name=e.target.value;get('Plans').selectedOptions[0].textContent=plan().name||'Build '+(b.index+1);saveBuild();get('Warning').textContent=warning};
 get('New').onclick=()=>{b.index=b.plans.push(blank(b.plans.length+1))-1;redraw()};
 get('Copy').onclick=()=>{b.index=b.plans.push({name:plan().name.slice(0,44)+' (2)',picks:[...plan().picks]})-1;redraw()};
 get('Delete').onclick=()=>{if(!confirm(t('Delete this build? ','Apagar esta build? ')+plan().name))return;b.plans.splice(b.index,1);if(!b.plans.length)b.plans.push(blank(1));b.index=0;redraw()};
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
