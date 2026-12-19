# Methodology: how DraftLab turns GRID draft logs into a coach's screen

## The problem we picked

Category 2 asks for something that removes spreadsheet work from a coach's pre-match prep. Fearless draft is where that work explodes. In a best-of-five, every champion played in an earlier game is unavailable later, so the pool a team can draft from shrinks by ten champions per game: thirty gone by Game 3, fifty by Game 5. Coaches track that by hand, in a sheet, while also trying to remember what the opponent takes first and what they fall back to when their comfort picks are gone.

So we built the thing a coach needs at the moment of the decision, not another dashboard: a draft board that knows the Fearless pool, and a scouting engine that feeds the board numbers with sample sizes attached.

## Step 1: get the data into a shape we trust

GRID publishes one compressed feed per series. The pipeline streams each feed, pulls every `team-picked-character` and `team-banned-character` event with its slot number, and joins it to the per-game table for patch, game number, side and winner. Sessions GRID flags invalid are dropped.

Two checks run on every build, and both are printed in the app rather than hidden in a log:

- **Draft order.** 1,679 of 1,697 games match the standard 20-action professional draft order exactly. The remaining 18 feeds are missing a single action; they still count for picks and bans, and they are excluded from anything that depends on slot position.
- **Fearless.** Across 728 series, zero had a champion picked twice. This is the assumption the whole board rests on, so we verified it instead of trusting the label: the dataset really is fearless draft, which is why the board can lock a champion for the rest of a series.

The result: 1,697 valid games, 728 series, 44 teams, 156 champions, patches 15.1 to 16.17, across LCK, LEC, LTA North/South and LCS. The licence forbids redistribution, so the repository carries aggregate counts and rates only; raw events never leave the local clone.

## Step 2: make the numbers honest

A scouting tool fails quietly when it shows a 100% win rate built on one game. Three rules keep the app from doing that:

1. **Shrinkage.** Win rates are pulled toward 50% with a 2.5-win prior, so a two-game sample cannot top a table. The raw count is always shown next to the shrunk rate.
2. **Ban value, not ban popularity.** For a champion we compare the opponent's win rate when they had it against their win rate in the games where the opponent banned it. The gap is what a ban is actually worth, and it is shown with both sample sizes.
3. **No invented player mapping.** The aggregate carries no player-level champion attribution, so nothing in the app claims "player X plays champion Y". What the data supports is team-level tendency, and that is all the app states.

## Step 3: put the numbers where the decision happens

The draft room runs the real 20-action order with the correct side on the clock at each step. The Fearless pool sits inside the board: champions played in an earlier game are locked, badged with the game they were played in, and cannot be drafted again. Under the board is the opponent's ban plan for the exact game being drafted, with pick rate, win rate and sample size, and one click puts a champion into the next ban slot.

The scouting page answers the three questions a coach asks before a series: what do they take in Game 1, what is worth banning, and what do they fall back to when their pool is gone. The self-scout page runs the same engine against our own drafts, because a pattern we can see in our draft is a pattern the other coach can see too.

## Step 4: make it survive a venue

The app is static: HTML, CSS and three small JavaScript files, champion art from Data Dragon, no build step, no API keys, no server. It runs from a file share with no connection, which is what a booth or a backstage laptop actually looks like. The pipeline is only needed to rebuild the aggregates, and the app degrades to the shipped aggregates if it never runs.

## Limits we are open about

- Patch drift: the league-wide scope spans patches 15.1 to 16.17, so every page also offers a 2026-season scope that narrows to patches 16.x. Older patches are not weighted down yet.
- No player-level pools until GRID publishes a player mapping.
- Bans repeat across a series in this data; picks do not. The board treats bans the way a coach does, by hand.
