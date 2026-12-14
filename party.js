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
let peerSort='runs',peerMin='3',peerLimit=10,comparison=null,loading=false,notice='',attemptedKey='';
function partyData(){
 let tracker;try{tracker=JSON.parse(localStorage.getItem(TRACKER))}catch{}
 const account=window.MidwayPrivateAccount||tracker?.account||'',profile=tracker?.profiles?.[account],rows=Array.isArray(profile?.runs)?profile.runs:[];
 return {account,profile,rows,peers:C.frequentTeammates(rows,account).filter(p=>p.runs>=3)};
}
function playerName(id,d){if(id===d.account)return t('You','Tu');const p=d.profile?.teammateProfiles?.[id];return p?.name&&Number.isFinite(p.at)&&p.at<=Date.now()&&Date.now()-p.at<86400000?p.name:t('Player ','Jogador ')+id}
function roster(d){return [d.account,...d.peers.slice(0,9).map(p=>p.id)].filter(Boolean)}
function groupMatches(d,ids){return [...new Set(d.rows.filter(r=>Array.isArray(r.teammates)&&r.teammates.some(p=>p&&ids.includes(p.id)&&p.id!==d.account)).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).map(r=>r.matchId).filter(id=>typeof id==='string'&&/^[1-9]\d{0,15}$/.test(id)))].slice(0,200)}
function avatarFor(id,d){
 const p=d.profile?.teammateProfiles?.[id],name=playerName(id,d);let url;
 try{if(p?.at>Date.now()||Date.now()-p?.at>=86400000||!Number.isFinite(p?.at))throw Error();const u=new URL(p.avatar);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&['avatars.steamstatic.com','avatars.akamai.steamstatic.com','avatars.cloudflare.steamstatic.com','steamcdn-a.akamaihd.net'].includes(u.hostname))url=u.href}catch{}
 return '<span class="peer-avatar"><span>'+e(name.slice(0,2).toUpperCase())+'</span>'+(url?'<img loading="lazy" referrerpolicy="no-referrer" src="'+e(url)+'" alt="">':'')+'</span>';
}
function groupKey(d){const ids=roster(d),matches=groupMatches(d,ids);return {ids,matches,key:JSON.stringify([d.account,ids,matches])}}
function rankingsPanel(d){
 const {ids,matches,key}=groupKey(d),data=comparison?.key===key?C.leaderboard(comparison.rows,ids):null,privateMode=window.MidwayPrivateMode===true;
 const labels={damage:['Damage Dealer','Dano causado','Average damage','Dano médio','⚔'],healing:['Team Medic','Médico da equipa','Average healing','Cura média','✚'],bossDamage:['Boss Slayer','Caçador de bosses','Average boss damage','Dano médio a bosses','♜'],damageTaken:['Damage Sponge','Esponja de dano','Average damage taken','Dano médio recebido','⛨'],kills:['Monster Hunter','Caçador de monstros','Average kills','Eliminações médias','✦'],deaths:['Floor Inspector','Inspetor do chão','Average deaths','Mortes médias','☠'],goldEarned:['Gold Collector','Colecionador de ouro','Average gold','Ouro médio','◈']};
 const member=id=>'<div class="party-member-chip">'+avatarFor(id,d)+'<div><b>'+e(playerName(id,d))+'</b><small>'+((id===d.account?matches.length:d.peers.find(p=>p.id===id)?.runs)||0)+' '+t('shared runs','runs em comum')+'</small></div></div>';
 const card=([k,m])=>{
  const l=labels[k],top=m.ranked.slice(0,3),ordered=top.length===3?[top[1],top[0],top[2]]:top;
  const podium=ordered.map(p=>'<div class="party-podium-place rank-'+p.rank+'"><span class="party-medal">#'+p.rank+'</span>'+avatarFor(p.account,d)+'<b class="party-podium-name" title="'+e(playerName(p.account,d))+'">'+e(playerName(p.account,d))+'</b><strong>'+num(p.average)+'</strong><small>'+p.count+' '+t('runs','runs')+'</small></div>').join('');
  const rest=m.ranked.slice(3),row=p=>'<div class="party-rank-row"><span>#'+p.rank+'</span>'+avatarFor(p.account,d)+'<b>'+e(playerName(p.account,d))+'</b><strong>'+num(p.average)+'</strong><small>'+p.count+' '+t('runs','runs')+'</small></div>';
  return '<article class="party-award"><div class="party-award-head"><span class="party-award-icon" aria-hidden="true">'+l[4]+'</span><div><h3>'+t(l[0],l[1])+'</h3><small>'+t(l[2],l[3])+'</small></div></div>'+(top.length?'<div class="party-award-podium count-'+top.length+'">'+podium+'</div>':empty(t('Not enough measured runs yet.','Ainda sem runs medidas suficientes.')))+(rest.length?'<div class="party-rank-list">'+rest.map(row).join('')+'</div>':'')+(m.unranked.length?'<small class="party-award-note">'+m.unranked.length+' '+t('unranked · fewer than 3 measured runs','sem posição · menos de 3 runs medidas')+'</small>':'')+'</article>';
 };
 let result=data?.matches?'<div class="party-awards">'+Object.entries(data.metrics).map(card).join('')+'</div>':data?empty(t('No shared scorecards available in cache yet.','Ainda sem scorecards em comum na cache.')):'';
 return '<section class="party-panel party-leaderboard"><div class="topline"><div><div class="eyebrow">'+t('PARTY AWARDS','PRÉMIOS DA PARTY')+'</div><h3>'+t('Party leaderboard','Classificação da Party')+'</h3><p class="muted">'+t('Who takes the crown?','Quem leva a coroa?')+'</p></div><button id="partyRankLoad" class="primary" '+(!privateMode||ids.length<2||!matches.length||loading?'disabled':'')+'>'+e(loading?t('Loading…','A carregar…'):data?t('Refresh rankings','Atualizar classificação'):t('Load rankings','Carregar classificação'))+'</button></div><div class="party-member-strip">'+ids.map(member).join('')+'</div><div class="party-ranking-coverage"><span><b>'+ids.length+'</b> '+t('members','membros')+'</span><span><b>'+matches.length+'</b> '+t('recent shared runs','runs recentes em comum')+'</span>'+(data?'<span><b>'+data.matches+'/'+matches.length+'</b> '+t('scorecards available','scorecards disponíveis')+'</span>':'')+'</div><details class="party-ranking-info"><summary>'+t('How rankings work','Como funciona a classificação')+'</summary><p>'+t('Up to 10 members (you and your most frequent teammates with 3+ shared runs), and up to 200 recent matches from your history. Rankings use each member’s measured averages, with a minimum of 3 measured runs per metric. Sample sizes can differ. Higher values rank first, including deaths for the joke award. Missing values are excluded. Public cached scorecards only; no extra OpenDota calls.','Até 10 membros (tu e os colegas mais frequentes com 3+ runs em comum) e 200 partidas recentes do teu histórico. A classificação usa as médias medidas de cada membro, com um mínimo de 3 runs por métrica. As amostras podem variar. Valores mais altos ficam primeiro, incluindo mortes no prémio humorístico. Valores em falta são excluídos. Apenas scorecards públicos em cache; sem chamadas OpenDota adicionais.')+'</p></details>'+(!privateMode?'<p class="notice">'+t('Sign in through Steam in the private portal to load rankings.','Entra pela Steam no portal privado para carregar a classificação.')+'</p>':'')+'<p id="partyRankStatus" role="status" class="notice">'+e(notice)+'</p>'+result+'</section>';
}
async function loadRankings(el){
 const d=partyData(),{ids,matches,key}=groupKey(d);if(loading||window.MidwayPrivateMode!==true||ids.length<2||!matches.length)return;
 loading=true;notice='';comparison=null;attemptedKey=key;draw(el);const rows=[];let checked=0;
 try{for(let i=0;i<matches.length;i+=20){const batch=matches.slice(i,i+20),res=await fetch('/api/party-compare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({group:true,players:ids,matches:batch}),credentials:'same-origin',signal:AbortSignal.timeout(20000)});
 if(!res.ok)throw Error(res.status===429?t('Ranking limit reached. Try again later.','Limite atingido. Tenta mais tarde.'):t('Rankings unavailable.','Classificação indisponível.'));
 const x=await res.json();if(!Array.isArray(x.matches)||x.matches.length>batch.length||x.matches.some(m=>!batch.includes(m.matchId)||!Array.isArray(m.scores)||m.scores.length<2||m.scores.length>ids.length||m.scores.some(s=>!ids.includes(s?.account))||!m.scores.some(s=>s.account===d.account)))throw Error(t('Invalid ranking response.','Resposta de classificação inválida.'));
 rows.push(...x.matches);checked+=batch.length;
 if(groupKey(partyData()).key!==key)return;
 }notice=checked===matches.length?'':checked+'/'+matches.length+' '+t('matches checked.','partidas consultadas.');
 }catch(err){notice=String(err.message||err).slice(0,150)+' '+checked+'/'+matches.length+' '+t('checked.','consultadas.')}
 finally{loading=false;if(groupKey(partyData()).key===key)comparison={key,rows};draw();}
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
 const podium=rank.length?'<h3>'+t('Most played with','Com quem mais jogas')+'</h3><div class="peer-podium">'+rank.map((p,i)=>'<article class="peer-top"><small class="peer-rank">#'+(i+1)+'</small>'+avatar(p)+'<strong>'+e(name(p))+'</strong><span>'+p.runs+' '+t('runs together','runs em conjunto')+'</span><b>'+pct(p.winRate)+' WR</b></article>').join('')+'</div>':'';
 return '<section class="party-panel peer-section">'+podium+
 '<div class="party-grid peer-quick">'+tile(peers.length,t('Teammates · 3+ runs','Colegas · 3+ runs'))+tile(best?pct(best.winRate):'—',t('Best shared WR (3+ results)','Melhor WR em conjunto (3+ resultados)'),best?name(best):'')+'</div>'+
 '<div class="topline peer-filter"><h3>'+t('All teammates','Todos os colegas')+'</h3><div class="toolbar"><label>'+t('Sort','Ordenar')+' <select id="peerSort">'+opt('runs',t('Most played','Mais jogados'),peerSort)+opt('winRate','Win rate',peerSort)+'</select></label><label>'+t('Minimum runs','Mínimo de runs')+' <select id="peerMin">'+[3,5,10,20].map(n=>opt(String(n),String(n),peerMin)).join('')+'</select></label></div></div>'+
 (filtered.length?'<div class="beta-teammates peer-list">'+filtered.slice(0,peerLimit).map((p,i)=>'<details class="party-person peer-card"><summary><span class="peer-identity"><small>#'+(i+1)+'</small>'+avatar(p)+'<b>'+e(name(p))+'</b></span>'+stats(p)+'</summary><div class="peer-details"><a href="https://steamcommunity.com/profiles/'+(76561197960265728n+BigInt(p.id))+'" target="_blank" rel="noopener noreferrer">'+t('Steam profile','Perfil Steam')+'</a><small>'+p.known+'/'+p.runs+' '+t('known results','resultados conhecidos')+'</small><h4>'+t('Recent shared runs','Runs recentes em conjunto')+'</h4>'+p.matches.slice(0,20).map(m=>'<div class="peer-match"><span>'+e(new Date(m.date).toLocaleDateString())+'</span><span>'+heroImage(m.hero)+' '+e(m.hero||'—')+'</span><b class="'+(m.result==='win'?'peer-wins':m.result==='loss'?'peer-losses':'')+'">'+e(m.result==='win'?t('Win','Vitória'):m.result==='loss'?t('Loss','Derrota'):t('Unknown','Desconhecido'))+'</b></div>').join('')+'</div></details>').join('')+'</div>':empty(peers.length?t('No teammates match your filter.','Nenhum colega corresponde ao filtro.'):t('No teammates with 3 shared runs yet. Sync your Dashboard for new matches.','Ainda sem colegas com 3 runs em conjunto. Sincroniza o Dashboard para novas partidas.')))+
 (filtered.length>peerLimit?'<button id="peerMore">'+t('Show more','Mostrar mais')+' ('+Math.min(peerLimit,filtered.length)+'/'+filtered.length+')</button>':'')+
 '<p class="notice peer-privacy"><b>'+t('Missing friends?','Faltam amigos?')+'</b> '+t('Ask them to enable Expose Public Match Data in Dota 2 → Settings → Options → Advanced Options (Social). Turn it off there to stop sharing.','Pede-lhes para ativarem Expose Public Match Data em Dota 2 → Settings → Options → Advanced Options (Social). Desativem a opção no mesmo local para deixar de partilhar.')+'</p><details class="peer-coverage"><summary>'+t('Data coverage','Cobertura dos dados')+'</summary><small>'+complete+'/'+rows.length+' '+t('complete','completas')+' · '+(covered-complete)+' '+t('partial','parciais')+' · '+(rows.length-covered)+' '+t('without public IDs. Steam outcomes are provisional.','sem IDs públicos. Resultados Steam provisórios.')+'</small></details>'+((peers.some(p=>!publicProfile(p)?.name))?'<small class="notice">'+(profile?.profileLookup?.status==='failed'?t('Steam profile lookup failed: ','Consulta de perfis Steam falhou: ')+e(profile.profileLookup.reason||'unavailable'):t('Some public display names are unavailable. Sync your Dashboard to refresh.','Alguns nomes públicos estão indisponíveis. Sincroniza o Dashboard para atualizar.'))+'</small>':'')+'</section>';
}

function draw(el=document.getElementById('partyHub')){
 if(!el)return;const d=partyData();
 el.innerHTML='<header class="peer-heading"><h2>Party Hub</h2><p>'+t('Your teammates, shared runs and win rates. Updated with your Dashboard.','Os teus colegas, runs em conjunto e taxas de vitória. Atualizado com o Dashboard.')+'</p></header>'+rankingsPanel(d)+teammatesPanel();
 const get=id=>el.querySelector('#'+id);
 get('peerSort').onchange=ev=>{peerSort=ev.target.value;peerLimit=10;draw(el)};
 get('peerMin').onchange=ev=>{peerMin=ev.target.value;peerLimit=10;draw(el)};
 if(get('peerMore'))get('peerMore').onclick=()=>{peerLimit+=10;draw(el)};
 for(const img of el.querySelectorAll('.peer-avatar img'))img.onerror=()=>img.remove();
 get('partyRankLoad').onclick=()=>loadRankings(el);
 const {key,ids,matches}=groupKey(d);
 if(!loading&&window.MidwayPrivateMode===true&&ids.length>=2&&matches.length&&attemptedKey!==key&&el.getClientRects().length){attemptedKey=key;queueMicrotask(()=>{if(el.isConnected&&groupKey(partyData()).key===key)loadRankings(el);else if(!loading&&attemptedKey===key)attemptedKey='';})}
}
window.midwayPartyDraw=draw;
document.getElementById('midwayLanguage')?.addEventListener('change',()=>setTimeout(()=>draw(),0));
draw();
})();
