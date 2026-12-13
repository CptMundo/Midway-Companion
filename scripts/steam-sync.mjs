import {writeFile} from 'node:fs/promises';
import {syncSteam} from './steam-core.mjs';
try{
 const [account,cursor]=process.argv.slice(2);
 const result=await syncSteam({account,apiKey:process.env.STEAM_API_KEY,cursor:cursor||null});
 await writeFile('midway-steam-runs.local.json',JSON.stringify(result,null,2)+'\n',{mode:0o600});
 console.log('Imported '+result.runs.length+' candidate runs. File: midway-steam-runs.local.json');
 console.log('Next history cursor:',result.nextCursor||'none');
 for(const w of result.warnings)console.log(w);
}catch(e){console.error(e.message);process.exitCode=1;}
