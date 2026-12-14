# History
- 2026-12-13: V18 published to main; Pages configured and user confirmed site opens.
- 2026-12-13: Created project-context and v19-foundation. Internal audit: 26 antiques, 31 heroes, 39 components, 184 souvenirs. Recipe totals and embedded JSON consistent. External game accuracy and artwork remain unverified.

- 2026-12-13: PR #1 opened for V19 foundation. Added scripts/audit.mjs, CI workflow, original favicon, persistent EN/PT UI dictionary, progress import validation and recovery backup, optimizer budget guards. Not merged; full localization, browser tests and source/image validation pending.

- V19 PR #1: initial data/syntax CI passed (run 49160523686). Added desktop/mobile Chromium smoke coverage and wired it into CI; latest-head results pending. No merge performed.

- 2026-12-13: Fixed browser CI by pinning Ubuntu 24.04. Expanded EN/PT dictionary (117 additions), optimizer allocation and ranking, quality dashboard and weekly external report workflow. First external audit: 234/235 reachable image references, one missing. Direct source comparison: 184 relic IDs and 365 numeric augment vectors matched. Browser and data checks passed on preceding head. Remaining translations and game-source validation pending; no merge performed.

- 2026-12-13: User prioritized automatic player match history. Created stacked PR #2 with experimental Steam local sync/CLI, exact sequence checks, separate tracker UI, per-account deduplication, fixture tests and privacy safeguards. No real Steam credentials or live match retrieval yet. Both PRs remain open.

- Tracker follow-up: valid-format owner ID supplied privately; public profile/API access unavailable. Need known event match ID and private API environment. No personal IDs added to repository.

- Tracker follow-up: received a fresh in-game results screen as private ground truth. Confirmed Game Coordinator history protocol includes explicit event-games flag; live match access and replay extraction remain untested. No personal match identifiers committed.

- 2026-12-13: Real private replay decoded. Found authoritative VBKV event results in message 557 and account/slot in message 558; exact screenshot statistics matched. Added client-side replay parser, tracker import/enrichment, synthetic test fixtures and documentation to PR #2. Personal replay/results excluded from GitHub; live full history discovery remains pending.

- 2026-12-13: User dropped automatic discovery. Replaced sync interface with replay-first Player Tracker, explicit Steam ID instructions, multi-file import, local backups, cumulative stats, chronological chart, hero/difficulty groups, filters and match details. Added analytics and browser fixtures. No merge; latest CI status in MASTER.

- 2026-12-13: At user request merged PR #1 then retargeted and merged PR #2 into main after successful audit and browser CI. Verified Player Tracker navigation and analytics script in main; no open PRs. Latest Pages deployment not yet confirmed; real replay browser test still pending.

- 2026-12-13: User screenshot still shows V18 after merges; verified main contains V19 Player Tracker and post-merge CI passed. No latest page_build run found; Pages deployment requires investigation/re-run. No app changes.

- 2026-12-13: User screenshot confirmed V19 live and Steam ID saved, no replay imports. Created PR #3 to prioritize tracker as default landing page, add onboarding/dropzone, clarify import requirement, collapse empty charts and manual history, and defer hero pool dialog. Tests added; CI not yet confirmed, not merged. Offered private JSON backup for immediate test.

- 2026-12-13: User clarified remote history fetch is required. PR #4 implements consent-based history refresh, provisional/verified merged analytics, private-key Worker scaffold, and mock tests. Endpoint intentionally blank until live validation; PR #3 CI passed, both PRs still open. No private data committed.

- 2026-12-13: At user request merged PR #3 and #4 in order after both audit and browser CI passed. Main updated; online history remains unconfigured pending live validation. Pages deployment not confirmed.

- 2026-12-13: Screenshot confirms homepage/history UI live, service still disabled. Explained private key and real account-history validation prerequisite before deployment. No app changes.

- 2026-12-13: Steam key created; advised rotation after screenshot exposure and private local read-only diagnostic. No credentials recorded, no application changes.

- 2026-12-13: Initial private Steam API test failed without diagnostic status. Requested separate safe endpoint checks; no app changes.

- 2026-12-13: Real user-side Steam WebAPI history test succeeded (status 1, 100 results, known event match found). Individual discovery proven for a known match. Sequence enrichment and full event coverage still need validation; rotate exposed credential before deploying. No private account IDs, match IDs or secrets committed.

- 2026-12-13: User confirmed Steam history pagination metadata (201 total, 101 remaining) and known event record with sequence ID and lobby 12. Detail retrieval and older-page requests still pending. No personal identifiers or credentials committed.

- 2026-12-13: Cloudflare Worker production build 0872a4bd succeeded, both rate-limit bindings present. Runtime secret, live sync test and frontend endpoint configuration remain pending. No app changes.

- 2026-12-13: Owner confirmed production Worker URL enabled and runtime secret encrypted. Direct test blocked by assistant runtime DNS; requested local POST validation without credentials. No app change.

- 2026-12-13: Live Worker POST failed; attached output contained old direct Steam response (70 recent candidates, 30 old event matches). Opened PR #5 for basic-history fallback, larger pages, event cutoff, source-priority dedupe and sanitized errors. No merge or live fix confirmed.

- PR #5 CI completed successfully (49175623360); mergeable, not merged. Next verify redeployment and live Worker response.

- Owner authorized PR #5 merge; merged at 230c5083e414560ca31e9211180c1bbf09da7d5e after successful audit/browser CI. Main verified. Cloudflare deployment and live Worker retest pending; public sync remains disabled.

