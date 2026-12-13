# Player Tracker — history sync + replay enrichment
Save a numeric SteamID64 or Dota Friend ID. Once a live history provider has been configured and the user consents, Save & sync history fetches the newest page, Refresh Steam history fetches new matches, and Load older matches follows the returned cursor. On a future visit the dashboard refreshes once if its last sync is older than 15 minutes. No background polling while the site is closed. Replay import remains available to obtain exact event metadata.
 
## What the dashboard counts
Steam-only event candidates are clearly labeled as provisional and included in basic totals, hero breakdowns, duration and outcome-flag statistics. Detailed damage/healing/gold/difficulty/souvenir data is missing unless the replay provides it. Match IDs deduplicate all sources; replay metadata takes precedence. Manual runs remain separate. The history provider may omit Midway matches; an empty result is not proof of zero games.
 
## Deploy and validate the experimental history service
The GitHub Pages frontend cannot keep the operator's Steam API key secret. A Cloudflare Worker example is provided in backend/history-worker.mjs and backend/wrangler.toml, with origin restrictions, request validation, small bounded upstream lookup batches, per-IP/account and approximate global rate limits. It stores no player history; it is not a private-history/authentication service.
 
Before enabling public access, the repository owner must privately configure a Steam Web API key and test against a consenting account with a known real Midway match. The account history endpoint may omit the event or the sequence number. If it does, do not enable the incomplete service as a reliable history tracker; investigate the Dota Game Coordinator CMsgDOTAGetPlayerMatchHistory include_event_games option using an authorized Steam session instead. Do not scrape private Steam data or assume other providers support event history.
 
Example deployment commands from the repository root, using the owner's authenticated Cloudflare CLI:
 
```sh
npx wrangler login
npx wrangler secret put STEAM_API_KEY --config backend/wrangler.toml
npx wrangler deploy --config backend/wrangler.toml
```
 
Use an available unique namespace ID for each rate-limit binding in the owner's account. Validate usage/quotas and terms first. Set history-config.js MidwayHistoryEndpoint only to the verified HTTPS Worker URL ending /api/steam-sync, not to a secret-bearing URL. The field is empty by default; online sync stays disabled until deployment and live validation. Local testing with the existing same-origin bridge: set STEAM_API_KEY privately in the local environment, run node scripts/tracker-server.mjs and open http://127.0.0.1:8787/. No actual live provider has been deployed or tested yet. CI uses synthetic fixtures only.
 
## Replay import
Open Steam account details https://store.steampowered.com/account/ and copy the 17-digit Steam ID, or use the numeric Friend ID in the Dota profile. In Dota 2 match history enable Show Event Games and download Midway replays. Steam Library → Dota 2 → Manage → Browse local files → game/dota/replays. Import uncompressed .dem files, max 256 MB each. Replay bytes stay local, only account and match IDs are sent when sync is enabled. History stays in browser storage per account; export backups periodically. Imported backups are not independently authenticated. A private real replay was independently decoded; browser parser real-file validation and additional difficulty samples remain pending.
