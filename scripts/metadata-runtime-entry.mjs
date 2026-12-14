// Test-only entry point. Never deployed. Uses the actual production handler with synthetic bindings.
import {handle,FreeMetadataEngine} from '../backend/history-worker.mjs';
export {FreeMetadataEngine};
const limiter={limit:async()=>({success:true})};
export default {fetch(request,env){return handle(request,{...env,FREE_METADATA:env.FREE_METADATA,STEAM_API_KEY:'synthetic',SYNC_LIMITER:limiter,GLOBAL_LIMITER:limiter,METADATA_LIMITER:limiter,PAID_METADATA_LIMITER:limiter,METADATA_BETA:'1'})}};
