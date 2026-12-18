#!/usr/bin/env python3
"""DraftLab ingest: extract draft actions from GRID LoL series feeds.

Reads a local clone of the Sky's The Limit 2026 GRID data repo (never committed
to this repo) and writes one JSONL of draft actions per chunk. Raw event data is
never written out; only (game, team, champion, draft slot) tuples.
"""
import json, os, pathlib, sys, collections
import zstandard

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = pathlib.Path(os.environ.get("STL_DATA_DIR", str(pathlib.Path.home() / "stl" / "stl-hackathon-2026-grid-starter")))
TMP = ROOT / "data" / "_tmp"
NEEDLES = (b"team-picked-character", b"team-banned-character")


def drafts_from(path):
    seen = set()
    with zstandard.open(str(path), "rt", encoding="utf-8") as f:
        for line in f:
            if not any(n in line.encode() for n in NEEDLES):
                continue
            env = json.loads(line)
            for e in env.get("events", []):
                t = e.get("type")
                if t == "team-picked-character":
                    kind = "pick"
                elif t == "team-banned-character":
                    kind = "ban"
                else:
                    continue
                game = None
                for src in ("seriesStateDelta", "seriesState"):
                    gs = ((e.get(src) or {}).get("games") or [])
                    if gs:
                        game = gs[0]
                        break
                if not game:
                    continue
                acts = game.get("draftActions") or []
                seq = acts[0].get("sequenceNumber") if acts else None
                key = (game.get("id"), seq)
                if key in seen:
                    continue
                seen.add(key)
                tgt = e.get("target") or {}
                st = tgt.get("state") or tgt.get("stateDelta") or {}
                yield {"game_id": game.get("id"), "seq": seq, "kind": kind,
                       "team_id": (e.get("actor") or {}).get("id"),
                       "char_id": st.get("id"), "char_name": st.get("name")}


def main():
    start = int(sys.argv[sys.argv.index("--start") + 1]) if "--start" in sys.argv else 0
    end = int(sys.argv[sys.argv.index("--end") + 1]) if "--end" in sys.argv else 10**9
    TMP.mkdir(parents=True, exist_ok=True)
    feeds = sorted((DATA / "lol").glob("events_*_grid.jsonl.zst"))[start:end]
    out = TMP / f"drafts_{start:04d}.jsonl"
    n = 0
    with open(out, "w", encoding="utf-8") as fh:
        for path in feeds:
            for d in drafts_from(path):
                fh.write(json.dumps(d) + "\n")
                n += 1
    print(f"chunk {start}-{start+len(feeds)}: {len(feeds)} feeds, {n} actions -> {out.name}")


if __name__ == "__main__":
    main()
