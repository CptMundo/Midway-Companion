(()=>{
const key='midway-steam-tracker-v1';let store={account:'',profiles:{}},status='',busy=false,filter='all';
try{const x=JSON.parse(localStorage.getItem(key));if(x&&typeof x.profiles==='object')store=x}catch{}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pt=()=>document.documentElement.lang==='pt-PT';
const t=(en,p)=>pt()?p:en;
function accountId(input){let s=String(input??'').trim();const p=s.match(/^https:\/\/steamcommunity\.com\/profiles\/(\d+)\/?$/i);if(p)s=p[1];if(!/^\d{1,20}$/.test(s))throw Error(t('Invalid SteamID64 or account ID.','SteamID64 ou account ID inválido.'));let n=BigInt(s),o=76561197960265728n;if(n>=o)n-=o;if(n<1n||n>=4294967295n)throw Error('Invalid account ID');return n.toString()}
const profile=()=>store.profiles[store.account]||{runs:[],nextCursor:null};
const local=()=>location.hostname==='127.0.0.1'&&location.protocol==='http:';
function save(){localStorage.setItem(key,JSON.stringify(store))}
function validRun(r){return r&&/^\d{1,20}$/.test(r.matchId)&&((r.source==='steam-sequence'&&r.classification==='event-19-lobby-12-four-player')||(r.source==='midway-replay'&&r.classification==='dark-carnival-metadata'))&&typeof r.hero==='string'&&['win','loss','unknown'].includes(r.result)&&Number.isFinite(Date.parse(r.date))&&Array.isArray(r.itemIds)&&r.itemIds.every(Number.isSafeInteger)}
function ingest(x){
 if(x?.schema!=='midway-steam-runs-v1'||!Array.isArray(x.runs)||!x.runs.every(validRun))throw Error(t('Invalid tracker file.','Ficheiro do tracker inválido.'));
 const account=accountId(x.accountId);if(store.account&&store.account!==account&&!confirm(t('Switch tracker to this Steam account?','Mudar tracker para esta conta Steam?')))return;
 const p=store.profiles[account]||{runs:[]};const map=new Map(p.runs.map(r=>[r.matchId,r]));let count=0;
 for(const r of x.runs){if(!map.has(r.matchId))count++;if(map.get(r.matchId)?.source!=='midway-replay'||r.source==='midway-replay')map.set(r.matchId,r);}
 store.account=account;store.profiles[account]={runs:[...map.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)),nextCursor:x.coverage?.startsWith('confirmed single replay')?p.nextCursor??null:typeof x.nextCursor==='string'?x.nextCursor:null,checkedAt:x.checkedAt,warnings:Array.isArray(x.warnings)?x.warnings.map(String).slice(0,30):[],coverage:x.coverage||'partial'};
 save();status=t('New candidate runs: ','Novas runs candidatas: ')+count;
}
async function sync(older){
 if(busy)return;try{
  const a=accountId(document.getElementById('steamAccount').value);store.account=a;save();busy=true;status=t('Contacting Steam…','A contactar Steam…');render();
  const p=profile();const res=await fetch('/api/steam-sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:a,cursor:older?p.nextCursor:null,known:p.runs.map(r=>r.matchId)})});
  const data=await res.json();if(!res.ok)throw Error(data.error||'Sync failed');ingest(data);
 }catch(e){status=e.message}finally{busy=false;render()}
}
function replayDetails(r){
 const stats=r.stats||{},items=Array.isArray(r.items)?r.items:[],rounds=Array.isArray(r.rounds)?r.rounds:[];
 const displayId=id=>String(id).replace(/^item_dark_carnival_relic_/,'').replace(/^item_dark_carnival_affix_/,'').replace(/^item_/,'').replace(/_/g,' ');
 const souvenirName=id=>{const k=String(id).replace(/^item_dark_carnival_relic_/,'');return typeof V18_DATA!=='undefined'?V18_DATA.find(x=>x.id===k)?.name||displayId(id):displayId(id)};
 return '<p class="notice">Replay verified · D'+esc(r.difficulty??'?')+' · '+esc(stats.roundsPlayed??'—')+' rounds</p><div class="v16metrics">'+[['Damage',stats.damage],['Healing',stats.healing],['Boss damage',stats.bossDamage],['Kills',stats.kills],['Gold',stats.goldEarned]].map(([k,v])=>'<div><b>'+esc(v==null?'—':Number(v).toLocaleString())+'</b><small>'+k+'</small></div>').join('')+'</div><details><summary>Final build · '+items.length+' items / souvenirs</summary>'+items.map(i=>'<p><b>'+esc(i.souvenir?souvenirName(i.id):displayId(i.id))+'</b>'+((i.augments||[]).map(a=>'<br><small>'+esc(displayId(a.id))+' · Lv '+esc(a.level??'?')+'</small>').join(''))+'</p>').join('')+'</details><details><summary>Round history</summary>'+rounds.map(x=>'<p>'+esc(x.round)+' · '+esc(displayId(x.encounter))+' · '+esc(x.stars>=0?x.stars+'/'+x.maxStars:'—')+'</p>').join('')+'</details>';
}
function render(){
 const el=document.getElementById('steamTracker');if(!el)return;
 const p=profile(),rows=p.runs||[],known=rows.filter(r=>r.result!=='unknown'),wins=known.filter(r=>r.result==='win').length,losses=known.length-wins;
 const totals=Object.entries(rows.reduce((a,r)=>(a[r.hero]=(a[r.hero]||0)+1,a),{})).sort((a,b)=>b[1]-a[1]);
 const verified=rows.filter(r=>r.source==='midway-replay');
 const visible=rows.filter(r=>filter==='all'||r.result===filter);
 el.innerHTML='<div class="topline"><h2>Steam Run Tracker</h2><small>'+t('Replay verified + experimental Steam sync','Replays verificados + Steam experimental')+'</small></div>'+
 '<p class="notice">'+t('Steam event records are filtered by mode, lobby, date, squad size and account. Complete history and exact event identity are not guaranteed. Difficulty, souvenirs and augments are not returned by this API.','Os registos Steam são filtrados por modo, lobby, data, equipa e conta. O histórico completo e a identidade exata do evento não são garantidos. A API não fornece dificuldade, souvenirs ou augments.')+'</p>'+
 '<p class="notice">'+t('Import a downloaded .dem replay for exact event statistics. The file is parsed locally and never uploaded.','Importa um replay .dem para obter os resultados exatos. O ficheiro é lido localmente e nunca enviado.')+'</p><div class="toolbar"><input class="search" id="steamAccount" placeholder="SteamID64 / Dota account ID" value="'+esc(store.account)+'"><button id="steamSync" '+(!local()||busy?'disabled':'')+'>'+t('Sync latest','Sincronizar recentes')+'</button><button id="steamOlder" '+(!local()||busy||!p.nextCursor?'disabled':'')+'>'+t('Load older','Carregar antigas')+'</button><button class="primary" id="replayImport" '+(busy?'disabled':'')+'>'+t('Import replay (.dem)','Importar replay (.dem)')+'</button><input id="replayFile" type="file" accept=".dem" hidden><button id="steamImport">'+t('Import Steam sync file','Importar ficheiro Steam')+'</button><input id="steamFile" type="file" accept="application/json" hidden><button id="steamExport" '+(!rows.length?'disabled':'')+'>'+t('Export Steam runs','Exportar runs Steam')+'</button></div>'+
 (!local()?'<p class="notice">'+t('GitHub Pages cannot hold the Steam API key. Use the local sync bridge or import its JSON; hosted automatic sync is not configured.','GitHub Pages não pode guardar a chave Steam. Usa a integração local ou importa o JSON; a sincronização online ainda não está configurada.')+'</p>':'')+
 '<p role="status" class="notice">'+esc(status)+(p.checkedAt?' · '+esc(p.checkedAt):'')+'</p>'+
 '<div class="v16metrics">'+[[rows.length,t('Tracked runs','Runs registadas')],[verified.length,t('Replay verified','Replays verificados')],[wins,t('Wins','Vitórias')],[losses,t('Losses','Derrotas')],[known.length?Math.round(wins/known.length*100)+'%':'—',t('Win flag rate','Taxa de vitórias registadas')]].map(([v,k])=>'<div><b>'+esc(v)+'</b><small>'+k+'</small></div>').join('')+'</div>'+
 (totals.length?'<p class="notice">'+t('Most played: ','Mais jogado: ')+esc(totals[0][0])+' · '+totals[0][1]+'</p>':'')+
 '<div class="toolbar"><select id="steamFilter"><option value="all">'+t('All results','Todos os resultados')+'</option><option value="win">'+t('Wins','Vitórias')+'</option><option value="loss">'+t('Losses','Derrotas')+'</option><option value="unknown">'+t('Unknown','Desconhecido')+'</option></select></div>'+
 '<div class="v16history">'+visible.map(r=>'<article class="v16card '+(r.result==='win'?'run-win':r.result==='loss'?'run-loss':'run-unknown')+'"><h3>'+esc(r.hero)+'</h3><small>'+esc(new Date(r.date).toLocaleString())+' · '+esc(r.result)+' · '+(r.duration!=null?Math.round(r.duration/60)+' min':'—')+'</small><p>Match ID: '+esc(r.matchId)+'</p><small>'+t('Deaths','Mortes')+': '+esc(r.deaths??'—')+' · '+t('Item IDs','IDs dos itens')+': '+esc(r.itemIds.join(', ')||'—')+'</small>'+(r.source==='midway-replay'?replayDetails(r):'<p class="notice">'+t('Difficulty and souvenir data unavailable.','Dificuldade e souvenirs indisponíveis.')+'</p>')+'</article>').join('')+'</div>'+
 (p.warnings?.length?'<details><summary>'+t('Sync warnings','Avisos da sincronização')+'</summary>'+p.warnings.map(w=>'<p>'+esc(w)+'</p>').join('')+'</details>':'')+
 '<p class="notice">'+t('Steam candidates are separate from manually recorded runs to avoid double-counting. No achievements or collection entries are inferred.','As candidatas Steam estão separadas das runs manuais para evitar contagens duplicadas. Não são inferidos achievements ou coleção.')+'</p>';
 document.getElementById('steamFilter').value=filter;document.getElementById('steamFilter').onchange=e=>{filter=e.target.value;render()};
 document.getElementById('steamSync').onclick=()=>sync(false);document.getElementById('steamOlder').onclick=()=>sync(true);
 document.getElementById('replayImport').onclick=()=>{try{const id=accountId(document.getElementById('steamAccount').value);store.account=id;save();document.getElementById('replayFile').click()}catch(e){status=e.message;render()}};
 document.getElementById('replayFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;busy=true;status=t('Reading replay…','A ler replay…');render();try{if(file.size>256*1024*1024)throw Error('Replay exceeds 256 MB');if(!window.MidwayReplay)throw Error('Replay parser unavailable');const x=await window.MidwayReplay.parse(await file.arrayBuffer(),store.account);ingest(x)}catch(err){status=err.message}finally{busy=false;render()}};
 document.getElementById('steamImport').onclick=()=>document.getElementById('steamFile').click();
 document.getElementById('steamFile').onchange=async e=>{try{if(e.target.files[0].size>5000000)throw Error('File too large');ingest(JSON.parse(await e.target.files[0].text()))}catch(err){status=err.message}render()};
 document.getElementById('steamExport').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({schema:'midway-steam-runs-v1',accountId:store.account,...profile()},null,2)],{type:'application/json'}));a.download='midway-steam-runs.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
}
window.midwayRenderSteamTracker=render;
document.getElementById('midwayLanguage')?.addEventListener('change',()=>setTimeout(render,0));
render();
})();
