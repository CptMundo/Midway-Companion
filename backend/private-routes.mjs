import {validMetadataId} from './metadata.mjs';
import {validToken,validAccount,steamLogin} from './private-auth.mjs';
const PUBLIC='https://cptmundo.github.io/Midway-Companion/';
const SESSION='__Host-midway_session',STATE='__Host-midway_state';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SEC={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Strict-Transport-Security':'max-age=31536000','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Cross-Origin-Opener-Policy':'same-origin'};
const STRICT="default-src 'none'; style-src 'unsafe-inline'; img-src https://steamcommunity.com https://community.cloudflare.steamstatic.com; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const APP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self'; font-src 'self' data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const HANDLERS=["retryIcon(this)","this.style.visibility='hidden'","this.replaceWith(Object.assign(document.createElement('span'),{className:'souv-icon souv-placeholder',textContent:document.documentElement.lang==='pt-PT'?'Sem ícone':'No icon'}))"];
export async function appCSP(html){const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)].map(m=>m[1].replace(/\r\n?/g,'\n'));if(scripts.length!==2)throw Error('asset-script-mismatch');const hashes=await Promise.all([...scripts,...HANDLERS].map(async s=>"'sha256-"+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))))+"'"));return APP.replace("script-src 'self'","script-src 'self' 'unsafe-hashes' "+hashes.join(' '))}
const cookie=(name,value,age)=>name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
function readCookie(req,name){const a=(req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));const v=a.length===1?a[0].slice(name.length+1):'';return validToken(v)?v:''}
export const sessionToken=req=>readCookie(req,SESSION);
export const privateOrigin=env=>{try{const u=new URL(env.PRIVATE_ORIGIN);return u.protocol==='https:'&&u.origin===env.PRIVATE_ORIGIN&&!u.username&&!u.password&&u.hostname.endsWith('.workers.dev')?u.origin:null}catch{return null}};
export async function privateRPC(env,op,data={}){
 if(!env.FREE_METADATA)throw Error('private-storage-unavailable');
 const stub=env.FREE_METADATA.get(env.FREE_METADATA.idFromName('free-metadata-v1'));
 const r=await stub.fetch('https://metadata.internal/private/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!r.ok)throw Error('private-storage-unavailable');return r.json();
}
const headers=(type,csp=STRICT,referrer='no-referrer')=>new Headers({...SEC,'Referrer-Policy':referrer,'Content-Type':type,'Content-Security-Policy':csp});
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:headers('application/json; charset=utf-8')});
const redirect=(to,cookies=[])=>{const h=headers('text/plain; charset=utf-8');h.set('Location',to);for(const c of cookies)h.append('Set-Cookie',c);return new Response(null,{status:303,headers:h})};
const layout=(title,body,status=200,referrer='no-referrer')=>new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>body{background:#14121d;color:#f2eef9;font:16px system-ui;max-width:1120px;margin:32px auto;padding:0 18px}a{color:#c7b5ff}section{background:#201c2c;border:1px solid #453d57;border-radius:14px;padding:18px;margin:12px 0}button,input,select{font:inherit;padding:9px;border:1px solid #595168;border-radius:8px;background:#292436;color:#fff}button{cursor:pointer}label{display:inline-grid;gap:4px;margin:5px}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:9px;border-bottom:1px solid #453d57}small{color:#bcb3d0}progress{width:100%;accent-color:#9170dc}.row{display:flex;gap:12px;flex-wrap:wrap;align-items:center}.primary{display:inline-block;padding:12px 18px;background:#7054ae;border-radius:8px;color:white;text-decoration:none}form{margin:8px 0}.warn{color:#eac281}.eyebrow{color:#e6ba83;letter-spacing:.18em;font-size:11px;font-weight:700;text-transform:uppercase}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:10px;margin:16px 0}.metric{background:#181623;border:1px solid #39324c;border-radius:10px;padding:14px;display:grid;gap:8px}.metric strong{font-size:24px;color:#f3e1ca}.muted{color:#bcb3d0}.ok{color:#9ce1bb}button.primary{border:1px solid #8066c5}.table-wrap{overflow:auto}.controls{display:flex;flex-wrap:wrap;gap:12px;align-items:end}.controls label{margin:0}.controls button{margin-bottom:0}.notice{border-left:3px solid #aa92ef;padding:10px 12px;background:#181623;border-radius:6px}h1{margin:.3em 0 .6em}h2{margin:0 0 12px;font-size:19px}progress{height:12px}button:disabled{opacity:.5;cursor:not-allowed}@media(max-width:600px){body{margin:20px auto;padding:0 12px}.controls label{width:100%}.controls input:not([type=checkbox]){width:100%;box-sizing:border-box}td,th{padding:7px;font-size:13px}}</style><main><div class="eyebrow">Dota 2 · Midway Companion</div><h1>'+esc(title)+'</h1>'+body+'</main></html>',{status,headers:headers('text/html; charset=utf-8',STRICT,referrer)});
const login=(message='',status=200)=>layout('Midway Companion · Private Beta','<section><p>Private sync for invited players only.</p>'+(message?'<p class="warn">'+esc(message)+'</p>':'')+'<a class="primary" href="/auth/start">Sign in through Steam</a><p><small>You will be redirected to steamcommunity.com. Never enter your Steam password or Steam Guard code on Midway Companion. We receive only your verified public Steam ID.</small></p></section><a href="'+PUBLIC+'">Public planner &amp; library</a>',status);
const ASSETS=new Set(['index.html','favicon.svg','v20.css','quality.js','language.js','replay-parser.js','player-stats.js','history-config.js','tracker.js','party-core.js','party.js','augment-data.js','augments.js','souvenirs.json']);
function adminPage(info,d,test=null){
 const money=n=>(n/10000).toFixed(2)+' CHF';
 const rows=d.members.map(m=>'<tr><td>'+esc(m.label)+'<br><small>'+esc(m.account)+'</small></td><td>'+m.syncs+'/'+m.daily+'</td><td>'+m.calls+'</td><td>'+(m.admin?'Owner':'<form method="post" action="/admin"><input type="hidden" name="action" value="remove"><input type="hidden" name="account" value="'+esc(m.account)+'"><button>Remove</button></form>')+'</td></tr>').join('');
 const auto=d.auto||{enabled:false,players:[],totals:{},limit:510};const at=n=>n?new Date(n).toLocaleString('en-GB',{timeZone:'Europe/Zurich'}):'—';
 const pause=until=>until>Date.now()?'Paused until '+new Date(until).toISOString().replace('T',' ').slice(0,16)+' UTC':'No provider cooldown recorded';
 const diagnosticLabels={'invalid-key-format':'OpenDota rejected the API key format. Check the Cloudflare secret for extra characters.','key-invalid-or-revoked':'OpenDota does not recognize this API key or it was revoked. Check the API dashboard.','unclassified-http-400':'OpenDota rejected the request (HTTP 400); no recognized authentication message.'};
 const testMessage=test?'<div class="notice"><strong>Test result: '+esc(test.status)+'</strong><p>'+esc(test.reason||'')+(test.retryAt?' · Retry after '+esc(new Date(test.retryAt).toISOString()):'')+'</p>'+(test.providerDiagnostic?'<p>'+esc(diagnosticLabels[test.providerDiagnostic]||'Unrecognized provider error')+'</p>':'')+'<p>Authentication: '+esc(test.authMethod||'bearer')+'</p><p>Paid requests dispatched: '+esc(test.paidRequests||0)+(test.cached?' · Cache hit; does not verify the paid provider.':'')+'</p><small>'+(test.status==='auth-probe-accepted'?'OpenDota accepted the query authentication request. No scorecard was requested or verified.':test.status==='decoded'?'Scorecard retrieved; metadata remains provisional.':test.status==='locator-requested'||test.status==='locator-pending'?'Replay locator pending. This is not a completed scorecard.':'No completed scorecard verified.')+'</small></div>':'';
 return layout('Admin Control Center',
 '<p><a href="/app/">← Back to Companion</a> · <span class="ok">Steam verified · Owner</span></p>'+
 '<section><h2>Automatic Sync Engine</h2><div class="metrics"><div class="metric"><small>Engine</small><strong>'+(auto.enabled?'Enabled':'Disabled')+'</strong><small>11:00–03:00 · Swiss time</small></div><div class="metric"><small>Players opted in</small><strong>'+auto.players.filter(p=>p.enabled).length+'/'+d.members.length+'</strong></div><div class="metric"><small>Unique matches seen today (UTC)</small><strong>'+(auto.totals.matches||0)+'</strong></div><div class="metric"><small>Steam requests today (UTC)</small><strong>'+(auto.totals.calls||0)+' / '+auto.limit+'</strong></div><div class="metric"><small>Duplicate detail requests avoided</small><strong>'+(auto.totals.reused||0)+'</strong></div></div><p>Last cycle: '+esc(at(auto.lastAt))+' · '+esc(auto.lastStatus||'never')+' · Next scheduled slot: '+esc(at(auto.nextAt))+'</p><form method="post" action="/admin"><input type="hidden" name="action" value="auto-settings"><label><span>Enable hourly Steam sync</span><input type="checkbox" name="enabled" value="yes" '+(auto.enabled?'checked':'')+'></label><button class="primary">Save engine settings</button></form><small>No automatic OpenDota requests. Players opt in on their Dashboard. Manual Resync quota is unchanged.</small><div class="table-wrap"><table><thead><tr><th>Player</th><th>Auto Sync</th><th>Last check (Swiss time)</th><th>Status</th></tr></thead><tbody>'+d.members.map(m=>{const p=auto.players.find(p=>p.account===m.account);return '<tr><td>'+esc(m.label)+'</td><td>'+(p?.enabled?'On':'Off')+'</td><td>'+esc(at(p?.last_at))+'</td><td>'+esc(p?.status||'never')+'</td></tr>'}).join('')+'</tbody></table></div></section>'+
 '<section><h2>Budget protection</h2><div class="metrics"><div class="metric"><small>Estimated spend</small><strong>'+money(d.used)+'</strong><small>of '+money(d.cap)+'</small></div><div class="metric"><small>Reserved paid calls</small><strong>'+d.used+' / '+d.cap+'</strong><small>Rolling 32 UTC dates</small></div><div class="metric"><small>Paid access</small><strong class="'+(d.enabled?'warn':'ok')+'">'+(d.enabled?'Enabled':'Disabled')+'</strong><small>Key '+(d.keyConfigured?'configured':'not configured')+'</small></div><div class="metric"><small>Cache hits</small><strong>'+d.cacheHits+'</strong></div></div><progress max="'+d.cap+'" value="'+Math.min(d.used,d.cap)+'"></progress>'+
 '<form method="post" action="/admin" class="controls"><input type="hidden" name="action" value="settings"><label>Maximum paid calls (1–45000)<input name="cap" type="number" min="1" max="45000" required value="'+d.cap+'"></label><label><span>Enable paid OpenDota</span><input type="checkbox" name="enabled" value="yes" '+(d.enabled?'checked':'')+' '+(!d.keyConfigured?'disabled':'')+'></label><button class="primary">Save protection</button></form><small>45,000 calls ≈ CHF 4.50 at the quoted price. Internal request cap, not a contractual billing ceiling. Failed requests count; taxes, prices and exchange rates may affect the invoice.</small>'+
 (d.enabled?'<form method="post" action="/admin"><input type="hidden" name="action" value="settings"><input type="hidden" name="cap" value="'+d.cap+'"><button>Disable paid access now</button></form>':'')+'</section>'+
 '<section><h2>Provider status &amp; single-match test</h2><div class="metrics"><div class="metric"><small>Free OpenDota</small><span>'+esc(pause(d.freePausedUntil))+'</span></div><div class="metric"><small>Paid OpenDota</small><span>'+esc(pause(d.paidPausedUntil))+'</span></div></div><p class="muted">Test a single match belonging to your verified account. Uses one daily Resync, the same five-minute cooldown and the existing paid-call cap; it does not start a bulk sync or change settings. Stop any active sync before testing.</p><form class="controls" method="post" action="/admin"><input type="hidden" name="action" value="test"><label>Match ID<input name="matchId" inputmode="numeric" pattern="[1-9][0-9]{0,15}" maxlength="16" required></label><label>Authentication<select name="authMethod"><option value="bearer">Bearer · scorecard test</option><option value="query">Query parameter · one GET only</option></select></label><button class="primary" '+(!d.enabled?'disabled':'')+'>Test API · one match</button></form><small>'+(!d.enabled?'Configure a key and explicitly enable paid access first.':'Only this match is queried. Requests may be billable; cache hits cost no upstream calls. Query authentication is a one-request diagnostic only; credentials in URLs may be recorded by infrastructure. Prefer Bearer.')+'</small>'+testMessage+'</section>'+
 '<section><h2>Users · '+d.members.length+'/10</h2><div class="table-wrap"><table><thead><tr><th>Player</th><th>Resyncs today (UTC)</th><th>Paid calls (rolling)</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div><form method="post" action="/admin" class="controls"><input type="hidden" name="action" value="add"><label>Dota Friend ID<input name="account" inputmode="numeric" pattern="[0-9]{1,10}" required></label><label>Name<input name="label" maxlength="40" required></label><label>Daily Resyncs<input name="daily" type="number" min="1" max="15" value="15" required></label><button class="primary">Add / update</button></form><small>Only verified Steam accounts on this list may synchronize. Removing a player revokes access and the active session.</small></section><form method="post" action="/auth/logout"><button>Sign out</button></form>',200,'same-origin');
}
export async function privateRoute(request,env,profileProvider){
 const u=new URL(request.url),origin=privateOrigin(env),path=u.pathname;
 if(!origin||u.origin!==origin||env.PRIVATE_BETA!=='1')return json({error:'Private beta unavailable'},503);
 const token=sessionToken(request);
 try{
  if(path==='/auth/start'&&request.method==='GET'){
   const ip=request.headers.get('CF-Connecting-IP');if(!ip||!env.SYNC_LIMITER||(await env.SYNC_LIMITER.limit({key:'login:'+ip})).success!==true)return login('Too many login attempts. Try again later.',429);
   const {state}=await privateRPC(env,'challenge');return redirect(steamLogin(origin,state),[cookie(STATE,state,300)]);
  }
  if(path==='/auth/callback'&&request.method==='GET'){
   const state=readCookie(request,STATE),q=u.searchParams.get('state');
   if(!state||state!==q)return login('Login expired or invalid. Start again.',400);
   const r=await privateRPC(env,'complete',{state,query:u.search.slice(1),origin});
   return r.token?redirect('/app/',[cookie(STATE,'',0),cookie(SESSION,r.token,43200)]):redirect('/login?denied=1',[cookie(STATE,'',0),cookie(SESSION,'',0)]);
  }
  if(path==='/'||path==='/login'){if(request.method!=='GET')return json({error:'Method not allowed'},405);const m=await privateRPC(env,'info',{token});return m.member?redirect('/app/'):login(u.searchParams.has('denied')?'This Steam account is not authorized.':'')}
  // All session mutations require same-origin POST, not a third-party form.
  if(request.method==='POST'&&request.headers.get('Origin')!==origin)return json({error:'Origin not allowed'},403);
  if(path==='/auth/logout'&&request.method==='POST'){await privateRPC(env,'logout',{token});return redirect('/login',[cookie(SESSION,'',0),cookie(STATE,'',0)])}
  const {member}=await privateRPC(env,'info',{token});
  if(!member)return path.startsWith('/app/')||path==='/admin'?redirect('/login'):json({error:'Sign in required'},401);
  if(path==='/api/me'){
   if(request.method!=='POST')return json({error:'Method not allowed'},405);
   const ip=request.headers.get('CF-Connecting-IP');
   if(!ip||!env.SYNC_LIMITER||!env.GLOBAL_LIMITER||!env.STEAM_API_KEY||!profileProvider)return json({error:'Profile unavailable'},503);
   const checks=await Promise.all([env.SYNC_LIMITER.limit({key:'identity-ip:'+ip}),env.SYNC_LIMITER.limit({key:'identity-account:'+member.account}),env.GLOBAL_LIMITER.limit({key:'all'})]);
   if(checks.some(x=>!x.success))return json({error:'Profile rate limit'},429);
   try{
    const profiles=await profileProvider([member.account],env.STEAM_API_KEY);
    const p=profiles.find(p=>p.id===member.account&&typeof p.name==='string'&&p.name.trim());
    return json({account:member.account,name:p?.name??null,avatar:p?.avatar??null});
   }catch{return json({error:'Profile unavailable'},502)}
  }
  if(['/api/cloud-save','/api/cloud-restore','/api/party-activity','/api/auto-preference','/api/auto-delta'].includes(path)){
   if(request.method!=='POST'||!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Use JSON POST'},405);
   const ip=request.headers.get('CF-Connecting-IP'),limiter=env.PAID_METADATA_LIMITER||env.METADATA_LIMITER;
   if(!ip||!limiter)return json({error:'Storage protection unavailable'},503);
   const checks=await Promise.all([limiter.limit({key:'cloud-ip:'+ip}),limiter.limit({key:'cloud-account:'+member.account})]);
   if(checks.some(x=>!x.success))return json({error:'Storage rate limit'},429);
   const reader=request.body?.getReader();if(!reader)return json({error:'Invalid request'},400);
   let bytes=0,raw='';const decoder=new TextDecoder();
   try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>1048576)return json({error:'Backup batch too large'},413);raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{try{await reader.cancel()}catch{}reader.releaseLock()}
   let data;try{data=JSON.parse(raw)}catch{return json({error:'Invalid request'},400)}
   if(!data||typeof data!=='object'||Array.isArray(data)||Object.hasOwn(data,'account')||Object.hasOwn(data,'token'))return json({error:'Invalid request'},400);
   return json(await privateRPC(env,path.slice(5),{token,...(path==='/api/cloud-save'?{runs:data.runs}:path==='/api/auto-preference'?{enabled:data.enabled}:path==='/api/auto-delta'?{after:data.after??0}:{after:data.after??''})}));
  }
  if(path==='/api/party-compare'){
   if(request.method!=='POST')return json({error:'Method not allowed'},405);
   if(!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Invalid request'},400);
   const ip=request.headers.get('CF-Connecting-IP'),limiter=env.PAID_METADATA_LIMITER||env.METADATA_LIMITER;
   if(!ip||!limiter||!env.GLOBAL_LIMITER)return json({error:'Comparison protection unavailable'},503);
   const checks=await Promise.all([limiter.limit({key:'party-ip:'+ip}),limiter.limit({key:'party-account:'+member.account}),env.GLOBAL_LIMITER.limit({key:'all'})]);
   if(checks.some(x=>!x.success))return json({error:'Comparison rate limit'},429);
   const reader=request.body?.getReader();if(!reader)return json({error:'Invalid request'},400);
   let size=0,raw='';const decoder=new TextDecoder();
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096)return json({error:'Invalid request'},400);raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{try{await reader.cancel()}catch{}reader.releaseLock()}
   let data;try{data=JSON.parse(raw)}catch{return json({error:'Invalid request'},400)}
   if(!data||!Array.isArray(data.players)||(data.group===true?(data.players.length<2||data.players.length>10||!data.players.includes(member.account)):data.players.length!==2)||!data.players.every(validAccount)||new Set(data.players).size!==data.players.length||!Array.isArray(data.matches)||!data.matches.length||data.matches.length>20||!data.matches.every(validMetadataId)||new Set(data.matches).size!==data.matches.length)return json({error:'Invalid comparison'},400);
   return json(await privateRPC(env,'party-compare',{token,players:data.players,matches:data.matches,group:data.group===true}));
  }
  if(path==='/admin'){
   if(!member.admin)return json({error:'Forbidden'},403);
   if(request.method==='GET'){const d=await privateRPC(env,'admin',{token,action:'view'});return adminPage(member,d)}
   if(request.method==='POST'){
    if(!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return json({error:'Invalid form'},400);
    const reader=request.body?.getReader();if(!reader)return json({error:'Invalid form'},400);let raw='',size=0;const decoder=new TextDecoder();try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096)return json({error:'Invalid form'},400);raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{try{await reader.cancel()}catch{}reader.releaseLock()}const f=new URLSearchParams(raw),action=f.get('action');
    if(action==='test'){const ip=request.headers.get('CF-Connecting-IP');if(!ip||!env.METADATA_LIMITER||!env.GLOBAL_LIMITER)return json({error:'Test protection unavailable'},503);const limiter=env.PAID_METADATA_LIMITER||env.METADATA_LIMITER;const checks=await Promise.all([limiter.limit({key:'ip:'+ip}),limiter.limit({key:'account:'+member.account}),limiter.limit({key:'all'}),env.GLOBAL_LIMITER.limit({key:'all'})]);if(checks.some(x=>!x.success))return json({error:'Test rate limit; retry later'},429);const result=await privateRPC(env,'test',{token,matchId:f.get('matchId'),authMethod:f.get('authMethod')||'bearer'});const d=await privateRPC(env,'admin',{token,action:'view'});return adminPage(member,d,result)}
    await privateRPC(env,'admin',{token,action,data:{account:f.get('account'),label:f.get('label'),daily:f.get('daily'),cap:f.get('cap'),enabled:f.get('enabled')==='yes'}});return redirect('/admin');
   }
   return json({error:'Method not allowed'},405);
  }
  if(path.startsWith('/app/')&&request.method==='GET'){
   const file=path.slice(5)||'index.html';if(!ASSETS.has(file)||u.search)return json({error:'Not found'},404);
   if(file==='history-config.js'){
    const script='window.MidwayHistoryEndpoint=location.origin+"/api/steam-sync";window.MidwayPrivateAccount='+JSON.stringify(member.account)+';window.MidwayPrivateMode=true;window.MidwayPrivateAdmin='+JSON.stringify(!!member.admin)+';window.MidwayPrivateDaily='+JSON.stringify({used:member.syncs,limit:member.daily})+';window.MidwayPrivateMetadataMode='+JSON.stringify(member.metadataMode||'free')+';window.MidwayPrivateMetadataIntervalMs='+JSON.stringify(member.metadataMode==='paid'&&env.PAID_METADATA_LIMITER?6000:16000)+';window.MidwayPrivateMetadataBatchSize='+JSON.stringify(member.metadataMode==='paid'&&env.PAID_METADATA_LIMITER?3:1)+';';
    return new Response(script,{headers:headers('text/javascript; charset=utf-8',APP)});
   }
   // Fixed project-controlled asset origin, no cookies or credentials forwarded, no redirects.
   const ref=env.PRIVATE_ASSET_REF;if(typeof ref!=='string'||! /^[a-f0-9]{40}$/.test(ref))return json({error:'Private release not pinned'},503);
   const r=await globalThis.fetch('https://raw.githubusercontent.com/CptMundo/Midway-Companion/'+ref+'/'+file,{redirect:'manual',signal:AbortSignal.timeout(10000)});
   if(!r.ok)return json({error:'App asset unavailable'},502);
   const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',json:'application/json'};
   if(file==='index.html'){const html=await r.text();if(html.length>2000000)throw Error('asset-too-large');return new Response(html,{headers:headers(types.html,await appCSP(html),'same-origin')})}
   return new Response(r.body,{headers:headers(types[file.split('.').at(-1)]||'application/octet-stream',APP)});
  }
  return json({error:'Not found'},404);
 }catch{return path.startsWith('/auth/')?login('Login could not be verified. Start again.',400):json({error:'Request could not be completed securely'},503)}
}
