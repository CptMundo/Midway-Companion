# Roadmap

## Initial release — V18
- Publish the generic HTML and souvenir reference database through GitHub Pages.
- Test hosted import/export, desktop and mobile rendering.
- Verify external icon URLs and identify missing icons without inventing images.

## Data quality
- Audit antique recipes, souvenir effects, augment values and hero compatibility against source data.
- Keep game-data snapshots dated and retain source references.
- Clearly mark unverified gameplay recommendations and missing artwork.

## Maintenance
- Separate application logic, styling and data when practical.
- Add automated integrity tests and a reproducible data-update workflow.
- Track changes through pull requests and a changelog.

## V19 foundation
- Automated data and JavaScript syntax checks.
- Safe backup import/export with existing save compatibility.
- English/PT localization in stages; original favicon.
- Optimizer inventory and budget reliability.
- External game-source and artwork validation; browser smoke tests.

## Priority — Player Tracker (replay-first)
- Steam ID onboarding and batch replay import; private local per-account storage.
- Dashboard, filters, performance trends, hero/difficulty stats and detailed run history.
- Validate browser parser against real replays at multiple difficulty levels; test larger histories and backup recovery.
- History discovery by Steam ID is now a priority; verify public WebAPI against known real event match. If incomplete, use an authorized Game Coordinator provider with include_event_games. Deploy only after real validation, with private credentials and rate limiting.
- Keep replay import as detailed enrichment; automatic replay download is not required.

## Player Tracker — live history next steps
- PR #7 merged: live account history backend validated for one real account; verify hosted browser sync.
- PR #8 pending: detail backfill in batches of four, retry rotation and coverage; validate actual detail results after deployment.
- Compare Steam outcome flags with real event replay outcomes before treating win rate as confirmed; distinguish missing advanced metrics from zero.
- Evaluate efficient automatic enrichment within quotas only after manual backfill is validated; no promise of complete history or detailed statistics.

## Automatic detail coverage
- PR #8 merged; verify production detail requests.
- PR #9 pending: opt-in automatic bounded pass, 65s between requests, coverage labels and cumulative runs chart. Validate CI and live browser behavior before broader automation.
- Advanced event fields: third-party sequence API notes support keeping difficulty/souvenirs/augments and combat metrics unknown until replay or authorized source validation. Investigate replay retrieval without collecting player credentials.

## Replay enrichment and validation
- PR #9 merged; verify real automatic detail completion and coverage on hosted tracker.
- PR #10 merged: local replay directory scan for known unverified matches, replay outcome precedence and comparison coverage. Verify tests and real files.
- Remote replay download is not implemented; validate an authorized public provider against real Midway matches and replay availability first. No guessed salts, private metadata access or player credentials.

## One-click player experience — priority
- PR #11 merged: one Steam ID, one consent, automatic history pagination and available Steam detail enrichment; future-visit refresh. Verify live after CI/merge.
- Actual public OpenDota lookup for a known event match had no GC data or replay locator. Investigate a permitted dedicated service connected to the Dota Game Coordinator; validate at least one real event locator and replay before public automatic download. Keep advanced metrics unknown until exact event data is available.

## Sync performance and GC feasibility
- Trial five Steam detail records per approximately 30–32 seconds, staggered requests, adaptive throttling and shared quota controls; no changes approved or implemented yet.
- PR #12 merged: validate isolated operator GC locator proof and real replay availability before public remote downloading.

## Small-group speed optimization
- PR #13 merged: ten detail lookups per 32s with compatible fallback and adaptive backoff. Verify tests, Worker and Pages deploy, then actual throughput. Intended users: 5–6 friends.

## Proposed product direction — friends-first (not yet approved for implementation)
- Foundation: merge/test faster sync and validate authorized GC replay locator; keep data coverage truthful.
- Party Hub: voluntary profile snapshots/local comparisons, shared match IDs, group history, leaderboards; no public personal data by default.
- Team Builder: unlocked hero inputs, role coverage, source-backed and sample-aware suggestions.
- Build analytics, personal records/progression and post-match round/build detail depend on verified event data; avoid invented statistics.
- Design rework: game-themed dashboard, compact profile header, simplified navigation, collapsible advanced sync/tools, meaningful time-series and responsive layouts. Keep existing storage and functions.

## V20 approved — implementation started
- PR #14 superseded by PR #15: Midnight Carnival shell and Party Hub MVP, opt-in local snapshots, shared matches, measured leaderboards, team suggestions, builds and records. See V20_PLAN.md on v20-integrated branch.
- Next: integrate/test PRs #12/#13/#14 with overlap reconciliation; verify Worker, Pages and real browser/friend profiles. Complete actual GC locator/download proof before remote replay retrieval.
- Iterate redesign per screen, advanced post-match analysis and achievement mapping; evaluate group snapshot refresh with consent, do not promise full event data.

## Integration checkpoint
- #12 and #13 merged; GitHub Pages deployment for #13 succeeded. Cloudflare production capability not yet verified.
- #14 closed as superseded by #15, cleanly based on updated main with all combined tests. Final browser test is the remaining merge gate.

- PR #15 merged after combined CI success. Next: hosted V20, Worker capability and friend snapshot verification; GC proof remains pending.

## Continuous sync reliability
- PR #16 merged: all pending IDs, bounded automatic second pass, hidden-tab pause and resume, tab checkpoint, explicit cancel. Validate live one-click completion; distinguish unavailable Steam data and replay-only metrics.

## Player-first V20.1
- PR #16 expanded: one-click Steam onboarding, automatic continuation, activity calendar, match detail cards, measured-only stats, team heroes backfill. Final CI and merge gate.
- No replay download required of players. Operator-only GC feasibility and automatic event scorecard enrichment remain the priority; preserve unknown fields until verified. Validate Cloudflare deployment and existing-match lineup refresh after merge.

- PR #16 merged after final CI success; verify hosted dashboard and Worker lineup updates, then continue automatic event-source research.

## Event scorecard validation
- PR #17 pending: operator-only authenticated locator plus bounded download/parser proof; label Most deaths. Verify CI then test one real recent public event match with authorized operator. HTTPS CDN support and event availability remain uncertain. No player replay requirement; hosted automated enrichment only after positive live proof.

## Souvenir library UX
- PR #18 pending: compact matching catalog, explicit rarity tiles, compatible hero chips, EN/PT labels, preserved collection. Verify combined checks before merge. PR #17 passed offline CI; actual operator replay access remains unverified.
