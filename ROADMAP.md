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
