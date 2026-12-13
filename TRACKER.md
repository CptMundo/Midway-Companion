# Steam Run Tracker (experimental)
## What it does
The local bridge queries Steam GetMatchHistory using a user-supplied account ID and event mode, then retrieves each exact sequence record via GetMatchHistoryBySequenceNum. It accepts only matches with game mode 19, lobby type 12, four players, an eligible hero, a start date on/after December 3 2026 and the requested account present. These are candidate Midway runs, not proof of the event identity or complete history. It retains the team win flag, match ID, hero, timestamp, duration, deaths and item IDs where present. Difficulty, souvenirs, augments and boss details stay unknown. It does not change achievements or collections.
## Run locally
Node 22+ required. Clone the steam-run-tracker branch and open the repository in a terminal. Set STEAM_API_KEY in your local environment (do not commit it or paste it into the public website). Enable Expose Public Match Data in Dota 2 if needed. Run:
```sh
node scripts/tracker-server.mjs
```
Open http://127.0.0.1:8787/, go to Run History, enter your numeric SteamID64 or Dota account ID and click Sync latest / Load older. The local app uses a different browser storage origin from GitHub Pages; export/import tracker JSON to transfer runs. You can alternatively run `node scripts/steam-sync.mjs YOUR_ACCOUNT_ID [CURSOR]` and import the resulting ignored local JSON file.
## Hosting
GitHub Pages is static. A public multi-user service needs a separately hosted backend, a server-held Steam key, per-user consent, authentication or abuse prevention, rate limits and an explicit privacy policy. Do not expose the local bridge publicly. No live API test has yet been performed. The account-specific GetMatchHistory endpoint may omit these events; if so, an authorized replay data provider or a scoped sequence collector is required rather than silently claiming complete history. The fixture tests are not live proof. 
## Sources
- https://statsdota.com/en/events/balagan-bezumiya — documents Event/lobby 12 sequence data and missing difficulty/souvenir/augment fields.
- https://github.com/SteamTracking/GameTracking-Dota2/blob/master/Protobufs/dota_shared_enums.proto
- https://github.com/SteamTracking/SteamTracking/blob/master/API/IDOTA2Match_570.json
- https://github.com/odota/dotaconstants/blob/master/build/heroes.json
- https://steamcommunity.com/dev/apiterms

## Replay-backed tracker
A real private Midway replay was independently inspected. Source 2 DEM packets include message 557 (CDOTAMatchMetadataFile), with metadata field 3 and event_game_custom_table field 5 (VBKV), and message 558 (CMsgDOTAMatch). The event table contains authoritative game result, ascension level, time, rounds, player results, equipment, souvenirs, abilities and item affixes. All checked numerical screenshot fields matched exactly. Import .dem (uncompressed, up to 256 MB) in Run History after entering your own Steam ID; parser runs locally in the browser and validates account and match IDs, mode/lobby, four players and selected player slot. Steam-only records cannot replace replay-backed results. User replays and personal match data are never committed. The JavaScript parser must pass CI and real-file browser verification; synthetic tests are not a substitute for a real-file browser test. Raw ascension level + 1 corresponds to D2 in the checked sample; other difficulty levels need confirmation. Full automatic discovery/downloading remains a separate task.
