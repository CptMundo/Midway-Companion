// Test-only entry point. Never deployed. Uses the actual production handler with synthetic bindings.
import {handle} from '../backend/history-worker.mjs';
const limiter={limit:async()=>({success:true})};
export default {fetch(request){return handle(request,{STEAM_API_KEY:'synthetic',SYNC_LIMITER:limiter,GLOBAL_LIMITER:limiter,METADATA_LIMITER:limiter,METADATA_BETA:'1'})}};
