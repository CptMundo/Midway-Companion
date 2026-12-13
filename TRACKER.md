# Player Tracker — replay-first
The user enters their SteamID64 or Dota Friend ID once. The dashboard imports one or more downloaded Midway replays (.dem) and calculates personal statistics locally. No Steam API key, login, automatic match discovery or hosted backend is needed. Entering an ID alone does not retrieve history. Only imported matches are counted.

## Getting started
1. Open https://store.steampowered.com/account/ and copy the 17-digit Steam ID under the account name, or copy the numeric Dota Friend ID from the in-game profile.
2. Open Player Tracker and save the player ID.
3. In Dota 2, open match history, enable Show Event Games, and download Midway replays.
4. In Steam Library, right-click Dota 2 → Manage → Browse local files, then game/dota/replays. Choose one or more uncompressed .dem files in the tracker (max 256 MB per replay).
5. Export a backup periodically; data stays in browser localStorage, per account and per origin. Backups can be imported without the original replay.

## Dashboard
- Total imported runs, wins/losses, win rate among known outcomes, play time, distinct souvenirs encountered.
- Chronological performance chart; damage, healing, boss damage, damage taken, kills, deaths, gold, duration or cumulative win rate.
- Totals, averages, maximum values and measured-run counts (missing values are not zeros).
- Hero and difficulty breakdowns; filters for hero, difficulty, outcome and period.
- Individual run cards with result, final build, souvenir/augment details and round history. Match IDs deduplicate imports. Manual and old experimental Steam candidates remain separate, excluded from the dashboard.

## Data source and limits
The Source 2 replay parser reads original dark_carnival event post-game metadata (message 557, field 3/5, VBKV), match details (558), and replay footer. A private real replay was independently decoded and compared with its in-game results; no personal data or actual replay is in this repository. The browser parser has synthetic tests, and independent real-file browser validation remains pending. Difficulty ascension + 1 was confirmed for D2 only. Souvenirs seen do not imply collection ownership. Imported JSON backups are not independently authenticated. Replay files are processed locally; browser storage has quotas and users should keep backups. The experimental CLI and local Steam bridge are retained for reference, not part of the player workflow. No automatic discovery/download is planned in the current scope.
