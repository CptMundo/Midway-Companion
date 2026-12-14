(()=>{
const key='midway-steam-tracker-v1';let store={account:'',profiles:{}},status='',busy=false,filter='all';
try{const x=JSON.parse(localStorage.getItem(key));if(x&&x.profiles&&typeof x.profiles==='object'&&(!x.account||/^\d{1,10}$/.test(x.account)))store=x}catch{}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pt=()=>document.documentElement.lang==='pt-PT';
const t=(en,p)=>pt()?p:en;
function accountId(input){let s=String(input??'').trim();const p=s.match(/^https:\/\/steamcommunity\.com\/profiles\/(\d+)\/?$/i);if(p)s=p[1];if(!/^\d{1,20}$/.test(s))throw Error(t('Invalid SteamID64 or account ID.','SteamID64 ou account ID inválido.'));let n=BigInt(s),o=76561197960265728n;if(n>=o)n-=o;if(n<1n||n>=4294967295n)throw Error('Invalid account ID');return n.toString()}
const profile=()=>store.profiles[store.account]||{runs:[],nextCursor:null};

const syncEndpoint=()=>{if(location.hostname==='127.0.0.1'&&location.port==='8787')return '/api/steam-sync';try{const u=new URL(window.MidwayHistoryEndpoint);if(u.protocol==='https:'&&u.pathname==='/api/steam-sync'&&!u.username&&!u.password&&!u.search&&!u.hash)return u.href}catch{}return ''};
function save(){localStorage.setItem(key,JSON.stringify(store))}
function validRun(r){return r&&/^\d{1,20}$/.test(r.matchId)&&((r.source==='steam-history'&&r.classification==='event-history-lobby-12-four-player')||(r.source==='steam-sequence'&&r.classification==='event-19-lobby-12-four-player')||(r.source==='midway-replay'&&r.classification==='dark-carnival-metadata'))&&typeof r.hero==='string'&&['win','loss','unknown'].includes(r.result)&&Number.isFinite(Date.parse(r.date))&&Array.isArray(r.itemIds)&&r.itemIds.every(Number.isSafeInteger)}
function ingest(x,fromSync=false,older=false){
 if(x?.schema!=='midway-steam-runs-v1'||!Array.isArray(x.runs)||x.runs.length>10000||!x.runs.every(validRun))throw Error(t('Invalid tracker file.','Ficheiro do tracker inválido.'));
 const account=accountId(x.accountId);if(store.account&&store.account!==account&&!confirm(t('Switch tracker to this Steam account?','Mudar tracker para esta conta Steam?')))return;
 const oldStore=store;const p=store.profiles[account]||{runs:[]};const map=new Map(p.runs.map(r=>[r.matchId,r]));let count=0;
 for(const r of x.runs){if(!map.has(r.matchId))count++;const priority={'steam-history':1,'steam-sequence':2,'midway-replay':3};const previous=map.get(r.matchId);if((priority[r.source]||0)>=(priority[previous?.source]||0)){
  const comparison=r.source==='midway-replay'?(previous?.source==='steam-sequence'&&['win','loss'].includes(previous.result)?{result:previous.result,duration:previous.duration??null,deaths:previous.deaths??null}:previous?.steamComparison??r.steamComparison):null;
  map.set(r.matchId,comparison?{...r,steamComparison:comparison}:r);
 }}
 store={...store,account,profiles:{...store.profiles}};store.profiles[account]={runs:[...map.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)),nextCursor:fromSync?(older||!p.lastSync?(typeof x.nextCursor==='string'?x.nextCursor:null):p.nextCursor??null):p.nextCursor??null,checkedAt:x.checkedAt,lastSync:fromSync?x.checkedAt??p.lastSync??null:p.lastSync??null,syncEnabled:!!p.syncEnabled,fullSyncEnabled:!!p.fullSyncEnabled,maxDetailBatch:fromSync||x.mode==='details'?(x.maxDetailBatch===10?10:4):(p.maxDetailBatch===10?10:4),detailAttempted:Array.isArray(p.detailAttempted)?p.detailAttempted:[],warnings:Array.isArray(x.warnings)?x.warnings.map(String).slice(0,30):[],coverage:x.coverage||'partial'};
 try{save()}catch(e){store=oldStore;throw Error(t('Browser storage is full or unavailable. Export a backup before importing more.','Armazenamento do navegador cheio ou indisponível. Exporta um backup antes de importar mais.'))}status=t('New imported runs: ','Novas runs importadas: ')+count;
}
function replayDetails(r){
 const stats=r.stats||{},items=Array.isArray(r.items)?r.items:[],rounds=Array.isArray(r.rounds)?r.rounds:[];
 const displayId=id=>String(id).replace(/^item_dark_carnival_relic_/,'').replace(/^item_dark_carnival_affix_/,'').replace(/^item_/,'').replace(/_/g,' ');
 const souvenirName=id=>{const k=String(id).replace(/^item_dark_carnival_relic_/,'');return typeof V18_DATA!=='undefined'?V18_DATA.find(x=>x.id===k)?.name||displayId(id):displayId(id)};
 const comparison=r.steamComparison,comparisonNote=comparison&&['win','loss'].includes(comparison.result)?'<p class="notice">'+t('Steam outcome flag: ','Resultado provisório Steam: ')+esc(resultLabel(comparison.result))+' · '+(comparison.result===r.result?t('agrees with event replay','coincide com o replay do evento'):t('differs from event replay; replay takes precedence','difere do replay do evento; o replay tem prioridade'))+'</p>':'';
 return comparisonNote+'<p class="notice">Replay verified · D'+esc(r.difficulty??'?')+' · '+esc(stats.roundsPlayed??'—')+' rounds</p><div class="v16metrics">'+[['Damage',stats.damage],['Healing',stats.healing],['Boss damage',stats.bossDamage],['Kills',stats.kills],['Gold',stats.goldEarned]].map(([k,v])=>'<div><b>'+esc(v==null?'—':Number(v).toLocaleString())+'</b><small>'+k+'</small></div>').join('')+'</div><details><summary>Final build · '+items.length+' items / souvenirs</summary>'+items.map(i=>'<p><b>'+esc(i.souvenir?souvenirName(i.id):displayId(i.id))+'</b>'+((i.augments||[]).map(a=>'<br><small>'+esc(displayId(a.id))+' · Lv '+esc(a.level??'?')+'</small>').join(''))+'</p>').join('')+'</details><details><summary>Round history</summary>'+rounds.map(x=>'<p>'+esc(x.round)+' · '+esc(displayId(x.encounter))+' · '+esc(x.stars>=0?x.stars+'/'+x.maxStars:'—')+'</p>').join('')+'</details>';
}
let heroFilter='all',difficultyFilter='all',period='all',metric='runs',pageSize=20;
const labels={runs:['Cumulative runs','Runs acumuladas'],damage:['Damage','Dano'],healing:['Healing','Cura'],bossDamage:['Boss damage','Dano ao boss'],damageTaken:['Damage taken','Dano recebido'],kills:['Kills','Mortes causadas'],deaths:['Deaths','Mortes sofridas'],goldEarned:['Gold earned','Ouro ganho'],duration:['Play time','Tempo de jogo'],winRate:['Cumulative win rate','Taxa de vitória acumulada']};
const label=k=>t(...(labels[k]||[k,k]));
const nf=n=>n==null?'—':Math.round(n).toLocaleString(pt()?'pt-PT':'en-US');
const time=n=>n==null?'—':Math.floor(n/3600)+'h '+Math.floor(n%3600/60)+'m';
const value=(k,n)=>k==='duration'?time(n):k==='winRate'?(n==null?'—':n.toFixed(1)+'%'):nf(n);
const percent=n=>n==null?'—':n.toFixed(1)+'%';
const resultLabel=r=>r==='win'?t('Victory','Vitória'):r==='loss'?t('Defeat','Derrota'):t('Unknown','Desconhecido');
const option=(v,l,current)=>'<option value="'+esc(v)+'" '+(String(v)===String(current)?'selected':'')+'>'+esc(l)+'</option>';
const heroIcon=h=>typeof icon==='function'?icon(h):'';
function currentRows(){
 const rows=(profile().runs||[]);
 const days=period==='all'?null:Number(period),from=days===null?0:Date.now()-days*86400000;
 return rows.filter(r=>(heroFilter==='all'||r.hero===heroFilter)&&(difficultyFilter==='all'||String(r.difficulty??'unknown')===difficultyFilter)&&(filter==='all'||r.result===filter)&&Date.parse(r.date)>=from);
}
function card(n,l,detail=''){return '<div class="pt-kpi"><small>'+esc(l)+'</small><b>'+esc(n)+'</b>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</div>'}
function chart(rows){
 const points=MidwayStats.trend(rows,metric),valid=points.filter(p=>p.value!==null);
 if(!valid.length)return '<p class="notice">'+t('No measured data for this selection.','Sem dados medidos nesta seleção.')+'</p>';
 const width=720,height=200,left=64,right=20,top=16,bottom=30,max=metric==='winRate'?100:Math.max(1,...valid.map(p=>p.value)),x=i=>left+(i-1)/Math.max(1,points.length-1)*(width-left-right),y=v=>height-bottom-v/max*(height-top-bottom);
 const lines=[0,.25,.5,.75,1].map(v=>'<line x1="'+left+'" x2="'+(width-right)+'" y1="'+y(max*v)+'" y2="'+y(max*v)+'" stroke="currentColor" opacity=".13"/><text x="'+(left-8)+'" y="'+(y(max*v)+4)+'" text-anchor="end" font-size="10" fill="currentColor">'+esc(metric==='winRate'?Math.round(max*v)+'%':nf(max*v))+'</text>').join('');
 const paths=[];let segment=[];for(const p of points){if(p.value===null){if(segment.length)paths.push(segment);segment=[];}else segment.push(x(p.index)+','+y(p.value));}if(segment.length)paths.push(segment);
 const marks=valid.map(p=>'<circle cx="'+x(p.index)+'" cy="'+y(p.value)+'" r="4" fill="'+(p.result==='win'?'#57ce98':p.result==='loss'?'#f17a86':'#9b8fe5')+'"><title>'+esc(p.hero+' · '+new Date(p.date).toLocaleDateString()+' · '+value(metric,p.value))+'</title></circle>').join('');
 return '<svg class="pt-chart" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+esc(label(metric))+'">'+lines+paths.map(p=>'<polyline points="'+p.join(' ')+'" fill="none" stroke="#a99aef" stroke-width="2.4" stroke-linejoin="round"/>').join('')+marks+'<text x="'+left+'" y="'+(height-7)+'" fill="currentColor" font-size="11">1</text><text x="'+(width-right)+'" y="'+(height-7)+'" fill="currentColor" font-size="11" text-anchor="end">'+points.length+'</text></svg><small>'+t('Runs in chronological order · outcome colors are provisional for Steam-only records.','Runs por ordem cronológica · as cores dos resultados são provisórias para registos apenas Steam.')+'</small>';
}
function groupTable(groups,kind){
 if(!groups.length)return '<p class="notice">'+t('No runs yet.','Ainda sem runs.')+'</p>';
 return '<div class="pt-table-wrap"><table class="pt-table"><thead><tr><th>'+t(kind==='hero'?'Hero':'Difficulty',kind==='hero'?'Herói':'Dificuldade')+'</th><th>'+t('Runs','Runs')+'</th><th>'+t('Wins','Vitórias')+'</th><th>WR</th><th>'+t('Avg damage','Dano médio')+'</th><th>'+t('Avg healing','Cura média')+'</th></tr></thead><tbody>'+groups.map(g=>'<tr><td>'+(kind==='hero'?'<span class="pt-hero">'+heroIcon(g.key)+esc(g.key)+'</span>':esc(g.key==null?t('Unknown','Desconhecida'):'D'+g.key))+'</td><td>'+g.runs+'</td><td>'+(g.wins+g.losses?g.wins:'—')+'</td><td>'+percent(g.winRate)+'</td><td>'+nf(g.metrics.damage.average)+'</td><td>'+nf(g.metrics.healing.average)+'</td></tr>').join('')+'</tbody></table></div>';
}
let autoDetail=null,lastRequestAt=0;
const AUTO_KEY='midway-active-sync-v1';
function checkpoint(session){
 try{sessionStorage.setItem(AUTO_KEY,JSON.stringify({account:session.account,full:!!session.full,phase:session.phase||'details',pages:session.pages||0,cursors:[...(session.cursors||[])],remaining:[...session.remaining],round:session.round||0,failures:session.failures||0,backoff:session.backoff||0,retrying:!!session.retrying,lastRequestAt}));}catch{}
}
function restoreAutomatic(){
 try{
  const x=JSON.parse(sessionStorage.getItem(AUTO_KEY));
  if(!x||x.account!==store.account||!syncEndpoint()||!profile().syncEnabled||!Array.isArray(x.remaining)||!Array.isArray(x.cursors)||!['refresh','older','details'].includes(x.phase))return false;
  const ids=a=>a.filter(v=>typeof v==='string'&&/^\d{1,20}$/.test(v)).slice(0,10000);
  const bounded=(v,max)=>Number.isInteger(v)&&v>=0?Math.min(v,max):0;
  const session={account:x.account,full:!!x.full,phase:x.phase,pages:bounded(x.pages,20),cursors:new Set(ids(x.cursors)),remaining:new Set(ids(x.remaining)),round:bounded(x.round,1),failures:bounded(x.failures,2),backoff:bounded(x.backoff,130000),retrying:!!x.retrying,timer:null,paused:true};
  lastRequestAt=Math.min(Date.now(),Math.max(0,Number(x.lastRequestAt)||0));autoDetail=session;resumeAutomatic();return true;
 }catch{return false;}
}
function pauseAutomatic(){
 const session=autoDetail;if(!session)return;
 clearTimeout(session.timer);session.timer=null;session.paused=true;checkpoint(session);
 status=t('Sync paused while tracker is hidden. Resumes automatically on return.','Sincronização em pausa enquanto o tracker está oculto. Retoma automaticamente ao voltar.');render();
}
function resumeAutomatic(){
 if(autoDetail?.paused&&!busy&&trackerVisible()){autoDetail.paused=false;scheduleAutomatic(autoDetail);}
}

const detailBatch=()=>profile().maxDetailBatch===10?10:4;
const detailInterval=()=>detailBatch()===10?32000:65000;
const requestInterval=session=>Math.max(detailInterval(),session.backoff||0);
function retryAutomatic(session){
 if(autoDetail!==session)return;
 session.failures=(session.failures||0)+1;
 if(session.failures>=3){stopAutomatic(t('Sync stopped after repeated errors. Saved progress retained.','Sincronização interrompida após erros repetidos. Progresso guardado.'));return;}
 session.backoff=65000*2**(session.failures-1);
 session.retrying=true;scheduleAutomatic(session);
}
function resetBackoff(session){session.failures=0;session.backoff=0;session.retrying=false;}

function stopAutomatic(message){
 if(!autoDetail)return;
 clearTimeout(autoDetail.timer);autoDetail=null;try{sessionStorage.removeItem(AUTO_KEY)}catch{}
 if(message)status=message;render();
}
function trackerVisible(){return !document.hidden&&!!document.getElementById('steamTracker')?.getClientRects().length;}
function scheduleAutomatic(session){
 if(session.full&&session.phase!=='details')return scheduleHistory(session);
 if(autoDetail!==session)return;
 if(store.account!==session.account){stopAutomatic(t('Account changed. Sync stopped.','Conta alterada. Sincronização parada.'));return;}
 if(!trackerVisible()){pauseAutomatic();return;}
 clearTimeout(session.timer);session.paused=false;
 const remaining=pendingDetails(profile()).filter(r=>session.remaining.has(r.matchId));
 if(!remaining.length){const pending=pendingDetails(profile());if(pending.length&&(session.round||0)<1){session.round=1;session.remaining=new Set(pending.map(r=>r.matchId));session.backoff=Math.max(session.backoff||0,130000);session.retrying=true;scheduleAutomatic(session);return;}
  stopAutomatic(pending.length?pending.length+' '+t('matches still unavailable after two passes. Progress saved; try again later.','partidas ainda indisponíveis após duas consultas. Progresso guardado; tenta mais tarde.'):session.full?t('Sync pass finished. Available history and details saved; advanced event stats may still be missing.','Sincronização concluída. Histórico e detalhes disponíveis guardados; podem faltar estatísticas avançadas.'):t('Detail pass finished. All eligible Steam details saved.','Consulta de detalhes concluída. Todos os detalhes Steam elegíveis guardados.'));return;}
 const delay=Math.max(0,requestInterval(session)-(Date.now()-lastRequestAt));
 status=(session.retrying?t('API busy; retrying more slowly. ','API ocupada; a repetir mais devagar. '):'')+t('Automatic details: ','Detalhes automáticos: ')+remaining.length+' '+t('remaining in this pass.','por consultar nesta passagem.')+(session.round?' · '+t('Second pass','Segunda passagem'):'');
 checkpoint(session);render();
 session.timer=setTimeout(async()=>{
  if(autoDetail!==session)return;
  if(store.account!==session.account){stopAutomatic(t('Account changed. Sync stopped.','Conta alterada. Sincronização parada.'));return;}
  if(!trackerVisible()||busy){pauseAutomatic();return;}
  const result=await startSync(false,true,session);
  if(autoDetail!==session)return;
  for(const id of result?.attempted||[])session.remaining.delete(id);
  if(result?.retryable){retryAutomatic(session);return;}
  if(result&&!result.attempted?.length){retryAutomatic(session);return;}
  if(!result||result.failed){stopAutomatic(t('Automatic details stopped: ','Detalhes automáticos interrompidos: ')+status);return;}
  resetBackoff(session);
  scheduleAutomatic(session);
 },delay);
}
function beginFullSync(ask=true){
 if(autoDetail||busy||!syncEndpoint()||!store.account||!trackerVisible())return;
 const p=profile(),account=store.account;
 if(!p.fullSyncEnabled){
  if(!ask||!confirm(t('Sync your public Midway history and available match details automatically, including on future visits? Only account and match IDs are sent. No Steam password or API key is needed.','Sincronizar automaticamente o histórico público do Midway e os detalhes disponíveis, incluindo em visitas futuras? São enviados apenas os IDs da conta e das partidas. Não precisas de password nem chave API.'))){status=t('Steam ID saved. History sync was not enabled.','Steam ID guardado. A sincronização não foi ativada.');render();return;}
  store.profiles[account]={...p,syncEnabled:true,fullSyncEnabled:true};
  try{save()}catch(e){store.profiles[account]=p;status=e.message;render();return;}
 }
 const session={full:true,account,phase:'refresh',pages:0,cursors:new Set(),remaining:new Set(),timer:null};
 autoDetail=session;scheduleAutomatic(session);
}
function scheduleHistory(session){
 if(autoDetail!==session)return;
 if(store.account!==session.account){stopAutomatic(t('Account changed. Sync stopped.','Conta alterada. Sincronização parada.'));return;}
 if(!trackerVisible()){pauseAutomatic();return;}
 clearTimeout(session.timer);session.paused=false;
 const older=session.phase==='older',cursor=profile().nextCursor;
 if(older&&!cursor){beginDetailsPhase(session);return;}
 if(older&&(session.cursors.has(cursor)||session.pages>=20)){stopAutomatic(t('History page limit reached. Saved progress retained; resume with Load older matches.','Limite de páginas atingido. Progresso guardado; retoma com Carregar partidas antigas.'));return;}
 const delay=Math.max(0,requestInterval(session)-(Date.now()-lastRequestAt));
 status=(session.retrying?t('API busy; retrying more slowly. ','API ocupada; a repetir mais devagar. '):'')+(older?t('Finding older event matches…','A procurar partidas antigas do evento…'):t('Finding your event matches…','A procurar as tuas partidas do evento…'));
 checkpoint(session);render();
 session.timer=setTimeout(async()=>{
  if(autoDetail!==session)return;
  if(store.account!==session.account){stopAutomatic(t('Account changed. Sync stopped.','Conta alterada. Sincronização parada.'));return;}
  if(!trackerVisible()||busy){pauseAutomatic();return;}
  const result=await startSync(older,false,session);
  if(autoDetail!==session)return;
  if(result?.retryable){retryAutomatic(session);return;}
  if(!result){stopAutomatic(t('Sync stopped: ','Sincronização interrompida: ')+status);return;}
  resetBackoff(session);if(older)session.cursors.add(cursor);
  session.pages++;
  if(result.nextCursor){session.phase='older';scheduleAutomatic(session);}
  else beginDetailsPhase(session);
 },delay);
}
function beginDetailsPhase(session){
 session.phase='details';
 const pending=pendingDetails(profile());
 session.remaining=new Set(pending.map(r=>r.matchId));session.round=0;
 scheduleAutomatic(session);
}
function startAutomatic(){
 if(autoDetail||busy||!syncEndpoint()||!store.account||!trackerVisible())return;
 const p=profile(),pending=pendingDetails(p);if(!pending.length)return;
 if(!confirm(t('Retrieve all missing Steam details automatically? Sync resumes when you return to the tracker. You can stop at any time.','Consultar automaticamente todos os detalhes Steam em falta? A sincronização retoma ao voltares ao tracker. Podes parar a qualquer momento.')))return;
 const session={account:store.account,phase:'details',remaining:new Set(pending.map(r=>r.matchId)),round:0,timer:null};
 autoDetail=session;scheduleAutomatic(session);
}
function pendingDetails(p){return (p.runs||[]).filter(r=>r.source==='steam-history'&&/^\d{1,20}$/.test(r.sequence||''));}
function render(){
 const el=document.getElementById('steamTracker');if(!el)return;
 const p=profile(),all=p.runs||[],verified=all.filter(r=>r.source==='midway-replay'),rows=currentRows(),summary=MidwayStats.summarize(rows),m=summary.metrics;
 const pending=pendingDetails(p),detailed=all.filter(r=>r.source!=='steam-history').length;
 const compared=verified.filter(r=>['win','loss'].includes(r.steamComparison?.result)),mismatch=compared.filter(r=>r.steamComparison.result!==r.result).length;
 const heroOptions=[...new Set(all.map(r=>r.hero))].sort(),difficultyOptions=[...new Set(all.map(r=>String(r.difficulty??'unknown')))].sort((a,b)=>Number(a)-Number(b));
 el.classList.toggle('pt-empty',all.length===0);
 const distinctSouvenirs=new Set(rows.flatMap(r=>Array.isArray(r.souvenirs)?r.souvenirs:[])).size;
 const souvenirMeasured=rows.filter(r=>Array.isArray(r.souvenirs)).length,known=summary.wins+summary.losses;
 const coverage=(n,total)=>n+'/'+total+' '+t('runs measured','runs medidas');
 const metrics=[['damage',m.damage],['healing',m.healing],['bossDamage',m.bossDamage],['damageTaken',m.damageTaken],['kills',m.kills],['deaths',m.deaths],['goldEarned',m.goldEarned]];
 const controls='<div class="pt-controls"><label>'+t('Hero','Herói')+'<select id="ptHero">'+option('all',t('All heroes','Todos os heróis'),heroFilter)+heroOptions.map(h=>option(h,h,heroFilter)).join('')+'</select></label><label>'+t('Difficulty','Dificuldade')+'<select id="ptDifficulty">'+option('all',t('All difficulties','Todas as dificuldades'),difficultyFilter)+difficultyOptions.map(d=>option(d,d==='unknown'?'—':'D'+d,difficultyFilter)).join('')+'</select></label><label>'+t('Result','Resultado')+'<select id="steamFilter">'+option('all',t('All results','Todos os resultados'),filter)+['win','loss','unknown'].map(r=>option(r,resultLabel(r),filter)).join('')+'</select></label><label>'+t('Period','Período')+'<select id="ptPeriod">'+option('all',t('Entire event','Evento completo'),period)+[7,14,30].map(d=>option(d,t('Last ','Últimos ')+d+t(' days',' dias'),period)).join('')+'</select></label></div>';
 el.innerHTML='<div class="pt-header"><div><small>MIDWAY OF MADNESS</small><h2>'+t('Player Dashboard','Dashboard do jogador')+'</h2><p>'+t('Your event, your progression.','O teu evento, a tua evolução.')+'</p></div><span class="pt-local">'+t('Stored locally','Guardado localmente')+'</span></div>'+
 '<div class="pt-panel"><h3>'+t('Your player profile','O teu perfil')+'</h3><div class="pt-controls"><label>'+t('SteamID64 or Dota Friend ID','SteamID64 ou Dota Friend ID')+'<input class="pt-profile-input" id="steamAccount" inputmode="numeric" placeholder="7656119… / 123456789" value="'+esc(store.account?String(76561197960265728n+BigInt(store.account)):'')+'" '+(busy||autoDetail?'disabled':'')+'></label><button class="primary" id="ptSaveAccount" '+(busy||autoDetail?'disabled':'')+'>'+(syncEndpoint()?t('Save & sync history','Guardar e sincronizar histórico'):t('Save ID','Guardar ID'))+'</button>'+(autoDetail?'<button id="ptStopSync">'+t('Stop sync','Parar sincronização')+'</button>':'')+'<button id="replayImport" '+(busy||autoDetail?'disabled':'')+'>'+t('Import replays (.dem)','Importar replays (.dem)')+'</button><input id="replayFile" type="file" accept=".dem" multiple hidden><button id="ptReplayFolder" '+(busy||autoDetail||!all.length?'disabled':'')+'>'+t('Scan replay folder','Procurar na pasta de replays')+'</button><input id="ptFolderFile" type="file" webkitdirectory multiple hidden></div><div class="toolbar"><button id="ptSync" '+(!syncEndpoint()||busy||autoDetail?'disabled':'')+'>'+t('Refresh Steam history','Atualizar histórico Steam')+'</button><button id="ptOlder" '+(!syncEndpoint()||busy||autoDetail||!p.nextCursor?'disabled':'')+'>'+t('Load older matches','Carregar partidas antigas')+'</button><button id="ptEnrich" '+(!syncEndpoint()||busy||autoDetail||!pending.length?'disabled':'')+'>'+t('Improve match details','Melhorar detalhes das partidas')+'</button></div><p class="notice">'+(syncEndpoint()?t('Enter your ID and sync once. We automatically find event matches, load older pages and retrieve available Steam details. Advanced event stats may require replays.','Introduz o ID e sincroniza uma vez. Procuramos automaticamente as partidas do evento, páginas antigas e detalhes Steam disponíveis. Estatísticas avançadas podem exigir replays.'):t('Online history service is not connected yet. Replay and backup import are available.','O serviço de histórico online ainda não está ligado. Podes importar replays e backups.'))+'</p>'+
 '<p class="pt-profile-state">'+(store.account?t('✓ Steam ID saved · '+all.length+' matches tracked · '+verified.length+' replay verified','✓ Steam ID guardado · '+all.length+' partidas registadas · '+verified.length+' confirmadas por replay'):t('Step 1: enter your Steam ID or Friend ID.','Passo 1: introduz o Steam ID ou Friend ID.'))+'</p><details '+(!store.account?'open':'')+'><summary>'+t('How to set up your tracker','Como configurar o tracker')+'</summary><ol><li>'+t('Open ','Abre ')+'<a href="https://store.steampowered.com/account/" target="_blank" rel="noopener noreferrer">Steam Account Details</a>'+t(' and copy the 17-digit Steam ID under your account name. Alternatively, copy your numeric Dota Friend ID from your in-game profile.',' e copia o Steam ID de 17 dígitos por baixo do nome da conta. Em alternativa, copia o Dota Friend ID numérico do teu perfil no jogo.')+'</li><li>'+t('Paste it above and select Save & sync history. Keep the tracker visible during the automatic pass.','Cola o ID acima e seleciona Guardar e sincronizar histórico. Mantém o tracker visível durante a consulta automática.')+'</li><li>'+t('Optional: for missing advanced event statistics, download Midway replays from Dota 2 match history (Show Event Games).','Opcional: para estatísticas avançadas em falta, descarrega replays Midway no histórico do Dota 2 (Show Event Games).')+'</li><li>'+t('In Steam Library, right-click Dota 2 → Manage → Browse local files. Open game/dota/replays and select one or more .dem files here.','Na biblioteca Steam, botão direito no Dota 2 → Manage → Browse local files. Abre game/dota/replays e seleciona um ou vários ficheiros .dem aqui.')+'</li></ol><p>'+t('No player API key or password required. Replay files stay on your device; sync sends only account and match IDs to the history service.','Sem chave API ou password do jogador. Os replays ficam no dispositivo; a sincronização envia apenas os IDs da conta e das partidas ao serviço.')+'</p></details>'+
 '<div class="toolbar"><button id="steamImport" '+(busy||autoDetail?'disabled':'')+'>'+t('Import backup','Importar backup')+'</button><input id="steamFile" type="file" accept="application/json" hidden><button id="steamExport" '+(!all.length||busy||autoDetail?'disabled':'')+'>'+t('Export backup','Exportar backup')+'</button></div><p role="status" class="notice" id="ptStatus">'+esc(status)+(p.checkedAt?' · '+esc(p.checkedAt):'')+'</p></div>'+
 (all.length?'':'<section class="pt-start"><h3>'+(syncEndpoint()?t('Sync your first matches','Sincroniza as primeiras partidas'):t('Import your first match','Importa a tua primeira partida'))+'</h3><p>'+(syncEndpoint()?t('Save your Steam ID and sync your event history above. Replays are optional and add detailed performance stats.','Guarda o teu Steam ID e sincroniza o histórico acima. Os replays são opcionais e acrescentam estatísticas detalhadas.'):t('Import a replay to start your dashboard.','Importa um replay para iniciar o dashboard.'))+'</p><div class="pt-steps"><span>1 · '+t('Save Steam ID','Guardar Steam ID')+'</span><span>2 · '+(syncEndpoint()?t('Sync history','Sincronizar histórico'):t('Download Replay in Dota 2','Descarregar replay no Dota 2'))+'</span><span>3 · '+(syncEndpoint()?t('Explore your stats','Consultar estatísticas'):t('Import files','Importar ficheiros'))+'</span></div>'+(syncEndpoint()?'<div class="toolbar"><button class="primary" id="ptStartSync" '+(busy||autoDetail?'disabled':'')+'>'+t('Sync Steam history','Sincronizar histórico Steam')+'</button></div><small>'+t('Optional: add replay details','Opcional: acrescenta detalhes dos replays')+'</small>':'')+'<div id="ptDrop" class="pt-drop" tabindex="0" role="button">'+t('Drop .dem files here or click to browse','Arrasta os ficheiros .dem para aqui ou clica para procurar')+'</div><div class="toolbar"><button id="ptFirstImport" '+(busy||autoDetail?'disabled':'')+'>'+t('Import my replays','Importar os meus replays')+'</button><button id="ptFirstBackup" '+(busy||autoDetail?'disabled':'')+'>'+t('Already have a JSON backup?','Já tens um backup JSON?')+'</button></div><p class="notice">'+t('Steam Library → Dota 2 → Manage → Browse local files → game/dota/replays. All files stay on your device.','Biblioteca Steam → Dota 2 → Manage → Browse local files → game/dota/replays. Os ficheiros ficam no teu dispositivo.')+'</p></section>')+
 (all.length?'<div class="pt-panel"><div class="topline"><h3>'+t('Steam / replay detail coverage','Cobertura de detalhes Steam / replay')+'</h3><b id="ptDetailCount">'+detailed+'/'+all.length+'</b></div><progress aria-label="'+t('Match detail coverage','Cobertura dos detalhes')+'" value="'+detailed+'" max="'+all.length+'" style="width:100%;accent-color:#a99aef"></progress><p class="notice">'+pending.length+' '+t('matches eligible for Steam detail lookup. Current batch limit: ','partidas elegíveis para consulta de detalhes Steam. Limite atual por lote: ')+detailBatch()+t('. Some fields still require replays.','. Alguns campos continuam a exigir replays.')+'</p><p class="notice" id="ptReplayCoverage">'+verified.length+'/'+all.length+' '+t('event replays verified','replays do evento verificados')+' · '+compared.length+' '+t('Steam outcomes compared','resultados Steam comparados')+' · '+mismatch+' '+t('disagreements','divergências')+'</p><div class="toolbar"><button class="primary" id="ptAutoDetails" '+(!autoDetail&&(!syncEndpoint()||busy||!pending.length)?'disabled':'')+'>'+(autoDetail?t('Stop automatic details','Parar detalhes automáticos'):t('Complete details automatically','Completar detalhes automaticamente'))+'</button></div><p class="notice">'+t('Up to ','Até ')+detailBatch()+t(' per batch, at least ',' por lote, pelo menos ')+detailInterval()/1000+t(' seconds between requests. Automatically slows on errors; pauses when hidden and resumes on return.',' segundos entre pedidos. Abranda automaticamente em caso de erros; pausa ao ocultar o tracker e retoma ao voltar.')+'</p></div>':'')+
 '<div class="pt-panel"><div class="topline"><h3>'+t('Event overview','Resumo do evento')+'</h3><small>'+all.length+' '+t('matches tracked','partidas registadas')+' · '+verified.length+' '+t('replays verified','replays verificados')+'</small></div>'+controls+
 '<div class="pt-grid">'+card(summary.runs,t('Total runs','Total de runs'))+card(known?summary.wins:'—',t('Victories','Vitórias'),coverage(known,summary.runs))+card(known?summary.losses:'—',t('Defeats','Derrotas'),coverage(known,summary.runs))+card(percent(summary.winRate),t('Win rate','Taxa de vitória'),coverage(known,summary.runs)+(summary.unknown?' · '+t(summary.unknown+' unknown results',summary.unknown+' resultados desconhecidos'):''))+card(time(m.duration.total),t('Play time','Tempo de jogo'),coverage(m.duration.count,summary.runs))+card(souvenirMeasured?distinctSouvenirs:'—',t('Unique souvenirs seen','Souvenirs únicos encontrados'),coverage(souvenirMeasured,summary.runs))+'</div>'+
 '<p class="notice">'+t('Tracked matches only; complete event coverage is not guaranteed. Steam-only matches are provisional; detailed metrics count only available measurements. Manual runs remain separate.','Apenas partidas registadas; o histórico completo não é garantido. Partidas apenas Steam são provisórias; as métricas detalhadas contam apenas valores disponíveis. Runs manuais ficam separadas.')+(all.length>verified.length?' '+(all.length-verified.length)+' '+t('Steam-only candidates.','candidatas apenas Steam.'):'')+(p.lastSync?' · '+t('Last sync: ','Última sincronização: ')+esc(new Date(p.lastSync).toLocaleString()):'')+'</p></div>'+
 '<div class="pt-panel pt-analytics"><div class="topline"><h3>'+t('Performance over time','Evolução ao longo das runs')+'</h3><select id="ptMetric">'+['runs',...MidwayStats.keys,'winRate'].map(k=>option(k,label(k),metric)).join('')+'</select></div>'+chart(rows)+'</div>'+
 '<div class="pt-panel pt-analytics"><h3>'+t('Performance totals and averages','Totais e médias')+'</h3><div class="pt-table-wrap"><table class="pt-table"><thead><tr><th>'+t('Metric','Indicador')+'</th><th>'+t('Total','Total')+'</th><th>'+t('Per run','Por run')+'</th><th>'+t('Best / max','Melhor / máximo')+'</th><th>'+t('Measured runs','Runs medidas')+'</th></tr></thead><tbody>'+metrics.map(([k,a])=>'<tr><td>'+esc(label(k))+'</td><td>'+nf(a.total)+'</td><td>'+nf(a.average)+'</td><td>'+nf(a.best)+'</td><td>'+a.count+'/'+rows.length+'</td></tr>').join('')+'</tbody></table></div></div>'+
 '<div class="pt-split pt-analytics"><div class="pt-panel"><h3>'+t('Hero statistics','Estatísticas por herói')+'</h3>'+groupTable(MidwayStats.group(rows,'hero'),'hero')+'</div><div class="pt-panel"><h3>'+t('Difficulty statistics','Estatísticas por dificuldade')+'</h3>'+groupTable(MidwayStats.group(rows,'difficulty'),'difficulty')+'</div></div>'+
 '<div class="pt-panel pt-analytics"><div class="topline"><h3>'+t('Match history','Histórico de partidas')+'</h3><small>'+rows.length+' '+t('matches','partidas')+'</small></div><div class="v16history">'+rows.slice(0,pageSize).map(r=>'<article class="v16card '+(r.result==='win'?'run-win':r.result==='loss'?'run-loss':'run-unknown')+'"><div class="pt-match"><span class="pt-hero">'+heroIcon(r.hero)+'<b>'+esc(r.hero)+'</b></span><b>'+esc(resultLabel(r.result))+'</b></div><small>'+esc(new Date(r.date).toLocaleString())+' · D'+esc(r.difficulty??'?')+' · '+esc(r.duration==null?'—':Math.floor(r.duration/60)+':'+String(r.duration%60).padStart(2,'0'))+' · #'+esc(r.matchId)+'</small>'+(r.source==='midway-replay'?replayDetails(r):'<p class="notice">'+(r.source==='steam-history'?t('Steam history candidate · result and detailed stats unavailable.','Candidata do histórico Steam · resultado e estatísticas detalhadas indisponíveis.'):t('Steam history candidate · outcome from team flag; import replay for exact difficulty, build and performance.','Candidata do histórico Steam · resultado da flag da equipa; importa o replay para dificuldade, build e desempenho exatos.'))+'</p><small>'+t('Deaths','Mortes')+': '+esc(r.deaths??'—')+' · '+t('Item IDs','IDs de itens')+': '+esc(r.itemIds.join(', ')||'—')+'</small>')+'<button data-pt-delete="'+esc(r.matchId)+'">'+t('Remove run','Remover run')+'</button></article>').join('')+'</div>'+(!rows.length?'<p class="notice">'+t('Import your first Midway replay to start.','Importa o teu primeiro replay Midway para começar.')+'</p>':'')+(rows.length>pageSize?'<button id="ptMore">'+t('Show more matches','Mostrar mais partidas')+'</button>':'')+'</div>';
 const selectAccount=()=>{const id=accountId(document.getElementById('steamAccount').value);const old=store.account;try{if(store.account!==id){store.account=id;heroFilter=difficultyFilter=filter='all';period='all';pageSize=20;}save();return id;}catch(e){store.account=old;throw e}};
 document.getElementById('ptSaveAccount').onclick=()=>{try{selectAccount();if(syncEndpoint()){beginFullSync();return}status=t('Steam ID saved. Import replays to add matches.','Steam ID guardado. Importa replays para adicionar partidas.')}catch(e){status=e.message}render()};
 document.getElementById('ptStopSync')?.addEventListener('click',()=>stopAutomatic(t('Sync stopped. Saved progress retained; an in-flight request may finish.','Sincronização parada. Progresso guardado; um pedido em curso pode terminar.')));
 document.getElementById('ptSync').onclick=()=>{try{selectAccount();startSync(false)}catch(e){status=e.message;render()}};
 document.getElementById('ptOlder').onclick=()=>startSync(true);
 document.getElementById('ptEnrich').onclick=()=>startSync(false,true);
 document.getElementById('ptAutoDetails')?.addEventListener('click',()=>autoDetail?stopAutomatic(t('Automatic details stopped.','Detalhes automáticos interrompidos.')):startAutomatic());
 for(const [id,set] of [['steamFilter',v=>filter=v],['ptHero',v=>heroFilter=v],['ptDifficulty',v=>difficultyFilter=v],['ptPeriod',v=>period=v],['ptMetric',v=>metric=v]])document.getElementById(id).onchange=e=>{set(e.target.value);pageSize=20;render()};
 document.getElementById('replayImport').onclick=()=>{try{selectAccount();document.getElementById('replayFile').click()}catch(e){status=e.message;render()}};
 async function importReplays(files,folderMode=false){
  if(busy||autoDetail||!files.length)return;
  const selected=store.account,existing=new Map((profile().runs||[]).map(r=>[r.matchId,r])),chosen=[],seen=new Set();let compressed=0,skipped=0;
  for(const file of files){
   if(folderMode){
    const m=file.name.match(/^(\d{1,20})\.dem$/i);
    if(!m){if(/\.dem\.bz2$/i.test(file.name))compressed++;else skipped++;continue;}
    const id=m[1],known=existing.get(id);
    if(!known||known.source==='midway-replay'||seen.has(id)){skipped++;continue;}
    seen.add(id);chosen.push({file,expected:id});
   }else chosen.push({file,expected:null});
  }
  const skipNote=folderMode?' · '+skipped+' '+t('unrelated/already verified files skipped','ficheiros não relacionados/já verificados ignorados')+(compressed?' · '+compressed+' '+t('compressed files need extraction','ficheiros comprimidos precisam de extração'):''):'';
  if(!chosen.length){status=t('No matching unverified .dem replays in this folder.','Sem replays .dem correspondentes por verificar nesta pasta.')+skipNote;render();return;}
  busy=true;let ok=0,failed=[],added=0,upgraded=0;
  status=t('Reading replays…','A ler replays…');render();
  try{for(let i=0;i<chosen.length;i++){
   const {file,expected}=chosen[i];
   try{
    if(file.size>256*1024*1024)throw Error('Replay exceeds 256 MB');
    if(!window.MidwayReplay)throw Error('Replay parser unavailable');
    const x=await window.MidwayReplay.parse(await file.arrayBuffer(),selected,pct=>{const node=document.getElementById('ptStatus');if(node)node.textContent=(i+1)+'/'+chosen.length+' · '+file.name+' · '+pct+'%'});
    if(store.account!==selected||accountId(x.accountId)!==selected||x.runs?.length!==1||x.runs[0].source!=='midway-replay'||(expected&&x.runs[0].matchId!==expected))throw Error('Replay identity mismatch');
    const before=(profile().runs||[]).find(r=>r.matchId===x.runs[0].matchId);
    ingest(x);if(!before)added++;else if(before.source!=='midway-replay')upgraded++;ok++;
   }catch(err){failed.push(file.name+': '+err.message)}
  }}finally{busy=false;status=ok+'/'+chosen.length+' '+t('replays processed','replays processados')+' · '+added+' '+t('new matches','novas partidas')+' · '+upgraded+' '+t('matches upgraded','partidas enriquecidas')+skipNote+(failed.length?' · '+failed.slice(0,10).join(' | ')+(failed.length>10?' …':''):'');render()}
 }
 document.getElementById('replayFile').onchange=e=>importReplays([...e.target.files]);
 document.getElementById('ptReplayFolder').onclick=()=>{try{selectAccount();document.getElementById('ptFolderFile').click()}catch(e){status=e.message;render()}};
 document.getElementById('ptFolderFile').onchange=e=>importReplays([...e.target.files],true);
 document.getElementById('ptStartSync')?.addEventListener('click',()=>document.getElementById('ptSaveAccount').click());
 document.getElementById('ptFirstImport')?.addEventListener('click',()=>document.getElementById('replayImport').click());
 document.getElementById('ptFirstBackup')?.addEventListener('click',()=>document.getElementById('steamImport').click());
 const drop=document.getElementById('ptDrop');
 if(drop){drop.onclick=()=>document.getElementById('replayImport').click();drop.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();drop.click()}};drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag')};drop.ondragleave=()=>drop.classList.remove('drag');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');try{selectAccount();importReplays([...e.dataTransfer.files])}catch(err){status=err.message;render()}}}
 document.getElementById('steamImport').onclick=()=>document.getElementById('steamFile').click();
 document.getElementById('steamFile').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>20000000)throw Error('Backup exceeds 20 MB');ingest(JSON.parse(await file.text()));heroFilter=difficultyFilter=filter='all';}catch(err){status=err.message}render()};
 document.getElementById('steamExport').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({schema:'midway-steam-runs-v1',accountId:store.account,...profile()},null,2)],{type:'application/json'}));a.download='midway-player-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
 document.getElementById('ptMore')?.addEventListener('click',()=>{pageSize+=20;render()});
 for(const b of el.querySelectorAll('[data-pt-delete]'))b.onclick=()=>{if(busy||autoDetail||!confirm(t('Remove this imported match from this profile?','Remover esta partida importada deste perfil?')))return;const old=profile().runs;try{profile().runs=old.filter(r=>r.matchId!==b.dataset.ptDelete);save();render()}catch(e){profile().runs=old;status=e.message;render()}};
}
let autoChecked=false;
async function startSync(older,detailMode=false,session=null){
 if(busy||!syncEndpoint()||!store.account||(autoDetail&&session!==autoDetail))return;
 const account=store.account,p=profile();
 if(older&&!p.nextCursor)return;
 const pending=pendingDetails(p);if(detailMode&&!pending.length)return;
 let tried=new Set(Array.isArray(p.detailAttempted)?p.detailAttempted:[]);
 if(detailMode&&pending.every(r=>tried.has(r.matchId)))tried=new Set();
 const targets=detailMode?pending.filter(r=>session?session.remaining.has(r.matchId):!tried.has(r.matchId)).slice(0,detailBatch()).map(r=>({matchId:r.matchId,sequence:r.sequence})):[];
 if(!p.syncEnabled){if(!confirm(t('Send your Steam account ID to the history service and refresh on future visits? Only public match data is requested.','Enviar o teu ID Steam ao serviço de histórico e atualizar em visitas futuras? Apenas dados públicos são consultados.'))){status=t('Steam ID saved. History sync was not enabled.','Steam ID guardado. A sincronização não foi ativada.');render();return;}store.profiles[account]={...p,syncEnabled:true};try{save()}catch(e){store.profiles[account]=p;status=e.message;render();return}}
 busy=true;status=detailMode?t('Retrieving match details…','A consultar detalhes das partidas…'):t('Retrieving Steam history…','A consultar o histórico Steam…');render();
 try{
  const before=new Set((profile().runs||[]).map(r=>r.matchId));
  lastRequestAt=Date.now();if(session)checkpoint(session);
  const response=await fetch(syncEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(detailMode?{account,details:targets}:{account,cursor:older?p.nextCursor:null,known:[...before].slice(0,2000)}),signal:AbortSignal.timeout(90000)});
  const data=await response.json();if(!response.ok){const e=Error(data.error||'History sync failed');e.retryable=[429,502,503,504].includes(response.status);throw e;}
  if(accountId(data.accountId)!==account||store.account!==account)throw Error('History account mismatch');
  if(detailMode){
   if(data.mode!=='details'||!Array.isArray(data.attempted)||!Array.isArray(data.runs)||!data.attempted.every(id=>targets.some(t=>t.matchId===id))||!data.runs.every(r=>r.source==='steam-sequence'&&targets.some(t=>t.matchId===r.matchId&&t.sequence===r.sequence)))throw Error(t('Detail service not ready or unexpected response.','Serviço de detalhes indisponível ou resposta inesperada.'));
   const retryId=typeof data.retryable==='string'&&targets.some(t=>t.matchId===data.retryable)?data.retryable:null;
   const failed=data.warnings?.some(w=>String(w).startsWith('Detail lookup failed'));
   const completed=data.attempted.filter(id=>id!==retryId&&!(failed&&!retryId&&id===data.attempted.at(-1)));
   ingest(data,false);const current=profile(),old=current.detailAttempted;current.detailAttempted=[...new Set([...tried,...completed])].filter(id=>pendingDetails(current).some(r=>r.matchId===id));try{save()}catch(e){current.detailAttempted=old;throw e}
   status=data.runs.length+' '+t('matches enriched','partidas enriquecidas')+(data.warnings?.length?' · '+data.warnings.join(' | '):'');return {attempted:completed,failed,retryable:!!(retryId||failed)};
  }
  ingest(data,true,older||!!session?.full);const newCount=data.runs.filter(r=>!before.has(r.matchId)).length;
  status=newCount+' '+t('new Steam matches · partial coverage','novas partidas Steam · cobertura parcial')+(data.warnings?.length?' · '+data.warnings.join(' | '):'');return {nextCursor:profile().nextCursor};
 }catch(e){status=t('Sync failed: ','Falha de sincronização: ')+e.message;if(e.retryable||['TimeoutError','AbortError','TypeError'].includes(e.name))return {retryable:true,attempted:[]};}
 finally{busy=false;render()}
}
window.midwayRenderSteamTracker=()=>{render();if(!autoChecked&&document.getElementById('steamTracker')){autoChecked=true;if(restoreAutomatic())return;const p=profile();if(syncEndpoint()&&store.account&&p.syncEnabled&&(!p.lastSync||Date.now()-Date.parse(p.lastSync)>900000)){if(p.fullSyncEnabled)beginFullSync(false);else startSync(false)}}else resumeAutomatic();};

document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseAutomatic();else resumeAutomatic()});
document.getElementById('midwayLanguage')?.addEventListener('change',()=>setTimeout(render,0));
window.midwayRenderSteamTracker();
})();
