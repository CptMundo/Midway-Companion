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

## Beta release — 2026-12-14
- Dashboard and navigation streamlined; hero usage and win-rate podiums (minimum five known results).
- Automatic teammate ranking prepared; deploy history Worker separately and verify real public response; add public persona names only after confirming permitted scope.
- Skill and souvenir augment catalog; planner notes. Verify official names, art, item and skill socket/stacking rules before claiming complete build validation.
- GC live access remains disabled. Browser/device and live synchronization checks required before release claim.

- Party polish: public profile names/avatars via official API, podium, compact expandable cards, filters and paging, collapsed optional snapshot tools. Verify live after Worker redeploy; missing/private profiles use ID fallback.

- Party follow-up: three-run minimum across all automatic rankings and counts; use only public persona/avatar fields regardless of full profile visibility, with safe lookup diagnostics.

- Fix legacy teammate coverage: recheck incomplete public IDs via exact sequence once per match, preserve replay results, and expose full/partial/missing coverage. Validate against actual player history after Worker deployment; never infer anonymous identities.

- Final layout polish: adjacent calendar/history, aligned podiums, compact footer, manual history under More, no default hero on idle planner, short public-match-data note.

- Final polish: always-visible active/passive Antique effects, history-derived hero unlocks, and removal of Unknown as a Dashboard result filter.

- Compact returning Dashboard, tight spacing, scrollable non-shrinking match rows, all Antiques before hero selection, source-linked skill art across augment catalog.

- Visual follow-up: align activity panels, clickable hero-stat column sorting, neutral owned cards and direct rarity selection in augment tables.

- Public metadata acquisition experiment: OpenDota documented parse request (opt-in, bounded) → verified replay locator → public Valve .meta.bz2 → shared scorecard parser. Offline fixtures only; validate a consenting real player's recent match before production integration. GC login remains disabled.

- Metadata beta: operator confirmed one live HTTP public metadata decode; add opt-in Worker and Resync stage, validate actual deployment, losses, coverage and quotas before public release.

- Faster bounded sync: separate rate budgets, 22s Steam and 16s metadata spacing, retain 429 backoff; confirm actual latency and coverage in deployed beta.

- Unified Resync: remove redundant advanced-stat switch; one user-initiated sync covers all available public match data, preserving disclosure, backend capability and pacing.

- Hosted metadata troubleshooting: native response streaming and stage-specific error codes, validated HTTPS-to-HTTP transport fallback, retest known match after deployment.

- Correct hosted metadata fetch compatibility (manual redirects with rejection and bound global fetch); verify known real match after redeployment.

- Add actual workerd integration regression rather than only Node mocks; determine remaining hosted metadata error before redeploying.

- workerd integration passed with mocked upstreams; temporary read-only remote dev probe to isolate actual network/body failure without production deployment.

- Free-only metadata: global SQLite quota/circuit breaker and shared match cache, stop advanced sync when quota exhausted. Await live validation and authorized free provider collaboration; no subscriptions.

- Private beta: validate Steam authentication on real deployment, invite-only access, server grant limits, rolling paid-call cap and admin controls before any paid API activation. No independent security audit yet.