- Owner screenshot confirms Cloudflare PR #5 deployment Ready and active (ea63b9b6). Next live POST validation; public frontend endpoint remains disabled.

- Owner retest after PR #5 deployment failed at history/network-or-timeout. Found documented Cloudflare redirect:error compatibility mismatch; opened PR #6 with manual no-follow redirects, global fetch receiver and regression tests. Not merged; live verification pending.

- PR #6 CI passed (49176846771), mergeable; pending merge and live validation.

- PR #6 merged at 4ecc8c1083301258eaa238fd76b04ad98920aa99 after successful audit and browser CI. Main verified. Pending Cloudflare redeployment and real Steam sync retest; frontend remains disabled.

- Owner screenshot confirms PR #6 Worker deployment Ready, active bba2e097. Requested live POST retest; no frontend activation or app changes.

- 2026-12-14: Owner confirmed live Worker sync success: 100 discovered, 71 imported, four enriched, known match found, no warnings. Opened PR #7 to enable frontend public endpoint and prioritize sync; updated mocked browser tests and docs. No merge yet; live browser verification and enrichment backlog remain.

- 2026-12-14: Merged PR #7 after audit/browser CI passed; public Worker URL configured on main. Created PR #8 for progressive details of existing history records, bounded request validation, coverage, retry rotation, preservation and tests. CI queued; PR #8 unmerged. Hosted UI and backfill not yet verified.

- Owner screenshot showed old frontend; verified main config and successful push CI, Pages publication still in progress at lookup. PR #8 audit/browser passed; remains unmerged.

- 2026-12-14: Owner confirmed hosted browser synchronization with 71 Steam candidates and four detailed matches. Partial stats are visible; PR #8 next. No app changes.

- 2026-12-14: PR #8 merged after passing CI. Opened PR #9 for opt-in automatic detail batches, cancel/resume, measured KPI labels, cumulative graph and tests. Third-party API evidence documented. PR #9 not merged; live backfill and advanced statistics still unverified.

- 2026-12-14: PR #9 merged after passing CI. Created PR #10 for local replay folder matching, exact identity checks, outcome comparison and coverage. Remote replay discovery research found GC dependency; live Midway lookup unavailable. PR #10 remains open and live automatic detail completion unverified.

- PR #10 merged at 007c1d9e2a151f30ebe47441375ed1fcd0746d8f after successful audit/browser CI. Main verified. Pages publication and real replay folder test pending.

- 2026-12-14: Created PR #11 for consent-based one-click history pagination and automatic Steam detail enrichment. Real OpenDota event lookup succeeded but lacked GC data, metadata and replay locator; generic combat stats differed from event scorecard. Remote download still blocked. PR #11 open; CI pending.

- PR #11 merged at f594588255af15fa7f2da480cb1910f2b3de32b0 after passing audit and browser tests. One-click history/pagination/details confirmed in main. Hosted validation pending; remote replay acquisition still unresolved.

- Owner confirms live automatic detail enrichment progressing. Created PR #12 operator-only GC locator diagnostic, offline fixtures; pending live validation. Discussed increasing throughput to about ten matches/min with adaptive throttling, no speed code changes yet.

- Owner clarified intended group is at most 5–6 friends. Revised throughput recommendation for small group, retaining rate-limit protections; no application changes.

- Owner approved small-group speed configuration. Opened PR #13: ten details per 32s with negotiated capability, bounded lookup budget and adaptive retry. Existing tab and production unchanged. CI pending; PR #12 tests passed but live GC proof remains unverified.

- Product brainstorming: friend-group Party Hub, leaderboard, team builder, build analysis, progression, post-match analysis and gaming-oriented redesign. Proposals only; no new app code or merge. Preserve opt-in sharing and metric coverage.

- Owner approved starting V20 friends-first direction. Opened PR #14 with initial visual shell, grouped navigation, local Party Hub, leaderboards, team builder, build usage, personal records and tests. No merge; full visual review and replay acquisition pending.

- Integrated #12 and #13 after CI. Reconciled #14 conflicts by carrying V20 onto updated main as #15; closed original #14 as superseded. Combined tests retained; #15 audit passed, browser pending at checkpoint.

- PR #15 merged at b0a7286fa14c7dd4705320a6e105edf364980ad5 after combined audit/browser CI passed. Main retains GC, adaptive sync and Party tests. Original #14 superseded. Production V20/Worker validation pending.

- Owner reported repeated Complete details clicks, with 56/71 details and live ten-record capability. PR #16 adds continuous bounded pass, resume on return/reload, and clear incomplete status. Pending CI/merge. Exact interruption cause unverified.

- Expanded PR #16 into V20.1 one-click dashboard, daily calendar, expandable match cards, hidden maintenance, measured-only stats and non-destructive Steam team lineup backfill. Corrected browser fixture selector. Final head CI pending browser at checkpoint; owner authorized merge after checks. Exact event data source not yet validated.

- PR #16 merged at af2227fbfb7012042687300894616da2868545b7 after all final checks passed. V20.1 dashboard and continuous sync in main. Live Pages/Worker and event data source still require validation.

- Verified V20.1 Pages published; main browser CI infrastructure failure (Microsoft apt 403 before test) retried. Explained max-per-run metric and GC live proof next steps; no code changes.

- Main browser CI retry passed. PR #17 adds Most deaths terminology and end-to-end operator-only replay locator/download/parser validation. Live authorized GC session and HTTPS replay access unverified; no public automatic download yet.

- Created PR #18 for souvenir library redesign and localized rarity/hero-pool presentation; database unchanged. PR #17 CI passed. Clarified one-time operator Steam authorization and live replay proof still needed. No merge.
