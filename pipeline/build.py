#!/usr/bin/env python3
"""Build aggregate tables for the DraftLab web app from extracted draft actions.

Two scopes are emitted: "all" (every valid 2025-2026 game in the feed) and
"recent" (patches 16.x, the 2026 season). Counts only; no raw event data.
"""
import csv, json, os, pathlib, collections, datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = pathlib.Path(os.environ.get("STL_DATA_DIR", str(pathlib.Path.home() / "stl" / "stl-hackathon-2026-grid-starter")))
TMP = ROOT / "data" / "_tmp"
OUT = ROOT / "docs" / "data" / "aggregates.json"
STANDARD = ["ban"] * 6 + ["pick"] * 6 + ["ban"] * 4 + ["pick"] * 4


def load_games():
    games = {}
    with open(DATA / "meta" / "games.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["title"] != "lol" or r["session_valid"] != "True":
                continue
            games[r["game_id"]] = {
                "series_id": r["series_id"], "gn": int(r["game_number"]), "patch": r["patch"],
                "date": r["started_at"][:10], "winner": r["winner_team_id"],
                "teams": [{"id": r["team1_id"], "name": r["team1_name"], "side": r["team1_side"]},
                          {"id": r["team2_id"], "name": r["team2_name"], "side": r["team2_side"]}],
            }
    return games


def load_actions():
    acts = collections.defaultdict(list)
    for path in sorted(TMP.glob("drafts_*.jsonl")):
        with open(path, encoding="utf-8") as f:
            for line in f:
                d = json.loads(line)
                acts[d["game_id"]].append(d)
    for v in acts.values():
        v.sort(key=lambda d: d["seq"] or 0)
    return acts


def new_team():
    return {
        "games": 0, "wins": 0, "series": set(),
        "bans": collections.Counter(), "bansAgainst": collections.Counter(),
        "bansAgainstWins": collections.Counter(),
        "picks": collections.Counter(), "pickWins": collections.Counter(),
        "firstPicks": collections.Counter(), "firstBans": collections.Counter(),
        "gn": collections.defaultdict(lambda: {"games": 0, "bans": collections.Counter(),
                                               "bansAgainst": collections.Counter(),
                                               "picks": collections.Counter(),
                                               "pickWins": collections.Counter(),
                                               "firstPicks": collections.Counter()}),
    }


def accumulate(games, acts, scope_filter):
    teams = collections.defaultdict(new_team)
    champs = collections.defaultdict(lambda: {"picks": 0, "bans": 0, "wins": 0})
    side = collections.Counter(); sideWins = collections.Counter()
    firstPickWin = collections.Counter()
    series_champs = collections.defaultdict(lambda: collections.defaultdict(set))
    used = 0; order_ok = 0; order_bad = 0; patches = set(); series = set()

    for gid, g in games.items():
        if not scope_filter(g):
            continue
        v = acts.get(gid)
        if not v:
            continue
        used += 1; patches.add(g["patch"]); series.add(g["series_id"])
        kinds = [d["kind"] for d in v]
        if kinds == STANDARD: order_ok += 1
        else: order_bad += 1
        for t in g["teams"]:
            st = teams[t["id"]]; st["name"] = t["name"]
            st["games"] += 1; st["series"].add(g["series_id"]); st["gn"][g["gn"]]["games"] += 1
            side[t["side"]] += 1
            if g["winner"] == t["id"]:
                st["wins"] += 1; sideWins[t["side"]] += 1
        first_pick_seen = {}
        for d in v:
            tid, cname = d["team_id"], d["char_name"]
            if tid not in teams or not cname:
                continue
            st = teams[tid]; ch = champs[cname]
            opp = [x for x in g["teams"] if x["id"] != tid][0]
            if d["kind"] == "ban":
                st["bans"][cname] += 1; st["gn"][g["gn"]]["bans"][cname] += 1
                teams[opp["id"]]["bansAgainst"][cname] += 1
                teams[opp["id"]]["gn"][g["gn"]]["bansAgainst"][cname] += 1
                if g["winner"] == opp["id"]:
                    teams[opp["id"]]["bansAgainstWins"][cname] += 1
                ch["bans"] += 1
                if d["seq"] in (1, 2):
                    st["firstBans"][cname] += 1
            else:
                st["picks"][cname] += 1; st["gn"][g["gn"]]["picks"][cname] += 1
                ch["picks"] += 1
                if g["winner"] == tid:
                    st["pickWins"][cname] += 1; st["gn"][g["gn"]]["pickWins"][cname] += 1; ch["wins"] += 1
                series_champs[g["series_id"]][cname].add(gid)
                if tid not in first_pick_seen:
                    first_pick_seen[tid] = True
                    st["firstPicks"][cname] += 1; st["gn"][g["gn"]]["firstPicks"][cname] += 1
        fp = next((d["team_id"] for d in v if d["seq"] == 7), None)
        if fp:
            firstPickWin["total"] += 1
            if g["winner"] == fp: firstPickWin["wins"] += 1

    for c in champs.values():
        c["presence"] = round((c["picks"] + c["bans"]) / used, 4) if used else 0

    return {
        "meta": {"games": used, "series": len(series), "teams": len(teams), "champions": len(champs),
                 "patches": sorted(patches), "draftOrderCheck": {"standard20": order_ok, "other": order_bad},
                 "fearlessSeriesWithRepeat": sum(1 for cm in series_champs.values() if any(len(x) > 1 for x in cm.values()))},
        "champions": [{"name": k, **v} for k, v in sorted(champs.items(), key=lambda kv: (-(kv[1]["picks"] + kv[1]["bans"]), kv[0]))],
        "teams": [{
            "id": tid, "name": t.get("name", tid), "games": t["games"], "wins": t["wins"], "series": len(t["series"]),
            "bans": dict(t["bans"].most_common()), "bansAgainst": dict(t["bansAgainst"].most_common()),
            "bansAgainstWins": dict(t["bansAgainstWins"].most_common()),
            "picks": dict(t["picks"].most_common()), "pickWins": dict(t["pickWins"].most_common()),
            "firstPicks": dict(t["firstPicks"].most_common()), "firstBans": dict(t["firstBans"].most_common()),
            "gn": {str(k): {"games": v["games"], "bans": dict(v["bans"].most_common()),
                            "bansAgainst": dict(v["bansAgainst"].most_common()),
                            "picks": dict(v["picks"].most_common()),
                            "pickWins": dict(v["pickWins"].most_common()),
                            "firstPicks": dict(v["firstPicks"].most_common())} for k, v in sorted(t["gn"].items())},
        } for tid, t in sorted(teams.items(), key=lambda kv: (-kv[1]["games"], kv[1].get("name", "")))],
        "league": {"sideGames": dict(side), "sideWins": dict(sideWins), "firstPick": dict(firstPickWin)},
    }


def main():
    games = load_games(); acts = load_actions()
    out = {
        "meta": {"generated_at": datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
                 "source": "GRID LoL series feeds via the Sky's The Limit 2026 hackathon data repo",
                 "scopes": {}},
        "all": accumulate(games, acts, lambda g: True),
        "recent": accumulate(games, acts, lambda g: g["patch"].startswith("16.")),
    }
    out["meta"]["scopes"] = {k: out[k]["meta"] for k in ("all", "recent")}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    print(json.dumps(out["meta"], indent=1)[:1200])
    print("size MB", round(OUT.stat().st_size / 1e6, 2))


if __name__ == "__main__":
    main()
