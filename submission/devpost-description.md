# DraftLab — the Fearless draft desk for League of Legends coaches

## Inspiration
Cloud9's coaches draft a best-of-five the way most teams do: a spreadsheet, a notes doc and a lot of memory. Fearless draft makes that expensive. Every champion you play in Game 1 is gone for Game 2, so the pool shrinks by ten champions a game: by Game 3 thirty are unavailable and by Game 5 fifty are. The plan you wrote on Monday is stale by the third game, and the opponent's tendencies are buried in VODs nobody has time to scrub.

We wanted one screen that answers the three questions a coach actually asks before a series: what do they take in Game 1, what is worth banning, and what do they fall back to when their pool is gone.

## What it does
**Draft room.** The real 20-action pro draft order with the correct side on the clock at each step, bans and picks in the right sequence. The Fearless pool is tracked across the series: every champion picked in an earlier game is locked and badged with the game it was played in, so the board is always showing the pool you actually have. The opponent's ban plan for the exact game number you are drafting sits under the board, and one click puts a champion into the next ban slot. Undo, role tags, series score, Bo1/Bo3/Bo5, a print-ready sheet, and it runs offline.

**Opponent scouting.** Pick an opponent and get: their ban plan by game number (picks, pick rate, win rate, sample size), "what a ban is worth" (their win rate with a champion against their win rate in games where the opponent banned it), their Games 3-5 fallbacks, their most frequent first pick and first ban, and league context such as blue-side and first-pick win rates.

**Self-scout.** The same engine pointed at Cloud9 Kia, because a pattern you can see in your own draft is a pattern the other coach can see too.

## How we built it
A Python pipeline streams every GRID LoL series feed, extracts each `team-picked-character` / `team-banned-character` event with its draft slot, joins it to the per-game table for patch, game number, sides and winner, and writes aggregate counts. The app is a dependency-free static site: HTML, CSS and three small JavaScript files, with champion art from Data Dragon. No build step, no API keys, no server.

Two checks run on every build and are shown in the app's Method page:
- **Draft order:** 1,679 of 1,697 games match the standard 20-action order exactly. The other 18 are feeds missing a single action; they still count for picks and bans.
- **Fearless:** across 728 series, zero had a champion picked twice. The dataset really is fearless draft, which is what the board's core mechanic depends on.

## Data
1,697 valid games, 728 series, 44 teams, 156 champions, patches 15.1-16.17, from LCK, LEC, LTA North/South and LCS, all from GRID's official hackathon dataset. The licence forbids redistributing the data, so the repo carries only aggregate counts and rates; the pipeline reads the GRID clone from an environment variable and never writes raw events.

## Judging criteria, in our words
- **Technological implementation:** a streaming ingest over 745 compressed series feeds, a verified draft-order model, a Fearless state machine, and a stat engine with sample-size shrinkage, all wired into a board that runs offline.
- **Design:** one screen for the draft, one for the opponent, one for us. Every number carries its sample size, so a coach can see whether a 100% win rate means nine games or one.
- **Potential impact:** it removes the two jobs that eat pre-match prep: tracking the shrinking Fearless pool by hand, and counting opponent tendencies.
- **Quality of the idea:** scouting tools show dashboards; this one puts the numbers back into the draft board at the moment of the decision, and treats the shrinking pool as the central object rather than an afterthought.
- **Presentation:** the video shows a full Game 1 draft, the Fearless lock into Game 2, and the scouting numbers that drove the bans.

## What's next
Per-player champion pools once a player-level mapping is available, patch-window weighting so older patches fade, and a live import of a coach's own scrim drafts in the same format.
