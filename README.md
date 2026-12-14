# Midway Companion

An unofficial browser-based companion for Dota 2's Midway of Madness. Plan antique recipes, track runs and explore souvenirs without installing anything.

## Features

- Antique recipe planner and inventory tracking
- Boss guides and hero tier list
- Run history and achievements
- Smart Run Optimizer
- Souvenir index with 184 entries, effect summaries, augment data and hero compatibility suggestions
- Mobile layout and local progress storage
- JSON progress import/export

## Getting started

Open `index.html` in a browser, or deploy this repository with GitHub Pages (Settings → Pages → Deploy from a branch → `main` → `/ (root)`). Export progress from an older local version and import it on the hosted version; local storage is specific to the browser origin.

The V18 snapshot is dated 2026-12-13. `souvenirs.json` is a reference database; its data is also embedded in the HTML. The app data is available offline when opening the downloaded HTML, but remote icons need an internet connection. Hero compatibility and community strategies are suggestions, not guarantees. Icon availability and gameplay accuracy have not been fully verified.

## Sources and attribution

- [Midway Madness community resources](https://midwaymadness.org/)
- [Community recipe guide on Steam](https://steamcommunity.com/sharedfiles/filedetails/?id=3853959213)
- [SteamTracking/GameTracking-Dota2](https://github.com/SteamTracking/GameTracking-Dota2) — game data references, detailed in `souvenirs.json`
- [Dota 2 image dataset](https://huggingface.co/datasets/Sqls1/dota2-images) — external image references

This is a fan project, not affiliated with Valve. Dota 2 and its assets belong to their respective owners. Third-party assets are not relicensed by this repository. No project-wide license has been selected yet.

## Beta release notes
- Dashboard: loading-only sync indicator, two hero podiums, periodic refresh while visible after consent. Steam outcomes remain provisional.
- Party: public teammate IDs from the history service, shared runs and provisional win rates. No private/anonymous IDs inferred. Requires redeploy of the Cloudflare Worker; stored runs need refresh. Profile display uses ID unless an imported alias is available.
- Augments: 555 skill-modifier definitions and 238 existing souvenir augment groups; raw values by rarity, search and planner notes. Extra item charge and other generic modifiers are not skill augments. Socket/stacking rules and live data not verified.
- Game Coordinator remains disabled pending authorization. No user credentials needed.

### Party Hub profile data
Public names and avatars are requested through Steam's official `ISteamUser/GetPlayerSummaries` during history sync, only for teammate IDs already returned by the match API (at most 100 per response). Public display name and avatar can be returned even when the rest of the profile is private (see Steamworks GetPlayerSummaries example); no other profile fields are exposed. Missing display names retain the ID fallback. Only display name and approved Steam avatar URLs are retained locally for up to 24 hours for display; no profile data is included in exported backups. No server-side persistence or Steam login. Clearing local site data removes local history and profile cache. Profile lookup failures do not interrupt match sync. Steam win flags remain provisional. [Steam Web API terms](https://steamcommunity.com/dev/apiterms). Redeploy Worker before testing live profile summaries.

- Party ranking, podium and totals include only teammates with at least three shared runs; best WR requires three known results. Profile lookup errors report a sanitized status without blocking sync.

- Teammate recovery v1: a normal full sync rechecks previously detailed matches with incomplete public teammate IDs once per match, using the same exact sequence and account validation, bounded batches and existing rate limits. Anonymous IDs are never inferred; records and verified replay outcomes are preserved. Party coverage distinguishes complete, partial and missing public teammate IDs. Redeploy Worker to enable recovery.

- Sync progress: live phase, known match/page counts, determinate checked/total for the current detail pass, and actual cooldown/retry countdown or elapsed request time. Discovery totals are unknown until Steam returns them; no estimated percentages. The bar disappears after completion.

- Final beta layout: calendar and match history side by side on desktop (stacked on narrow screens); selecting dates never scrolls the page automatically. Podiums have equal-height cards. Detailed provenance remains in documentation and advanced data coverage, not repeated in the main UI. Manual run history lives under More; footer retains backup controls and source/feedback links. New or idle Planner sessions start without a hero; active drafts retain their selected hero, and the collection remains accessible. Public Match Data privacy note explains why teammates may be absent and how to enable or disable the setting. See https://www.dotabuff.com/pages/faq and https://liquipedia.net/dota2/Game_Settings.
- Antique provenance: community patch 7.42b data, December 11–13, 2026 snapshot; not verified in game. Crafting uses undiscounted material prices, which can differ from tooltips (Telescope, Wand of the Brine, Paladin Sword, Slippers of the Abyss, Prince’s Knife). Elven Tunic requires two Talismans of Evasion. Recipe components: https://dotacounterpick.com/midway-of-madness and https://midwaywiki.com/items. Recommendations are editorial, not win-rate rankings.

- All 26 Antique cards display their existing effect text without expanding a disclosure. Active and passive portions are separated using the catalog descriptions; source mechanics still follow community snapshot and are not newly validated in-game. Heroes personally played in the selected tracker history are added to the local Planner unlock pool automatically; teammates' heroes never count, and existing selections are preserved. Remove Unknown from result filter only; unknown outcomes remain in history and are not treated as losses.

- Returning-player dashboard uses a compact Resync row with Change ID access; first use retains ID help. Adjacent panels have tighter spacing and match history uses non-shrinking rows in its own scrolling list. Planner initially browses all 26 Antiques, searchable, with Add to run disabled until a hero is chosen; collection remains independent. Augment cards reference exact skill artwork for 182 indexed ability textures and 1 event-defined texture (183 distinct skill IDs, 555 augment definitions). Mapping sources: SteamTracking Dark Carnival npc_abilities_custom.txt and odota/dotaconstants build/abilities.json. Failed remote images display a neutral placeholder, not an unrelated icon; remote image availability not yet tested.

- Dashboard: tighter section spacing, equal-height calendar/history on desktop with independent scrolling, sortable hero statistics (missing values last). Owned Antique cards keep neutral backgrounds and a green Owned badge. Augment rarity is selected directly in the value table, with no redundant card dropdown; the separate planner selector remains for selecting an augment there.

- Advanced stats beta: unified Resync includes public event metadata enrichment, clearly provisional (HTTP Valve CDN may lack transport integrity), bounded per-match retrieval and cache. Real production Worker behavior and multi-match coverage still require verification. Existing replay import takes precedence.

- Faster sync uses separate Steam/metadata rate budgets and capability-gated 22s/16s request intervals, with existing throttling and backoff. No change to public metadata provenance.

- One Resync action retrieves history, Steam details and available advanced event data. No separate enable/disable control; first-time sync disclosure includes OpenDota and provisional HTTP metadata. Previously disabled advanced stats are activated on deliberate Resync, not silently on page load. Existing Worker feature gate, rate limits and Stop remain.

- Free Metadata Engine: no paid key; global persistent SQLite cache of public scorecards (24h, bounded) and conservative UTC quotas, circuit breaker on 429, no scraping or IP rotation. Workers Free only; verify plan before deploy. No live coverage guarantee.

- Private beta: same-origin Worker portal, Steam OpenID verified identity, owner allowlist (10 total), server-side daily Resync cap and 5-minute cooldown, expiring/revocable sessions, admin control, atomic rolling 45,000 paid-call cap. Paid calls disabled by default. See TRACKER.md; real login and deployment must be tested before payment. Local GitHub Pages data stays on its original origin; export/import to transfer.

### Private beta rollout (no payment before verification)
1. On the original GitHub Pages app export the tracker backup (Advanced tools & backups) and planner progress separately; keep both originals. The new Worker portal is a different browser origin.
2. Confirm Cloudflare Workers Free, pull main and deploy the existing Worker with `npx wrangler deploy --config backend/wrangler.toml` (do not upgrade the Cloudflare plan).
3. Open the Worker `/login`, inspect the Steam Community HTTPS hostname, sign in, confirm the verified owner and `/admin` access. Verify an uninvited account cannot sync. Import your own backup in the private app. Invite friends by their Dota Friend IDs, up to nine additional accounts.
4. Only after live login, authorization and free sync checks, choose whether to subscribe at OpenDota. Store the API key with `npx wrangler secret put OPENDOTA_API_KEY --config backend/wrangler.toml` (interactive prompt; never paste it in chat or source). A configured key alone does not enable paid calls.
5. In the owner-only admin page set the desired cap (max 45000 actual paid attempts in a rolling 32-date window), deliberately enable paid access, then test one match and check the provider's usage dashboard. Disable paid access at any time in Admin; revoke the key in OpenDota if necessary. The internal cap is not a provider billing guarantee. No paid traffic or real Steam login is exercised by CI.

- Provider diagnostics follow-up: Admin displays independent free/paid cooldowns and offers an owner-only single-match API test after explicit paid enablement. The test counts one Resync and respects existing rate/budget limits. Reload the private dashboard after changing mode; a previous free-mode local pause no longer blocks a paid-mode attempt. No key or paid access is enabled by deployment.

- Authentication diagnostics: the Admin test reports recognized OpenDota key errors without exposing response bodies or secrets. Optional Query parameter mode sends only one explicit GET for comparison, not a scorecard or bulk sync. Bearer remains the normal method; URLs can be recorded by infrastructure. Invalid key errors disable paid access. Do not increase the budget until live verification succeeds.

- Metadata synchronization automatically resumes the same active queue after a short, confirmed internal minute-budget pause. It never raises the budget or begins a new Resync automatically. Long quotas, provider pauses and financial/authorization limits still stop the queue. Requires Worker deploy and private app refresh.

- Paid metadata fast sync: up to 10 match checks/minute when authenticated paid access and dedicated limiter are enabled. Free pace, global limiter, long budgets and configured financial cap are preserved. Pending/unavailable reasons and minimum pacing estimate are displayed; processing at OpenDota can still take longer.

- Turbo paid sync: authenticated batches of up to three matches, with a six-second minimum interval and target of up to 30 match checks/minute. Partial successes are saved before quota pauses, temporary batch errors fall back to safe sequential pace, and all configured financial and longer quotas stay in force. This is a query-rate target, not a guarantee that the provider can return every scorecard.

- Run workspace: one overview and three focused views (shopping, planned augments, souvenirs). Dashboard analytics: compact sortable hero table, metric and difficulty cards, and expandable detailed tables; measured coverage remains explicit.

- Collection progress: automatically recognize known Antiques and Souvenirs in the active player's saved event scorecards, with manual overrides and independent counters. Observed use is not proof of a permanent account unlock. Catalog recommendation order is independent of ownership.

- Direct navigation and independent Antique Index with shared ownership tracking. Party head-to-head compares matching public scorecards from the private server cache, with coverage and paired averages, without additional OpenDota calls. Existing cache retention and public-data limitations apply.

- Party Awards: automatic group podiums for seven measured performance metrics, with individual coverage, shared ranks for ties, and compact teammate history. Up to 10 frequent party members and 200 recent common matches, cache-only in the private portal.

## Optional automatic Cloudflare deployment (no PowerShell needed)
Owner opt-in only; deployment remains disabled until repository variable `MIDWAY_AUTO_DEPLOY=1`.
1. In Cloudflare confirm Workers Free and create a deployment API token restricted to the existing `midway-history-sync` Worker (Editor on that Worker, not account-wide admin). If the dashboard only offers legacy permissions, use the smallest account-scoped Workers editing permission required, never Global API Key. Copy the Cloudflare account ID separately. Do not paste the token into chat or any repository file.
2. In GitHub Settings → Environments create `midway-production`. Restrict deployment branches to the exact branch `main`. Add environment secrets named `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Do not add the OpenDota key; the existing Worker runtime secrets stay in Cloudflare.
3. In Settings → Secrets and variables → Actions → Variables add repository variable `MIDWAY_AUTO_DEPLOY` with value `1` only after steps 1–2. To disable, set it to `0` or delete it; revoke the deployment token in Cloudflare if needed (an already-running deployment may need cancellation).
4. In Actions → Midway data checks → Run workflow select main for the first release. Future pushes to main automatically publish only after audit, browser and worker-runtime succeed. PRs and other branches cannot deploy. The production job serializes deployments and skips stale main revisions; Wrangler is pinned to the tested version. Check the Publish private portal job, then verify login and admin status in the existing portal without making a paid API request.
No account upgrade, new Worker, OpenDota billing change or manual Resync is required. This is deployment automation, not a guarantee against malicious reviewed code: protect main and review workflow changes. The token can change Worker code, so scope and protect it. If the first deployment fails, leave the existing portal intact, inspect the job, and correct the configuration rather than granting broad permissions. The manual deployment command remains a fallback.
