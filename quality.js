(()=> {
let cached=null, baseline=null, loading=null;
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e=escapeHtml;
function metrics(items){return '<div class="v16metrics">'+items.map(([n,label])=>'<div><b>'+e(n)+'</b><small>'+e(label)+'</small></div>').join('')+'</div>';}
function display(el,r){
 const current=typeof DATA!=='undefined'?DATA:null;
 const embedded=typeof V18_DATA!=='undefined'?V18_DATA:[];
 const cards=metrics([[current?.items.length??'—','Antiques'],[current?.heroes.length??'—','Heroes'],[Object.keys(current?.components||{}).length,'Component recipes'],[embedded.length,'Souvenirs']]);
 const basic=metrics([[embedded.filter(x=>x.effect).length+'/'+embedded.length,'Effects present'],[embedded.filter(x=>x.image).length+'/'+embedded.length,'Image URLs present'],[embedded.filter(x=>x.augments?.length).length+'/'+embedded.length,'Augments present']]);
 let html=cards+'<h3>Internal data coverage</h3>'+basic+'<p class="notice">Coverage is not proof of gameplay accuracy. Image references are not verified artwork.</p>';
 if(baseline){html+='<h3>Direct game-file baseline</h3><p class="notice">Checked '+e(baseline.checkedDate)+' · pinned source blob IDs in source-baseline.json</p>'+metrics([[baseline.relicIds.matched+'/'+baseline.relicIds.total,'Relic IDs matched'],[baseline.augmentValues.matched+'/'+baseline.augmentValues.total,'Augment stat vectors matched']]);}
 if(!r){el.innerHTML=html+'<article class="v16card"><h3>External audit</h3><p>No published audit report yet. External image reachability and source ID verification are pending.</p></article>';return}
 const img=r.images?.summary||{}, rel=r.relics||{};
 html+='<h3>External image audit</h3><p class="notice">Checked: '+e(r.checkedAt)+' · Snapshot: '+e(r.snapshot)+'</p>'+metrics([[img.reachable??0,'Reachable'],[img.missing??0,'HTTP 404/410'],[img.unverified??0,'Unverified']]);
 html+='<h3>Game-file source audit</h3>'+metrics([[rel.idFound??0,'Relic IDs found'],[rel.needsReview??0,'Needs review'],[rel.unverified??0,'Unverified']])+'<p class="notice">Source commit: '+e(r.sourceRevision||'Unavailable')+'</p>';
 if(r.augmentValues){html+=metrics([[r.augmentValues.matched+'/'+r.augmentValues.total,'Augment stat vectors matched']]);}
 const issues=(r.images?.entries||[]).filter(x=>x.status!=='reachable');
 html+='<details class="v16card"><summary>Image issues ('+issues.length+')</summary>'+issues.map(x=>'<p>'+e(x.name)+' · '+e(x.status)+' '+e(x.http||x.reason||'')+'</p>').join('')+'</details>';
 html+='<details class="v16card"><summary>Source files</summary>'+Object.entries(r.sources||{}).map(([k,v])=>'<p>'+e(k)+' · '+e(v.status)+'</p>').join('')+'</details>';
 html+='<p class="notice">'+(r.limitations||[]).map(e).join(' ')+'</p>';el.innerHTML=html;
}
window.midwayQuality=el=>{
 display(el,cached);
 if(!loading){loading=Promise.all([fetch('source-baseline.json').then(r=>{if(!r.ok)throw Error('No baseline');return r.json()}).then(r=>{baseline=r}).catch(()=>{}),fetch('https://raw.githubusercontent.com/CptMundo/Midway-Companion/quality-data/quality-report.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('No report');return r.json()}).then(r=>{if(r.schema===1)cached=r;}).catch(()=>{})]);}
 loading.then(()=>{if(typeof extraPage!=='undefined'&&extraPage==='quality')display(el,cached)});
};
if(typeof extraPage!=='undefined'&&extraPage==='quality')window.midwayQuality(document.getElementById('extraContent'));
})();
