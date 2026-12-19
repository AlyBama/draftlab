"""Turn the recorder's marks into a caption file so the text matches the screen."""
import json

CAPTIONS = [
    ("start", "DraftLab \u2014 the Fearless draft desk for League of Legends coaches"),
    ("hover", "It starts from the opponent's real draft history, not a hunch."),
    ("pool_scroll", "1,697 pro games from GRID: every ban and pick, with its slot."),
    ("picks_start", "The real 20-action pro draft order \u2014 the right side on the clock every step."),
    ("picks_mid", "Fearless draft: champions played in Game 1 are gone for Game 2."),
    ("board", "Game 1 drafted. The board is the plan."),
    ("g2", "Ten champions just left the pool for Game 2."),
    ("scout", "Scouting: what they take in Game 1, and how well it goes."),
    ("scout_table", "A ban plan for the exact game you are drafting, with sample sizes."),
    ("banworth", "What a ban is worth: they win 79% with Azir, 60% when it is banned."),
    ("self", "The same engine on our own draft \u2014 self-scout."),
    ("method", "1,697 games \u00b7 728 series \u00b7 zero Fearless repeats"),
]


def ts(t):
    h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return f"{h:02d}:{m:02d}:{s:06.3f}".replace(".", ",")


def main():
    marks = {label: t for t, label in json.load(open("/tmp/dl-frames/marks.json"))}
    end = marks.get("end", max(marks.values()))
    out, n = [], 0
    for i, (key, text) in enumerate(CAPTIONS):
        if key not in marks:
            continue
        start = marks[key]
        if i == 0:
            start = 0.3
        nxt = None
        for k2, _ in CAPTIONS[i + 1:]:
            if k2 in marks:
                nxt = marks[k2]; break
        stop = nxt if nxt is not None else end
        if stop - start < 0.6:
            continue
        n += 1
        out.append(f"{n}\n{ts(start)} --> {ts(stop)}\n{text}\n")
    open("/downloads/demo.srt", "w").write("\n".join(out))
    print(f"wrote {n} captions, last ends {ts(end)}")


if __name__ == "__main__":
    main()
