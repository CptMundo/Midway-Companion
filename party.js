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
let peerSort='runs',peerMin='3',peerLimit=10,left='',right='',comparison=null,loading=false,notice='';
function partyData(){
 let tracker;try{tracker=JSON.parse(localStorage.getItem(TRACKER))}catch{}
 const account=window.MidwayPrivateAccount||tracker?.account||'',profile=tracker?.profiles?.[account],rows=Array.isArray(profile?.runs)?profile.runs:[];
 return {account,profile,rows,peers:C.frequentTeammates(rows,account).filter(p=>p.runs>=3)};
}
function playerName(id,d){if(id===d.account)return t('You','Tu');const p=d.profile?.teammateProfiles?.[id];return p?.name&&Number.isFinite(p.at)&&p.at<=Date.now()&&Date.now()-p.at<86400000?p.name:t('Player ','Jogador ')+id}
function pairMatches(d,ids){return [...new Set(d.rows.filter(r=>ids.every(id=>id===d.account||(Array.isArray(r.teammates)&&r.teammates.some(p=>p.id===id)))).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).map(r=>r.matchId).filter(id=>typeof id==='string'&&/^[1-9]\d{0,15}$/.test(id)))].slice(0,200)}
function choose(d){const options=[d.account,...d.peers.map(p=>p.id)].filter(Boolean);if(!options.includes(left))left=options[0]||'';if(!options.includes(right)||right===left)right=options.find(id=>id!==left)||'';return options}
function comparisonPanel(d){
 const options=choose(d),ids=[left,right],matches=right?pairMatches(d,ids):[],names=ids.map(id=>playerName(id,d)),active=comparison?.account===d.account&&comparison?.ids.join(',')===ids.join(',')&&comparison?.matches.join(',')===matches.join(',');
 const data=active?C.versus(comparison.rows,ids):null,privateMode=window.MidwayPrivateMode===true;
 const labels={damage:t('Damage dealer','Dano causado'),healing:t('Team medic','Cura'),bossDamage:t('Boss slayer','Dano a bosses'),damageTaken:t('Damage sponge','Dano recebido'),kills:t('Monster hunter','Inimigos eliminados'),deaths:t('Floor inspector','Mortes'),goldEarned:t('Gold collector','Ouro ganho')};
 let result='';
 if(data?.matches){result='<div class="versus-scoreboard">'+tile(data.matches+'/'+matches.length,t('Paired scorecards','Scorecards em comum'))+tile(names[0],t('Player A','Jogador A'))+tile(names[1],t('Player B','Jogador B'))+'</div><div class="versus-metrics">'+Object.entries(data.metrics).map(([k,m])=>{
 const side=i=>'<div class="versus-side '+(m.count&&m.average[i]>m.average[1-i]?'higher':'')+'"><small>'+e(names[i])+'</small><strong>'+num(m.average[i])+'</strong><small>'+t('Total','Total')+' '+num(m.total[i])+' · '+t('Record','Recorde')+' '+num(m.best[i])+'</small><small>'+m.ahead[i]+' '+t('runs higher','runs acima')+'</small></div>';
 return '<article class="versus-metric"><div class="topline"><h3>'+e(labels[k])+'</h3><small>'+m.count+'/'+data.matches+' '+t('paired runs','runs medidas')+'</small></div><div class="versus-sides">'+side(0)+'<span class="versus-vs">VS</span>'+side(1)+'</div><small>'+t('Average per run · ties: ','Média por run · empates: ')+m.ties+'</small></article>';
 }).join('')+'</div>'}else if(data)result=empty(t('No cached paired scorecards available yet.','Ainda não existem scorecards em comum na cache.'));
 return '<section class="party-panel versus-panel"><div class="topline"><div><h3>'+t('Player versus player','Jogador contra jogador')+'</h3><p class="muted">'+t('Compare the same runs, not unrelated matches.','Compara as mesmas runs, não partidas diferentes.')+'</p></div></div><div class="versus-controls"><label>'+t('Player A','Jogador A')+'<select id="versusLeft">'+options.map(id=>opt(id,playerName(id,d),left)).join('')+'</select></label><span class="versus-vs">VS</span><label>'+t('Player B','Jogador B')+'<select id="versusRight">'+options.filter(id=>id!==left).map(id=>opt(id,playerName(id,d),right)).join('')+'</select></label><button id="versusLoad" class="primary" '+(!privateMode||!right||!matches.length||loading?'disabled':'')+'>'+e(loading?t('Loading…','A carregar…'):t('Compare players','Comparar jogadores'))+'</button></div><p class="notice">'+matches.length+' '+t('recent shared matches (up to 200). Public cached scorecards only; no extra OpenDota calls or Resyncs. Missing values are not counted as zero.','partidas recentes em comum (até 200). Apenas scorecards públicos em cache; sem chamadas OpenDota nem Resyncs adicionais. Valores em falta não contam como zero.')+'</p>'+(!privateMode?'<p class="notice">'+t('Sign in through Steam in the private portal to compare cached stats.','Entra pela Steam no portal privado para comparar estatísticas em cache.')+'</p>':'')+'<p id="versusStatus" role="status" class="notice">'+e(notice)+'</p>'+result+'</section>';
}
async function loadComparison(el){
 const d=partyData(),ids=[left,right],matches=pairMatches(d,ids);if(loading||window.MidwayPrivateMode!==true||!right||!matches.length)return;
 loading=true;notice='';comparison=null;draw(el);const rows=[];let checked=0;
 try{for(let i=0;i<matches.length;i+=20){const batch=matches.slice(i,i+20),res=await fetch('/api/party-compare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({players:ids,matches:batch}),credentials:'same-origin',signal:AbortSignal.timeout(20000)});
 if(!res.ok)throw Error(res.status===429?t('Comparison limit reached. Try again later.','Limite de comparação atingido. Tenta mais tarde.'):t('Comparison unavailable.','Comparação indisponível.'));
 const x=await res.json();if(!Array.isArray(x.matches)||x.matches.length>batch.length||x.matches.some(m=>!batch.includes(m.matchId)))throw Error(t('Invalid comparison response.','Resposta de comparação inválida.'));
 rows.push(...x.matches);checked+=batch.length;
 if(!el.isConnected||left!==ids[0]||right!==ids[1]||partyData().account!==d.account)return;
 }notice=checked+'/'+matches.length+' '+t('matches checked.','partidas consultadas.');
 }catch(err){notice=String(err.message||err).slice(0,150)+' '+checked+'/'+matches.length+' '+t('checked.','consultadas.')}
 finally{loading=false;if(left===ids[0]&&right===ids[1]&&partyData().account===d.account){comparison={account:d.account,ids,matches,rows};if(el.isConnected)draw(el);else draw()}}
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
 el.innerHTML='<header class="peer-heading"><h2>Party Hub</h2><p>'+t('Your teammates, shared runs and win rates. Updated with your Dashboard.','Os teus colegas, runs em conjunto e taxas de vitória. Atualizado com o Dashboard.')+'</p></header>'+teammatesPanel()+comparisonPanel(d);
 const get=id=>el.querySelector('#'+id);
 get('peerSort').onchange=ev=>{peerSort=ev.target.value;peerLimit=10;draw(el)};
 get('peerMin').onchange=ev=>{peerMin=ev.target.value;peerLimit=10;draw(el)};
 if(get('peerMore'))get('peerMore').onclick=()=>{peerLimit+=10;draw(el)};
 for(const img of el.querySelectorAll('.peer-avatar img'))img.onerror=()=>img.remove();
 get('versusLeft').disabled=loading;get('versusRight').disabled=loading;
 get('versusLeft').onchange=ev=>{left=ev.target.value;notice='';comparison=null;draw(el)};
 get('versusRight').onchange=ev=>{right=ev.target.value;notice='';comparison=null;draw(el)};
 get('versusLoad').onclick=()=>loadComparison(el);
}
window.midwayPartyDraw=draw;
document.getElementById('midwayLanguage')?.addEventListener('change',()=>setTimeout(()=>draw(),0));
draw();
})();
