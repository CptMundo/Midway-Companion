# Midway Companion — current state
Updated 2026-12-13.
Repository: https://github.com/CptMundo/Midway-Companion
Live site: https://cptmundo.github.io/Midway-Companion/
Production branch main: V18; first Pages deployment confirmed by Victor's screenshot.
Source: single-file index.html with embedded app data; souvenirs.json is a reference snapshot. Local storage key midway-run-planner-v1.
Baseline structural audit (2026-12-13): 26 antiques, 31 heroes, 39 component recipes, 184 souvenirs. All antique route sums match stored totals using the current base-price table; no unknown priced leaves; souvenir JSON matches the embedded data; zero duplicate souvenir names/IDs, empty effects or missing image URL fields. This is internal consistency only; external images, game accuracy and browser behavior are not fully verified.
Development: PR #1 (https://github.com/CptMundo/Midway-Companion/pull/1), head bd6b5bca3c23270a4b2521fb257909eb28faacd6; open, not merged. Adds CI data/syntax audit, initial EN/PT localization, original SVG favicon and header, validated import with pre-import recovery download, and optimizer affordability guards. CI run 49160523686 started; browser smoke testing and full translations remain pending. Production remains V18.
Priorities: automated data/syntax checks, safe backups, incremental EN/PT localization, branding, optimizer reliability, source-backed game data and image audits. No autonomous update engine exists yet.
