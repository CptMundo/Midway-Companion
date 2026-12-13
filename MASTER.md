# Midway Companion — current state
Updated 2026-12-13.
Repository: https://github.com/CptMundo/Midway-Companion
Live site: https://cptmundo.github.io/Midway-Companion/
Production branch main: V18; first Pages deployment confirmed by Victor's screenshot.
Source: single-file index.html with embedded app data; souvenirs.json is a reference snapshot. Local storage key midway-run-planner-v1.
Baseline structural audit (2026-12-13): 26 antiques, 31 heroes, 39 component recipes, 184 souvenirs. All antique route sums match stored totals using the current base-price table; no unknown priced leaves; souvenir JSON matches the embedded data; zero duplicate souvenir names/IDs, empty effects or missing image URL fields. This is internal consistency only; external images, game accuracy and browser behavior are not fully verified.
Development branch v19-foundation created; no merge or checks claimed yet.
Priorities: automated data/syntax checks, safe backups, incremental EN/PT localization, branding, optimizer reliability, source-backed game data and image audits. No autonomous update engine exists yet.
