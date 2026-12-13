# Midway Companion — current state
Updated 2026-12-13.
Repository: https://github.com/CptMundo/Midway-Companion
Live site: https://cptmundo.github.io/Midway-Companion/
Production branch main: V18; first Pages deployment confirmed by Victor's screenshot.
Source: single-file index.html with embedded app data; souvenirs.json is a reference snapshot. Local storage key midway-run-planner-v1.
Baseline structural audit (2026-12-13): 26 antiques, 31 heroes, 39 component recipes, 184 souvenirs. All antique route sums match stored totals using the current base-price table; no unknown priced leaves; souvenir JSON matches the embedded data; zero duplicate souvenir names/IDs, empty effects or missing image URL fields. This is internal consistency only; external images, game accuracy and browser behavior are not fully verified.
Development: PR #1 (https://github.com/CptMundo/Midway-Companion/pull/1), head 2d37acb9e4cc37ad484de95dd27db0cf42fadb92; open, not merged. Adds data/syntax CI, initial EN/PT dictionary, original SVG favicon/header, validated progress import with pre-import backup download, optimizer affordability guards, desktop/mobile Chromium smoke script and CI job. Data/syntax audit passed on preceding head (run 49160523686). Latest-head browser and audit checks not confirmed yet. Full localization and external game-source/artwork validation pending. Production remains V18.
Priorities: automated data/syntax checks, safe backups, incremental EN/PT localization, branding, optimizer reliability, source-backed game data and image audits. No autonomous update engine exists yet.
