# DraftLab

**A Fearless-Draft-ready draft room and opponent scouting desk for League of Legends coaches.**

Built for the **Cloud9 × JetBrains: Sky's The Limit Hackathon 2026** — Category 2 (LoL Macro Scouting & Draft Management).

Live app: https://alybama.github.io/draftlab/

---

## The problem

Two things eat a LoL coach's prep time before a match:

1. **Fearless draft changes the maths every game.** Champions picked in Game 1 cannot be picked again in Game 2. By Game 3 thirty champions are gone and by Game 5 fifty are. Spreadsheets do not track that; coaches rebuild the pool by hand between games.
2. **Opponent tendencies live in VODs and scattered notes.** "What does this team ban first?", "what do they fall back to in Game 3?", "is banning this champion actually worth a ban?" are answerable from data, but only if someone has already counted.

DraftLab answers both in one screen, and shows the sample size behind every number.

## What it does

**Draft room**
- The real 20-action pro draft order (6 bans, 6 picks, 4 bans, 4 picks), with the correct side on the clock at every step.
- Fearless pool: champions picked in earlier games are locked for the rest of the series, badged with the game they were played in.
- Ban plan for the exact game number you are drafting, computed from the selected opponent, clickable straight onto the board.
- Role tags you can cycle on each pick, undo, series score, Bo1/Bo3/Bo5, print-ready draft sheet.
- Works offline: it needs only `docs/data/*.json`.

**Opponent scouting**
- Ban plan per game number with picks, pick rate, win rate and sample size.
- "What a ban is worth": their win rate with a champion against their win rate in games where the opponent banned it.
- Games 3-5 fallbacks: what they pick once the Fearless pool has taken their first choices.
- Their first picks and first bans, side and first-pick context league-wide.

**Our draft (self-scout)**
- The same engine pointed at Cloud9 Kia, to catch patterns the opponent can see.

## The data

Every number comes from **GRID's official esports data**, published for this hackathon in `cloud9esports/stl-hackathon-2026-grid-starter`:

| | |
|---|---|
| Valid games | **1,697** |
| Series | **728** |
| Teams | 44 |
| Champions | 156 |
| Patches | 15.1 → 16.17 (2025-2026 season) |
| Leagues | LCK, LEC, LTA North, LTA South, LCS |

Two checks the pipeline prints on every build:

- **Draft order:** 1,679 of 1,697 games match the standard 20-action order exactly. The other 18 are feeds missing a single action; they are still counted for picks and bans.
- **Fearless:** across 728 series, **zero** had a champion picked twice. The dataset is fearless draft, which is why the board locks picks rather than bans.

The raw data is licensed to entrants for the hackathon and **may not be redistributed**, so this repository contains only aggregate counts and rates (`docs/data/aggregates.json`). The pipeline reads the GRID clone from `STL_DATA_DIR` and never writes raw events.

## Run it

```bash
# 1. the data (kept outside this repo)
git clone --filter=blob:none --sparse https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git
cd stl-hackathon-2026-grid-starter && git sparse-checkout set lol meta && cd ..

# 2. aggregates
pip install zstandard
STL_DATA_DIR=../stl-hackathon-2026-grid-starter python3 pipeline/ingest.py
python3 pipeline/build.py

# 3. the app (no build step, no dependencies)
python3 -m http.server -d docs 8080
```

`pipeline/ingest.py` streams every LoL series feed and extracts each `team-picked-character` / `team-banned-character` event with its draft slot. `pipeline/build.py` joins those to the per-game table (patch, game number, sides, winner) and writes the two scopes the app uses: the 2026 season (patches 16.x, 444 games) and all of 2025-26.

## Method, in one paragraph

Win rates are shrunk toward 50% with a 2.5-win prior so a two-game sample cannot top a table. Ban threat is pick rate at that game number multiplied by shrunk win rate. Ban value compares a team's win rate with a champion against its win rate in games where the opponent banned that champion — the difference is what the ban actually buys. No player-level champion mapping is published, so the app never claims "player X plays champion Y"; roles are assigned by hand, the way a coach drafts.

## Layout

```
pipeline/ingest.py    GRID feeds -> draft actions (streaming, no raw data written)
pipeline/build.py     draft actions + meta -> docs/data/aggregates.json
docs/                 static app: index.html, styles.css, js/{core,scout,app}.js
docs/data/             aggregates.json, champions.json, champion icons (Data Dragon)
tests/smoke.py        end-to-end check: a full 20-action draft, Fearless lock, all views
```

## Credits and licence

Code: MIT. Champion names and icons: Riot Games via Data Dragon. Esports data: GRID, used under the hackathon licence.

DraftLab isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
