# V20 — Friends-first product foundation
The Midnight Carnival shell uses a dark purple/gold palette, compact top navigation, grouped Library/Tools and responsive party panels. Existing tracker, planner, achievements and data-quality functions remain in place. This is the first visual pass, not a complete redesign of every screen.

## Party Hub
The currently selected tracker account is included locally. Up to five friends may voluntarily send a JSON snapshot exported from Party Hub or their existing tracker backup. The recipient imports each snapshot, assigns a display name and may replace it with a newer snapshot for the same account. Snapshots remain in a separate localStorage key; they are never uploaded, published, or authenticated. Users must agree before sharing their match records and account ID. No server, group login or automatic cross-device sync is added.

- Overview: unique match IDs, matches in common, shared provisional/verified outcomes, per-player rankings with measured denominators, difficulty filter, and match-level team cards. Replay outcome wins over a Steam flag; conflicting replay results are unknown.
- Team Builder: select four players, optionally enter unlocked heroes, otherwise use heroes observed in history. Roles use the existing dated community tier list. Evaluate up to eight observed/entered heroes per person and return up to three distinct-hero options by role coverage then observed experience. No predicted win rate or claim of optimal composition.
- Build Analytics: count usage of replay-confirmed item/souvenir/augment IDs per hero/difficulty and show wins/known outcomes plus sample sizes. Not causal advice.
- Records: highest verified cleared difficulty, observed personal bests and clears. Does not mark game achievements as unlocked.

## Remaining work
1. Merge and verify adaptive sync PR #13 in production; validate the operator GC probe PR #12 and authorized remote replay availability before implementing automatic downloads.
2. Improve each existing screen with desktop/mobile screenshots, accessibility checks and a common design system; regroup advanced tracker controls without interrupting live sync.
3. Upgrade post-match analysis with exact round/build comparisons, per-role and per-difficulty views; investigate automatic group snapshot refresh only with explicit consent and suitable storage/access controls.
4. Improve source-backed suggestions and achievement progression once verified replay data is available.
5. Validate real friend data and unknown/missing fields. No synthetic statistics shown to users; fixture data exists only in tests.

Existing application data is unchanged. CI tests synthetic snapshots, navigation, deduplication and tracker preservation. Live verification remains necessary.
