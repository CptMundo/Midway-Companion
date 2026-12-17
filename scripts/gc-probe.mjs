// Operator-only live diagnostic; no credentials are accepted by the website.
import {GC,helloPayload,matchRequest,inspectMatchResponse} from './gc-probe-core.mjs';
import {validateReplay,validateEventFile} from './gc-replay-validation.mjs';
import {accountId} from './steam-core.mjs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const id=process.argv[2],player=process.argv[3]?accountId(process.argv[3]):null;if(!id){console.error('Usage: node scripts/gc-probe.mjs MATCH_ID [PLAYER_STEAM_ID]');process.exit(2);}
const request=matchRequest(id);
const metadataOnly=process.argv[4]==='--metadata';
if(metadataOnly&&!player){console.error('Metadata verification requires a player ID.');process.exit(2)}
let SteamUser,LoginSession,EAuthTokenPlatformType,qr;
try{SteamUser=require('steam-user');({LoginSession,EAuthTokenPlatformType}=require('steam-session'));qr=require('qrcode-terminal');}
catch{console.error('Install local dependencies as described in GC_PROBE.md.');process.exit(2);}
const steam=new SteamUser({dataDirectory:null,autoRelogin:false});
const session=new LoginSession(EAuthTokenPlatformType.SteamClient);
let settled=false,requested=false,validating=false,helloTimer=null;
const timeout=setTimeout(()=>finish({status:'timeout'}),180000);
function finish(result){
 if(settled)return;settled=true;clearTimeout(timeout);clearTimeout(helloTimer);
 try{session.cancelLoginAttempt();}catch{}
 try{steam.gamesPlayed([]);steam.logOff();}catch{}
 console.log(JSON.stringify(result));
 setTimeout(()=>process.exit(['locator-found','event-data-verified','public-event-metadata-verified'].includes(result.status)?0:1),500);
}
steam.on('error',()=>{if(!validating)finish({status:'steam-connection-error'})});
steam.on('disconnected',()=>{if(!validating)finish({status:'steam-disconnected'})});
steam.on('loggedOn',()=>{console.log('Steam connected. Requesting Dota GC session.');steam.gamesPlayed([GC.app]);});
steam.on('appLaunched',app=>{
 if(app!==GC.app||settled||validating)return;
 function hello(){if(settled||requested)return;steam.sendToGC(GC.app,GC.hello,{},helloPayload());helloTimer=setTimeout(hello,10000);}
 hello();
});
steam.on('receivedFromGC',async(app,type,payload)=>{
 if(app!==GC.app||settled||validating)return;
 if(type===GC.welcome&&!requested){requested=true;clearTimeout(helloTimer);console.log('GC connected. Requesting one event match.');steam.sendToGC(GC.app,GC.request,{},request);}
 else if(type===GC.response&&requested){
  let locator=null,match=null,report;
  try{report=inspectMatchResponse(payload,id,(x,m)=>{locator=x;match=m});}catch{finish({status:'invalid-gc-response'});return;}
  if(!locator||!player){finish(report);return;}
  validating=true;try{steam.gamesPlayed([]);steam.logOff();}catch{}
  console.log('Locator found. Downloading and validating event scorecard automatically.');
  try{finish(metadataOnly?await validateEventFile(locator,match,player):await validateReplay(locator,player));}catch(e){const code=String(e.message||'');finish({status:'locator-found-validation-failed',reason:/^(unverified-player-or-match|metadata-identity-mismatch|metadata-http-\d{3}|replay-http-\d{3}|size-limit|unknown-compression|not-source2-replay|replay-identity-mismatch|node-zstd-unavailable)$/.test(code)?code:'download-or-parse-failed'});}
 }
});
session.on('error',()=>finish({status:'login-error'}));
session.on('timeout',()=>finish({status:'login-timeout'}));
session.on('authenticated',()=>{if(!settled)steam.logOn({refreshToken:session.refreshToken});});
console.log('Scan ONLY this locally generated QR with your own Steam mobile app, preferably a dedicated operator account. Do not send the QR or token to anyone.');
try{const r=await session.startWithQR();if(!settled)qr.generate(r.qrChallengeUrl,{small:true});}catch{finish({status:'login-start-failed'});}
