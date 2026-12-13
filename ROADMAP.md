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
- PR #10 pending: local replay directory scan for known unverified matches, replay outcome precedence and comparison coverage. Verify tests and real files.
- Remote replay download is not implemented; validate an authorized public provider against real Midway matches and replay availability first. No guessed salts, private metadata access or player credentials.
