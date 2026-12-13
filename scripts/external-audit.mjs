import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
const db=JSON.parse(await fs.readFile('souvenirs.json','utf8'));
const html=await fs.readFile('index.html','utf8');
const d=JSON.parse(html.match(/const DATA=(.*);const \{items,heroes,components,icons,slugs\}=DATA;/)[1]);
const headers={'User-Agent':'Midway-Companion-data-audit','Accept':'*/*'};
const timeout=15000;
async function request(url,opts={}){return fetch(url,{...opts,headers:{...headers,...opts.headers},signal:AbortSignal.timeout(timeout),redirect:'follow'});}
async function imageCheck(url){
 try{
  // Use a tiny ranged GET; HEAD alone does not prove the response is an image.
  const r=await request(url,{headers:{Range:'bytes=0-511'}});
  const type=r.headers.get('content-type')||'';
  if(r.body)await r.body.cancel();
  if([404,410].includes(r.status))return {status:'missing',http:r.status};
  if(r.ok&&/^image\//i.test(type))return {status:'reachable',http:r.status,type};
  return {status:'unverified',http:r.status,type};
 }catch(e){return {status:'unverified',reason:String(e.message).slice(0,160)};}
}
const entries=[...db.souvenirs.map(x=>({name:x.name,category:'souvenir',url:x.image})),...Object.entries(d.icons).filter(([,u])=>typeof u==='string'&&u.startsWith('https://')).map(([name,url])=>({name,category:'item/hero',url})),...Object.entries(d.slugs).filter(([n])=>!d.icons[n]).map(([name,slug])=>({name,category:'item/hero',url:'https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/'+slug+'.png'}))];
const urls=[...new Set(entries.map(x=>x.url).filter(x=>typeof x==='string'&&/^https:\/\//.test(x)))];
const results=new Map();let cursor=0;
await Promise.all(Array.from({length:3},async()=>{while(cursor<urls.length){const u=urls[cursor++];results.set(u,await imageCheck(u));await new Promise(r=>setTimeout(r,350));}}));
const images=entries.map(e=>({...e,...(results.get(e.url)||{status:'unverified',reason:'No valid URL'})}));
const summarize=rows=>Object.fromEntries(['reachable','missing','unverified'].map(k=>[k,rows.filter(r=>r.status===k).length]));
let revision=null,sourceError=null;const sources={};let texts={};
try{const response=await request('https://api.github.com/repos/SteamTracking/GameTracking-Dota2/commits/master');if(!response.ok)throw Error('HTTP '+response.status);revision=(await response.json()).sha;if(!/^[a-f0-9]{40}$/.test(revision))throw Error('Invalid revision');}catch(e){sourceError=e.message;}
for(const [name,link] of Object.entries(db.sources)){
 if(!link.includes('/blob/master/'))continue;
 if(!revision){sources[name]={status:'unverified',url:link};continue}
 const url=link.replace('https://github.com/','https://raw.githubusercontent.com/').replace('/blob/master/','/'+revision+'/');
 try{const response=await request(url);if(!response.ok)throw Error('HTTP '+response.status);const data=await response.text();if(data.length<100)throw Error('Unexpected response');texts[name]=data;sources[name]={status:'fetched',url,bytes:Buffer.byteLength(data),sha256:createHash('sha256').update(data).digest('hex')};}catch(e){sources[name]={status:'unverified',url,reason:e.message};}
}
function hasQuotedId(raw,id){return raw.includes('"'+id+'"')||raw.includes('"item_dark_carnival_relic_'+id+'"')||raw.includes('"dark_carnival_relic_'+id+'"');}
const relics=db.souvenirs.map(x=>({name:x.name,id:x.id,status:!texts.relics?'unverified':hasQuotedId(texts.relics,x.id)?'id-found':'needs-review'}));
const sections=texts.augments?[...texts.augments.matchAll(/^\s*"(item_dark_carnival_affix_[^"]+)"\s*\r?$/gm)]:[];
const blocks=new Map(sections.map((x,i)=>[x[1],texts.augments.slice(x.index,sections[i+1]?.index??texts.augments.length)]));
let totalValues=0,matchedValues=0;const augmentIssues=[];
for(const x of db.souvenirs)for(const a of x.augments){
 const block=blocks.get('item_dark_carnival_affix_relic_'+x.id+'_'+a.id)||(x.id==='warped_saw'&&a.id==='twisted_chakram_range'?blocks.get('item_dark_carnival_affix_shredder_twisted_chakram_range'):null);
 for(const v of a.values){
  totalValues++;const stat=v.stat.split('.').at(-1);
  const values=block?[...block.matchAll(/^\s*"([^"]+)"\s+"([^"]+)"\s*(?:\/\/[^\r\n]*)?\r?$/gm)].filter(m=>m[1]===stat).map(m=>m[2].trim().split(/\s+/).map(Number)):[];
  if(values.length===1&&JSON.stringify(values[0])===JSON.stringify(v.tiers))matchedValues++;
  else augmentIssues.push({name:x.name,augment:a.id,stat:v.stat,local:v.tiers,source:values,status:texts.augments?'needs-review':'unverified'});
 }
}
const augmentValues={matched:matchedValues,total:totalValues,issues:augmentIssues};
const report={schema:1,augmentValues,checkedAt:new Date().toISOString(),snapshot:db.snapshot,sourceRevision:revision,sourceError,sources,counts:{antiques:d.items.length,heroes:d.heroes.length,components:Object.keys(d.components).length,souvenirs:db.souvenirs.length},images:{summary:summarize(images),souvenirs:summarize(images.filter(e=>e.category==='souvenir')),entries:images},relics:{idFound:relics.filter(x=>x.status==='id-found').length,needsReview:relics.filter(x=>x.status==='needs-review').length,unverified:relics.filter(x=>x.status==='unverified').length,entries:relics},limitations:['Image reachability is not visual identity verification.','Relic ID and numeric augment matches do not validate effect descriptions, antique recipes or hero pools.','Source files are SteamTracking game-file mirrors, not an official API.','No application data is changed by this audit.']};
await fs.writeFile('quality-report.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({counts:report.counts,images:report.images.summary,relics:{idFound:report.relics.idFound,needsReview:report.relics.needsReview,unverified:report.relics.unverified},sourceRevision:revision},null,2));
