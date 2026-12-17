/* Shared-match comparisons from cached public scorecards; no snapshots or paid API calls. */
(function(){
'use strict';
const C=window.MidwayPartyCore,TRACKER='midway-steam-tracker-v1';
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const t=(en,pt)=>document.documentElement.lang==='pt-PT'?pt:en;
const num=v=>v==null?'—':Math.round(v).toLocaleString();
const pct=v=>v==null?'—':v.toFixed(1)+'%';
const opt=(v,label,selected)=>'<option value="'+e(v)+'" '+(String(v)===String(selected)?'selected':'')+'>'+e(label)+'</option>';
const heroImage=h=>typeof icon==='function'?icon(h):'';
const tile=(v,label,sub='')=>'<div class="party-tile"><small>'+e(label)+'</small><b>'+e(v)+'</b><small>'+e(sub)+'</small></div>';
const empty=msg=>'<p class="party-empty">'+e(msg)+'</p>';
let peerSort='runs',peerMin='3',peerLimit=10,comparison=null,loading=false,notice='',attemptedKey='',teammatesExpanded=false,rankingMode='average',recoveryBusy=false,recoveryStop=false,recoveryMessage='',recoveryProgress=null;
function partyData(){
 let tracker;try{tracker=JSON.parse(localStorage.getItem(TRACKER))}catch{}
 const account=window.MidwayPrivateAccount||tracker?.account||'',profile=tracker?.profiles?.[account],rows=Array.isArray(profile?.runs)?profile.runs:[];
 return {account,profile,rows,peers:C.frequentTeammates(rows,account).filter(p=>p.runs>=3)};
}
let ownIdentity=null;
const identityKey='midway-steam-identity-v1';
function safeIdentity(p,account){
 if(!p||p.account!==account||typeof p.name!=='string'||!p.name.trim())return null;
 let avatar=null;try{const u=new URL(p.avatar);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&['avatars.steamstatic.com','avatars.akamai.steamstatic.com','avatars.cloudflare.steamstatic.com','steamcdn-a.akamaihd.net'].includes(u.hostname))avatar=u.href}catch{}
 return {account,name:p.name.trim().slice(0,128),avatar,at:Date.now()};
}
function drawIdentity(){
 if(window.MidwayPrivateMode!==true)return;
 const account=window.MidwayPrivateAccount,select=document.getElementById('midwayLanguage');if(!select||!/^\d{1,10}$/.test(account||''))return;
 let el=document.getElementById('steamIdentity');if(!el){el=document.createElement('a');el.id='steamIdentity';el.className='steam-identity';el.target='_blank';el.rel='noopener noreferrer';el.href='https://steamcommunity.com/profiles/'+String(76561197960265728n+BigInt(account));select.after(el)}
 const name=ownIdentity?.name||t('Steam account','Conta Steam');
 el.innerHTML=avatarFor(account,{account})+'<span class="steam-identity-text"><b data-no-i18n title="'+e(name)+'">'+e(name)+'</b><small>'+t('Steam verified','Steam verificada')+'</small></span>';
 const img=el.querySelector('img');if(img)img.onerror=()=>img.remove();
}
async function loadIdentity(){
 if(window.MidwayPrivateMode!==true)return;
 const account=window.MidwayPrivateAccount;
 try{const p=JSON.parse(sessionStorage.getItem(identityKey));if(p?.account===account&&Number.isFinite(p.at)&&p.at<=Date.now()&&Date.now()-p.at<3600000){ownIdentity=safeIdentity(p,account);if(ownIdentity){ownIdentity.at=p.at;drawIdentity();draw();return}}}catch{}
 drawIdentity();
 try{const res=await fetch('/api/me',{method:'POST',credentials:'same-origin',signal:AbortSignal.timeout(10000)});if(!res.ok)return;const p=safeIdentity(await res.json(),account);if(!p||window.MidwayPrivateAccount!==account)return;ownIdentity=p;try{sessionStorage.setItem(identityKey,JSON.stringify(p))}catch{}drawIdentity();draw()}catch{}
}
function playerName(id,d){if(id===d.account)return ownIdentity?.account===id?ownIdentity.name:t('You','Tu');const p=d.profile?.teammateProfiles?.[id];return p?.name&&Number.isFinite(p.at)&&p.at<=Date.now()&&Date.now()-p.at<86400000?p.name:activityLabels.get(id)||t('Player ','Jogador ')+id}
function roster(d){return [d.account,...d.peers.slice(0,9).map(p=>p.id)].filter(Boolean)}
function groupMatches(d,ids){return [...new Set(d.rows.filter(r=>Array.isArray(r.teammates)&&r.teammates.some(p=>p&&ids.includes(p.id)&&p.id!==d.account)).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).map(r=>r.matchId).filter(id=>typeof id==='string'&&/^[1-9]\d{0,15}$/.test(id)))]}
function avatarFor(id,d){
 const p=id===d.account&&ownIdentity?.account===id?ownIdentity:d.profile?.teammateProfiles?.[id],name=playerName(id,d);let url;
 try{if(p?.at>Date.now()||Date.now()-p?.at>=86400000||!Number.isFinite(p?.at))throw Error();const u=new URL(p.avatar);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&['avatars.steamstatic.com','avatars.akamai.steamstatic.com','avatars.cloudflare.steamstatic.com','steamcdn-a.akamaihd.net'].includes(u.hostname))url=u.href}catch{}
 return '<span class="peer-avatar"><span>'+e(name.slice(0,2).toUpperCase())+'</span>'+(url?'<img loading="lazy" referrerpolicy="no-referrer" src="'+e(url)+'" alt="">':'')+'</span>';
}
function groupKey(d){const ids=roster(d),matches=groupMatches(d,ids);return {ids,matches,key:JSON.stringify([d.account,ids,matches])}}
const collectionOpen=new Set(),collectionMoreOpen=new Set();
function collectionPanel(d){
 if(window.MidwayPrivateMode!==true)return '';
 if(!activityCollections.length)return '<section class="party-panel party-collections"><h3>'+t('Collection Rankings','Classificação de coleções')+'</h3>'+empty(activityBusy?t('Loading collections…','A carregar coleções…'):t('No collection data yet.','Ainda sem dados de coleção.'))+'</section>';
 const antiqueCatalog=typeof items!=='undefined'?items:[],souvenirCatalog=typeof V18_DATA!=='undefined'?V18_DATA:[];
 const antiques=new Map(antiqueCatalog.map(i=>[i.id,i.name])),souvenirs=new Map(souvenirCatalog.map(i=>['item_dark_carnival_relic_'+i.id,i.name]));
 const detected=(v,k)=>[...new Set([...v[k]].map(id=>k==='antiques'?(typeof ANTIQUE_HISTORY_IDS!=='undefined'?antiques.get(ANTIQUE_HISTORY_IDS[id]):null):souvenirs.get(id)).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 const card=(k,title,total,symbol)=>{
  const players=activityCollections.map(v=>({...v,names:detected(v,k)})).sort((a,b)=>Number(b.decoded>0||b.names.length>0)-Number(a.decoded>0||a.names.length>0)||b.names.length-a.names.length||playerName(a.account,d).localeCompare(playerName(b.account,d)));
  let previous=-1,rank=0;
  const rows=players.map((v,i)=>{const known=v.decoded>0||v.names.length>0,count=v.names.length;if(known&&count!==previous){rank=i+1;previous=count}
   const key=k+':'+v.account,open=collectionOpen.has(key),percent=known&&total?Math.min(100,Math.round(count/total*100)):null;
   const coverage=v.decoded===0?(count?t('Partial inventory','Inventário parcial'):t('No data yet','Ainda sem dados')):v.decoded<v.tracked?v.decoded+'/'+v.tracked+' '+t('matches with items','partidas com itens'):'';
   const art=n=>k==='antiques'&&typeof icon==='function'?icon(n,true):k==='souvenirs'&&typeof v17Art==='function'?v17Art(n):'';
   return '<details class="party-collection-player '+(known?'rank-'+rank:'unranked')+'" data-collection-key="'+e(key)+'" '+(open?'open':'')+'><summary class="party-collection-row"><span class="party-medal">'+(known?rank:'—')+'</span>'+avatarFor(v.account,d)+'<span class="party-collection-info"><b>'+e(playerName(v.account,d))+'</b><span class="party-collection-meter" aria-hidden="true"><i style="width:'+(percent??0)+'%"></i></span>'+(coverage?'<small>'+coverage+'</small>':'')+'</span><span class="party-collection-count"><strong class="party-collection-value">'+(known?count+' / '+total:'—')+'</strong>'+(known?'<small>'+percent+'%</small>':'')+'</span></summary><div class="party-collection-detail"><small>'+v.decoded+' / '+v.tracked+' '+t('matches with item data','partidas com dados de itens')+'</small><div class="party-collection-items">'+(known?(v.names.length?v.names.map(n=>'<span class="party-collection-item">'+art(n)+'<b>'+e(n)+'</b></span>').join(''):'<small>'+t('No catalogue items detected.','Nenhum item do catálogo detetado.')+'</small>'):'<small>'+t('No item-level scorecards available yet.','Ainda sem scorecards com itens disponíveis.')+'</small>')+'</div></div></details>';
  });
  return '<article class="party-collection-card"><div class="party-award-head"><span class="party-award-icon" aria-hidden="true">'+symbol+'</span><div><h3>'+title+'</h3><small>'+total+' '+t('collectible items','itens colecionáveis')+'</small></div></div>'+rows.slice(0,5).join('')+(rows.length>5?'<details class="party-collection-rest" data-collection-more="'+k+'" '+(collectionMoreOpen.has(k)?'open':'')+'><summary>'+t('Full ranking','Classificação completa')+'</summary>'+rows.slice(5).join('')+'</details>':'')+'</article>';
 };
 return '<section class="party-panel party-collections"><div class="topline"><div><h3>'+t('Collection Rankings','Classificação de coleções')+'</h3><p class="muted">'+t('Click a player to see their collection.','Seleciona um jogador para ver a coleção.')+'</p></div><button id="partyCollectionRefresh" '+(activityBusy?'disabled':'')+'>'+t('Refresh','Atualizar')+'</button></div><div class="party-collection-grid">'+card('antiques',t('Uniques / Antiques','Uniques / Antiques'),antiques.size,'◈')+card('souvenirs','Souvenirs',souvenirs.size,'✦')+'</div><small class="muted">'+t('Only wins count. Open a group match to see recorded items, including losses.','Só as vitórias contam. Abre uma partida do grupo para ver os itens registados, mesmo nas derrotas.')+'</small>'+(activityError?'<p class="muted">'+t('Shared archive unavailable; showing last successful collection snapshot.','Arquivo partilhado indisponível; a mostrar a última coleção recuperada.')+'</p>':'')+'</section>';
}
function rankingsPanel(d){
 const own=groupKey(d),privateMode=window.MidwayPrivateMode===true,merged=new Map();
 // One scorecard per player per match. Only server-observed scores; local uploads never enter rankings.
 const add=m=>{const prior=merged.get(m.matchId)||new Map();for(const s of m.scores)prior.set(s.account,s);merged.set(m.matchId,prior)};
 if(comparison?.key===own.key)for(const m of comparison.rows)add(m);
 for(const m of activityRows){const scores=m.scores.filter(s=>s.decoded===true);if(scores.length>=2)add({matchId:m.matchId,scores})}
 const groupRows=[...merged].map(([matchId,scores])=>({matchId,scores:[...scores.values()]})).filter(m=>m.scores.length>=2);
 const ids=[...new Set([...own.ids,...groupRows.flatMap(m=>m.scores.map(s=>s.account))])],matches=[...new Set([...own.matches,...groupRows.map(m=>m.matchId)])];
 const data=(activityLoaded||comparison?.key===own.key)?C.leaderboard(groupRows,ids,3,rankingMode):null;
 const labels={damage:['Damage Dealer','Dano causado','Average damage','Dano médio','⚔'],healing:['Team Medic','Médico da equipa','Average healing','Cura média','✚'],bossDamage:['Boss Slayer','Caçador de bosses','Average boss damage','Dano médio a bosses','♜'],damageTaken:['Damage Sponge','Esponja de dano','Average damage taken','Dano médio recebido','⛨'],kills:['Monster Hunter','Caçador de monstros','Average kills','Eliminações médias','✦'],deaths:['Floor Inspector','Inspetor do chão','Average deaths','Mortes médias','☠'],goldEarned:['Gold Collector','Colecionador de ouro','Average gold','Ouro médio','◈']};
 const member=id=>'<div class="party-member-chip">'+avatarFor(id,d)+'<b data-no-i18n>'+e(playerName(id,d))+'</b></div>';
 const recordHero=p=>rankingMode==='best'&&p.bestHero&&typeof heroes!=='undefined'&&heroes.includes(p.bestHero)?'<span class="party-record-hero" title="'+e(p.bestHero)+'" aria-label="'+e(p.bestHero)+'">'+heroImage(p.bestHero)+'</span>':'';
 const card=([k,m])=>{
  const l=labels[k],top=m.ranked.slice(0,5);
  const row=p=>'<div class="party-podium-place rank-'+p.rank+'"><span class="party-medal">'+p.rank+'</span>'+avatarFor(p.account,d)+'<b class="party-podium-name" data-no-i18n title="'+e(playerName(p.account,d))+'">'+e(playerName(p.account,d))+'</b><span class="party-record-value">'+recordHero(p)+'<strong>'+num(rankingMode==='best'?p.best:p.average)+'</strong></span></div>';
  const rest=m.ranked.slice(5),extra=p=>'<div class="party-rank-row"><span>#'+p.rank+'</span>'+avatarFor(p.account,d)+'<b data-no-i18n>'+e(playerName(p.account,d))+'</b><span class="party-record-value">'+recordHero(p)+'<strong>'+num(rankingMode==='best'?p.best:p.average)+'</strong></span></div>';
  return '<article class="party-award"><div class="party-award-head"><span class="party-award-icon" aria-hidden="true">'+l[4]+'</span><div><h3>'+t(l[0],l[1])+'</h3><small>'+(rankingMode==='best'?t('Best in one run','Recorde numa run'):t(l[2],l[3]))+'</small></div></div>'+(top.length?'<div class="party-award-podium">'+top.map(row).join('')+'</div>':empty(t('Not enough data yet.','Ainda sem dados suficientes.')))+(rest.length?'<details class="party-rank-more"><summary>'+t('Full ranking','Classificação completa')+'</summary><div class="party-rank-list">'+rest.map(extra).join('')+'</div></details>':'')+(m.unranked.length?'<small class="party-award-note">'+t('Some members have insufficient data.','Alguns membros ainda não têm dados suficientes.')+'</small>':'')+'</article>';
 };
 const result=data?.matches?'<div class="party-awards">'+Object.entries(data.metrics).map(card).join('')+'</div>':data?empty(t('No shared stats available yet.','Ainda sem estatísticas em comum.')):'';
 return '<section class="party-panel party-leaderboard"><div class="topline"><div><h3>'+t('Performance Rankings','Classificações de desempenho')+'</h3><p class="muted">'+t('Individual performance · entire party','Desempenho individual · todo o grupo')+'</p></div><button id="partyRankLoad" class="primary" '+(!privateMode||loading||activityBusy||recoveryBusy?'disabled':'')+'>'+e(loading||activityBusy?t('Loading…','A carregar…'):t('Refresh','Atualizar'))+'</button></div><div class="party-mode-tabs" role="group" aria-label="'+t('Ranking mode','Modo de classificação')+'">'+[['average',t('Average','Média')],['best',t('Best in a run','Recorde numa run')]].map(([v,l])=>'<button type="button" data-party-mode="'+v+'" aria-pressed="'+(rankingMode===v)+'" class="'+(rankingMode===v?'on':'')+'">'+l+'</button>').join('')+'</div><div class="party-member-strip">'+ids.map(member).join('')+'</div><span hidden class="party-ranking-coverage">'+(data?data.matches+'/'+matches.length:'')+'</span>'+(!privateMode?'<p class="notice">'+t('Sign in through Steam in the private portal to load rankings.','Entra pela Steam no portal privado para carregar a classificação.')+'</p>':recoveryPanel(d))+'<p id="partyRankStatus" role="status" class="notice">'+e(notice|| (activityError?t('Shared archive unavailable.','Arquivo partilhado indisponível.') :''))+'</p>'+result+'</section>';
}
function missingDifficultyMatches(d){const {matches}=groupKey(d),known=new Set(activityRows.filter(m=>partyDifficulty(m.difficulty)).map(m=>m.matchId));for(const r of d.rows)if(partyDifficulty(r.difficulty))known.add(r.matchId);return activityLoaded?matches.filter(id=>!known.has(id)):[];}
function missingRankingMatches(d){
 const {key,matches}=groupKey(d);if(comparison?.key!==key||!comparison.complete)return [];
 const present=new Set(comparison.rows.map(m=>m.matchId));
 const known=new Set(activityRows.filter(m=>m.scores.some(s=>s.account===d.account&&s.decoded===true)&&m.scores.filter(s=>s.decoded===true).length>=2).map(m=>m.matchId));
 return matches.filter(id=>!present.has(id)&&!known.has(id));
}
function recoveryPanel(d){
 const missing=[...new Set([...missingRankingMatches(d),...missingDifficultyMatches(d)])];
 if(!recoveryBusy&&!missing.length&&!recoveryMessage)return '';
 const p=recoveryProgress;
 return '<div class="party-recovery"><div class="topline"><span>'+e(recoveryBusy?t('Recovering leaderboard…','A recuperar classificação…'):missing.length?missing.length+' '+t('shared matches missing scores or difficulty','partidas em comum sem estatísticas ou dificuldade'):t('Leaderboard recovery','Recuperação da classificação'))+'</span>'+(recoveryBusy?'<button id="partyRecoveryStop">'+t('Stop','Parar')+'</button>':missing.length?'<button id="partyRecover" class="primary">'+t('Recover Leaderboard','Recuperar classificação')+'</button>':'')+'</div>'+(p?'<progress max="'+p.total+'" value="'+p.checked+'"></progress><small>'+p.checked+'/'+p.total+' · '+p.recovered+' '+t('decoded or archived','descodificadas ou arquivadas')+'</small>':'')+(recoveryMessage?'<small role="status">'+e(recoveryMessage)+'</small>':'')+'</div>';
}
async function refreshRankings(){await loadRankings();await fetchActivity()}
async function recoverLeaderboard(){
 if(recoveryBusy||loading)return;const d=partyData(),difficulty=missingDifficultyMatches(d),missing=[...new Set([...missingRankingMatches(d),...difficulty])];if(!missing.length)return;
 const count=Math.min(100,missing.length);
 if(!confirm(t('Recover up to '+count+' missing shared match scorecards? Uses one Resync and may use the existing paid OpenDota budget if enabled.','Recuperar até '+count+' scorecards em falta? Usa um Resync e pode utilizar o orçamento OpenDota pago se estiver ativo.')))return;
 recoveryBusy=true;recoveryStop=false;recoveryMessage='';recoveryProgress={checked:0,recovered:0,total:count};draw();
 try{const result=await window.midwayRecoverLeaderboard(missing.slice(0,count),p=>{recoveryProgress=p;draw()},()=>recoveryStop,new Set(difficulty));recoveryMessage=result.reason||t('Recovery pass finished. Unavailable matches can be retried later.','Recuperação concluída. Partidas indisponíveis podem ser tentadas mais tarde.')}
 catch(err){recoveryMessage=String(err.message||err).slice(0,180)}
 finally{recoveryBusy=false;await refreshRankings();draw()}
}
async function loadRankings(el){
 const d=partyData(),{ids,matches,key}=groupKey(d);if(loading||window.MidwayPrivateMode!==true||ids.length<2||!matches.length)return;
 loading=true;notice='';attemptedKey=key;draw(el);const rows=[];let checked=0;
 try{for(let i=0;i<matches.length;i+=20){const batch=matches.slice(i,i+20);let res;for(let retry=0;retry<4;retry++){if(groupKey(partyData()).key!==key)return;res=await fetch('/api/party-compare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({group:true,players:ids,matches:batch}),credentials:'same-origin',signal:AbortSignal.timeout(20000)});
 if(res.status!==429||retry===3)break;
 notice=t('Continuing after a temporary limit…','A retomar após um limite temporário…')+' '+checked+'/'+matches.length;
 const status=document.getElementById('partyRankStatus');if(status)status.textContent=notice;
 const wait=Number(res.headers.get('Retry-After'));await new Promise(resolve=>setTimeout(resolve,Number.isFinite(wait)&&wait>0?Math.min(120000,Math.max(1000,wait*1000)):61000));}
 if(!res.ok)throw Error(res.status===429?t('Ranking limit reached. Try again later.','Limite atingido. Tenta mais tarde.'):t('Rankings unavailable.','Classificação indisponível.'));
 const x=await res.json();if(!Array.isArray(x.matches)||x.matches.length>batch.length||x.matches.some(m=>!batch.includes(m.matchId)||!Array.isArray(m.scores)||m.scores.length<2||m.scores.length>ids.length||m.scores.some(s=>!ids.includes(s?.account))||!m.scores.some(s=>s.account===d.account)))throw Error(t('Invalid ranking response.','Resposta de classificação inválida.'));
 rows.push(...x.matches);checked+=batch.length;
 notice=checked+'/'+matches.length+' '+t('games checked','jogos consultados');
 const status=document.getElementById('partyRankStatus');if(status)status.textContent=notice;
 if(groupKey(partyData()).key!==key)return;
 }notice=checked===matches.length?'':checked+'/'+matches.length+' '+t('matches checked.','partidas consultadas.');
 }catch(err){notice=String(err.message||err).slice(0,150)+' '+checked+'/'+matches.length+' '+t('checked.','consultadas.')}
 finally{loading=false;if(groupKey(partyData()).key===key){if(comparison?.key===key&&checked<matches.length){const keep=new Map(comparison.rows.map(m=>[m.matchId,m]));for(const m of rows)keep.set(m.matchId,m);comparison={key,rows:[...keep.values()],complete:false}}else comparison={key,rows,complete:checked===matches.length};}draw();}
}
function teammatesPanel(){
 const {account,profile,rows,peers}=partyData();
 const publicProfile=p=>{const v=profile?.teammateProfiles?.[p.id];return v&&Number.isFinite(v.at)&&Date.now()-v.at<86400000&&v.at<=Date.now()?v:null};
 const name=p=>publicProfile(p)?.name||t('Player ','Jogador ')+p.id;
 const avatar=p=>{let url;try{const u=new URL(publicProfile(p)?.avatar);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&['avatars.steamstatic.com','avatars.akamai.steamstatic.com','avatars.cloudflare.steamstatic.com','steamcdn-a.akamaihd.net'].includes(u.hostname))url=u.href}catch{}return '<span class="peer-avatar"><span>'+e(name(p).slice(0,2).toUpperCase())+'</span>'+(url?'<img loading="lazy" referrerpolicy="no-referrer" src="'+e(url)+'" alt="">':'')+'</span>'};
 const best=peers.filter(p=>p.known>=3).sort((a,b)=>b.winRate-a.winRate||b.known-a.known)[0];
 const coverage=rows.map(r=>new Set((Array.isArray(r.teammates)?r.teammates:[]).filter(v=>v&&typeof v.id==='string'&&/^\d{1,10}$/.test(v.id)&&Number(v.id)>0&&Number(v.id)<4294967295&&v.id!==account).map(v=>v.id)).size),covered=coverage.filter(n=>n>0).length,complete=coverage.filter(n=>n>=3).length;
 const rank=peers.slice(0,3);
 const filtered=peers.filter(p=>p.runs>=Number(peerMin)).sort((a,b)=>peerSort==='winRate'?(b.winRate??-1)-(a.winRate??-1)||b.runs-a.runs||a.id.localeCompare(b.id):b.runs-a.runs||a.id.localeCompare(b.id));
 const stats=p=>'<div class="peer-stats"><span><b>'+p.runs+'</b><small>'+t('Runs','Runs')+'</small></span><span><b class="peer-wins">'+p.wins+'</b><small>'+t('Wins','Vitórias')+'</small></span><span><b class="peer-losses">'+p.losses+'</b><small>'+t('Losses','Derrotas')+'</small></span><span><b>'+pct(p.winRate)+'</b><small>WR</small></span></div>';
 const podium=rank.length?'<div class="peer-podium">'+rank.map((p,i)=>'<article class="peer-top"><small class="peer-rank">#'+(i+1)+'</small>'+avatar(p)+'<strong>'+e(name(p))+'</strong><span>'+p.runs+' '+t('runs together','runs em conjunto')+'</span><b>'+pct(p.winRate)+' WR</b></article>').join('')+'</div>':'';
 return '<section class="party-panel peer-section"><div class="party-social-heading"><div><h3>'+t('Most played with','Com quem mais jogas')+'</h3></div><div class="party-social-summary"><span><b>'+peers.length+'</b> '+t('teammates','colegas')+'</span><span><b>'+(best?pct(best.winRate):'—')+'</b> '+t('best shared WR','melhor WR em conjunto')+'</span></div></div>'+podium+
 '<details class="party-teammate-details" '+(teammatesExpanded?'open':'')+'><summary>'+t('All teammates','Todos os colegas')+'</summary>'+
 '<div class="topline peer-filter"><div class="toolbar"><label>'+t('Sort','Ordenar')+' <select id="peerSort">'+opt('runs',t('Most played','Mais jogados'),peerSort)+opt('winRate','Win rate',peerSort)+'</select></label><label>'+t('Minimum runs','Mínimo de runs')+' <select id="peerMin">'+[3,5,10,20].map(n=>opt(String(n),String(n),peerMin)).join('')+'</select></label></div></div>'+
 (filtered.length?'<div class="beta-teammates peer-list">'+filtered.slice(0,peerLimit).map((p,i)=>'<details class="party-person peer-card"><summary><span class="peer-identity"><small>#'+(i+1)+'</small>'+avatar(p)+'<b>'+e(name(p))+'</b></span>'+stats(p)+'</summary><div class="peer-details"><a href="https://steamcommunity.com/profiles/'+(76561197960265728n+BigInt(p.id))+'" target="_blank" rel="noopener noreferrer">'+t('Steam profile','Perfil Steam')+'</a><small>'+p.known+'/'+p.runs+' '+t('known results','resultados conhecidos')+'</small><h4>'+t('Recent shared runs','Runs recentes em conjunto')+'</h4>'+p.matches.slice(0,20).map(m=>'<div class="peer-match"><span>'+e(new Date(m.date).toLocaleDateString())+'</span><span>'+heroImage(m.hero)+' '+e(m.hero||'—')+'</span><b class="'+(m.result==='win'?'peer-wins':m.result==='loss'?'peer-losses':'')+'">'+e(m.result==='win'?t('Win','Vitória'):m.result==='loss'?t('Loss','Derrota'):t('Unknown','Desconhecido'))+'</b></div>').join('')+'</div></details>').join('')+'</div>':empty(peers.length?t('No teammates match your filter.','Nenhum colega corresponde ao filtro.'):t('No teammates with 3 shared runs yet. Sync your Dashboard for new matches.','Ainda sem colegas com 3 runs em conjunto. Sincroniza o Dashboard para novas partidas.')))+
 (filtered.length>peerLimit?'<button id="peerMore">'+t('Show more','Mostrar mais')+' ('+Math.min(peerLimit,filtered.length)+'/'+filtered.length+')</button>':'')+
 '<p class="notice peer-privacy"><b>'+t('Missing friends?','Faltam amigos?')+'</b> '+t('Ask them to enable Expose Public Match Data in Dota 2 → Settings → Options → Advanced Options (Social). Turn it off there to stop sharing.','Pede-lhes para ativarem Expose Public Match Data em Dota 2 → Settings → Options → Advanced Options (Social). Desativem a opção no mesmo local para deixar de partilhar.')+'</p><details class="peer-coverage"><summary>'+t('Data coverage','Cobertura dos dados')+'</summary><small>'+complete+'/'+rows.length+' '+t('complete','completas')+' · '+(covered-complete)+' '+t('partial','parciais')+' · '+(rows.length-covered)+' '+t('without public IDs. Steam outcomes are provisional.','sem IDs públicos. Resultados Steam provisórios.')+'</small></details>'+((peers.some(p=>!publicProfile(p)?.name))?'<small class="notice">'+(profile?.profileLookup?.status==='failed'?t('Steam profile lookup failed: ','Consulta de perfis Steam falhou: ')+e(profile.profileLookup.reason||'unavailable'):t('Some public display names are unavailable. Sync your Dashboard to refresh.','Alguns nomes públicos estão indisponíveis. Sincroniza o Dashboard para atualizar.'))+'</small>':'')+'</details></section>';
}

let activityRows=[],activityCollections=[],activityLabels=new Map(),activityLoaded=false,activityFetchedAt=0,activityBusy=false,activityMode='all',activityLimit=12,activityError=false,activityFailure='',activityMonth='',activityDay='',activityExpanded=false,activityDifficulty='all';
const partyDifficulty=v=>Number.isSafeInteger(v)&&v>=1&&v<=100?v:null;
async function fetchActivity(){
 if(activityBusy||window.MidwayPrivateMode!==true)return;activityBusy=true;activityError=false;activityFailure='';draw();
 try{let after='',pages=0;const rows=new Map(),collections=new Map();do{const res=await fetch('/api/party-activity',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({after}),signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error(res.status===429?'rate-limit':res.status===401||res.status===403?'session':'archive');const x=await res.json();if(!Array.isArray(x.matches)||x.matches.length>100)throw Error('activity');for(const m of x.matches)if(/^\d{1,20}$/.test(m.matchId)&&Array.isArray(m.scores)&&m.scores.length>=2&&Number.isFinite(Date.parse(m.date)))rows.set(m.matchId,m);for(const v of Array.isArray(x.collections)?x.collections:[]){if(!/^\d{1,10}$/.test(v?.account||'')||!Number.isSafeInteger(v.tracked)||!Number.isSafeInteger(v.decoded)||v.tracked<0||v.decoded<0||v.decoded>v.tracked)continue;let c=collections.get(v.account);if(!c){c={account:v.account,label:typeof v.label==='string'?v.label.slice(0,128):'',tracked:0,decoded:0,antiques:new Set(),souvenirs:new Set()};collections.set(v.account,c)}c.tracked+=v.tracked;c.decoded+=v.decoded;for(const k of ['antiques','souvenirs'])for(const id of Array.isArray(v[k])?v[k]:[])if(typeof id==='string'&&/^item_[a-z0-9_]{1,100}$/.test(id))c[k].add(id)}if(x.next!==null&&(typeof x.next!=='string'||x.next<=after))throw Error('cursor');after=x.next;if(++pages>100)throw Error('limit')}while(after);activityRows=[...rows.values()];activityCollections=[...collections.values()];activityLabels=new Map();for(const c of activityCollections)if(c.label)activityLabels.set(c.account,c.label);for(const m of activityRows)for(const s of m.scores)if(s.label)activityLabels.set(s.account,s.label);activityLoaded=true;activityFetchedAt=Date.now()}catch(err){activityError=true;activityFailure=err?.message==='rate-limit'?'rate-limit':err?.message==='session'?'session':'archive';if(activityFailure==='session'){activityRows=[];activityCollections=[];activityLabels=new Map();activityFetchedAt=0}activityLoaded=true}finally{activityBusy=false;draw()}
}
function dayKey(date){const a=new Date(date);return a.getFullYear()+'-'+String(a.getMonth()+1).padStart(2,'0')+'-'+String(a.getDate()).padStart(2,'0')}
function calendar(days,rows){
 const now=activityMonth?new Date(activityMonth+'-01T12:00:00'):rows.length?new Date(rows[0].date):new Date();
 const y=now.getFullYear(),m=now.getMonth(),first=new Date(y,m,1),offset=(first.getDay()+6)%7,n=new Date(y,m+1,0).getDate();
 const label=first.toLocaleDateString(document.documentElement.lang||'en',{month:'long',year:'numeric'});
 let cells='';for(let i=0;i<offset;i++)cells+='<span class="party-calendar-blank"></span>';
 for(let i=1;i<=n;i++){const key=dayKey(new Date(y,m,i,12)),v=days.get(key),selected=activityDay===key;
  const summary=v?v.runs+' '+t('runs','runs')+' · '+(v.known?pct(v.wins/v.known*100):'—')+' '+t('win rate','taxa de vitória'):t('No runs','Sem runs');
  cells+='<button class="party-calendar-day '+(v?'has-runs':'')+(selected?' on':'')+'" data-activity-day="'+key+'" aria-label="'+e(key+' · '+summary)+'" title="'+e(summary)+'" aria-pressed="'+selected+'" '+(!v?'disabled':'')+'><b>'+i+'</b>'+(v?'<small>'+v.runs+' <span>'+t('runs','runs')+'</span></small><span class="party-day-track" aria-hidden="true"><i style="width:'+(v.known?Math.round(v.wins/v.known*100):0)+'%"></i></span>':'')+'</button>'}
 const labels=t('Mon,Tue,Wed,Thu,Fri,Sat,Sun','Seg,Ter,Qua,Qui,Sex,Sáb,Dom').split(',');
 return '<div class="party-calendar-nav"><button data-activity-month="-1" aria-label="'+t('Previous month','Mês anterior')+'">‹</button><b>'+e(label)+'</b><button data-activity-month="1" aria-label="'+t('Next month','Mês seguinte')+'">›</button></div><div class="party-activity-calendar">'+labels.map(l=>'<small class="party-calendar-week">'+l+'</small>').join('')+cells+'</div>';
}
function activityPanel(d){
 if(window.MidwayPrivateMode!==true)return '';
 const ids=roster(d),map=new Map(activityRows.map(m=>[m.matchId,m]));
 for(const r of d.rows){const peers=(Array.isArray(r.teammates)?r.teammates:[]).filter(p=>ids.includes(p?.id)&&p.id!==d.account);if(!r.matchId||!Number.isFinite(Date.parse(r.date)))continue;const old=map.get(r.matchId);if(old){map.set(r.matchId,{...old,difficulty:partyDifficulty(old.difficulty)??partyDifficulty(r.difficulty),result:old.result==='unknown'&&['win','loss'].includes(r.result)?r.result:old.result,scores:old.scores.some(s=>s.account===d.account)?old.scores:[...old.scores,{account:d.account,hero:r.hero}]});continue}if(!peers.length)continue;map.set(r.matchId,{matchId:r.matchId,date:r.date,result:r.result,difficulty:partyDifficulty(r.difficulty),scores:[{account:d.account,hero:r.hero},...peers.map(p=>({account:p.id,hero:p.hero}))],local:true})}
 const scoped=[...map.values()].filter(m=>activityMode==='all'||(activityMode==='with')===m.scores.some(s=>s.account===d.account)).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
 const difficultyKey=m=>String(partyDifficulty(m.difficulty)??'unknown');
 const levels=[...new Set(scoped.map(difficultyKey))].sort((a,b)=>a==='unknown'?1:b==='unknown'?-1:Number(a)-Number(b));
 if(activityDifficulty!=='all'&&!levels.includes(activityDifficulty))activityDifficulty='all';
 const rows=scoped.filter(m=>activityDifficulty==='all'||difficultyKey(m)===activityDifficulty);
 const difficultySummary=levels.some(k=>k!=='unknown')?'<div class="party-difficulty-overview"><h4>'+t('Performance by difficulty','Desempenho por dificuldade')+'</h4><div class="party-difficulty-grid">'+levels.map(k=>{const rs=scoped.filter(m=>difficultyKey(m)===k),w=rs.filter(m=>m.result==='win').length,l=rs.filter(m=>m.result==='loss').length;return '<button class="party-difficulty-card '+(activityDifficulty===k?'on':'')+'" data-party-difficulty="'+k+'" aria-pressed="'+(activityDifficulty===k)+'"><b>'+(k==='unknown'?t('Unknown','Desconhecida'):'D'+k)+'</b><small>'+rs.length+' '+t('runs','runs')+'</small><strong>'+(w+l?pct(w/(w+l)*100):'—')+'</strong></button>'}).join('')+'</div></div>':'';
 const wins=rows.filter(m=>m.result==='win').length,losses=rows.filter(m=>m.result==='loss').length;
 const groups=new Map(),players=new Map(),days=new Map();
 const stat=(map,key,ids,m)=>{const v=map.get(key)||{ids,runs:0,wins:0,known:0};v.runs++;if(['win','loss'].includes(m.result))v.known++;if(m.result==='win')v.wins++;map.set(key,v)};
 for(const m of rows){const list=[...new Set(m.scores.map(s=>s.account))].sort();for(const id of list)stat(players,id,[id],m);for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const pair=[list[i],list[j]];stat(groups,pair.join(','),pair,m);for(let k=j+1;k<list.length;k++){const trio=[...pair,list[k]];stat(groups,trio.join(','),trio,m)}}const date=new Date(m.date),day=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');stat(days,day,[day],m)}
 const activityNames=new Map();for(const m of activityRows)for(const s of m.scores)if(s.label)activityNames.set(s.account,s.label);
 const name=id=>id===d.account?playerName(id,d):d.profile?.teammateProfiles?.[id]?.name||activityNames.get(id)||playerName(id,d);
 const player=id=>'<span class="party-activity-person">'+avatarFor(id,d)+'<b>'+e(name(id))+'</b></span>';
 const wr=v=>v.known?pct(v.wins/v.known*100):'—';
 const rank=(items)=>items.length?items.map((v,i)=>'<div class="party-activity-rank"><small class="party-highlight-position">'+(i+1)+'</small><div class="party-highlight-players">'+v.ids.map(player).join('')+'</div><div class="party-highlight-metrics"><b>'+v.runs+'</b><b>'+wr(v)+'</b></div></div>').join(''):empty(t('Not enough runs yet.','Ainda sem runs suficientes.'));
 const highlight=(title,items,extra='')=>'<section class="party-highlight"><h5>'+title+'</h5><div class="party-highlight-head"><span>'+t('Players','Jogadores')+'</span><span>'+t('Runs','Runs')+'</span><span>WR</span></div>'+rank(items)+extra+'</section>';
 const combinations=n=>[...groups.values()].filter(v=>v.ids.length===n&&v.known>=3).sort((a,b)=>b.wins/b.known-a.wins/a.known||b.runs-a.runs).slice(0,3);
 const selected=activityDay?rows.filter(m=>dayKey(m.date)===activityDay):rows;
 const cards=selected.slice(0,activityLimit).map(m=>{
  const result=m.result==='win'?'win':m.result==='loss'?'loss':'unknown',label=result==='win'?t('Win','Vitória'):result==='loss'?t('Loss','Derrota'):t('Unknown','Desconhecido'),date=new Date(m.date);
  const usage=m.scores.map(s=>{
   const parts=[];
   for(const souvenir of [false,true]){
    const names=(Array.isArray(s.used)?s.used:[]).map(id=>souvenir?
      (typeof V18_DATA!=='undefined'&&V18_DATA.find(x=>'item_dark_carnival_relic_'+x.id===id)?.name):
      (typeof ANTIQUE_HISTORY_IDS!=='undefined'&&typeof byId!=='undefined'&&byId[ANTIQUE_HISTORY_IDS[id]]?.name)).filter(Boolean);
    if(names.length)parts.push('<small><b>'+(souvenir?'Souvenirs':'Antiques')+'</b> · '+names.map(e).join(' · ')+'</small>');
   }
   return parts.length?'<p>'+player(s.account)+'<br>'+parts.join('<br>')+'</p>':'';
  }).join('');
  const people=m.scores.map(s=>'<span class="party-match-player">'+(s.hero&&typeof heroes!=='undefined'&&heroes.includes(s.hero)?'<span class="party-match-hero" title="'+e(s.hero)+'">'+heroImage(s.hero)+'</span>':'')+player(s.account)+'</span>').join('');
  return '<article class="party-activity-match is-'+result+'"><div class="party-match-head"><time datetime="'+e(date.toISOString())+'"><b>'+e(date.toLocaleDateString())+'</b><small>'+e(date.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}))+'</small></time><span class="party-match-outcome"><span class="party-match-difficulty" title="'+t('Difficulty','Dificuldade')+'">'+(partyDifficulty(m.difficulty)?'D'+m.difficulty:'D—')+'</span><span class="party-match-result">'+label+'</span></span></div><div class="party-match-team">'+people+'</div>'+(usage?'<details style="grid-column:1/-1"><summary>'+t('Recorded items','Itens registados')+' · '+(result==='win'?t('Counts towards collection','Conta para a coleção'):t('Used only','Apenas utilizados'))+'</summary>'+usage+'</details>':'')+'</article>'
 }).join('');
 const bestDuos=combinations(2),bestTrios=combinations(3),active=[...players.values()].sort((a,b)=>b.runs-a.runs),showActive=activityExpanded?active:active.slice(0,3);
 const more=active.length>3?'<button type="button" id="partyActiveMore" aria-expanded="'+activityExpanded+'">'+(activityExpanded?t('Show top 3','Mostrar top 3'):t('Show all','Ver todos')+' ('+active.length+')')+'</button>':'';
 const combos=rows.length?'<div class="party-highlights"><h4>'+t('Group Highlights','Destaques do grupo')+'</h4><div class="party-activity-combos">'+highlight(t('Most active','Mais ativos'),showActive,more)+(bestDuos.length?highlight(t('Best duos','Melhores duplas'),bestDuos):'')+(bestTrios.length?highlight(t('Best trios','Melhores trios'),bestTrios):'')+'</div></div>':'';
 const shownDate=activityDay?new Date(activityDay+'T12:00:00').toLocaleDateString():t('All dates','Todas as datas');
 const content=rows.length?'<div class="party-activity-layout"><div class="party-activity-calendar-panel"><h4>'+t('Activity calendar','Calendário de atividade')+'</h4>'+calendar(days,rows)+'<div class="party-calendar-legend"><span><i></i>'+t('Runs played','Runs jogadas')+'</span><span><i></i>'+t('Win rate','Taxa de vitória')+'</span></div><p class="party-calendar-hint">'+t('Select a day to filter the match history.','Seleciona um dia para filtrar o histórico.')+'</p></div><div class="party-activity-history-panel"><div class="party-history-heading"><div><h4>'+t('Match history','Histórico de partidas')+'</h4><small>'+e(shownDate)+' · '+selected.length+' '+t('runs','runs')+'</small></div>'+(activityDay?'<button id="partyActivityClear">'+t('All dates','Todas as datas')+'</button>':'')+'</div><div class="party-activity-history">'+(cards||empty(t('No matches for this day.','Sem partidas neste dia.')))+'</div>'+(selected.length>activityLimit?'<button id="partyActivityMore">'+t('Show more','Mostrar mais')+' ('+Math.min(activityLimit,selected.length)+'/'+selected.length+')</button>':'')+'</div></div>'+combos:empty(activityBusy?t('Loading group activity…','A carregar atividade do grupo…'):activityMode==='without'?t('No group runs without you yet. New shared runs will appear after sync.','Ainda sem runs do grupo sem ti. As novas runs aparecem após sincronização.'):t('No matches for this filter yet.','Ainda sem partidas para este filtro.'));
 const kpi=(value,label,kind='')=>'<div class="party-activity-kpi '+kind+'"><small>'+e(label)+'</small><b>'+e(value)+'</b></div>';
 return '<section class="party-panel party-activity"><div class="party-activity-heading"><div><h3>Party Activity</h3><p>'+t('Explore shared runs and group performance.','Explora as runs e o desempenho do grupo.')+'</p></div><button id="partyActivityRefresh" '+(activityBusy?'disabled':'')+'>'+t(activityBusy?'Refreshing…':'Refresh',activityBusy?'A atualizar…':'Atualizar')+'</button></div><div class="party-mode-tabs" role="group" aria-label="Party activity">'+[['all',t('All runs','Todas as runs')],['with',t('With me','Comigo')],['without',t('Without me','Sem mim')]].map(([k,l])=>'<button data-activity-mode="'+k+'" aria-pressed="'+(activityMode===k)+'" class="'+(activityMode===k?'on':'')+'">'+l+'</button>').join('')+'</div><div class="party-activity-kpis">'+kpi(rows.length,t('Runs','Runs'))+kpi(wins,t('Wins','Vitórias'),'wins')+kpi(losses,t('Losses','Derrotas'),'losses')+kpi(wins+losses?pct(wins/(wins+losses)*100):'—','Win rate')+'</div>'+(activityError?'<p class="notice">'+e((activityFailure==='rate-limit'?t('Shared archive temporarily rate-limited. Retry in a minute.','Limite temporário do arquivo partilhado. Tenta novamente daqui a um minuto.'):activityFailure==='session'?t('Session expired. Sign in again to view the shared archive.','Sessão expirada. Volta a entrar para ver o arquivo partilhado.'):t('Shared archive temporarily unavailable.','Arquivo partilhado temporariamente indisponível.'))+' '+(activityFetchedAt?t('Showing last successful shared snapshot.','A mostrar a última leitura partilhada bem-sucedida.'):t('Showing local matches only.','A mostrar apenas partidas locais.')))+'</p>':'')+difficultySummary+content+'</section>';
}
function draw(el=document.getElementById('partyHub')){
 if(!el?.isConnected)el=document.getElementById('partyHub');if(!el)return;const activityView=el.dataset.partyView==='activity',d=partyData(),scroll=el.querySelector('.party-activity-history')?.scrollTop||0;
 el.innerHTML=activityView?(activityPanel(d)||'<section class="party-panel"><h3>'+t('Party Activity','Atividade do grupo')+'</h3>'+empty(t('Sign in through Steam in the private portal to view group activity.','Entra pela Steam no portal privado para ver a atividade do grupo.'))+'</section>'):'<header class="peer-heading"><h2>'+t('Friends Scoreboard','Classificação de amigos')+'</h2></header>'+teammatesPanel()+rankingsPanel(d)+collectionPanel(d);
 const get=id=>el.querySelector('#'+id),history=el.querySelector('.party-activity-history');
 if(history)history.scrollTop=scroll;
 const activityRedraw=(selector,reset=false)=>{if(reset&&history)history.scrollTop=0;draw(el);el.querySelector(selector)?.focus({preventScroll:true})};
 for(const b of el.querySelectorAll('[data-party-difficulty]'))b.onclick=()=>{activityDifficulty=activityDifficulty===b.dataset.partyDifficulty?'all':b.dataset.partyDifficulty;activityDay='';activityMonth='';activityLimit=12;activityExpanded=false;activityRedraw('[data-party-difficulty="'+b.dataset.partyDifficulty+'"]',true)};
 if(get('partyActiveMore'))get('partyActiveMore').onclick=()=>{activityExpanded=!activityExpanded;activityRedraw('#partyActiveMore')};
 if(get('partyActivityRefresh'))get('partyActivityRefresh').onclick=()=>void fetchActivity();
 if(get('partyActivityMore'))get('partyActivityMore').onclick=()=>{activityLimit+=12;activityRedraw('#partyActivityMore')};
 for(const b of el.querySelectorAll('[data-activity-mode]'))b.onclick=()=>{activityMode=b.dataset.activityMode;activityDifficulty='all';activityLimit=12;activityDay='';activityMonth='';activityExpanded=false;activityRedraw('[data-activity-mode="'+activityMode+'"]',true)};
 if(get('partyActivityClear'))get('partyActivityClear').onclick=()=>{activityDay='';activityLimit=12;activityRedraw('[data-activity-mode="'+activityMode+'"]',true)};
 for(const b of el.querySelectorAll('[data-activity-day]'))b.onclick=()=>{activityDay=activityDay===b.dataset.activityDay?'':b.dataset.activityDay;activityMonth=b.dataset.activityDay.slice(0,7);activityLimit=12;activityRedraw('[data-activity-day="'+b.dataset.activityDay+'"]',true)};
 for(const b of el.querySelectorAll('[data-activity-month]'))b.onclick=()=>{const current=el.querySelector('.party-calendar-day')?.dataset.activityDay;if(!current)return;const date=new Date(current.slice(0,7)+'-01T12:00:00');date.setMonth(date.getMonth()+Number(b.dataset.activityMonth));activityMonth=dayKey(date).slice(0,7);activityDay='';activityLimit=12;activityRedraw('[data-activity-month="'+b.dataset.activityMonth+'"]',true)};
 if(window.MidwayPrivateMode===true&&!activityLoaded&&!activityBusy&&el.getClientRects().length)queueMicrotask(()=>{if(!activityLoaded&&!activityBusy)void fetchActivity()});
 const details=el.querySelector('.party-teammate-details');details?.addEventListener('toggle',()=>{if(details.isConnected)teammatesExpanded=details.open});
 if(get('peerSort'))get('peerSort').onchange=ev=>{peerSort=ev.target.value;peerLimit=10;draw(el)};
 if(get('peerMin'))get('peerMin').onchange=ev=>{peerMin=ev.target.value;peerLimit=10;draw(el)};
 if(get('peerMore'))get('peerMore').onclick=()=>{peerLimit+=10;draw(el)};
 for(const img of el.querySelectorAll('.peer-avatar img'))img.onerror=()=>img.remove();
 if(get('partyCollectionRefresh'))get('partyCollectionRefresh').onclick=()=>void fetchActivity();
 for(const panel of el.querySelectorAll('[data-collection-key]'))panel.addEventListener('toggle',()=>{if(!panel.isConnected)return;if(panel.open)collectionOpen.add(panel.dataset.collectionKey);else collectionOpen.delete(panel.dataset.collectionKey)});
 for(const panel of el.querySelectorAll('[data-collection-more]'))panel.addEventListener('toggle',()=>{if(!panel.isConnected)return;if(panel.open)collectionMoreOpen.add(panel.dataset.collectionMore);else collectionMoreOpen.delete(panel.dataset.collectionMore)});
 if(get('partyRankLoad'))get('partyRankLoad').onclick=()=>void refreshRankings();
 if(get('partyRecover'))get('partyRecover').onclick=()=>void recoverLeaderboard();
 if(get('partyRecoveryStop'))get('partyRecoveryStop').onclick=()=>{recoveryStop=true;};
 for(const b of el.querySelectorAll('[data-party-mode]'))b.onclick=()=>{rankingMode=b.dataset.partyMode==='best'?'best':'average';draw(el);el.querySelector('[data-party-mode="'+rankingMode+'"]')?.focus({preventScroll:true})};
 const {key,ids,matches}=groupKey(d);
 if(!activityView&&!loading&&!recoveryBusy&&window.MidwayPrivateMode===true&&ids.length>=2&&matches.length&&attemptedKey!==key&&el.getClientRects().length){attemptedKey=key;queueMicrotask(()=>{if(el.isConnected&&groupKey(partyData()).key===key)loadRankings(el);else if(!loading&&attemptedKey===key)attemptedKey='';})}
}
setInterval(()=>{const el=document.getElementById('partyHub');if(window.MidwayPrivateMode===true&&!document.hidden&&el?.getClientRects().length&&!activityBusy&&Date.now()-activityFetchedAt>=300000)void fetchActivity()},60000);
window.midwayPartyDraw=draw;
document.getElementById('midwayLanguage')?.addEventListener('change',()=>setTimeout(()=>{drawIdentity();draw()},0));
draw();
loadIdentity();
})();
