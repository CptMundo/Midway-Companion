import {probe} from './metadata-probe-core.mjs';
const [id,account,...flags]=process.argv.slice(2);
if(!id||!account||flags.some(f=>f!=='--request')){console.error('Usage: node scripts/metadata-probe.mjs MATCH_ID STEAM_OR_FRIEND_ID [--request]');process.exitCode=2;}else{try{console.log(JSON.stringify(await probe(id,account,{request:flags.includes('--request')}),null,2));}catch(e){const message=String(e?.message||'');console.log(JSON.stringify({status:'probe-failed',reason:/^[a-z-]+(?:-\d+)?$/.test(message)?message:'download-or-decode-failed'},null,2));process.exitCode=1;}}
