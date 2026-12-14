// Operator-only live diagnostic; no credentials are accepted by the website.
import {GC,helloPayload,matchRequest,inspectMatchResponse} from './gc-probe-core.mjs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const id=process.argv[2];if(!id){console.error('Usage: node scripts/gc-probe.mjs MATCH_ID');process.exit(2);}
const request=matchRequest(id);
let SteamUser,LoginSession,EAuthTokenPlatformType,qr;
try{SteamUser=require('steam-user');({LoginSession,EAuthTokenPlatformType}=require('steam-session'));qr=require('qrcode-terminal');}
catch{console.error('Install local dependencies as described in GC_PROBE.md.');process.exit(2);}
const steam=new SteamUser({dataDirectory:null,autoRelogin:false});
const session=new LoginSession(EAuthTokenPlatformType.SteamClient);
let settled=false,requested=false,helloTimer=null;
const timeout=setTimeout(()=>finish({status:'timeout'}),180000);
function finish(result){
 if(settled)return;settled=true;clearTimeout(timeout);clearTimeout(helloTimer);
 try{session.cancelLoginAttempt();}catch{}
 try{steam.gamesPlayed([]);steam.logOff();}catch{}
 console.log(JSON.stringify(result));
 setTimeout(()=>process.exit(result.status==='locator-found'?0:1),500);
}
steam.on('error',()=>finish({status:'steam-connection-error'}));
steam.on('disconnected',()=>finish({status:'steam-disconnected'}));
steam.on('loggedOn',()=>{console.log('Steam connected. Requesting Dota GC session.');steam.gamesPlayed([GC.app]);});
steam.on('appLaunched',app=>{
 if(app!==GC.app||settled)return;
 function hello(){if(settled||requested)return;steam.sendToGC(GC.app,GC.hello,{},helloPayload());helloTimer=setTimeout(hello,10000);}
 hello();
});
steam.on('receivedFromGC',(app,type,payload)=>{
 if(app!==GC.app||settled)return;
 if(type===GC.welcome&&!requested){requested=true;clearTimeout(helloTimer);console.log('GC connected. Requesting one event match.');steam.sendToGC(GC.app,GC.request,{},request);}
 else if(type===GC.response&&requested){try{finish(inspectMatchResponse(payload,id));}catch{finish({status:'invalid-gc-response'});}}
});
session.on('error',()=>finish({status:'login-error'}));
session.on('timeout',()=>finish({status:'login-timeout'}));
session.on('authenticated',()=>{if(!settled)steam.logOn({refreshToken:session.refreshToken});});
console.log('Scan ONLY this locally generated QR with your own Steam mobile app, preferably a dedicated operator account. Do not send the QR or token to anyone.');
try{const r=await session.startWithQR();if(!settled)qr.generate(r.qrChallengeUrl,{small:true});}catch{finish({status:'login-start-failed'});}
