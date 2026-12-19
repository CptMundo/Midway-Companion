(()=>{
const key='midway-steam-tracker-v1';let store={account:'',profiles:{}},status='',busy=false,filter='all',accountEditing=false,syncDiagnosticsOpen=false;
try{const x=JSON.parse(localStorage.getItem(key));if(x&&x.profiles&&typeof x.profiles==='object'&&(!x.account||/^\d{1,10}$/.test(x.account)))store=x}catch{}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pt=()=>document.documentElement.lang==='pt-PT';
const t=(en,p)=>pt()?p:en;
function accountId(input){let s=String(input??'').trim();const p=s.match(/^https:\/\/steamcommunity\.com\/profiles\/(\d+)\/?$/i);if(p)s=p[1];if(!/^\d{1,20}$/.test(s))throw Error(t('Invalid SteamID64 or account ID.','SteamID64 ou account ID inválido.'));let n=BigInt(s),o=76561197960265728n;if(n>=o)n-=o;if(n<1n||n>=4294967295n)throw Error('Invalid account ID');return n.toString()}
const profile=()=>store.profiles[store.account]||{runs:[],nextCursor:null};

const privateMode=window.MidwayPrivateMode===true;
const publicPortal=location.hostname==='cptmundo.github.io'&&!privateMode?window.MidwayPrivatePortal:'';
if(privateMode){store.account=accountId(window.MidwayPrivateAccount);store.profiles={[store.account]:store.profiles[store.account]||{runs:[]}};}
const syncEndpoint=()=>{if(publicPortal)return '';if(location.hostname==='127.0.0.1'&&location.port==='8787')return '/api/steam-sync';try{const u=new URL(window.MidwayHistoryEndpoint);if(u.protocol==='https:'&&u.pathname==='/api/steam-sync'&&!u.username&&!u.password&&!u.search&&!u.hash)return u.href}catch{}return ''};
let autoState=null,autoRevision=0,autoReading=false,autoPreferenceBusy=false,autoLastRead=0;
const welcomeKey='midway-private-welcome-v1:'+store.account;
let welcomeDismissed=false;try{welcomeDismissed=localStorage.getItem(welcomeKey)==='1'}catch{}
function nextScheduledAuto(now=Date.now()){
 if(!privateMode||!autoState?.enabled||!autoState.optedIn)return null;
 if(Number.isFinite(autoState.nextAt)&&autoState.nextAt>now&&autoState.nextAt<=now+26*3600000)return autoState.nextAt;
 const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Zurich',hour:'2-digit',hourCycle:'h23'});
 for(let n=(Math.floor(now/3600000)+1)*3600000;n<=now+26*3600000;n+=3600000){const h=Number(fmt.format(new Date(n)));if(h>=11||h<=3)return n}
 return null;
}
function autoNextLabel(){const next=nextScheduledAuto();return next?new Date(next).toLocaleTimeString('en-GB',{timeZone:'Europe/Zurich',hour:'2-digit',minute:'2-digit'}):''}
let manualRefreshPrompt=null;
function confirmManualRefresh(){
 const now=Date.now(),next=nextScheduledAuto(now);
 if(!next||next-now>=300000)return Promise.resolve(true);
 if(manualRefreshPrompt)return Promise.resolve(false);
 const minutes=Math.max(1,Math.ceil((next-now)/60000));
 const dialog=document.createElement('dialog');dialog.id='ptWaitForAuto';dialog.className='pt-wait-dialog';dialog.setAttribute('data-no-i18n','');dialog.setAttribute('aria-labelledby','ptWaitTitle');dialog.setAttribute('aria-describedby','ptWaitMessage');
 dialog.innerHTML='<h3 id="ptWaitTitle">Auto Sync quase a chegar</h3><p id="ptWaitMessage"></p><div class="pt-wait-actions"><button type="button" id="ptWaitYes" class="primary" autofocus>Sim, esperar</button><button type="button" id="ptWaitNo">Não, sincronizar agora</button></div>';
 dialog.querySelector('#ptWaitMessage').textContent='Faltam cerca de '+minutes+(minutes===1?' minuto':' minutos')+' para o próximo Auto Sync. Queres esperar e poupar um Resync e possíveis créditos?';
 document.body.append(dialog);manualRefreshPrompt=dialog;
 return new Promise(resolve=>{
  dialog.addEventListener('close',()=>{const proceed=dialog.returnValue==='sync';dialog.remove();manualRefreshPrompt=null;resolve(proceed)},{once:true});
  dialog.querySelector('#ptWaitYes').onclick=()=>dialog.close('wait');
  dialog.querySelector('#ptWaitNo').onclick=()=>dialog.close('sync');
  try{dialog.showModal()}catch{dialog.remove();manualRefreshPrompt=null;resolve(false)}
 });
}
function welcomeMarkup(all){
 if(!privateMode||welcomeDismissed)return '';
 const enabled=autoState?.enabled&&autoState?.optedIn,next=autoNextLabel();
 const step=(label,value,ready)=>'<div class="pt-welcome-step"><span class="pt-welcome-indicator '+(ready?'ready':'')+'" aria-hidden="true">'+(ready?'✓':'·')+'</span><div><b>'+esc(label)+'</b><small>'+esc(value)+'</small></div></div>';
 return '<section class="pt-welcome" id="ptWelcome" data-no-i18n><div class="pt-welcome-head"><div><h3>'+t('Welcome to Midway Companion!','Bem-vindo ao Midway Companion!')+'</h3><p>'+t('Your Steam account is connected. Use the Dashboard, Friends Scoreboard and Party Activity right away.','A tua conta Steam está ligada. Podes usar já o Dashboard, Friends Scoreboard e Party Activity.')+'</p></div><button id="ptWelcomeContinue">'+t('Got it','Entendido')+'</button></div><div class="pt-welcome-steps">'+step('Steam',t('Account verified','Conta verificada'),true)+step('Cloud',cloudReady?t(all.length+' matches available',all.length+' partidas disponíveis'):cloudStatus==='error'?t('Retry available below','Podes repetir abaixo'):t('Loading your history…','A carregar o teu histórico…'),cloudReady)+step('Auto Sync',autoState?(enabled?t('Next scheduled: ','Próximo previsto: ')+next+' (CH)':t('Not active · contact admin','Inativo · contacta o admin')):t('Checking…','A verificar…'),enabled)+step(t('Advanced statistics','Estatísticas avançadas'),all.filter(fullScorecard).length+' / '+all.length,all.length>0&&all.every(fullScorecard))+'</div><p class="pt-welcome-tip">'+(enabled?t('No manual sync needed for basic history. Wait for the hourly update, or use Sync now after a match. Advanced stats are recovered automatically when the protected budget permits; manual sync is optional.','Não precisas de sincronizar o histórico básico manualmente. Espera pela atualização horária ou usa Sincronizar agora após uma partida. As estatísticas avançadas são recuperadas automaticamente quando o orçamento permite; o Sync manual é opcional.'):t('If Auto Sync is inactive, ask the admin to enable it. You can optionally start a manual sync.','Se o Auto Sync estiver inativo, pede ao admin para o ativar. Podes iniciar um Sync manual se quiseres.'))+'</p></section>';
}
let cloudFailure='',cloudBlockedUntil=0;
let cloudTimer=null,cloudBusy=false,cloudReady=false,cloudDirty=false,cloudStatus='pending',cloudSent=new Map(),cloudRestoreCursor='',cloudRecovered=new Map();
function cloudLabel(){return cloudStatus==='saved'?t('Cloud saved','Guardado na cloud'):cloudStatus==='working'?t('Saving / restoring…','A guardar / recuperar…'):cloudStatus==='error'?t('Cloud unavailable · local backup retained','Cloud indisponível · cópia local mantida')+' · '+cloudFailure:t('Cloud backup pending','Backup cloud pendente')}
function cloudPaint(){const n=document.getElementById('ptCloudState');if(n)n.textContent=cloudLabel()}
function queueCloud(){if(!privateMode)return;cloudDirty=true;if(cloudTimer!==null)clearTimeout(cloudTimer);cloudTimer=setTimeout(()=>{cloudTimer=null;void cloudSync()},1500)}
function save(){localStorage.setItem(key,JSON.stringify(store));queueCloud()}
async function cloudRequest(path,data){const res=await fetch('/api/'+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error('cloud-'+res.status);return res.json()}
function mergeCloud(old,r){
 if(!old||JSON.stringify(old)===JSON.stringify(r))return r;const rank={'steam-history':1,'steam-sequence':2,'midway-public-metadata':3,'midway-replay':4},best=rank[r.source]>=rank[old.source]?r:old,other=best===r?old:r;
 const a=Array.isArray(best.teamHeroes)?best.teamHeroes:[],b=Array.isArray(other.teamHeroes)?other.teamHeroes:[];
 return {...other,...best,...mergeEventFields(best,other),...(best.result==='unknown'&&other.result!=='unknown'?{result:other.result}:{}),teamHeroes:a.filter(Boolean).length>=b.filter(Boolean).length?a:b,teammates:mergeTeammates(best.teammates,other.teammates,store.account)};
}
async function cloudSync(){
 if(!privateMode||cloudBusy)return;
 if(Date.now()<cloudBlockedUntil){
  cloudDirty=true;clearTimeout(cloudTimer);
  cloudTimer=setTimeout(()=>{cloudTimer=null;if(!document.hidden)void cloudSync()},cloudBlockedUntil-Date.now()+50);return;
 }
 cloudBusy=true;cloudDirty=false;cloudStatus='working';cloudPaint();
 try{
  if(!cloudReady){let after=cloudRestoreCursor,pages=0;const recovered=cloudRecovered;
   do{const x=await cloudRequest('cloud-restore',{after});if(x.account!==store.account||!Array.isArray(x.runs)||x.runs.length>10||!x.runs.every(validRun))throw Error('cloud-invalid');
    // A change during pagination must be replayed, so use only the first page's revision.
    if(!after&&Number.isSafeInteger(x.autoRevision)&&x.autoRevision>=0)autoRevision=x.autoRevision;
    if(x.auto)autoState=x.auto;
    for(const r of x.runs){recovered.set(r.matchId,r);cloudSent.set(r.matchId,JSON.stringify(r))}
    if(x.next!==null&&(typeof x.next!=='string'||x.next<=after))throw Error('cloud-cursor');after=x.next;cloudRestoreCursor=after??'';
    if(++pages>1000)throw Error('cloud-limit');
   }while(after);
   const p=profile(),map=new Map(recovered);for(const r of p.runs||[])map.set(r.matchId,mergeCloud(map.get(r.matchId),r));
   if(recovered.size){const previous=store.profiles[store.account];store.profiles[store.account]={...p,runs:[...map.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))};try{localStorage.setItem(key,JSON.stringify(store))}catch(e){store.profiles[store.account]=previous;throw e}render();window.midwayPartyDraw?.();try{window.midwayUnlockPlayedHeroes?.()}catch{}}
   cloudReady=true;cloudRecovered.clear();cloudRestoreCursor='';void refreshAutoCloud();
  }
  const pending=(profile().runs||[]).filter(r=>cloudSent.get(r.matchId)!==JSON.stringify(r));let batch=[],bytes=0;
  const flush=async()=>{if(!batch.length)return;const out=await cloudRequest('cloud-save',{runs:batch});if(out.ok!==true)throw Error('cloud-save-failed');for(const r of batch)cloudSent.set(r.matchId,JSON.stringify(r));batch=[];bytes=0};
  for(const r of pending){const n=new TextEncoder().encode(JSON.stringify(r)).length;if(n>512000)throw Error('cloud-run-too-large');if(batch.length===10||bytes+n>900000)await flush();batch.push(r);bytes+=n}await flush();
  cloudStatus='saved';
 }catch(e){
  const reason=/^cloud-([0-9]{3}|cursor|invalid|limit|run-too-large|save-failed)$/.exec(e?.message)?.[1];
  const code=reason||(e?.name==='QuotaExceededError'?'local-storage':e?.name==='TimeoutError'?'timeout':'network/app');
  cloudFailure=(cloudReady?'save':'restore')+' · '+code;
  if(code==='429'){cloudBlockedUntil=Date.now()+65000;cloudFailure+=t(' · automatic retry in 65s',' · nova tentativa em 65s')}
  cloudStatus='error';cloudDirty=true
 }finally{cloudBusy=false;cloudPaint();if(privateMode&&!busy&&!autoDetail&&!welcomeDismissed)render();if(cloudDirty){if(cloudTimer!==null)clearTimeout(cloudTimer);cloudTimer=setTimeout(()=>{cloudTimer=null;if(!document.hidden)void cloudSync()},65000)}}
}

function autoStatusText(){if(!autoState)return t('Checking Auto Sync…','A verificar Auto Sync…');if(!autoState.optedIn)return t('Auto Sync off','Auto Sync desligado');if(!autoState.enabled)return t('Waiting for admin activation','À espera da ativação pelo administrador');return t('The server checks for new matches even with the site closed.','O servidor procura partidas novas mesmo com o site fechado.')+' · '+t('Hourly Auto Sync · 11:00–03:00 (Swiss time)','Auto Sync de hora a hora · 11h–03h (hora suíça)')+(autoState.source==='admin-on'?' · '+t('Enabled by admin with permission. Contact admin to stop Auto Sync.','Ativado pelo administrador com autorização. Contacta o administrador para parar o Auto Sync.'):'')+(autoState.lastAt?' · '+t('Last check: ','Última consulta: ')+new Date(autoState.lastAt).toLocaleString():'')}
function autoCycleCard(){
 if(!autoState?.enabled||!autoState.optedIn)return '';
 const c=autoState.cycle,last=autoState.lastCycle,percent=Math.max(0,Math.min(100,Number(c?.percent)||0));
 const when=n=>new Date(n).toLocaleString(document.documentElement.lang||'en-GB',{timeZone:'Europe/Zurich',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
 const phase=c?.phase==='checking-history'?t('Checking your Steam history','A consultar o teu histórico Steam'):c?.phase==='waiting'?t('Waiting for your account check','À espera da consulta da tua conta'):c?.stage==='advanced'?t('Recovering available advanced statistics','A recuperar estatísticas avançadas disponíveis'):t('Your Steam check finished','Consulta Steam concluída');
 return '<div class="pt-sync-summary" id="ptAutoCycle"><div class="pt-sync-summary-line"><span>'+t('Auto Sync','Auto Sync')+'</span><b>'+esc(c?t('Running','Em curso'):last?.status==='partial'?t('Last cycle partial','Último ciclo parcial'):t('Idle','Em espera'))+'</b></div>'+
 (c?'<div class="pt-sync-summary-line"><span>'+t('Global cycle progress','Progresso do ciclo global')+'</span><b>'+percent+'%</b></div><div class="pt-sync-meter" role="progressbar" aria-label="'+t('Auto Sync cycle progress','Progresso do Auto Sync')+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+percent+'"><i style="width:'+percent+'%"></i></div><small>'+esc(phase)+'</small>':'')+
 '<div class="pt-sync-summary-line"><span>'+t('Last Auto Sync cycle','Último ciclo Auto Sync')+'</span><b>'+esc(last?.at?when(last.at):t('Not recorded yet','Ainda sem registo'))+'</b></div>'+
 (last?'<div class="pt-sync-summary-line"><span>'+t('New matches','Novas partidas')+'</span><b>'+last.newMatches+'</b></div><div class="pt-sync-summary-line"><span>'+t('Matches with updates (incl. new)','Partidas atualizadas (incl. novas)')+'</span><b>'+last.changedMatches+'</b></div>':'')+'</div>';
}
async function refreshAutoCloud(){
 if(!privateMode||!cloudReady||autoReading||document.hidden||busy||(autoDetail&&!autoDetail.retrying))return;
 const waiting=autoDetail;
 autoReading=true;autoLastRead=Date.now();
 try{let pages=0,more=true;while(more&&pages++<10){const x=await cloudRequest('auto-delta',{after:autoRevision});if(x.account!==store.account||!Array.isArray(x.runs)||x.runs.length>10||!x.runs.every(validRun)||!Number.isSafeInteger(x.revision)||x.revision<autoRevision)throw Error('auto-invalid');
 if(x.auto)autoState=x.auto;const p=profile(),map=new Map((p.runs||[]).map(r=>[r.matchId,r]));for(const r of x.runs){const merged=mergeCloud(map.get(r.matchId),r);map.set(r.matchId,merged);cloudSent.set(r.matchId,JSON.stringify(r))}
 if(x.runs.length){store.profiles[store.account]={...p,runs:[...map.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))};try{localStorage.setItem(key,JSON.stringify(store))}catch(e){store.profiles[store.account]=p;throw e}try{window.midwayUnlockPlayedHeroes?.()}catch{}window.midwayPartyDraw?.()}
 autoRevision=x.revision;more=x.more===true;}
 if(waiting&&waiting===autoDetail&&waiting.retrying)waiting.cloudFallback='ok';
 render();
 }catch{if(waiting&&waiting===autoDetail&&waiting.retrying)waiting.cloudFallback='error'}finally{autoReading=false}
}
async function changeAutoPreference(enabled){if(autoPreferenceBusy||enabled!==true||autoState?.source!=='player-off')return;autoPreferenceBusy=true;
 try{autoState=await cloudRequest('auto-preference',{enabled})}catch{status=t('Auto Sync setting could not be saved.','Não foi possível guardar a opção Auto Sync.')}finally{autoPreferenceBusy=false;render()}
}
function refreshMetadataMode(mode,interval,batchSize){if(!privateMode||!['free','paid'].includes(mode))return;window.MidwayPrivateMetadataMode=mode;window.MidwayPrivateMetadataIntervalMs=mode==='paid'&&interval===6000?6000:16000;window.MidwayPrivateMetadataBatchSize=mode==='paid'&&interval===6000&&batchSize===3?3:1;const p=profile();if(p.metadataPausedUntil&& (p.metadataPauseMode||'free')!==mode){p.metadataPausedUntil=0;p.metadataPauseReason='';p.metadataPauseScope='';p.metadataPauseMode=mode;save()}}
function pauseDetails(p){const reason=p.metadataPauseReason||'budget-or-provider';if(reason==='internal-budget'&&p.metadataPauseScope==='minute')return t('Minute budget · automatic retry while syncing','Limite por minuto · nova tentativa automática durante a sincronização')+' · '+t('Retry after','Tentar após')+' '+new Date(p.metadataPausedUntil).toLocaleString();const names={'provider-rate-limit':t('Provider rate limit','Limite do fornecedor'),'internal-budget':t('Internal budget','Orçamento interno'),'paid-protection':t('Paid protection limit','Proteção de custos'),'authorization':t('Authorization expired','Autorização expirada')};return (names[reason]||t('Budget or provider limit','Limite de orçamento ou fornecedor'))+' · '+t('Retry after','Tentar após')+' '+new Date(p.metadataPausedUntil).toLocaleString()}
refreshMetadataMode(window.MidwayPrivateMetadataMode,window.MidwayPrivateMetadataIntervalMs,window.MidwayPrivateMetadataBatchSize);
function syncFetch(url,opts,session){if(!privateMode)return fetch(url,opts);const make=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');const run=session?(session.privateRun||=make()):make();if(session)checkpoint(session);return fetch(url,{...opts,credentials:'same-origin',headers:{...opts.headers,'X-Midway-Run':run}})}
const isMetadata=r=>r?.source==='midway-public-metadata';
const hasScorecard=r=>r?.source==='midway-replay'||isMetadata(r);
window.midwayBuildBudget=()=>{
 const samples=profile().runs.filter(r=>hasScorecard(r)&&['win','loss'].includes(r.result))
  .map(r=>r.stats?.goldEarned).filter(v=>Number.isSafeInteger(v)&&v>=0).sort((a,b)=>a-b);
 const n=samples.length;
 return {count:n,amount:n<5?35000:Math.round((samples[(n-1)>>1]+samples[n>>1])/2)};
};
const coreStats=['damage','healing','bossDamage','damageTaken','kills','deaths','goldEarned'];
const knownNumber=v=>Number.isFinite(v)&&v>=0;
const validLevel=v=>Number.isSafeInteger(v)&&v>=1&&v<=100;
const fullScorecard=r=>hasScorecard(r)&&validLevel(r.difficulty)&&['win','loss'].includes(r.result)&&knownNumber(r.duration)&&coreStats.every(k=>knownNumber(r.stats?.[k]))&&['items','souvenirs','augments'].every(k=>Array.isArray(r[k]));
function mergeEventFields(best,other){
 const fields={};
 if(other&&other.hero===best.hero&&Date.parse(other.date)===Date.parse(best.date)){
  if(!best.itemIds?.length&&other.itemIds?.length)fields.itemIds=other.itemIds;
  if(best.archivedDamage==null&&knownNumber(other.archivedDamage))fields.archivedDamage=other.archivedDamage;
  const carried=globalThis.MidwayReplay?.collectionItems?.(other)||[];
  if(carried.length){
   const ids=new Set((globalThis.MidwayReplay.collectionItems(best)||[]).map(i=>i.id));
   if(carried.some(i=>!ids.has(i.id)))fields.archivedItems=[...new Set([...(Array.isArray(best.archivedItems)?best.archivedItems:[]),...carried.map(i=>i.id)])];
  }
 }
 if(hasScorecard(best)&&hasScorecard(other)){
  const stats={...other.stats,...best.stats};for(const [k,v] of Object.entries(other.stats||{}))if(!knownNumber(stats[k])&&knownNumber(v))stats[k]=v;fields.stats=stats;
  for(const k of ['items','souvenirs','augments','abilities','rounds'])if(!Array.isArray(best[k])&&Array.isArray(other[k]))fields[k]=other[k];
  if(!validLevel(best.difficulty)&&validLevel(other.difficulty))fields.difficulty=other.difficulty;
 }
 for(const k of ['duration','deaths'])if(!knownNumber(best[k])&&knownNumber(other?.[k]))fields[k]=other[k];return fields;
}
function validRun(r){return r&&/^\d{1,20}$/.test(r.matchId)&&((r.source==='steam-history'&&r.classification==='event-history-lobby-12-four-player')||(r.source==='steam-sequence'&&r.classification==='event-19-lobby-12-four-player')||(hasScorecard(r)&&r.classification==='dark-carnival-metadata'&&(!isMetadata(r)||r.metadataIntegrity==='provisional'&&['http','https'].includes(r.metadataTransport))))&&typeof r.hero==='string'&&['win','loss','unknown'].includes(r.result)&&Number.isFinite(Date.parse(r.date))&&Array.isArray(r.itemIds)&&r.itemIds.every(Number.isSafeInteger)}
function publicTeammates(rows,self){return [...new Map((Array.isArray(rows)?rows:[]).filter(v=>v&&typeof v.id==='string'&&/^\d{1,10}$/.test(v.id)&&Number(v.id)>0&&Number(v.id)<4294967295&&v.id!==self).slice(0,3).map(v=>[v.id,{id:v.id,hero:typeof v.hero==='string'?v.hero.slice(0,100):null}])).values()]}
function mergeTeammates(oldRows,newRows,self){const fresh=publicTeammates(newRows,self),previous=publicTeammates(oldRows,self),ids=new Set(fresh.map(v=>v.id));return [...fresh,...previous.filter(v=>!ids.has(v.id))].slice(0,3)}
function mergedPeerProfiles(p,x,allowed){
 const now=Date.now(),profiles=Object.create(null);
 for(const [id,v] of Object.entries(p.teammateProfiles||{}))if(allowed.has(id)&&Number.isFinite(v?.at)&&now-v.at<86400000&&v.at<=now)profiles[id]=v;
 if(Array.isArray(x.teammateProfiles))for(const v of x.teammateProfiles.slice(0,100)){
  if(!v||!allowed.has(v.id))continue;
  if(typeof v.name!=='string'||!v.name.trim()){delete profiles[v.id];continue;}
  let avatar=null;try{const u=new URL(v.avatar);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&['avatars.steamstatic.com','avatars.akamai.steamstatic.com','avatars.cloudflare.steamstatic.com','steamcdn-a.akamaihd.net'].includes(u.hostname))avatar=u.href}catch{}
  profiles[v.id]={name:v.name.trim().slice(0,128),avatar,at:now};
 }
 return profiles;
}
function ingest(x,fromSync=false,older=false){
 if(x?.schema!=='midway-steam-runs-v1'||!Array.isArray(x.runs)||x.runs.length>10000||!x.runs.every(validRun))throw Error(t('Invalid tracker file.','Ficheiro do tracker inválido.'));
 const account=accountId(x.accountId);if(privateMode&&account!==window.MidwayPrivateAccount)throw Error('Backup belongs to a different Steam account.');if(store.account&&store.account!==account&&!confirm(t('Switch tracker to this Steam account?','Mudar tracker para esta conta Steam?')))return;
 const oldStore=store;const p=store.profiles[account]||{runs:[]};const map=new Map(p.runs.map(r=>[r.matchId,r]));let count=0;
 for(const r of x.runs){if(!map.has(r.matchId))count++;const priority={'steam-history':1,'steam-sequence':2,'midway-public-metadata':3,'midway-replay':4};const previous=map.get(r.matchId);if((priority[r.source]||0)>=(priority[previous?.source]||0)){
  const comparison=hasScorecard(r)?(previous?.source==='steam-sequence'&&['win','loss'].includes(previous.result)?{result:previous.result,duration:previous.duration??null,deaths:previous.deaths??null}:previous?.steamComparison??r.steamComparison):null;
  const oldLineup=Array.isArray(previous?.teamHeroes)?previous.teamHeroes:[],newLineup=Array.isArray(r.teamHeroes)?r.teamHeroes:[];
  const lineup=newLineup.filter(Boolean).length>=oldLineup.filter(Boolean).length&&newLineup.length?newLineup:oldLineup.length?oldLineup:null;
  const merged={...r,...mergeEventFields(r,previous),...(r.result==='unknown'&&['win','loss'].includes(previous?.result)?{result:previous.result,resultBasis:previous.resultBasis}:{}),...(previous?.sequence&&!r.sequence?{sequence:previous.sequence}:{}),...(lineup?{teamHeroes:lineup}:{}),teammates:mergeTeammates(previous?.teammates,fromSync||x.mode==='details'?r.teammates:[],account)};
  map.set(r.matchId,comparison?{...merged,steamComparison:comparison}:merged);
 }else if(previous&&(fromSync||x.mode==='details')){map.set(r.matchId,{...previous,...mergeEventFields(previous,r),...(previous.result==='unknown'&&r.result!=='unknown'?{result:r.result,resultBasis:r.resultBasis}:{}),teammates:mergeTeammates(previous.teammates,r.teammates,account)});}}
 if(fromSync&&Array.isArray(x.teamUpdates))for(const u of x.teamUpdates.slice(0,100)){const r=map.get(u?.matchId);if(r&&r.hero===u.hero&&Array.isArray(u.teamHeroes)&&u.teamHeroes.length===4&&u.teamHeroes.every(h=>h===null||typeof h==='string'&&h.length<=100)){const old=Array.isArray(r.teamHeroes)?r.teamHeroes:[];if(u.teamHeroes.filter(Boolean).length>=old.filter(Boolean).length)map.set(r.matchId,{...r,teamHeroes:u.teamHeroes,teammates:mergeTeammates(r.teammates,u.teammates,account)});}}
 if(!p.runs.length&&map.size)calendarMonth='';
 store={...store,account,profiles:{...store.profiles}};store.profiles[account]={syncPace:fromSync||x.mode==='details'?(x.syncPace===2?2:1):(p.syncPace===2?2:1),metadataBeta:fromSync||x.mode==='details'?x.metadataBeta===1:!!p.metadataBeta,metadataEnabled:!!p.metadataEnabled,metadataAttempts:p.metadataAttempts||{},metadataPausedUntil:Number(p.metadataPausedUntil)||0,metadataPauseMode:p.metadataPauseMode||'free',metadataPauseReason:p.metadataPauseReason||'',metadataPauseScope:p.metadataPauseScope||'',peerRecoverySupported:p.peerRecoverySupported===true||((fromSync||x.mode==='details')&&x.teammateRecovery===1),peerRecoveryAttempted:Array.isArray(p.peerRecoveryAttempted)?p.peerRecoveryAttempted:[],profileLookup:(fromSync||x.mode==='details')&&x.profileLookup?{status:x.profileLookup.status==='ok'?'ok':'failed',requested:Number(x.profileLookup.requested)||0,resolved:Number(x.profileLookup.resolved)||0,reason:/^profile-http-\d{3}$/.test(x.profileLookup.reason)?x.profileLookup.reason:'unavailable',at:Date.now()}:p.profileLookup??null,teammateProfiles:mergedPeerProfiles(p,fromSync||x.mode==='details'?x:{},new Set([...map.values()].flatMap(r=>publicTeammates(r.teammates,account).map(v=>v.id)))),runs:[...map.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)),nextCursor:fromSync?(older||!p.lastSync?(typeof x.nextCursor==='string'?x.nextCursor:null):p.nextCursor??null):p.nextCursor??null,checkedAt:x.checkedAt,lastSync:fromSync?x.checkedAt??p.lastSync??null:p.lastSync??null,incrementalSync:!!p.incrementalSync,incrementalAt:p.incrementalAt||0,syncEnabled:!!p.syncEnabled,fullSyncEnabled:!!p.fullSyncEnabled,maxDetailBatch:fromSync||x.mode==='details'?(x.maxDetailBatch===10?10:4):(p.maxDetailBatch===10?10:4),detailAttempted:Array.isArray(p.detailAttempted)?p.detailAttempted:[],warnings:Array.isArray(x.warnings)?x.warnings.map(String).slice(0,30):[],coverage:x.coverage||'partial'};
 try{save()}catch(e){store=oldStore;throw Error(t('Browser storage is full or unavailable. Export a backup before importing more.','Armazenamento do navegador cheio ou indisponível. Exporta um backup antes de importar mais.'))}status=t('New imported runs: ','Novas runs importadas: ')+count;
 try{window.midwayUnlockPlayedHeroes?.()}catch{/* planner must not interrupt history sync */}
}
function replayDetails(r){
 const stats=r.stats||{},items=Array.isArray(r.items)?r.items:[],rounds=Array.isArray(r.rounds)?r.rounds:[],abilities=Array.isArray(r.abilities)?r.abilities:[];
 const displayId=id=>String(id).replace(/^item_dark_carnival_relic_/,'').replace(/^item_dark_carnival_affix_/,'').replace(/^item_/,'').replace(/_/g,' ');
 const antiqueName=id=>typeof ANTIQUE_HISTORY_IDS!=='undefined'&&Object.hasOwn(ANTIQUE_HISTORY_IDS,id)?byId[ANTIQUE_HISTORY_IDS[id]].name:displayId(id);
 const souvenirName=id=>{const k=String(id).replace(/^item_dark_carnival_relic_/,'');return typeof V18_DATA!=='undefined'?V18_DATA.find(x=>x.id===k)?.name||displayId(id):displayId(id)};
 const metadata=isMetadata(r),comparison=r.steamComparison,comparisonNote=comparison&&['win','loss'].includes(comparison.result)?'<p class="notice">'+t('Steam outcome flag: ','Resultado provisório Steam: ')+esc(resultLabel(comparison.result))+' · '+(comparison.result===r.result?(metadata?t('agrees with event metadata','coincide com a metadata do evento'):t('agrees with event replay','coincide com o replay do evento')):(metadata?t('differs from provisional event metadata','difere da metadata provisória do evento'):t('differs from event replay; replay takes precedence','difere do replay do evento; o replay tem prioridade')))+'</p>':'';
 return comparisonNote+'<p class="notice">'+(r.metadataOrigin==='owner-replay'?t('Replay supplied by the owner','Replay enviado pelo administrador'):metadata?t('Public metadata (beta) · '+r.metadataTransport.toUpperCase()+' · integrity not independently verified','Metadata pública (beta) · '+r.metadataTransport.toUpperCase()+' · integridade não verificada independentemente'):t('Replay verified','Replay verificado'))+(knownNumber(stats.roundsPlayed)?' · '+esc(stats.roundsPlayed)+' rounds':'')+'</p>'+
  [['Tickets',stats.ticketsEarned],['Blessing points',stats.blessingPoints]].filter(([,v])=>knownNumber(v)).map(([k,v])=>'<small>'+k+' · '+nf(v)+'</small> ').join('')+
  (items.length?'<details><summary>'+t('Final build','Equipamento final')+' · '+items.length+'</summary>'+items.map(i=>'<p><b>'+esc(i.souvenir?souvenirName(i.id):antiqueName(i.id))+'</b>'+((i.augments||[]).map(a=>'<br><small>'+esc(displayId(a.id))+(a.level!=null?' · Lv '+esc(a.level):'')+'</small>').join(''))+'</p>').join('')+'</details>':'')+
  (rounds.length?'<details><summary>'+t('Round history','Rondas')+'</summary>'+rounds.map(x=>'<p>'+esc(x.round)+' · '+esc(displayId(x.encounter))+(knownNumber(x.stars)&&knownNumber(x.maxStars)?' · '+x.stars+'/'+x.maxStars:'')+'</p>').join('')+'</details>':'')+
  (abilities.length?'<details><summary>'+t('Abilities','Habilidades')+'</summary>'+abilities.map(a=>'<p>'+esc(displayId(a.id))+(knownNumber(a.level)?' · Lv '+a.level:'')+'</p>').join('')+'</details>':'');
}
let heroSortKey='runs',heroSortDir='desc',heroTableExpanded=false;
let heroFilter='all',difficultyFilter='all',period='all',pageSize=20,calendarMonth='',selectedDay='',advancedOpen=false,openedMatches=new Set();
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
function card(n,l,detail='',hint=''){return '<div class="pt-kpi"'+(hint?' title="'+esc(hint)+'"':'')+'><small>'+esc(l)+'</small><b>'+esc(n)+'</b>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</div>'}
function localDay(date){
 const d=new Date(date);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function activityCalendar(rows){
 const days=new Map();for(const r of rows){const day=localDay(r.date);if(!days.has(day))days.set(day,[]);days.get(day).push(r);}
 const latest=[...days.keys()].sort().at(-1);
 if(!calendarMonth)calendarMonth=(latest||localDay(new Date())).slice(0,7);
 const [y,m]=calendarMonth.split('-').map(Number),first=new Date(y,m-1,1),length=new Date(y,m,0).getDate(),offset=(first.getDay()+6)%7;
 const locale=pt()?'pt-PT':'en-GB',title=first.toLocaleDateString(locale,{month:'long',year:'numeric'});
 const weekdays=Array.from({length:7},(_,i)=>new Date(2024,0,1+i).toLocaleDateString(locale,{weekday:'short'}));
 const monthRows=rows.filter(r=>localDay(r.date).startsWith(calendarMonth+'-')),ms=MidwayStats.summarize(monthRows);
 let cells=Array.from({length:offset},()=>'<span class="pt-day-pad" aria-hidden="true"></span>').join('');
 for(let i=1;i<=length;i++){
  const key=calendarMonth+'-'+String(i).padStart(2,'0'),rs=days.get(key)||[],q=MidwayStats.summarize(rs),known=q.wins+q.losses;
  const strength=rs.length?Math.min(4,Math.ceil(rs.length/3)):0;
  const hint=key+' · '+rs.length+' '+t('games','partidas')+' · '+q.wins+'W / '+q.losses+'L · '+t('WR','WR')+' '+percent(q.winRate)+' ('+known+'/'+rs.length+') · '+time(q.metrics.duration.total);
  cells+='<button type="button" class="pt-day intensity-'+strength+(selectedDay===key?' day-selected':'')+'" data-pt-day="'+key+'" aria-pressed="'+(selectedDay===key)+'" title="'+esc(hint)+'" aria-label="'+esc(hint)+'"><span>'+i+'</span>'+(rs.length?'<b>'+rs.length+' <small>'+t('games','jogos')+'</small></b><small class="pt-day-wr">'+(q.winRate===null?'—':percent(q.winRate))+' WR</small><small class="pt-day-result">'+q.wins+'W / '+q.losses+'L'+(q.unknown?' · '+q.unknown+'?':'')+'</small>':'<small class="pt-day-empty">—</small>')+'</button>';
 }
 return '<section class="pt-panel pt-analytics pt-calendar" id="ptCalendar"><div class="topline"><div><h3>'+t('Activity calendar','Calendário de atividade')+'</h3><small>'+t('Choose a day to see its matches.','Escolhe um dia para ver as partidas.')+'</small></div><div class="pt-month-controls"><button id="ptPrevMonth" aria-label="'+t('Previous month','Mês anterior')+'">‹</button><b id="ptMonth">'+esc(title)+'</b><button id="ptNextMonth" aria-label="'+t('Next month','Mês seguinte')+'">›</button><button id="ptLatestMonth">'+t('Latest','Mais recente')+'</button></div></div><div class="pt-calendar-summary"><b>'+ms.runs+' '+t('games','jogos')+'</b><span>'+percent(ms.winRate)+' WR</span><span>'+ms.wins+'W / '+ms.losses+'L</span><small>'+ (ms.wins+ms.losses)+'/'+ms.runs+' '+t('results available','resultados disponíveis')+'</small></div><div class="pt-calendar-grid">'+weekdays.map(d=>'<span class="pt-weekday">'+esc(d)+'</span>').join('')+cells+'</div></section>';
}
function metadataAttemptLabel(a){if(!a)return t('Not checked yet','Ainda por consultar');const labels={'locator-requested':t('Queued by provider','Em processamento no fornecedor'),'locator-pending':t('Waiting for provider','À espera do fornecedor'),'locator-unavailable':t('Replay locator unavailable','Localização do replay indisponível'),'public-account-unavailable':t('Account unavailable in public metadata','Conta indisponível na metadata pública'),'metadata-unavailable':t('Metadata unavailable','Metadata indisponível'),'validation-failed':t('Validation failed; original kept','Validação falhou; original mantido')};const rejection=a.reason==='parse-request-upstream-http-400'?t('OpenDota rejected the replay request','O OpenDota rejeitou o pedido de replay'):null;const detail=a.providerDiagnostic==='match-not-found'?t('Match not found by provider','Partida não encontrada pelo fornecedor'):a.providerDiagnostic==='invalid-key-format'||a.providerDiagnostic==='key-invalid-or-revoked'?t('Provider authentication rejected','Autenticação rejeitada pelo fornecedor'):a.providerDiagnostic==='unclassified-http-400'?t('Reason not identified (HTTP 400)','Razão não identificada (HTTP 400)'):'';return rejection?rejection+(detail?' · '+detail:''):(labels[a.status]||t('Not available yet','Ainda indisponível'))+(a.reason?' · '+a.reason:'');}
function recoveredCollection(r,found){
 const parts=found.length?[matchGear(found)]:[];
 if(parts.length){
  const label=r.result==='win'?t('Win · counts towards collection','Vitória · conta para a coleção'):r.result==='loss'?t('Loss · used only','Derrota · apenas utilizados'):t('Result pending · no collection credit','Resultado pendente · sem crédito na coleção');
  parts.unshift('<p><b>'+label+'</b></p>');
  parts.push('<small>'+t('Recorded items only. Other items may be missing.','Apenas objetos identificados. Podem faltar outros itens.')+'</small>');
 }
 if(MidwayStats.showCombat&&!knownNumber(r.stats?.damage)&&knownNumber(r.archivedDamage))parts.push('<p class="notice">'+t('Damage from your archived event result','Dano recuperado do teu resultado arquivado')+'</p>');
 return parts.join('');
}
function matchCard(r){
 const isReplay=hasScorecard(r),isBasic=r.source==='steam-history',found=window.MidwayReplay?.usedItems?.(r)||[],recovered=recoveredCollection(r,found);
 const date=new Date(r.date),locale=pt()?'pt-PT':'en-GB',duration=r.duration==null?'':Math.floor(r.duration/60)+'m '+String(r.duration%60).padStart(2,'0')+'s';
 const source=r.metadataOrigin==='owner-replay'?t('Group replay','Replay do grupo'):isMetadata(r)?t('Metadata · provisional','Metadata · provisória'):isReplay?t('Event verified','Evento confirmado'):isBasic?t('History only','Só histórico'):t('Steam details','Detalhes Steam');

 const data=[['Difficulty','Dificuldade',r.difficulty==null?'—':'D'+r.difficulty],['Deaths','Mortes',r.stats?.deaths??r.deaths??'—'],['Damage','Dano',nf(r.stats?.damage??r.archivedDamage)],['Healing','Cura',nf(r.stats?.healing)],['Boss damage','Dano ao boss',nf(r.stats?.bossDamage)],['Damage taken','Dano recebido',nf(r.stats?.damageTaken)],['Kills','Kills',nf(r.stats?.kills)],['Gold','Ouro',nf(r.stats?.goldEarned)]].filter(([name,,v])=>name==='Gold'&&isReplay||v!=='—'&&(name==='Difficulty'||MidwayStats.showCombat));
 return '<article class="pt-run '+(r.result==='win'?'run-win':r.result==='loss'?'run-loss':'run-unknown')+'"><details data-pt-match="'+esc(r.matchId)+'" '+(openedMatches.has(r.matchId)?'open':'')+'><summary class="pt-run-summary"><span class="pt-hero">'+heroIcon(r.hero)+'<span><b>'+esc(r.hero)+'</b><small>'+esc(date.toLocaleDateString(locale,{day:'2-digit',month:'short',year:'numeric'}))+' · '+esc(date.toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit'}))+'</small></span></span><span class="pt-run-result '+r.result+'">'+esc(resultLabel(r.result))+'</span><span class="pt-run-duration">'+esc(duration)+'</span><span class="pt-run-difficulty">'+(r.difficulty==null?'':'D'+esc(r.difficulty))+'</span><span class="pt-run-source">'+esc(source)+'</span><span class="pt-run-chevron" aria-hidden="true">⌄</span>'+matchGear(found,true)+'</summary><div class="pt-run-detail"><small>#'+esc(r.matchId)+' · '+esc(source)+'</small><div class="pt-run-metrics">'+data.map(([en,pt,v])=>card(v,t(en,pt))).join('')+'</div>'+recovered+(Array.isArray(r.teamHeroes)&&r.teamHeroes.length?'<p><b>'+t('Team heroes','Heróis da equipa')+':</b> '+esc(r.teamHeroes.map(h=>h??'—').join(' · '))+'</p>':'')+(isReplay?replayDetails(r):'<p class="notice">'+(recovered?t('Steam history · some details are missing.','Histórico Steam · faltam alguns detalhes.'):isBasic?t('Steam history candidate · result and detailed stats unavailable.','Candidata do histórico Steam · resultado e estatísticas detalhadas indisponíveis.'):t('Steam history candidate · outcome from team flag. Exact event data is not available yet.','Candidata do histórico Steam · resultado provisório. Dados exatos do evento ainda indisponíveis.'))+'</p>'+(profile().metadataBeta?'<p class="notice">'+esc(metadataAttemptLabel(profile().metadataAttempts?.[r.matchId]))+'</p>':'') )+observedSkills(r)+'<div class="pt-run-actions"><button data-pt-delete="'+esc(r.matchId)+'">'+t('Remove run','Remover run')+'</button></div></div></details></article>';
}
function groupTable(groups,kind,maxRows=Infinity){
 if(!groups.length)return '<p class="notice">'+t('No runs yet.','Ainda sem runs.')+'</p>';
 const isHero=kind==='hero',cols=[['key',t(isHero?'Hero':'Difficulty',isHero?'Herói':'Dificuldade')],['runs',t('Runs','Runs')],['wins',t('Wins','Vitórias')],['winRate','WR'],['damage',t('Avg damage','Dano médio')],['healing',t('Avg healing','Cura média')]].filter(([k])=>!['damage','healing'].includes(k)||(MidwayStats.showCombat&&groups.some(g=>g.metrics[k].count)));
 const value=(g,k)=>k==='key'?String(g.key??''):k==='wins'?(g.wins+g.losses?g.wins:null):k==='damage'||k==='healing'?g.metrics[k].average:g[k];
 const sorted=isHero?[...groups].sort((a,b)=>{const x=value(a,heroSortKey),y=value(b,heroSortKey);if(x==null||y==null)return x==null&&y==null?String(a.key).localeCompare(String(b.key)):x==null?1:-1;const cmp=typeof x==='string'?x.localeCompare(y):x-y;return (heroSortDir==='asc'?cmp:-cmp)||String(a.key).localeCompare(String(b.key))}):groups;
 return '<div class="pt-table-wrap"><table class="pt-table"><thead><tr>'+cols.map(([k,label])=>isHero?'<th aria-sort="'+(heroSortKey===k?(heroSortDir==='asc'?'ascending':'descending'):'none')+'"><button type="button" class="pt-sort-header" data-hero-sort="'+k+'">'+esc(label)+' <span aria-hidden="true">'+(heroSortKey===k?(heroSortDir==='asc'?'↑':'↓'):'↕')+'</span></button></th>':'<th>'+esc(label)+'</th>').join('')+'</tr></thead><tbody>'+sorted.slice(0,maxRows).map(g=>'<tr><td>'+(isHero?'<span class="pt-hero">'+heroIcon(g.key)+esc(g.key)+'</span>':esc(g.key==null?t('Unknown','Desconhecida'):'D'+g.key))+'</td><td>'+g.runs+'</td><td>'+(g.wins+g.losses?g.wins:'—')+'</td><td>'+percent(g.winRate)+'</td>'+cols.slice(4).map(([k])=>'<td>'+(g.metrics[k].count?nf(g.metrics[k].average):'')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
let autoDetail=null,lastRequestAt=0,requestStartedAt=0,requestTargetCount=0;
const AUTO_KEY='midway-active-sync-v1';
function checkpoint(session){
 try{sessionStorage.setItem(AUTO_KEY,JSON.stringify({account:session.account,full:!!session.full,quick:!!session.quick,newIds:session.newIds||[],phase:session.phase||'details',pages:session.pages||0,cursors:[...(session.cursors||[])],remaining:[...session.remaining],total:session.total||session.remaining.size,round:session.round||0,failures:session.failures||0,backoff:session.backoff||0,retrying:!!session.retrying,issue:session.issue,minuteRetries:session.minuteRetries||0,turboFallback:!!session.turboFallback,privateRun:session.privateRun||null,lastRequestAt}));}catch{}
}
function restoreAutomatic(){
 try{
  const x=JSON.parse(sessionStorage.getItem(AUTO_KEY));
  if(!x||x.account!==store.account||!syncEndpoint()||!profile().syncEnabled||!Array.isArray(x.remaining)||!Array.isArray(x.cursors)||!['refresh','older','details','metadata'].includes(x.phase))return false;
  const ids=a=>a.filter(v=>typeof v==='string'&&/^\d{1,20}$/.test(v)).slice(0,10000);
  const bounded=(v,max)=>Number.isInteger(v)&&v>=0?Math.min(v,max):0;
  const session={account:x.account,full:!!x.full,quick:privateMode&&x.quick===true,newIds:ids(Array.isArray(x.newIds)?x.newIds:[]),phase:x.phase,pages:bounded(x.pages,20),cursors:new Set(ids(x.cursors)),remaining:new Set(ids(x.remaining)),total:Math.max(ids(x.remaining).length,bounded(x.total,10000)),round:bounded(x.round,1),failures:bounded(x.failures,2),backoff:bounded(x.backoff,130000),retrying:!!x.retrying,issue:typeof x.issue==="string"?x.issue.slice(0,16):"",minuteRetries:bounded(x.minuteRetries,4),turboFallback:x.turboFallback===true,privateRun:typeof x.privateRun==='string'&&/^[a-f0-9]{64}$/.test(x.privateRun)?x.privateRun:null,timer:null,paused:true};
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
const detailInterval=()=>profile().syncPace===2?22000:detailBatch()===10?32000:65000;
const requestInterval=session=>Math.max(detailInterval(),session.backoff||0);
function retryLabel(code){
 return ({
  local:t('Companion request limit','Limite de pedidos do Companion'),
  steam:t('Steam request limit','Limite de pedidos da Steam'),
  timeout:t('Steam response timed out','A Steam demorou a responder'),
  connection:t('Connection interrupted','Ligação interrompida'),
  service:t('History service unavailable','Serviço de histórico indisponível'),
  provider:t('Steam history unavailable','Histórico Steam indisponível'),
  'metadata-busy':t('Advanced stats are being processed','Estatísticas avançadas em processamento'),
  metadata:t('Advanced data temporarily unavailable','Dados avançados temporariamente indisponíveis'),
  budget:t('Metadata budget paused','Orçamento de dados avançados em pausa')
 })[code]||t('Temporary error','Erro temporário');
}
function retryAutomatic(session){
 if(autoDetail!==session)return;
 session.failures=(session.failures||0)+1;
  // Steam sequence lookups are optional for metadata. Keep the same session and budget.
  if(session.failures>=3&&session.quick&&session.phase==='details'&&['provider','steam','timeout','service'].includes(session.issue)&&profile().metadataEnabled&&profile().metadataBeta)return finishQuickDetails(session);
 if(session.failures>=3){stopAutomatic(t('Sync stopped · ','Sincronização interrompida · ')+retryLabel(session.issue)+t('. Saved matches retained.','. Partidas guardadas mantidas.'));return;}
 session.backoff=(session.issue==='connection'||session.issue==='service'||session.issue==='timeout'?Math.max(detailInterval(),15000):65000)*2**(session.failures-1);
 session.cloudFallback='';
 session.retrying=true;scheduleAutomatic(session);if(privateMode)void refreshAutoCloud();
}
function resetBackoff(session){session.failures=0;session.backoff=0;session.retrying=false;session.issue='';session.cloudFallback='';}

function stopAutomatic(message){
 if(!autoDetail)return;
 clearTimeout(autoDetail.timer);autoDetail=null;try{sessionStorage.removeItem(AUTO_KEY)}catch{}
 if(message)status=message;render();
}
function trackerVisible(){return !document.hidden&&!!document.getElementById('steamTracker')?.getClientRects().length;}
function scheduleAutomatic(session){
 if(session.phase==='metadata')return scheduleMetadata(session);
 if(session.full&&session.phase!=='details')return scheduleHistory(session);
 if(autoDetail!==session)return;
 if(store.account!==session.account){stopAutomatic(t('Account changed. Sync stopped.','Conta alterada. Sincronização parada.'));return;}
 if(!trackerVisible()){pauseAutomatic();return;}
 clearTimeout(session.timer);session.paused=false;
 const remaining=pendingDetails(profile()).filter(r=>session.remaining.has(r.matchId));
 if(!remaining.length&&session.quick)return finishQuickDetails(session);
 if(!remaining.length){const pending=pendingDetails(profile());if(pending.length&&(session.round||0)<1){session.round=1;session.remaining=new Set(pending.map(r=>r.matchId));session.total=session.remaining.size;session.backoff=Math.max(session.backoff||0,130000);session.retrying=true;scheduleAutomatic(session);return;}
  if(session.full&&profile().metadataBeta&&profile().metadataEnabled){beginMetadataPhase(session);return;}
  stopAutomatic(pending.length?pending.length+' '+t('matches still unavailable after two passes. Progress saved; try again later.','partidas ainda indisponíveis após duas consultas. Progresso guardado; tenta mais tarde.'):session.full?t('Sync pass finished. Available history and details saved; advanced event stats may still be missing.','Sincronização concluída. Histórico e detalhes disponíveis guardados; podem faltar estatísticas avançadas.'):t('Detail pass finished. All eligible Steam details saved.','Consulta de detalhes concluída. Todos os detalhes Steam elegíveis guardados.'));return;}
 const delay=Math.max(0,requestInterval(session)-(Date.now()-lastRequestAt));session.nextRequestAt=Date.now()+delay;
 status=(session.retrying?t('API busy; retrying more slowly. ','API ocupada; a repetir mais devagar. '):'')+t('Automatic details: ','Detalhes automáticos: ')+remaining.length+' '+t('remaining in this pass.','por consultar nesta passagem.')+(session.round?' · '+t('Second pass','Segunda passagem'):'');
 checkpoint(session);render();
 session.timer=setTimeout(async()=>{
  if(autoDetail!==session)return;
  if(store.account!==session.account){stopAutomatic(t('Account changed. Sync stopped.','Conta alterada. Sincronização parada.'));return;}
  if(!trackerVisible()||busy){pauseAutomatic();return;}
  const result=await startSync(false,true,session);
  if(autoDetail!==session)return;
  for(const id of result?.attempted||[])session.remaining.delete(id);
  if(session.quick&&result&&!result.retryable)return finishQuickDetails(session);
  if(result?.retryable){session.issue=result.issue||"provider";retryAutomatic(session);return;}
  if(result&&!result.attempted?.length){session.issue="provider";retryAutomatic(session);return;}
  if(!result||result.failed){stopAutomatic(t('Automatic details stopped: ','Detalhes automáticos interrompidos: ')+status);return;}
  resetBackoff(session);
  scheduleAutomatic(session);
 },delay);
}
function beginFullSync(ask=true){
 if(autoDetail||busy||!syncEndpoint()||!store.account||!trackerVisible())return;
 const p=profile(),account=store.account;
 if(!p.fullSyncEnabled){
  if(!ask||!confirm(t('Sync your public Midway history and advanced statistics automatically, including on future visits? Public account and match IDs are used with Steam and OpenDota. Event metadata may use unencrypted HTTP and is provisional. No Steam password or API key is needed.','Sincronizar automaticamente o histórico público do Midway e as estatísticas avançadas, incluindo em visitas futuras? Os IDs públicos da conta e das partidas são usados com a Steam e o OpenDota. A metadata do evento pode usar HTTP sem encriptação e é provisória. Não precisas de password nem chave API.'))){status=t('Steam ID saved. History sync was not enabled.','Steam ID guardado. A sincronização não foi ativada.');render();return;}
  store.profiles[account]={...p,syncEnabled:true,fullSyncEnabled:true,metadataEnabled:true};
  try{save()}catch(e){store.profiles[account]=p;status=e.message;render();return;}
 }else if(ask&&!p.metadataEnabled){
  // A deliberate Resync now includes advanced stats. Do not silently change legacy settings on page load.
  store.profiles[account]={...p,metadataEnabled:true};
  try{save()}catch(e){store.profiles[account]=p;status=e.message;render();return;}
 }
 // Keep first imports and unfinished pagination on the full path; routine private sync with Auto Sync enabled checks recent basic gaps before metadata.
 const quick=privateMode&&ask&&autoState?.enabled===true&&autoState?.optedIn===true&&!!p.lastSync&&!!p.runs?.length&&!p.nextCursor;
 const session={full:true,quick,account,phase:'refresh',pages:0,cursors:new Set(),remaining:new Set(),timer:null};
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
 const delay=Math.max(0,requestInterval(session)-(Date.now()-lastRequestAt));session.nextRequestAt=Date.now()+delay;
 status=(session.retrying?t('API busy; retrying more slowly. ','API ocupada; a repetir mais devagar. '):'')+(older?t('Finding older event matches…','A procurar partidas antigas do evento…'):t('Finding your event matches…','A procurar as tuas partidas do evento…'));
 checkpoint(session);render();
 session.timer=setTimeout(async()=>{
  if(autoDetail!==session)return;
  if(store.account!==session.account){stopAutomatic(t('Account changed. Sync stopped.','Conta alterada. Sincronização parada.'));return;}
  if(!trackerVisible()||busy){pauseAutomatic();return;}
  const result=await startSync(older,false,session);
  if(autoDetail!==session)return;
  if(result?.retryable){session.issue=result.issue||"provider";retryAutomatic(session);return;}
  if(!result){stopAutomatic(t('Sync stopped: ','Sincronização interrompida: ')+status);return;}
  resetBackoff(session);if(older)session.cursors.add(cursor);
  session.pages++;
  if(session.quick&&!result.nextCursor){
   // One bounded Steam batch before metadata, even when the metadata budget is exhausted.
   session.newIds=result.newIds;
   const fresh=new Set(result.newIds),cutoff=Date.now()-86400000;
   const gaps=pendingDetails(profile()).filter(r=>missingBasics(r)&&(fresh.has(r.matchId)||Date.parse(r.date)>=cutoff))
    .sort((a,b)=>Number(fresh.has(b.matchId))-Number(fresh.has(a.matchId))||Date.parse(b.date)-Date.parse(a.date)).slice(0,detailBatch());
   if(!gaps.length)return finishQuickDetails(session);
   session.phase='details';session.remaining=new Set(gaps.map(r=>r.matchId));session.total=gaps.length;session.round=0;
   scheduleAutomatic(session);return;
  }
  // A history gap must still be paginated; do not silently drop older undiscovered matches.
  if(session.quick)session.quick=false;
  if(result.nextCursor){session.phase='older';scheduleAutomatic(session);}
  else beginDetailsPhase(session);
 },delay);
}
function finishQuickDetails(session){
 if(profile().metadataBeta&&profile().metadataEnabled)return beginMetadataPhase(session,session.newIds);
 stopAutomatic(t('Recent history saved; advanced data is unavailable.','Histórico recente guardado; dados avançados indisponíveis.'));
}
function beginDetailsPhase(session){
 session.phase='details';
 const pending=pendingDetails(profile());
 session.remaining=new Set(pending.map(r=>r.matchId));session.total=session.remaining.size;session.round=0;
 scheduleAutomatic(session);
}
// Paid Turbo uses bounded batches; free and older Workers retain single-match behavior.
// Only accelerate when the deployed Worker advertises the separate budget.
const metadataInterval=()=>privateMode&&window.MidwayPrivateMetadataMode==='paid'&&window.MidwayPrivateMetadataIntervalMs===6000&&!autoDetail?.turboFallback?6000:profile().syncPace===2?16000:32000;
const metadataBatchSize=()=>privateMode&&window.MidwayPrivateMetadataMode==='paid'&&window.MidwayPrivateMetadataBatchSize===3&&!autoDetail?.turboFallback?3:1;
const recoveryOrder=(a,b)=>Number(hasScorecard(a))-Number(hasScorecard(b))||Date.parse(b.date)-Date.parse(a.date);
function metadataPending(p,now=Date.now()){
 return (p.runs||[]).filter(r=>!fullScorecard(r)&&/^[1-9]\d{0,15}$/.test(r.matchId)&&now-(p.metadataAttempts?.[r.matchId]?.at||0)>=600000).sort(recoveryOrder);
}
function shortMinutePause(p){return p.metadataPauseReason==='internal-budget'&&p.metadataPauseScope==='minute'&&p.metadataPausedUntil>Date.now()&&p.metadataPausedUntil-Date.now()<=90000;}
function beginMetadataPhase(session,newIds=[]){
 if((profile().metadataPausedUntil||0)>Date.now()&&!shortMinutePause(profile())){stopAutomatic(t('Advanced stats temporarily paused by API budget or provider limits. History is saved.','Estatísticas avançadas temporariamente suspensas pelo limites de orçamento ou da API. Histórico guardado.'));return;}
 session.phase='metadata';session.round=0;
 const eligible=metadataPending(profile()),fresh=new Set(newIds),now=Date.now();
 // New imports and recently played missing matches only; older retries belong to the server recovery engine.
 const targets=session.quick?eligible.filter(r=>fresh.has(r.matchId)||Date.parse(r.date)>=now-86400000).sort((a,b)=>Number(hasScorecard(a))-Number(hasScorecard(b))||Number(fresh.has(b.matchId))-Number(fresh.has(a.matchId))||Date.parse(b.date)-Date.parse(a.date)).slice(0,10):eligible;
 session.remaining=new Set(targets.map(r=>r.matchId));session.total=session.remaining.size;
 resetBackoff(session);scheduleMetadata(session);
}
function scheduleMetadata(session){
 if(autoDetail!==session)return;
 if(store.account!==session.account||!profile().metadataEnabled||!profile().metadataBeta){stopAutomatic(t('Advanced sync disabled.','Sincronização avançada desativada.'));return;}
 if(!trackerVisible()){pauseAutomatic();return;}
 clearTimeout(session.timer);session.paused=false;
 const p=profile(),rows=p.runs||[],eligible=rows.filter(r=>session.remaining.has(r.matchId)&&!fullScorecard(r)).sort(recoveryOrder);
 const next=session.round===1?eligible.sort((a,b)=>(p.metadataAttempts?.[a.matchId]?.at||0)-(p.metadataAttempts?.[b.matchId]?.at||0))[0]:eligible[0];
 if(!next&&session.round===0&&!session.quick){const queued=rows.filter(r=>!fullScorecard(r)&&['locator-requested','locator-pending'].includes(profile().metadataAttempts?.[r.matchId]?.status)&&Date.now()-profile().metadataAttempts[r.matchId].at<3600000);if(queued.length){session.round=1;session.remaining=new Set(queued.map(r=>r.matchId));session.total=queued.length;scheduleMetadata(session);return;}}
 if(!next){stopAutomatic(session.quick?t('Recent match check finished. Available data saved; missing details remain eligible for Auto Sync.','Consulta recente concluída. Dados disponíveis guardados; detalhes em falta continuam elegíveis para Auto Sync.'):t('Advanced stats pass finished. Available results saved; pending matches can be retried on a later Resync.','Consulta de estatísticas avançadas concluída. Resultados disponíveis guardados; partidas pendentes podem ser repetidas num próximo Resync.'));return;}
 const readyAt=session.round===1?(profile().metadataAttempts?.[next.matchId]?.at||0)+60000:0;
 const quotaDelay=shortMinutePause(profile())?profile().metadataPausedUntil-Date.now()+1000:0;
 const delay=Math.max(0,readyAt-Date.now(),quotaDelay,Math.max(metadataInterval(),session.backoff||0)-(Date.now()-lastRequestAt));session.nextRequestAt=Date.now()+delay;
 const targets=eligible.filter(r=>session.round!==1||(p.metadataAttempts?.[r.matchId]?.at||0)+60000<=session.nextRequestAt).slice(0,metadataBatchSize());
 checkpoint(session);render();
 session.timer=setTimeout(async()=>{
  if(autoDetail!==session)return;
  if(!trackerVisible()||busy){pauseAutomatic();return;}
  const batch=metadataBatchSize()===3,selected=targets.filter(x=>profile().runs.some(r=>r.matchId===x.matchId&&!fullScorecard(r))).slice(0,batch?3:1);
  if(!selected.length){scheduleMetadata(session);return;}
  busy=true;requestStartedAt=lastRequestAt=Date.now();requestTargetCount=selected.length;checkpoint(session);render();
  let retry=false;
  try{
   const ids=selected.map(r=>r.matchId);
   const response=await syncFetch(syncEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:session.account,...(batch?{metadataMatches:ids}:{metadataMatch:ids[0]})}),signal:AbortSignal.timeout(45000)},session);
   if(response.status===429){session.issue='local';const limit=await response.json().catch(()=>({}));if(/^Daily Resync|^Wait five minutes/.test(limit.error||'')){stopAutomatic(limit.error);return;}if(limit.reason==='upstream-rate-limit'){profile().metadataPausedUntil=Date.now()+3600000;profile().metadataPauseMode=window.MidwayPrivateMetadataMode||'free';profile().metadataPauseReason='provider-rate-limit';profile().metadataPauseScope='';save();stopAutomatic(t('Advanced stats paused by API budget or provider limits. History saved.','Estatísticas avançadas suspensas pelo limites de orçamento ou da API. Histórico guardado.'));return;}retry=true;return;}
   if(response.status>=500){session.issue="metadata";retry=true;return;}
   const x=await response.json();if(privateMode&&x.privateSync){window.MidwayPrivateDaily=x.privateSync;refreshMetadataMode(x.metadataMode||x.privateSync.metadataMode,x.privateSync.metadataIntervalMs,x.privateSync.metadataBatchSize);}
   if([401,403,409].includes(response.status)){stopAutomatic(x.error||'Sign in again');return;}
   const results=batch?x.results:[x];
   if(!response.ok||x.accountId!==session.account||store.account!==session.account||!Array.isArray(results)||results.length!==ids.length||results.some((v,i)=>!v||v.accountId!==session.account||v.matchId!==ids[i])){stopAutomatic(t('Metadata response validation failed; original matches kept.','Validação da resposta falhou; partidas originais mantidas.'));return;}
   const pauses=[];let paidDisabled=false,processed=0;
   for(let i=0;i<results.length;i++){
    const item=results[i],target=selected[i];
    if(item.status==='metadata-paused'){pauses.push(item);continue;}
    if(item.status==='paid-disabled'){paidDisabled=true;continue;}
    if(item.status==='metadata-busy'){session.issue='metadata-busy';retry=true;continue;}
    if(item.status==='decoded'){
     try{
      // Missing Steam fields are not conflicts. Still reject any supplied value that disagrees.
      if(!validRun(item.run)||!isMetadata(item.run)||item.run.matchId!==target.matchId||item.run.hero!==target.hero||Math.abs(Date.parse(item.run.date)-Date.parse(target.date))>1000||(target.duration!=null&&item.run.duration!=null&&target.duration!==item.run.duration)||(target.deaths!=null&&item.run.deaths!=null&&target.deaths!==item.run.deaths))throw Error('Metadata run identity mismatch');
      ingest({schema:'midway-steam-runs-v1',accountId:session.account,runs:[item.run],checkedAt:new Date().toISOString(),mode:'metadata'});
     }catch{const current=profile();current.metadataAttempts={...current.metadataAttempts,[target.matchId]:{at:Date.now(),status:'validation-failed'}};save();session.remaining.delete(target.matchId);processed++;continue;}
    }
    const current=profile();current.metadataAttempts={...current.metadataAttempts,[target.matchId]:{at:Date.now(),status:['decoded','locator-requested','locator-pending','locator-unavailable','public-account-unavailable','metadata-unavailable'].includes(item.status)?item.status:'metadata-unavailable',reason:typeof item.reason==='string'&&/^[a-z-]{1,80}(?:-\d{3})?$/.test(item.reason)?item.reason:null,providerDiagnostic:['match-not-found','invalid-key-format','key-invalid-or-revoked','unclassified-http-400'].includes(item.providerDiagnostic)?item.providerDiagnostic:null}};save();
    session.remaining.delete(target.matchId);processed++;
   }
   if(processed)resetBackoff(session);
   if(paidDisabled){stopAutomatic(t('Paid access disabled. Saved results retained.','Acesso pago desativado. Resultados guardados.'));return;}
   if(pauses.length){
    const isMinute=v=>v.reason==='internal-budget'&&v.retryScope==='minute';
    // Prefer a hard stop over a short pause when mixed responses arrive together.
    const ordered=pauses.sort((a,b)=>Number(isMinute(a))-Number(isMinute(b))||(Number(b.retryAt)||0)-(Number(a.retryAt)||0)),v=ordered[0];
    const current=profile(),now=Date.now();const minuteReset=isMinute(v)&&Number.isFinite(v.retryAt)&&v.retryAt>=now-5000&&v.retryAt<=now+90000;current.metadataPausedUntil=minuteReset?Math.max(now+1000,v.retryAt):Number.isFinite(v.retryAt)&&v.retryAt>now?v.retryAt:now+3600000;current.metadataPauseMode=v.metadataMode||window.MidwayPrivateMetadataMode||'free';current.metadataPauseReason=['provider-rate-limit','internal-budget','paid-protection','authorization'].includes(v.reason)?v.reason:'budget-or-provider';current.metadataPauseScope=['minute','day','month'].includes(v.retryScope)?v.retryScope:'';save();
    if(shortMinutePause(current)&&(session.minuteRetries||0)<4){session.minuteRetries=(session.minuteRetries||0)+1;session.retrying=true;session.issue='budget';retry=false;status=t('Minute budget reached. Resuming automatically; no extra Resync needed.','Limite por minuto atingido. Retoma automática; não precisas de outro Resync.');return;}
    stopAutomatic(t('Advanced stats paused by API budget or provider limits. Resync later; history saved.','Estatísticas avançadas suspensas pelo limites de orçamento ou da API. Sincroniza mais tarde; histórico guardado.'));return;
   }
   session.minuteRetries=0;
   if(profile().metadataPauseScope==='minute'){const current=profile();current.metadataPausedUntil=0;current.metadataPauseReason='';current.metadataPauseScope='';save();}
   if(!retry)resetBackoff(session);
  }catch(e){if(['TimeoutError','AbortError','TypeError'].includes(e.name))retry=true;else{stopAutomatic(t('Metadata processing stopped; saved results retained.','Processamento de metadata interrompido; resultados guardados.'));}}
  finally{busy=false;requestStartedAt=0;requestTargetCount=0;render();if(autoDetail===session){if(retry){session.issue||="metadata";if(batch)session.turboFallback=true;retryAutomatic(session)}else scheduleMetadata(session)}}
 },delay);
}
function startAutomatic(){
 if(autoDetail||busy||!syncEndpoint()||!store.account||!trackerVisible())return;
 const p=profile(),pending=pendingDetails(p);if(!pending.length)return;
 if(!confirm(t('Retrieve all missing Steam details automatically? Sync resumes when you return to the tracker. You can stop at any time.','Consultar automaticamente todos os detalhes Steam em falta? A sincronização retoma ao voltares ao tracker. Podes parar a qualquer momento.')))return;
 const session={account:store.account,phase:'details',remaining:new Set(pending.map(r=>r.matchId)),total:pending.length,round:0,timer:null};
 autoDetail=session;scheduleAutomatic(session);
}
function needsPeerRecovery(r,p){return p.peerRecoverySupported===true&&r.source!=='steam-history'&&publicTeammates(r.teammates,store.account).length<3&&!(p.peerRecoveryAttempted||[]).includes(r.matchId)}
const missingBasics=r=>r.result==='unknown'||!knownNumber(r.duration);
function pendingDetails(p){return (p.runs||[]).filter(r=>/^\d{1,20}$/.test(r.sequence||'')&&(missingBasics(r)||r.source==='steam-history'||needsPeerRecovery(r,p)));}
function heroPodiums(rows){
 const groups=MidwayStats.group(rows,'hero');
 const byRate=groups.filter(g=>g.wins+g.losses>=5).sort((a,b)=>b.winRate-a.winRate||b.runs-a.runs||String(a.key).localeCompare(String(b.key)));
 const podium=(title,gs,rate)=>'<section class="pt-panel"><h3>'+esc(title)+'</h3><div class="beta-podium">'+gs.slice(0,3).map((g,i)=>'<div class="beta-podium-item"><b>#'+(i+1)+'</b>'+heroIcon(g.key)+'<strong>'+esc(g.key)+'</strong><span>'+esc(rate?percent(g.winRate):g.runs+' '+t('runs','runs'))+'</span>'+'</div>').join('')+'</div>'+(!gs.length?'<p class="notice">'+t('Not enough results yet.','Ainda sem resultados suficientes.')+'</p>':'')+'</section>';
 return rows.length?'<div class="pt-split pt-analytics beta-podiums">'+podium(t('Most played heroes','Heróis mais jogados'),groups,false)+podium(t('Best win rate','Melhor taxa de vitória'),byRate,true)+'</div>':'';
}
function syncTiming(){
 const session=autoDetail;
 if(busy&&requestStartedAt){const seconds=Math.max(0,Math.floor((Date.now()-requestStartedAt)/1000));return (session?.phase==='metadata'?t('Waiting for event metadata','À espera da metadata do evento'):t('Waiting for Steam response','À espera da resposta Steam'))+(requestTargetCount?' · '+requestTargetCount+' '+t('matches in this batch','partidas neste lote'):'')+' · '+seconds+'s';}
 if(busy)return t('Processing locally…','A processar localmente…');
 if(session?.paused)return t('Paused · return to Dashboard to resume','Em pausa · volta ao Dashboard para retomar');
 if(session){
  const seconds=Math.max(0,Math.ceil(((session.nextRequestAt||0)-Date.now())/1000));
  if(!seconds)return t('Preparing next request…','A preparar próximo pedido…');
  if(!session.retrying)return t('Next request in ','Próximo pedido em ')+seconds+'s';
  const cloud=session.cloudFallback==='ok'?t(' · Cloud checked',' · Cloud consultada'):session.cloudFallback==='error'?t(' · Cloud unavailable',' · Cloud indisponível'):'';
  return retryLabel(session.issue||(session.phase==='metadata'?'metadata':'provider'))+cloud+t(' · Automatic retry in ',' · Nova tentativa automática em ')+seconds+'s';
 }
 return '';
}
function metadataQueueSummary(all,p){
 const missing=all.filter(r=>!fullScorecard(r)),partial=missing.filter(hasScorecard),basic=missing.length-partial.length;
 const unavailable=missing.filter(r=>!hasScorecard(r)&&['metadata-unavailable','validation-failed','locator-unavailable','public-account-unavailable'].includes(p.metadataAttempts?.[r.matchId]?.status)).length;
 const onlyGold=partial.filter(r=>!knownNumber(r.stats?.goldEarned)&&fullScorecard({...r,stats:{...r.stats,goldEarned:0}})).length;
 return partial.length+t(' partial',' parciais')+(onlyGold?' ('+onlyGold+t(' missing gold only',' só sem ouro')+')':'')+' · '+basic+t(' history only',' só com histórico')+(unavailable?' ('+unavailable+t(' unavailable',' indisponíveis')+')':'');
}
function syncProgressMarkup(all){
 if(!busy&&!autoDetail)return '';
 const session=autoDetail,detail=session?.phase==='details'||session?.phase==='metadata',total=detail?Math.max(session.total||0,session.remaining.size):0,done=detail?Math.max(0,total-session.remaining.size):0;
 const phase=session?.retrying&&!busy?t('Waiting to retry','A aguardar nova tentativa'):session?.phase==='metadata'?(session.round?(metadataBatchSize()===3?t('Turbo · Rechecking pending metadata','Turbo · A rever metadata pendente'):t('Rechecking pending metadata (beta)','A rever metadata pendente (beta)')):(metadataBatchSize()===3?t('Turbo · Fetching advanced event stats','Turbo · A consultar estatísticas avançadas'):t('Fetching advanced event stats (beta)','A consultar estatísticas avançadas (beta)'))):detail?(session.round?t('Rechecking unavailable matches','A rever partidas indisponíveis'):t('Checking match details','A consultar detalhes das partidas')):session?.phase==='older'?t('Finding older matches','A procurar partidas antigas'):session||requestStartedAt?t('Finding event matches','A procurar partidas do evento'):t('Processing files','A processar ficheiros');
 const count=detail&&total?done+'/'+total+' '+t('checked this pass','consultadas nesta passagem'):all.length+' '+t('matches saved','partidas guardadas')+(session?.pages?' · '+session.pages+' '+t('pages checked','páginas consultadas'):'');
 return '<div class="beta-sync"><div class="beta-sync-head"><strong>'+esc(phase)+'</strong><span>'+esc(count)+'</span></div><progress '+(session?.retrying&&!busy?'hidden ':'')+'id="ptSyncProgress" aria-label="'+esc(t('Sync progress','Progresso da sincronização'))+'"'+(detail&&total?' max="'+total+'" value="'+done+'"':'')+'></progress><small id="ptSyncTiming">'+esc(syncTiming())+'</small>'+(session?.phase==='metadata'&&session.turboFallback?'<small>'+esc(t('Safe pace after a temporary batch error','Cadência segura após erro temporário do lote'))+'</small>':'')+(session?.phase==='metadata'?'<small>'+esc(t('Estimated minimum for this pass: ','Estimativa mínima para esta passagem: ')+Math.ceil(Math.ceil(session.remaining.size/metadataBatchSize())*metadataInterval()/60000)+' min · '+t('excludes provider delays','exclui atrasos do fornecedor'))+'</small>':'')+'</div>';
}
function performanceCards(metrics,total){return '<div class="pt-metric-grid">'+metrics.map(([k,a])=>'<article class="pt-metric-card"><div class="pt-metric-heading" title="'+a.count+'/'+total+' '+t('measured runs','runs medidas')+'"><small>'+esc(label(k))+' · '+a.count+'/'+total+'</small></div><div class="pt-metric-details"><span class="pt-value-avg">'+t('Avg','Média')+'<b>'+nf(a.average)+'</b></span><span class="pt-value-best">'+(k==='deaths'?t('Most deaths','Mais mortes'):t('Best run','Melhor run'))+'<b>'+nf(a.best)+'</b></span><span class="pt-value-total">'+t('Total','Total')+'<b>'+nf(a.count?a.total:null)+'</b></span></div></article>').join('')+'</div>';}
function difficultyCards(groups){return groups.length?'<div class="pt-difficulty-grid">'+[...groups].sort((a,b)=>Number(a.key)-Number(b.key)).map(g=>'<article class="pt-metric-card"><div class="topline"><b>D'+esc(g.key)+'</b><strong class="pt-difficulty-rate">'+percent(g.winRate)+'</strong></div><div class="pt-metric-details"><span>'+t('Runs','Runs')+' <b>'+g.runs+'</b></span><span>'+t('Wins','Vitórias')+' <b>'+(g.wins+g.losses?g.wins:'—')+'</b></span></div><div class="pt-win-track"><i style="width:'+Math.max(0,Math.min(100,(g.winRate||0)))+'%"></i></div><div class="pt-metric-details">'+['damage','healing'].filter(k=>MidwayStats.showCombat&&g.metrics[k].count).map(k=>'<span>'+(k==='damage'?t('Avg damage','Dano médio'):t('Avg healing','Cura média'))+' <b>'+nf(g.metrics[k].average)+'</b></span>').join('')+'</div></article>').join('')+'</div>':'<p class="pt-unavailable">'+t('Difficulty data is not available yet.','Dados de dificuldade ainda indisponíveis.')+'</p>';}
let partyReplayStatus='',partyReplayBusy=false;
// Read only recorder outputs. Keep unverified observations in memory, outside the cloud profile.
let recorder=null,recorderNote='';
function observedSkills(r){
 const sample=recorder?.account===store.account&&recorder.rows.get(String(r.matchId));
 if(!sample||Array.isArray(r.abilities)&&r.abilities.length)return '';
 const label=sample.hero.slice(14).replaceAll('_',' ');
 const skills=Object.entries(sample.highestObserved).map(([key,v])=>esc(key.replace(sample.hero.slice(14)+'_','').replace(/_dc$/,'').replaceAll('_',' '))+' <b>'+v+'</b>');
 return '<p class="notice"><b>'+t('Local observation','Observação local')+' · '+esc(label)+'</b><br>'+t('Highest levels seen','Níveis máximos observados')+' · '+skills.join(' · ')+(Number.isInteger(sample.deaths)?'<br>'+t('Deaths observed','Mortes observadas')+' · '+sample.deaths:'')+'</p>';
}
function recorderPanel(){
 if(!store.account||typeof window.showDirectoryPicker!=='function')return '';
 return '<div class="toolbar"><button type="button" id="linkRecorder">'+(recorder?t('Disconnect recorder','Desligar leitor'):t('Connect local recorder','Ligar leitor local'))+'</button><small>'+t('Select Midway-Local/','Escolhe Midway-Local/')+esc(store.account)+t(' · Personal replay backup and local observations',' · Backup pessoal de replays e observações locais')+'</small></div><p id="recorderNote" role="status">'+esc(recorderNote)+'</p>';
}
function detachRecorder(){
 clearTimeout(recorder?.timer);recorder=null;recorderNote='';
}
async function connectRecorder(){
 if(recorder){detachRecorder();render();return}
 const account=store.account;
 try{
  const dir=await window.showDirectoryPicker({mode:'read'});
  if(store.account!==account||recorder)return;
  if(dir.name!==account)throw Error();
  if(!window.confirm(t('While this tab is visible, check the selected folder every 30 seconds. Import missing personal replays with the usual backup settings. Observations stay in this tab.','Enquanto este separador estiver visível, verificar a pasta a cada 30 segundos. Importar os replays pessoais em falta com as definições de backup atuais. As observações ficam neste separador.')))return;
  recorder={dir,account,rows:new Map(),added:0};
  await pollRecorder(recorder);
 }catch(e){if(e.name!=='AbortError'){recorderNote=t('Choose the folder named with your Friend ID.','Escolhe a pasta com o teu Friend ID.');render()}}
}
async function pollRecorder(w){
 const active=()=>recorder===w&&store.account===w.account;
 const read=async(name,max)=>{
  const file=await (await w.dir.getFileHandle(name)).getFile();
  if(file.size>max)throw Error();
  return JSON.parse(await file.text());
 };
 try{
  if(!active()||busy||autoDetail||partyReplayBusy||document.hidden)return;
  const rows=new Map();
  for await(const name of w.dir.keys()){
   if(!active())return;
   const m=/^([1-9]\d{0,15})\.observed\.json$/.exec(name);
   if(!m||rows.size>=500)continue;
   try{
    const x=await read(name,32768),levels=Object.entries(x.highestObserved);
    if(x.matchId===m[1]&&typeof x.hero==='string'&&/^npc_dota_hero_[a-z0-9_]{1,60}$/.test(x.hero)&&levels.length&&levels.length<=128&&levels.every(([k,v])=>/^[a-z][a-z0-9_]{1,75}$/.test(k)&&validLevel(v)))rows.set(m[1],x);
   }catch{}
  }
  let backup;
  try{backup=await read('Midway.json',32*1024*1024)}catch(e){if(e.name!=='NotFoundError')throw e}
  if(!active()||busy||autoDetail||partyReplayBusy)return;
  const previous=new Map((profile().runs||[]).map(r=>[String(r.matchId),r]));
  if(backup){
   if(backup.accountId!==w.account||backup.schema!=='midway-steam-runs-v1'||!Array.isArray(backup.runs)||!backup.runs.every(r=>validRun(r)&&r.source==='midway-replay'))throw Error();
   const runs=backup.runs.filter(r=>{
    const old=previous.get(r.matchId);
    return !old||(!fullScorecard(old)&&old.source!=='midway-replay'&&old.hero===r.hero&&Date.parse(old.date)===Date.parse(r.date));
   });
   if(runs.length){ingest({schema:backup.schema,accountId:w.account,runs});w.added+=runs.length}
  }
  const matched=(profile().runs||[]).filter(r=>rows.has(String(r.matchId))).length;
  const note=w.added+t(' replays imported · ',' replays importados · ')+matched+'/'+rows.size+t(' observations matched by game ID',' observações associadas pelo ID da partida');
  const changed=note!==recorderNote||JSON.stringify([...w.rows])!==JSON.stringify([...rows]);
  w.rows=rows;recorderNote=note;if(changed)render();
 }catch{if(active()){detachRecorder();recorderNote=t('Recorder disconnected. Check folder access and backup.','Leitor desligado. Verifica a pasta e o backup.');render()}}
 finally{if(active())w.timer=setTimeout(()=>void pollRecorder(w),30000);else if(recorder===w)detachRecorder()}
}
let replayWatch=null,partyBatch=null,localReplayMessage='';
const replayPriority=r=>!knownNumber(r.stats?.damage??r.archivedDamage)||!r.difficulty||!Array.isArray(r.souvenirs)||!Array.isArray(r.items);
function watchControls(){
 if(typeof window.showDirectoryPicker!=='function')return '';
 return '<p class="notice">'+t('Choose game/dota/replays once per session. Local files are checked every 30s while visible. For downloads run scripts/replay-watch.mjs on this computer. Matches without a public address need a local file.','Escolhe game/dota/replays uma vez por sessão. Os ficheiros locais são verificados a cada 30 s com o painel visível. Para transferir, executa scripts/replay-watch.mjs neste computador. Sem endereço público é preciso o ficheiro local.')+'</p><button type="button" id="watchReplays">'+(replayWatch?t('Stop automatic recovery','Parar recuperação automática'):t('Start automatic recovery','Iniciar recuperação automática'))+'</button><p role="status" id="watchSummary">'+esc(replayWatch?.summary||'')+'</p>';
}
async function queueWrite(w,ids){
 const f=await w.dir.getFileHandle('queue.json',{create:true});
 const out=await f.createWritable();
 try{await out.write(JSON.stringify({at:Date.now(),account:w.account,ids:replayWatch===w?ids:[]}));await out.close()}
 catch(e){try{await out.abort()}catch{}throw e}
}
async function stopReplayWatch(w){
 if(!w||replayWatch!==w)return;
 replayWatch=null;clearTimeout(w.timer);
 try{await queueWrite(w,[])}catch{}
 render();
}
async function replayFeedback(w,ids){
 if(!ids.length)return '';
 const unknown=t('Downloader not detected. Check PowerShell.','Programa de downloads não detetado. Verifica o PowerShell.');
 try{
  const f=await (await w.dir.getFileHandle('status.json')).getFile();
  if(f.size>8192)return unknown;
  const x=JSON.parse(await f.text()),age=Date.now()-x.at;
  if(x.account!==w.account||!Number.isSafeInteger(x.at)||age<0)return unknown;
  if(x.phase==='cooldown'&&age<3600000)return t('OpenDota rate limit. Waiting one hour.','Limite do OpenDota. Pausa de uma hora.');
  if(x.phase==='full')return t('20 files in Midway-Recovery. Move old downloads first.','20 ficheiros em Midway-Recovery. Move primeiro os downloads antigos.');
  if(x.phase==='limit')return t('30 lookups reached. Downloader stopped.','30 consultas atingidas. Programa parado.');
  if(age>(x.phase==='fetching'?240000:50000))return unknown;
  const results=ids.map(id=>x.results?.[id]).filter(v=>typeof v==='string');
  const absent=results.filter(v=>['no-locator','stratz-no-locator','stratz-not-found'].includes(v)).length;
  const errors=results.filter(v=>!v.startsWith('downloaded-')).length-absent;
  return [x.phase==='fetching'?t('Checking replay','A verificar replay'):t('Downloader active','Programa ativo'),x.stratz?'OpenDota + STRATZ':'OpenDota',absent+' '+t('without address','sem endereço'),errors+' '+t('errors','erros')].join(' · ');
 }catch{return unknown}
}
async function scanReplays(w){
 if(replayWatch!==w)return;
 if(!privateMode||!window.MidwayPrivateAdmin||store.account!==w.account)return stopReplayWatch(w);
 try{
  if(document.hidden||busy||autoDetail||partyReplayBusy)return;
  const runs=profile().runs.filter(r=>/^[1-9]\d{0,15}$/.test(String(r.matchId)))
   .sort((a,b)=>Number(fullScorecard(a))-Number(fullScorecard(b))||Date.parse(b.date)-Date.parse(a.date));
  const missing=[];let next;
  for(const r of runs){
   if(replayWatch!==w)return;
   const id=String(r.matchId);
   if(w.done.has(id))continue;
   let file;
   for(const folder of [w.root,w.dir]){
    try{file=await (await folder.getFileHandle(id+'.dem')).getFile();break}
    catch(err){if(err.name!=='NotFoundError')throw err}
   }
   if(!file){if(!fullScorecard(r)&&replayPriority(r))missing.push(id);continue}
   if(!next&&Date.now()-file.lastModified>5000&&Date.now()>(w.retry.get(id)||0))next={file,id};
  }
  if(replayWatch!==w||store.account!==w.account)return;
  await queueWrite(w,missing.slice(0,100));
  if(next&&replayWatch===w&&!partyReplayBusy&&!busy&&!autoDetail){
   if(await recoverPartyReplay(next.file,w,next.id)){w.done.add(next.id);w.retry.delete(next.id)}
   else w.retry.set(next.id,Date.now()+600000);
  }
  w.summary=t('Files checked successfully','Ficheiros validados')+' · '+w.done.size+' · '+t('waiting for files','à espera de ficheiro')+' · '+missing.length+' · '+t('retry','repetir')+' · '+w.retry.size;
  const feedback=await replayFeedback(w,missing);
  if(replayWatch!==w)return;
  if(feedback)w.summary+=' · '+feedback;
  const el=document.getElementById('watchSummary');if(el)el.textContent=w.summary;
 }catch{
  partyReplayStatus=t('Recovery paused. Check folder access.','Recuperação interrompida. Verifica o acesso à pasta.');
  await stopReplayWatch(w);
 }finally{if(replayWatch===w)w.timer=setTimeout(()=>void scanReplays(w),30000)}
}
async function toggleReplayWatch(){
 if(replayWatch){partyReplayStatus=t('Stopped. An active download may finish.','Parado. Uma transferência em curso pode terminar.');return stopReplayWatch(replayWatch)}
 const account=store.account;
 if(!account||!privateMode||!window.MidwayPrivateAdmin)return;
 try{
  const root=await window.showDirectoryPicker({mode:'readwrite'});
  if(root.name.toLowerCase()!=='replays')throw Error('folder');
  if(!window.confirm(t('Until you stop or close the tab, write your account and missing match IDs in Midway-Recovery/queue.json for the local downloader. Automatically send verified event tables (four slots) and eligible IDs to the private server for your matches, including replays already complete for you, to fill teammates’ gaps. Public HTTP downloads, if enabled, are provisional. Continue?','Até parares ou fechares o separador, guardar a tua conta e IDs em falta em Midway-Recovery/queue.json para o programa local. Enviar automaticamente tabelas validadas dos quatro lugares e IDs elegíveis das tuas partidas ao servidor privado, incluindo replays completos para ti que possam ajudar os colegas. Os dados por HTTP, se ativado, são provisórios. Continuar?')))return;
  const dir=await root.getDirectoryHandle('Midway-Recovery',{create:true});
  if(replayWatch||store.account!==account)return;
  replayWatch={root,dir,account,done:new Set(),retry:new Map()};
  partyReplayStatus=t('Automatic recovery active','Recuperação automática ativa');render();void scanReplays(replayWatch);
 }catch(e){if(e.name!=='AbortError'){partyReplayStatus=t('Choose the replays folder with write access.','Escolhe a pasta replays com acesso de escrita.');render()}}
}
function partyReplayPanel(){
 if(!privateMode||!window.MidwayPrivateAdmin)return '';
 const gaps=(profile().runs||[]).filter(r=>!fullScorecard(r)&&/^\d{1,16}$/.test(r.matchId));
 const priority=r=>!knownNumber(r.stats?.damage??r.archivedDamage)||!r.difficulty||!Array.isArray(r.souvenirs);
 const targets=gaps.sort((a,b)=>Number(priority(b))-Number(priority(a))||Date.parse(b.date)-Date.parse(a.date)).slice(0,5);
 const list=targets.length?'<p><b>'+t('Suggested replay IDs','IDs de replay sugeridos')+'</b></p>'+targets.map(r=>'<p><code>'+esc(r.matchId)+'</code> · '+esc(r.hero)+' · '+esc(new Date(r.date).toLocaleDateString(pt()?'pt-PT':'en-GB'))+'</p>').join(''):'';
 return '<details id="partyReplayPanel" '+(partyReplayStatus?'open':'')+'><summary>'+t('Recover a match from Dota replay · Owner','Recuperar partida por replay do Dota · Admin')+'</summary><p class="notice">'+t('Download the replay in Dota, then choose its .dem file under game/dota/replays. Choose a group replay even if you did not play. Local automatic scanning uses your history. The file stays here. Confirm before sharing the event table with the private server.','Transfere o replay no Dota e escolhe o ficheiro .dem em game/dota/replays. Podes escolher um replay do grupo mesmo sem teres jogado. A leitura automática local usa o teu histórico. O ficheiro fica neste computador. Confirma antes de partilhar a tabela do evento com o servidor privado.')+'</p>'+'<p class="notice">'+t('Select several .dem files for the group. One confirmation per batch, about 12 seconds per match.','Seleciona vários .dem para o grupo. Uma confirmação por lote, cerca de 12 segundos por partida.')+'</p>'+(partyBatch?'<button type="button" id="stopPartyBatch">'+t('Stop after this match','Parar após esta partida')+'</button>':'')+watchControls()+list+'<button id="pickPartyReplay" type="button" '+(partyReplayBusy||busy||autoDetail?'disabled':'')+'>'+t('Choose replays','Escolher replays')+'</button><input hidden type="file" id="partyReplayFile" accept=".dem" multiple><p id="partyReplayStatus" role="status">'+esc(partyReplayStatus)+'</p></details>';
}
async function recoverSelection(files){
 if(files.length<2)return recoverPartyReplay(files[0]);
 if(!privateMode||!window.MidwayPrivateAdmin||partyBatch||partyReplayBusy||busy||autoDetail||replayWatch)return;
 const selected=store.account;
 if(!window.confirm(files.length+t(' replays. Share match IDs, times, four-slot event tables and eligible player IDs with the private server? Only archived, opted-in players can be updated. Full files stay local.',' replays. Partilhar IDs e tempos das partidas, tabelas dos quatro jogadores e IDs elegíveis com o servidor privado? Só jogadores com histórico e Auto Sync ativo podem ser atualizados. Os ficheiros ficam no PC.')))return;
 const batch=partyBatch={selected,seenTotal:files.length,seen:new Set(),stop:false,updated:0,skipped:0,failed:[],processed:0};
 const summary=()=>batch.processed+'/'+files.length+' · '+batch.updated+t(' matches updated',' partidas atualizadas')+' · '+batch.skipped+t(' unchanged or duplicate',' sem alterações ou duplicadas')+(batch.failed.length?' · '+t('Check: ','Verificar: ')+batch.failed.slice(0,8).join(', '):'');
 partyReplayBusy=true;
 try{
  for(const file of files){
   if(batch.stop||store.account!==selected||!window.MidwayPrivateAdmin)break;
   partyReplayStatus=summary()+' · '+file.name;render();
   const outcome=await recoverPartyReplay(file,null,null,batch);
   batch.processed++;
   if(outcome==='updated')batch.updated++;
   else if(outcome==='unchanged')batch.skipped++;
   else batch.failed.push(file.name+' ('+(outcome||'busy')+')');
   partyReplayStatus=summary();render();
   if(batch.processed<files.length&&!batch.stop)await new Promise(resolve=>{const timer=setTimeout(resolve,12500);batch.wake=()=>{clearTimeout(timer);resolve()}});
  }
 }finally{
  partyBatch=null;partyReplayBusy=false;
  partyReplayStatus=(batch.stop?t('Stopped · ','Parado · '):'')+summary();
  render();
  if(batch.updated)await refreshAutoCloud();
 }
}
async function recoverPartyReplay(file,watch=null,expected=null,batch=null){
 if(!file||(partyReplayBusy&&(!batch||batch!==partyBatch))||busy||autoDetail||!privateMode||!window.MidwayPrivateAdmin)return;
 const selected=store.account;
 const report=message=>{partyReplayStatus=(batch?(batch.processed+1)+'/'+batch.seenTotal+' · ':'')+message;const node=document.getElementById('partyReplayStatus');if(node)node.textContent=partyReplayStatus};
 partyReplayBusy=true;
 try{
  if(!/\.dem$/i.test(file.name)||file.size>256*1024*1024)throw Error('file');
  report(t('Reading replay locally…','A ler o replay localmente…'));
  const packet=watch?await window.MidwayReplay.parseParty(await file.arrayBuffer(),selected):await window.MidwayReplay.parseGroup(await file.arrayBuffer());
  if(selected!==store.account)throw Error('account');
  const {matchId,start,duration}=packet;
  if(watch&&(watch!==replayWatch||watch.account!==selected||matchId!==expected))throw Error('account');
  if(batch){
   if(batch.selected!==selected||batch.stop)return 'stopped';
   if(batch.seen.has(matchId))return 'unchanged';
  }
  const preview=await cloudRequest('owner-replay',{preview:true,matchId,start,duration});
  if(!Array.isArray(preview.accounts)||!preview.accounts.length||(watch&&!preview.accounts.includes(selected)))throw Error('owner-match-unavailable');
  const players=packet.players.filter(p=>preview.accounts.includes(p.account));
  if(!players.length||(watch&&!players.some(p=>p.account===selected)))throw Error('account');
  if(!watch&&!batch&&!window.confirm('#'+matchId+' · '+players.length+' '+t('eligible player(s). Send the match event table for all four slots and eligible player IDs to the private server? Only matching Auto Sync members will be updated.','jogador(es) elegíveis. Enviar a tabela do evento dos quatro lugares e os IDs elegíveis ao servidor privado? Só os membros correspondentes com Auto Sync serão atualizados.'))){
   report(t('Cancelled. No scores sent.','Cancelado. Nenhum resultado enviado.'));return;
  }
  report(t('Checking saved history…','A verificar o histórico…'));
  if(selected!==store.account||watch&&watch!==replayWatch)throw Error('account');
  const result=await cloudRequest('owner-replay',{matchId,start,duration,players,table:packet.table});
  if(result.error||result.matchId!==matchId)throw Error(result.error||'invalid-response');
  if(batch){if(result.failed)return 'partial';batch.seen.add(matchId);return result.updated?'updated':'unchanged'}
  report('#'+matchId+' · '+result.updated+t(' updated · ',' atualizados · ')+result.unchanged+t(' unchanged · ',' sem alterações · ')+result.failed+t(' failed',' falharam'));
  if(result.updated)await refreshAutoCloud();
  return result.failed===0;
 }catch(err){
  const reasons={'owner-match-unavailable':t('Check Auto Sync and the participants’ archived match.','Confirma o Auto Sync e o histórico dos participantes.'),'conflicting-record':t('Replay conflicts with saved results. No change.','O replay contradiz o histórico. Nada alterado.'),'cloud-429':t('Rate limit. Try again later.','Limite de pedidos. Tenta mais tarde.'),'file':t('Choose an uncompressed .dem up to 256 MB.','Escolhe um .dem descomprimido até 256 MB.')};
  if(batch){if(['cloud-401','cloud-403','cloud-429'].includes(err.message))batch.stop=true;return Object.hasOwn(reasons,err.message)||/^cloud-\d+$/.test(err.message)?err.message:'invalid'}
  report(reasons[err.message]||t('Could not validate the replay or save the results. Check the match and session.','Não foi possível validar o replay ou guardar os resultados. Confirma a partida e a sessão.'));
 }finally{if(!batch){partyReplayBusy=false;render()}}
}
function render(){
 if(!['all','win','loss'].includes(filter))filter='all';
 const el=document.getElementById('steamTracker');if(!el)return;
 const p=profile(),all=p.runs||[],verified=all.filter(r=>r.source==='midway-replay'),rows=currentRows(),summary=MidwayStats.summarize(rows),m=summary.metrics;
 const pending=pendingDetails(p),detailed=all.filter(r=>r.source!=='steam-history').length;
 const compared=verified.filter(r=>['win','loss'].includes(r.steamComparison?.result)),mismatch=compared.filter(r=>r.steamComparison.result!==r.result).length;
 const heroOptions=[...new Set(all.map(r=>r.hero))].sort(),difficultyOptions=[...new Set(all.map(r=>String(r.difficulty??'unknown')))].sort((a,b)=>Number(a)-Number(b));
 el.classList.toggle('pt-empty',all.length===0);
 const known=summary.wins+summary.losses;
 const coverage=(n,total)=>n+'/'+total+' '+t('runs measured','runs medidas');
 const metrics=[['damage',m.damage],['healing',m.healing],['bossDamage',m.bossDamage],['damageTaken',m.damageTaken],['kills',m.kills],['deaths',m.deaths],['goldEarned',m.goldEarned]].filter(([,metric])=>MidwayStats.showCombat&&metric.count>0);
 const allMetrics=MidwayStats.summarize(all).metrics;
 const controls='<div class="pt-controls"><label>'+t('Hero','Herói')+'<select id="ptHero">'+option('all',t('All heroes','Todos os heróis'),heroFilter)+heroOptions.map(h=>option(h,h,heroFilter)).join('')+'</select></label><label '+(difficultyOptions.some(d=>d!=='unknown')||difficultyFilter!=='all'?'':'hidden')+'>'+t('Difficulty','Dificuldade')+'<select id="ptDifficulty">'+option('all',t('All difficulties','Todas as dificuldades'),difficultyFilter)+difficultyOptions.map(d=>option(d,d==='unknown'?t('Unknown','Desconhecida'):'D'+d,difficultyFilter)).join('')+'</select></label><label>'+t('Result','Resultado')+'<select id="steamFilter">'+option('all',t('All results','Todos os resultados'),filter)+['win','loss'].map(r=>option(r,resultLabel(r),filter)).join('')+'</select></label><label>'+t('Period','Período')+'<select id="ptPeriod">'+option('all',t('Entire event','Evento completo'),period)+[7,14,30].map(d=>option(d,t('Last ','Últimos ')+d+t(' days',' dias'),period)).join('')+'</select></label></div>';
 const historyRows=selectedDay?rows.filter(r=>localDay(r.date)===selectedDay):rows;
 const summaryText=all.length?detailed+'/'+all.length+' '+t('Steam details available','partidas com detalhes Steam'):'';
 const knownDifficulty=rows.filter(r=>r.difficulty!=null);
 const lock=busy||autoDetail?'disabled':'',connected=!!store.account&&(!!p.lastSync||all.length>0);
 const synced=all.filter(hasScorecard).length,paused=(p.metadataPausedUntil||0)>Date.now(),completeStats=all.length>0&&all.every(fullScorecard);
 const advancedAvailable=p.metadataBeta||privateMode;
 const syncCaption=autoDetail?.retrying&&!busy?t('Retry scheduled · You can keep using the Dashboard','Nova tentativa agendada · Podes continuar a usar o Dashboard'):busy||autoDetail?t('Updating your event history…','A atualizar o histórico…'):paused?t('Advanced stats temporarily paused','Estatísticas avançadas em pausa'):completeStats?t('All match details collected','Detalhes de todas as partidas recolhidos'):advancedAvailable&&all.length?all.length+t(' matches saved · ',' partidas guardadas · ')+all.filter(r=>r.result==='win'||r.result==='loss').length+t(' with results',' com resultado'):t('Your match history is saved','O histórico das partidas está guardado');
 el.innerHTML='<section class="pt-connect '+(connected&&!accountEditing?'pt-connect-compact':'')+(privateMode?' pt-connect-private':'')+'"><div class="pt-connect-title"><div><div class="eyebrow">MIDWAY OF MADNESS</div><h2>'+t('Player Dashboard','Dashboard do jogador')+'</h2><p>'+t('Your event history, in one place.','O teu histórico do evento, num só sítio.')+'</p>'+(connected&&!accountEditing?'<div class="pt-sync-caption"><span class="pt-sync-dot '+(completeStats&&!paused&&!busy&&!autoDetail?'is-ready':'')+'"></span><span>'+esc(syncCaption)+'</span></div>':'')+'</div><span class="pt-local">'+(privateMode?t('Local + cloud backup','Local + backup cloud'):t('Stored locally','Guardado localmente'))+'</span></div><div class="pt-connect-controls"><label class="pt-account-field">'+t('Steam ID or Dota Friend ID','Steam ID ou Dota Friend ID')+'<input class="pt-profile-input" id="steamAccount" inputmode="numeric" placeholder="7656119… / 123456789" value="'+esc(store.account?String(76561197960265728n+BigInt(store.account)):'')+'" '+lock+'></label><button class="primary" id="ptSaveAccount" '+lock+'>'+(autoDetail?(autoDetail.retrying&&!busy?t('Waiting…','Em espera…'):t('Syncing…','A sincronizar…')):syncEndpoint()?(privateMode?(all.length||autoState?.optedIn?t('Sync now','Sincronizar agora'):t('Start initial sync','Iniciar primeiro Sync')):connected&&!accountEditing?t('Resync','Sincronizar'):all.length?t('Sync event matches','Sincronizar partidas'):t('Import event matches','Importar partidas do evento')):t('Save ID','Guardar ID'))+'</button>'+(connected?'<button id="ptChangeAccount" '+lock+'>'+t(accountEditing?'Cancel':'Change ID',accountEditing?'Cancelar':'Mudar ID')+'</button>':'')+(autoDetail?'<button id="ptStopSync">'+t('Stop','Parar')+'</button>':'')+'</div><p class="pt-id-help">'+t('Find your 17-digit Steam ID in ','Encontra o Steam ID de 17 dígitos em ')+'<a href="https://store.steampowered.com/account/" target="_blank" rel="noopener noreferrer">'+t('Steam Account Details','Detalhes da conta Steam')+'</a>'+t(', or use your Dota Friend ID. No password or API key required.',' ou usa o Dota Friend ID. Sem password nem chave API.')+'</p>'+
 (advancedAvailable&&all.length?'<div class="pt-sync-summary"><div class="pt-sync-summary-line"><span>'+t('Matches with advanced stats','Partidas com estatísticas avançadas')+'</span><b>'+synced+' / '+all.length+'</b></div><div class="pt-sync-meter" role="progressbar" aria-label="'+t('Matches with advanced stats','Partidas com estatísticas avançadas')+'" aria-valuemin="0" aria-valuemax="'+all.length+'" aria-valuenow="'+synced+'"><i style="width:'+(synced/all.length*100)+'%"></i></div>'+(paused?'<small class="pt-sync-warning">'+esc(pauseDetails(p))+'</small>':'')+'<details class="pt-sync-diagnostics" '+(syncDiagnosticsOpen?'open':'')+'><summary>'+t('Sync details','Detalhes da sincronização')+'</summary><div class="pt-metadata-status"><small id="ptMetadataCoverage">'+synced+'/'+all.length+' · '+all.filter(fullScorecard).length+t(' complete',' completas')+' · '+t('OpenDota · protected quota','OpenDota · quota protegida')+((p.metadataPausedUntil||0)>Date.now()?' · '+t('temporarily paused','temporariamente suspenso')+' · '+esc(pauseDetails(p)):'')+(all.some(isMetadata)?' · '+all.filter(isMetadata).length+' '+t('provisional','provisórias'):'')+'</small><small>'+esc(metadataQueueSummary(all,p))+'</small>'+(MidwayStats.showCombat?'<small>'+esc(coreStats.filter(k=>allMetrics[k].count).map(k=>label(k)+': '+allMetrics[k].count+'/'+all.length).join(' · '))+'</small>':'')+(!p.metadataEnabled?'<small>'+t('Resync includes public advanced stats (provisional; HTTP may be used).','Resync inclui estatísticas públicas avançadas (provisórias; pode usar HTTP).')+'</small>':'')+'</div></details></div>':'')+
 syncProgressMarkup(all)+
 (!busy&&!autoDetail&&/^(Sync failed|Falha de sincronização|Sync stopped|Sincronização interrompida|Automatic details stopped|Detalhes automáticos interrompidos|Advanced stats .*paused|Estatísticas avançadas temporariamente suspensas|Recent match check finished|Consulta recente concluída|Recent history saved|Histórico recente guardado)/.test(status)?'<p class="notice" role="status">'+esc(status)+'</p>':'')+

 (privateMode?autoCycleCard()+'<div class="pt-cloud-line"><span id="ptCloudState" role="status">'+esc(cloudLabel())+'</span><button id="ptCloudRetry" type="button">'+t('Retry backup','Repetir backup')+'</button><small><b>'+t('Hourly Auto Sync (admin managed)','Auto Sync de hora a hora (gerido pelo administrador)')+'</b></small>'+(autoState?.source==='player-off'&&!autoState.optedIn?'<button type="button" id="ptAutoAuthorize" '+(autoPreferenceBusy?'disabled':'')+'>'+t('Authorize Auto Sync again','Autorizar Auto Sync novamente')+'</button>':'')+'<small>'+esc(autoStatusText())+'</small>'+(autoNextLabel()?'<small id="ptNextAuto">'+t('Next full cycle: ','Próximo ciclo completo: ')+esc(autoNextLabel())+' (CH)</small>':'')+'</div>':'')+
 '<span hidden id="ptDetailCount">'+detailed+'/'+all.length+'</span><p hidden id="ptStatus">'+esc(status)+'</p>'+
 (!syncEndpoint()?'<p class="notice">'+t('Online history service unavailable.','Serviço de histórico indisponível.')+'</p>':'')+
 '<details class="pt-advanced-tools" id="ptAdvanced" '+(advancedOpen?'open':'')+'><summary>'+t('Advanced tools & backups','Ferramentas avançadas e backups')+'</summary>'+recorderPanel()+(store.account?'<div class="toolbar"><button type="button" id="ptLocalSync" '+(busy||autoDetail||partyReplayBusy?'disabled':'')+'>'+t('Sync from Dota folder','Sincronizar pasta do Dota')+'</button><input id="ptLocalFiles" type="file" webkitdirectory multiple hidden><small>'+t('Select game/dota/replays · Your missing matches only','Escolhe game/dota/replays · Só as tuas partidas em falta')+'</small></div><p class="notice" id="ptLocalResults" role="status">'+esc(localReplayMessage)+'</p>':'')+partyReplayPanel()+'<p class="notice">'+t('Steam match outcomes are provisional. Resync includes available public event stats through OpenDota; HTTP metadata is provisional. Calendar uses local time.','Os resultados Steam são provisórios. Resync inclui as estatísticas públicas disponíveis através do OpenDota; a metadata HTTP é provisória. O calendário usa a hora local.')+'</p><div class="toolbar"><button id="ptSync" '+(!syncEndpoint()||busy||autoDetail?'disabled':'')+'>'+t('Refresh Steam history','Atualizar histórico Steam')+'</button><button id="ptOlder" '+(!syncEndpoint()||busy||autoDetail||!p.nextCursor?'disabled':'')+'>'+t('Load older matches','Carregar partidas antigas')+'</button><button id="ptEnrich" '+(!syncEndpoint()||busy||autoDetail||!pending.length?'disabled':'')+'>'+t('Improve match details','Melhorar detalhes das partidas')+'</button><button id="ptAutoDetails" '+(!autoDetail&&(!syncEndpoint()||busy||!pending.length)?'disabled':'')+'>'+(autoDetail?t('Stop automatic details','Parar detalhes automáticos'):t('Complete details automatically','Completar detalhes automaticamente'))+'</button></div><div class="toolbar"><button id="steamImport" '+lock+'>'+t('Import backup','Importar backup')+'</button><input id="steamFile" type="file" accept="application/json" hidden><button id="steamExport" '+(!all.length||busy||autoDetail?'disabled':'')+'>'+t('Export backup','Exportar backup')+'</button><button id="replayImport" '+lock+'>'+t('Local diagnostic: .dem','Diagnóstico local: .dem')+'</button><input id="replayFile" type="file" accept=".dem" multiple hidden><button id="ptReplayFolder" '+(busy||autoDetail||!all.length?'disabled':'')+'>'+t('Local diagnostic folder','Pasta de diagnóstico local')+'</button><input id="ptFolderFile" type="file" webkitdirectory multiple hidden></div><p class="notice">'+(all.some(isMetadata)?t('Advanced metadata scores are provisional, including HTTP transfers; replay-verified counts exclude them.','As estatísticas de metadata são provisórias, incluindo transferências HTTP; não contam como replays verificados.'):'')+'</p><p id="ptReplayCoverage" class="notice">'+verified.length+'/'+all.length+' '+t('event replays verified','replays do evento verificados')+' · '+compared.length+' '+t('Steam outcomes compared','resultados Steam comparados')+' · '+mismatch+' '+t('disagreements','divergências')+'</p><p class="notice">'+t('Up to ','Até ')+detailBatch()+t(' per batch, at least ',' por lote, pelo menos ')+detailInterval()/1000+t(' seconds between requests. Resumes automatically on return.',' segundos entre pedidos. Retoma automaticamente ao voltar.')+'</p></details></section>'+
 '<div class="pt-panel pt-analytics" id="ptEventOverview"><div class="topline"><h3>'+t('Event overview','Resumo do evento')+'</h3></div>'+controls+
 '<div class="pt-grid">'+card(summary.runs,t('Total runs','Total de runs'))+card(known?summary.wins:'—',t('Victories','Vitórias'),'',coverage(known,summary.runs))+card(known?summary.losses:'—',t('Defeats','Derrotas'),'',coverage(known,summary.runs))+card(percent(summary.winRate),t('Win rate','Taxa de vitória'),summary.unknown?t(summary.unknown+' unknown results',summary.unknown+' resultados desconhecidos'):'',coverage(known,summary.runs))+card(time(m.duration.total),t('Play time','Tempo de jogo'),'',coverage(m.duration.count,summary.runs))+card(new Set(rows.map(r=>r.hero)).size,t('Heroes played','Heróis utilizados'))+'</div></div>'+
 heroPodiums(rows)+'<div class="pt-activity-layout pt-analytics">'+activityCalendar(rows)+
 '<div class="pt-panel pt-analytics" id="ptMatchHistory"><div class="topline"><div><h3>'+t('Match history','Histórico de partidas')+'</h3><small>'+historyRows.length+' '+t('matches','partidas')+(selectedDay?' · '+esc(selectedDay):'')+'</small></div>'+(selectedDay?'<button id="ptClearDay">'+t('Show all days','Mostrar todos os dias')+'</button>':'')+'</div><div class="pt-run-list">'+historyRows.slice(0,pageSize).map(matchCard).join('')+'</div>'+(!historyRows.length?'<p class="notice">'+t('No matches for this selection.','Sem partidas nesta seleção.')+'</p>':'')+(historyRows.length>pageSize?'<button id="ptMore">'+t('Show more matches','Mostrar mais partidas')+'</button>':'')+'</div></div>'+
 '<div class="pt-performance-layout pt-analytics"><div class="pt-panel" id="ptHeroStats"><div class="topline"><div><h3>'+t('Hero performance','Desempenho por herói')+'</h3><small>'+Math.min(heroTableExpanded?Infinity:8,MidwayStats.group(rows,'hero').length)+'/'+MidwayStats.group(rows,'hero').length+' '+t('heroes shown','heróis apresentados')+'</small></div>'+(MidwayStats.group(rows,'hero').length>8?'<button id="ptExpandHeroes" aria-expanded="'+heroTableExpanded+'">'+(heroTableExpanded?t('Show less','Mostrar menos'):t('View all heroes','Ver todos os heróis'))+'</button>':'')+'</div>'+groupTable(MidwayStats.group(rows,'hero'),'hero',heroTableExpanded?Infinity:8)+'</div>'+
 (metrics.length?'<div class="pt-panel" id="ptPerformanceOverview"><div class="topline"><h3>'+t('Performance overview','Resumo de desempenho')+'</h3></div>'+performanceCards(metrics,rows.length)+'</div>':'')+'</div>'+
 (knownDifficulty.length?'<div class="pt-panel pt-analytics" id="ptDifficultyOverview"><div class="topline" title="'+knownDifficulty.length+'/'+rows.length+' '+t('matches with known difficulty','partidas com dificuldade conhecida')+'"><h3>'+t('Difficulty overview','Resumo por dificuldade')+'</h3></div>'+difficultyCards(MidwayStats.group(knownDifficulty,'difficulty'))+'</div>':'');
 if(privateMode){const welcome=welcomeMarkup(all);if(welcome)el.insertAdjacentHTML('afterbegin',welcome);document.getElementById('ptWelcomeContinue')?.addEventListener('click',()=>{welcomeDismissed=true;try{localStorage.setItem(welcomeKey,'1')}catch{}render()});}
 if(privateMode||publicPortal){const bar=document.createElement('div');bar.className='pt-private-bar';if(privateMode){const d=window.MidwayPrivateDaily;bar.textContent='Private Beta · Steam verified · '+(d?d.used+'/'+d.limit+' Resyncs today (UTC)':'15 Resyncs/day maximum');if(window.MidwayPrivateAdmin){const a=document.createElement('a');a.href='/admin';a.textContent='Admin';bar.append(a)}const f=document.createElement('form');f.method='POST';f.action='/auth/logout';const b=document.createElement('button');b.textContent='Sign out';f.append(b);bar.append(f)}else{const a=document.createElement('a');a.href=publicPortal;a.textContent='Sign in through Steam · Private Beta';bar.append(a);bar.append(' · Public planner remains available.')}el.prepend(bar)}
 const selectAccount=()=>{const id=privateMode?accountId(window.MidwayPrivateAccount):accountId(document.getElementById('steamAccount').value);const old=store.account;try{if(store.account!==id){store.account=id;heroFilter=difficultyFilter=filter='all';period='all';pageSize=20;selectedDay=calendarMonth='';openedMatches.clear();}save();accountEditing=false;return id;}catch(e){store.account=old;throw e}};
 el.appendChild(document.getElementById('ptAdvanced'));
 document.getElementById('ptChangeAccount')?.addEventListener('click',()=>{accountEditing=!accountEditing;render();if(accountEditing)document.getElementById('steamAccount')?.focus({preventScroll:true})});
 if(privateMode){const input=document.getElementById('steamAccount');if(input){input.readOnly=true;input.value=String(76561197960265728n+BigInt(window.MidwayPrivateAccount));}document.getElementById('ptChangeAccount')?.remove();}
 document.getElementById('ptSaveAccount').onclick=async()=>{try{if(syncEndpoint()&&!(await confirmManualRefresh()))return;if(busy||autoDetail||!trackerVisible())return;selectAccount();if(syncEndpoint()){beginFullSync();return}status=t('Steam ID saved. Online service unavailable.','Steam ID guardado. Serviço online indisponível.')}catch(e){status=e.message}render()};
 document.getElementById('ptCloudRetry')?.addEventListener('click',()=>void cloudSync());
 document.getElementById('ptAutoAuthorize')?.addEventListener('click',()=>void changeAutoPreference(true));
 document.getElementById('ptStopSync')?.addEventListener('click',()=>stopAutomatic(t('Sync stopped. Saved progress retained; an in-flight request may finish.','Sincronização parada. Progresso guardado; um pedido em curso pode terminar.')));
 document.getElementById('ptSync').onclick=async()=>{try{if(!(await confirmManualRefresh())||busy||autoDetail||!trackerVisible())return;selectAccount();startSync(false)}catch(e){status=e.message;render()}};
 document.getElementById('ptOlder').onclick=()=>startSync(true);
 document.getElementById('ptEnrich').onclick=()=>startSync(false,true);
 document.getElementById('ptAutoDetails')?.addEventListener('click',()=>autoDetail?stopAutomatic(t('Automatic details stopped.','Detalhes automáticos interrompidos.')):startAutomatic());
 for(const [id,set] of [['steamFilter',v=>filter=v],['ptHero',v=>heroFilter=v],['ptDifficulty',v=>difficultyFilter=v],['ptPeriod',v=>period=v]])document.getElementById(id).onchange=e=>{set(e.target.value);pageSize=20;selectedDay='';calendarMonth='';render()};
 const diagnostics=el.querySelector('.pt-sync-diagnostics');if(diagnostics)diagnostics.ontoggle=()=>{if(diagnostics.isConnected)syncDiagnosticsOpen=diagnostics.open};
 const adv=document.getElementById('ptAdvanced');adv.ontoggle=()=>{if(adv.isConnected)advancedOpen=adv.open};
 const moveMonth=delta=>{const [y,m]=calendarMonth.split('-').map(Number),d=new Date(y,m-1+delta,1);calendarMonth=localDay(d).slice(0,7);selectedDay='';pageSize=20;render()};
 document.getElementById('ptPrevMonth').onclick=()=>moveMonth(-1);
 document.getElementById('ptNextMonth').onclick=()=>moveMonth(1);
 document.getElementById('ptLatestMonth').onclick=()=>{calendarMonth=selectedDay='';pageSize=20;render()};
 for(const b of el.querySelectorAll('[data-pt-day]'))b.onclick=()=>{selectedDay=selectedDay===b.dataset.ptDay?'':b.dataset.ptDay;pageSize=20;const y=window.scrollY;render();window.scrollTo({top:y,behavior:'instant'});el.querySelector('[data-pt-day="'+b.dataset.ptDay+'"]')?.focus({preventScroll:true})};
 document.getElementById('ptExpandHeroes')?.addEventListener('click',()=>{heroTableExpanded=!heroTableExpanded;const y=window.scrollY;render();window.scrollTo({top:y,behavior:'instant'});document.getElementById('ptExpandHeroes')?.focus({preventScroll:true})});
 for(const b of el.querySelectorAll('[data-hero-sort]'))b.onclick=()=>{const k=b.dataset.heroSort;if(heroSortKey===k)heroSortDir=heroSortDir==='asc'?'desc':'asc';else{heroSortKey=k;heroSortDir=k==='key'?'asc':'desc'}const y=window.scrollY;render();window.scrollTo({top:y,behavior:'instant'});el.querySelector('[data-hero-sort="'+k+'"]')?.focus({preventScroll:true})};
 document.getElementById('ptClearDay')?.addEventListener('click',()=>{selectedDay='';pageSize=20;render()});
 for(const d of el.querySelectorAll('[data-pt-match]'))d.ontoggle=()=>{if(d.isConnected){if(d.open)openedMatches.add(d.dataset.ptMatch);else openedMatches.delete(d.dataset.ptMatch)}};

 const watcher=document.getElementById('watchReplays');if(watcher)watcher.onclick=()=>void toggleReplayWatch();
 const picker=document.getElementById('partyReplayFile');
 if(picker){const pick=document.getElementById('pickPartyReplay');pick.disabled=pick.disabled||!!replayWatch;pick.onclick=()=>picker.click();picker.onchange=()=>{const files=[...picker.files];picker.value='';void recoverSelection(files)}}
 const stopBatch=document.getElementById('stopPartyBatch');
 if(stopBatch)stopBatch.onclick=()=>{if(partyBatch){partyBatch.stop=true;partyBatch.wake?.();stopBatch.disabled=true}};
 const link=document.getElementById('linkRecorder');if(link)link.onclick=()=>void connectRecorder();
 const local=document.getElementById('ptLocalFiles');
 if(local){
  document.getElementById('ptLocalSync').onclick=()=>local.click();
  local.onchange=()=>void importReplays([...local.files],true,true);
 }
 document.getElementById('replayImport').onclick=()=>{try{selectAccount();document.getElementById('replayFile').click()}catch(e){status=e.message;render()}};
 async function importReplays(files,folderMode=false,discover=false){
  if(partyReplayBusy||busy||autoDetail||!files.length)return;
  const selected=store.account,existing=new Map((profile().runs||[]).map(r=>[r.matchId,r])),chosen=[],seen=new Set();let compressed=0,skipped=0;
  for(const file of files){
   if(folderMode){
    const m=file.name.match(/^(\d{1,20})\.dem$/i);
    if(!m){if(/\.dem\.bz2$/i.test(file.name))compressed++;else skipped++;continue;}
    const id=m[1],known=existing.get(id);
    if((discover?(known&&fullScorecard(known)):(!known||known.source==='midway-replay'))||seen.has(id)){skipped++;continue;}
    seen.add(id);chosen.push({file,expected:id});
   }else chosen.push({file,expected:null});
  }
  const skipNote=folderMode?' · '+skipped+' '+t('files skipped','ficheiros não relacionados/já verificados ignorados')+(compressed?' · '+compressed+' '+t('compressed files need extraction','ficheiros comprimidos precisam de extração'):''):'';
  if(!chosen.length){status=t('No matching unverified .dem replays in this folder.','Sem replays .dem correspondentes por verificar nesta pasta.')+skipNote;if(discover)localReplayMessage=status;render();return;}
  busy=true;let ok=0,failed=[],added=0,upgraded=0;
  status=t('Reading replays…','A ler replays…');if(discover)localReplayMessage=status;render();
  try{for(let i=0;i<chosen.length;i++){
   const {file,expected}=chosen[i];
   try{
    if(file.size>256*1024*1024)throw Error('Replay exceeds 256 MB');
    if(!window.MidwayReplay)throw Error('Replay parser unavailable');
    const x=await window.MidwayReplay.parse(await file.arrayBuffer(),selected,pct=>{const node=document.getElementById(discover?'ptLocalResults':'ptStatus');if(node)node.textContent=(i+1)+'/'+chosen.length+' · '+file.name+' · '+pct+'%'});
    if(store.account!==selected||accountId(x.accountId)!==selected||x.runs?.length!==1||x.runs[0].source!=='midway-replay'||(expected&&x.runs[0].matchId!==expected))throw Error('Replay identity mismatch');
    const before=(profile().runs||[]).find(r=>r.matchId===x.runs[0].matchId);
    ingest(x);if(!before)added++;else if(discover||before.source!=='midway-replay')upgraded++;ok++;
   }catch(err){failed.push(file.name+': '+err.message)}
  }}finally{busy=false;status=ok+'/'+chosen.length+' '+t('replays processed','replays processados')+' · '+added+' '+t('new matches','novas partidas')+' · '+upgraded+' '+t('matches upgraded','partidas enriquecidas')+skipNote+(failed.length?' · '+failed.slice(0,10).join(' | ')+(failed.length>10?' …':''):'');if(discover)localReplayMessage=status;render()}
 }
 document.getElementById('replayFile').onchange=e=>importReplays([...e.target.files]);
 document.getElementById('ptReplayFolder').onclick=()=>{try{selectAccount();document.getElementById('ptFolderFile').click()}catch(e){status=e.message;render()}};
 document.getElementById('ptFolderFile').onchange=e=>importReplays([...e.target.files],true);
 document.getElementById('steamImport').onclick=()=>document.getElementById('steamFile').click();
 document.getElementById('steamFile').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>20000000)throw Error('Backup exceeds 20 MB');const data=JSON.parse(await file.text());ingest(data);localReplayMessage=data.runs.length+t(' matches read from backup. Existing match IDs are merged.',' partidas lidas do backup. IDs repetidos são combinados.');heroFilter=difficultyFilter=filter='all';selectedDay=calendarMonth='';}catch(err){status=err.message;localReplayMessage=status}render()};
 document.getElementById('steamExport').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({schema:'midway-steam-runs-v1',accountId:store.account,...profile(),teammateProfiles:undefined,profileLookup:undefined,peerRecoveryAttempted:undefined,peerRecoverySupported:undefined},null,2)],{type:'application/json'}));a.download='midway-player-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
 document.getElementById('ptMore')?.addEventListener('click',()=>{pageSize+=20;render()});
 for(const b of el.querySelectorAll('[data-pt-delete]'))b.onclick=()=>{if(busy||autoDetail||!confirm(t('Remove this imported match from this profile?','Remover esta partida importada deste perfil?')))return;const old=profile().runs;try{profile().runs=old.filter(r=>r.matchId!==b.dataset.ptDelete);save();render()}catch(e){profile().runs=old;status=e.message;render()}};
}
let autoChecked=false;
// Explicit repair of shared scorecards, never replace local personal history.
window.midwayRecoverLeaderboard=async function(ids,onProgress,shouldStop,difficultyIds=new Set()){
 if(!privateMode||busy||autoDetail||!syncEndpoint())throw Error(t('Finish your current sync first.','Termina primeiro a sincronização atual.'));
 const account=store.account,known=new Set((profile().runs||[]).map(r=>r.matchId)),targets=[...new Set(ids)].filter(id=>known.has(id)&&/^[1-9]\d{0,15}$/.test(id)).slice(0,100);
 if(!targets.length)return {checked:0,recovered:0};
 const run=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
 let checked=0,recovered=0,reason='';busy=true;render();
 try{for(const matchId of targets){
  if(shouldStop()||document.hidden||store.account!==account){reason=t('Paused; recovered data saved.','Em pausa; dados recuperados guardados.');break}
  if(checked)await new Promise(resolve=>setTimeout(resolve,window.MidwayPrivateMetadataMode==='paid'?6000:16000));
  if(shouldStop()||document.hidden){reason=t('Paused; recovered data saved.','Em pausa; dados recuperados guardados.');break}
  const response=await fetch(syncEndpoint(),{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Midway-Run':run},body:JSON.stringify({account,metadataMatch:matchId,...(difficultyIds.has(matchId)?{}:{recovery:true})}),signal:AbortSignal.timeout(90000)});
  const x=await response.json();
  if(!response.ok){reason=x.error||t('Recovery temporarily stopped.','Recuperação temporariamente parada.');break}
  if(x.accountId!==account||x.matchId!==matchId)throw Error('Recovery response mismatch');
  if(x.privateSync){window.MidwayPrivateDaily=x.privateSync;refreshMetadataMode(x.privateSync.metadataMode,x.privateSync.metadataIntervalMs,x.privateSync.metadataBatchSize)}
  if(['metadata-paused','paid-disabled','metadata-busy','locator-pending'].includes(x.status)){reason=t('Provider or budget limit; retry later.','Limite do fornecedor ou orçamento; tenta mais tarde.');break}
  checked++;if(['decoded','archived'].includes(x.status))recovered++;
  onProgress({checked,recovered,total:targets.length});
 }return {checked,recovered,reason};
 }finally{busy=false;render()}
};
async function startSync(older,detailMode=false,session=null){
 if(busy||!syncEndpoint()||!store.account||(autoDetail&&session!==autoDetail))return;
 const account=store.account,p=profile();
 if(older&&!p.nextCursor)return;
 const pending=pendingDetails(p);if(detailMode&&!pending.length)return;
 const peerTargets=new Set(pending.filter(r=>needsPeerRecovery(r,p)).map(r=>r.matchId));
 let tried=new Set(Array.isArray(p.detailAttempted)?p.detailAttempted:[]);
 if(detailMode&&pending.every(r=>tried.has(r.matchId)))tried=new Set();
 const targets=detailMode?pending.filter(r=>session?session.remaining.has(r.matchId):!tried.has(r.matchId)).slice(0,detailBatch()).map(r=>({matchId:r.matchId,sequence:r.sequence})):[];
 if(!p.syncEnabled){if(!confirm(t('Send your Steam account ID to the history service and refresh on future visits? Only public match data is requested.','Enviar o teu ID Steam ao serviço de histórico e atualizar em visitas futuras? Apenas dados públicos são consultados.'))){status=t('Steam ID saved. History sync was not enabled.','Steam ID guardado. A sincronização não foi ativada.');render();return;}store.profiles[account]={...p,syncEnabled:true};try{save()}catch(e){store.profiles[account]=p;status=e.message;render();return}}
 busy=true;requestStartedAt=Date.now();requestTargetCount=targets.length;status=detailMode?t('Retrieving match details…','A consultar detalhes das partidas…'):t('Retrieving Steam history…','A consultar o histórico Steam…');render();
 try{
  const before=new Set((profile().runs||[]).map(r=>r.matchId));
  lastRequestAt=Date.now();if(session)checkpoint(session);
  const response=await syncFetch(syncEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(detailMode?{account,details:targets}:{account,cursor:older?p.nextCursor:null,known:[...before].slice(0,2000)}),signal:AbortSignal.timeout(90000)},session);
  const data=await response.json();if(privateMode&&data.privateSync){window.MidwayPrivateDaily=data.privateSync;refreshMetadataMode(data.privateSync.metadataMode,data.privateSync.metadataIntervalMs,data.privateSync.metadataBatchSize);}if(!response.ok){const e=Error(data.error||'History sync failed');
   e.issue=data.reason==='http-429'?'steam':response.status===429?'local':data.reason==='timeout'?'timeout':data.stage?'provider':'service';
   e.retryable=[429,502,503,504].includes(response.status)&&!/^Daily Resync|^Wait five minutes/.test(data.error||'');throw e;}
  if(accountId(data.accountId)!==account||store.account!==account)throw Error('History account mismatch');
  if(detailMode){
   if(data.mode!=='details'||!Array.isArray(data.attempted)||!Array.isArray(data.runs)||!data.attempted.every(id=>targets.some(t=>t.matchId===id))||!data.runs.every(r=>r.source==='steam-sequence'&&targets.some(t=>t.matchId===r.matchId&&t.sequence===r.sequence)))throw Error(t('Detail service not ready or unexpected response.','Serviço de detalhes indisponível ou resposta inesperada.'));
   const retryId=typeof data.retryable==='string'&&targets.some(t=>t.matchId===data.retryable)?data.retryable:null;
   const failed=data.warnings?.some(w=>String(w).startsWith('Detail lookup failed'));
   const completed=data.attempted.filter(id=>id!==retryId&&!(failed&&!retryId&&id===data.attempted.at(-1)));
   ingest(data,false);const current=profile(),old=current.detailAttempted,oldPeer=current.peerRecoveryAttempted;current.peerRecoveryAttempted=[...new Set([...(oldPeer||[]),...completed.filter(id=>peerTargets.has(id))])].slice(0,10000);current.detailAttempted=[...new Set([...tried,...completed])].filter(id=>pendingDetails(current).some(r=>r.matchId===id));try{save()}catch(e){current.detailAttempted=old;current.peerRecoveryAttempted=oldPeer;throw e}
   status=data.runs.length+' '+t('matches enriched','partidas enriquecidas')+(data.warnings?.length?' · '+data.warnings.join(' | '):'');return {attempted:completed,failed,retryable:!!(retryId||failed)};
  }
  ingest(data,true,older||!!session?.full);const newCount=data.runs.filter(r=>!before.has(r.matchId)).length;
  status=newCount+' '+t('new Steam matches · partial coverage','novas partidas Steam · cobertura parcial')+(data.warnings?.length?' · '+data.warnings.join(' | '):'');return {nextCursor:profile().nextCursor,newIds:data.runs.filter(r=>!before.has(r.matchId)).map(r=>r.matchId)};
 }catch(e){status=t('Sync failed: ','Falha de sincronização: ')+e.message;if(e.retryable||['TimeoutError','AbortError','TypeError'].includes(e.name))return {retryable:true,issue:e.issue||(e.name==='TimeoutError'?'timeout':'connection'),attempted:[]};}
 finally{busy=false;requestStartedAt=0;requestTargetCount=0;render()}
}
window.midwayRenderSteamTracker=()=>{render();if(!autoChecked&&document.getElementById('steamTracker')){autoChecked=true;if(restoreAutomatic())return;if(privateMode||publicPortal)return;const p=profile();if(syncEndpoint()&&store.account&&p.syncEnabled&&(!p.lastSync||Date.now()-Date.parse(p.lastSync)>900000)){if(p.fullSyncEnabled)beginFullSync(false);else startSync(false)}}else resumeAutomatic();};

function refreshWhenVisible(){if(privateMode){const p=profile();if(cloudReady&&trackerVisible()&&Date.now()-autoLastRead>=(autoState?.cycle?10000:autoState?.enabled&&autoState?.optedIn&&autoState?.activeWindow?30000:300000))void refreshAutoCloud();if(cloudDirty&&!cloudBusy&&cloudTimer===null)queueCloud();return}if(publicPortal)return;const p=profile();if(!document.hidden&&trackerVisible()&&!busy&&!autoDetail&&syncEndpoint()&&store.account&&p.syncEnabled&&(!p.lastSync||Date.now()-Date.parse(p.lastSync)>900000))startSync(false)}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseAutomatic();else {resumeAutomatic();refreshWhenVisible()}});
setInterval(refreshWhenVisible,10000);
setInterval(()=>{const node=document.getElementById('ptSyncTiming');if(node)node.textContent=syncTiming()},1000);
document.getElementById('midwayLanguage')?.addEventListener('change',()=>setTimeout(render,0));
window.midwayRenderSteamTracker();
if(privateMode)queueCloud();
})();
