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
const layout=(title,body,status=200,referrer='no-referrer')=>new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>body{background:#14121d;color:#f2eef9;font:16px system-ui;max-width:900px;margin:40px auto;padding:0 18px}a{color:#c7b5ff}section{background:#201c2c;border:1px solid #453d57;border-radius:14px;padding:18px;margin:12px 0}button,input{font:inherit;padding:9px;border:1px solid #595168;border-radius:8px;background:#292436;color:#fff}button{cursor:pointer}label{display:inline-grid;gap:4px;margin:5px}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:9px;border-bottom:1px solid #453d57}small{color:#bcb3d0}progress{width:100%;accent-color:#9170dc}.row{display:flex;gap:12px;flex-wrap:wrap;align-items:center}.primary{display:inline-block;padding:12px 18px;background:#7054ae;border-radius:8px;color:white;text-decoration:none}form{margin:8px 0}.warn{color:#eac281}</style><main><h1>'+esc(title)+'</h1>'+body+'</main></html>',{status,headers:headers('text/html; charset=utf-8',STRICT,referrer)});
const login=(message='',status=200)=>layout('Midway Companion · Private Beta','<section><p>Private sync for invited players only.</p>'+(message?'<p class="warn">'+esc(message)+'</p>':'')+'<a class="primary" href="/auth/start">Sign in through Steam</a><p><small>You will be redirected to steamcommunity.com. Never enter your Steam password or Steam Guard code on Midway Companion. We receive only your verified public Steam ID.</small></p></section><a href="'+PUBLIC+'">Public planner &amp; library</a>',status);
const ASSETS=new Set(['index.html','favicon.svg','v20.css','quality.js','language.js','replay-parser.js','player-stats.js','history-config.js','tracker.js','party-core.js','party.js','augment-data.js','augments.js','souvenirs.json']);
function adminPage(info,d){
 const money=n=>(n/10000).toFixed(2)+' CHF';
 const rows=d.members.map(m=>'<tr><td>'+esc(m.label)+'<br><small>'+esc(m.account)+'</small></td><td>'+m.syncs+'/'+m.daily+'</td><td>'+m.calls+'</td><td>'+(m.admin?'Owner':'<form method="post" action="/admin"><input type="hidden" name="action" value="remove"><input type="hidden" name="account" value="'+esc(m.account)+'"><button>Remove</button></form>')+'</td></tr>').join('');
 return layout('Admin Control Center','<p><a href="/app/">← Dashboard</a></p><section><h2>Budget protection</h2><p><strong>'+money(d.used)+' / '+money(d.cap)+'</strong> estimated over rolling 32 UTC dates</p><progress max="'+d.cap+'" value="'+Math.min(d.used,d.cap)+'"></progress><p>'+d.used+' / '+d.cap+' reserved paid calls · '+d.cacheHits+' cache hits</p><p>Paid access: <strong>'+(d.enabled&&d.keyConfigured?'Enabled':'Disabled')+'</strong> · Key: '+(d.keyConfigured?'configured':'not configured')+'</p><form method="post" action="/admin"><input type="hidden" name="action" value="settings"><label>Maximum paid calls (1–45000)<input name="cap" type="number" min="1" max="45000" required value="'+d.cap+'"></label><label><span>Enable paid OpenDota</span><input type="checkbox" name="enabled" value="yes" '+(d.enabled?'checked':'')+' '+(!d.keyConfigured?'disabled':'')+'></label><button>Save protection</button></form><small>45,000 calls ≈ CHF 4.50 at the quoted price. This is an internal request cap, not a contractual billing ceiling. Calls are reserved before dispatch, including failed calls. Price, tax and exchange changes may affect the invoice.</small></section><section><h2>Users · '+d.members.length+'/10</h2><table><thead><tr><th>Player</th><th>Resyncs today (UTC)</th><th>Paid calls (rolling)</th><th></th></tr></thead><tbody>'+rows+'</tbody></table><form method="post" action="/admin"><input type="hidden" name="action" value="add"><label>Dota Friend ID<input name="account" inputmode="numeric" pattern="[0-9]{1,10}" required></label><label>Name<input name="label" maxlength="40" required></label><label>Daily Resyncs<input name="daily" type="number" min="1" max="15" value="15" required></label><button>Add / update</button></form><small>Only verified Steam accounts on this list may synchronize. Removing a player revokes access and the active session.</small></section><form method="post" action="/auth/logout"><button>Sign out</button></form>',200,'same-origin');
}
export async function privateRoute(request,env){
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
  if(path==='/admin'){
   if(!member.admin)return json({error:'Forbidden'},403);
   if(request.method==='GET'){const d=await privateRPC(env,'admin',{token,action:'view'});return adminPage(member,d)}
   if(request.method==='POST'){
    if(!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return json({error:'Invalid form'},400);
    const reader=request.body?.getReader();if(!reader)return json({error:'Invalid form'},400);let raw='',size=0;const decoder=new TextDecoder();try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096)return json({error:'Invalid form'},400);raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{try{await reader.cancel()}catch{}reader.releaseLock()}const f=new URLSearchParams(raw),action=f.get('action');
    await privateRPC(env,'admin',{token,action,data:{account:f.get('account'),label:f.get('label'),daily:f.get('daily'),cap:f.get('cap'),enabled:f.get('enabled')==='yes'}});return redirect('/admin');
   }
   return json({error:'Method not allowed'},405);
  }
  if(path.startsWith('/app/')&&request.method==='GET'){
   const file=path.slice(5)||'index.html';if(!ASSETS.has(file)||u.search)return json({error:'Not found'},404);
   if(file==='history-config.js'){
    const script='window.MidwayHistoryEndpoint=location.origin+"/api/steam-sync";window.MidwayPrivateAccount='+JSON.stringify(member.account)+';window.MidwayPrivateMode=true;window.MidwayPrivateAdmin='+JSON.stringify(!!member.admin)+';window.MidwayPrivateDaily='+JSON.stringify({used:member.syncs,limit:member.daily})+';';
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
