# Game Coordinator replay locator proof (operator only)

This is an experimental, read-only diagnostic. It is not a public backend and is not used by Player Tracker yet. The existing Steam sync is unchanged.

## Why
The public Steam history and sequence endpoints return basic records, but not the full Dark Carnival scorecard. OpenDota returned a real event match with no GC data, no parsed replay and no replay locator. A public match-details request to the Dota Game Coordinator may return the replay cluster and salt. The SteamKit 022_DotaMatchRequest sample demonstrates this request. Whether it works for Midway matches, whether the replay is still available, and whether it contains the event metadata must be tested separately.

## Offline check first
Run `node scripts/gc-probe-test.mjs` with project dependencies and bzip2 in CI. Synthetic responses exercise both the replay state and the public event scorecard without a login.

## Live access boundary
Steam OpenID and a Steam Web API key do not provide a Dota GC session. The [Steam Subscriber Agreement, section 4](https://store.steampowered.com/subscriber_agreement/) restricts automation. Only use the live probe where Valve has authorized this use. A dedicated account alone does not establish permission. No live access is enabled in the Worker. For normal use open the match in the official client and, if it offers a replay, use the existing local .dem import.

## Authorized operator only (Node.js 22.15 or newer)
Use a dedicated, authorized Steam account, not one currently playing Dota. Review the scripts and dependency packages first. No player-facing authentication or credential collection. Do not disable Steam Guard.

From a local checkout of this repository at this branch:
```sh
npm install --no-save --no-package-lock steam-user steam-session qrcode-terminal unbzip2-stream
node scripts/gc-probe-test.mjs
node scripts/gc-probe.mjs MATCH_ID PLAYER_STEAM_ID
```

Replace MATCH_ID with a recent known event match ID that can be viewed by the operator. The script generates a local QR login challenge; approve only the request you initiated in the official Steam app. Never send the QR, token, passwords or raw response to anyone. The session is transient in process memory, no refresh token is written by our script. The diagnostic requests only one match; it signs off and times out after three minutes. Steam network policies and account restrictions may prevent login or access. Do not bypass restrictions.

Only share the final sanitized JSON status (not the QR).
- locator-found: exact match, expected event mode/lobby/four players and available replay locator fields. Not proof of download or metadata.
- locator-unavailable: exact event match without an available locator.
- unavailable / not-event / identity-mismatch: do not use response.
- connection/login errors or timeout: diagnose connection; do not infer no replay exists.

## Next gate
If locator-found, validate an authorized download from Valve's replay service, bounded decompression and the existing parser against a consenting player's known event scorecard. A dedicated hosted GC connection (not a static site or the current stateless HTTP Worker) may then be evaluated, with access controls, rate limits and no end-user credentials. Do not enable remote download before this validation. Never guess salts, circumvent private match access or collect private metadata keys.

## Sources
- https://github.com/SteamRE/SteamKit/tree/master/Samples/022_DotaMatchRequest
- https://github.com/SteamTracking/GameTracking-Dota2/tree/master/Protobufs (match request/response, CMsgDOTAMatch, Source2 hello)
- https://github.com/DoctorMcKay/node-steam-user/wiki/Game-Coordinator
- https://www.npmjs.com/package/steam-session
- https://github.com/odota/core

CI exercises synthetic protobuf fixtures and syntax only. Live Steam login and replay locator have not been verified.

## End-to-end operator validation
With the second argument (the consenting player's Steam ID), the probe attempts one HTTPS download from the fixed Valve replay CDN host derived from the validated GC locator. Redirects are rejected. Download and decompressed output are capped at 256 MB; Zstandard and BZip2 are detected by magic bytes. The existing parser independently verifies player, event and match identity. The process prints only a sanitized scorecard (status event-data-verified); compare it to the game's result screen. No player IDs, raw replay, locator or authentication token are printed or uploaded. If the endpoint does not offer HTTPS, this diagnostic reports failure rather than falling back silently. Locator success alone is not replay success. Live authorization and download are still untested. This is an operator-only one-time diagnostic, not a player-facing setup step or persistent service.

## Public event metadata option
Append `--metadata` after the player ID to use the small public .meta.bz2 instead of a full demo. The event check validates the public account, player slot, duration and match ID and never requests private metadata. It does not fall back to a large replay or HTTP. The compressed and decoded payloads are each limited to 4 MiB. A result of public-event-metadata-verified covers that player's available fields only. An expired or unrecorded replay is reported separately from an incomplete locator. No upload, archiving or change to the live sync.
