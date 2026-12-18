"""Record the DraftLab demo with a CDP screencast, then mux to mp4.

Usage: python3 tests/record.py [--short] [--out /downloads/draftlab-demo.mp4]
"""
import base64, json, os, shutil, subprocess, sys, time
from playwright.sync_api import sync_playwright

FRAMES = "/tmp/dl-frames"
OUT = "/downloads/draftlab-demo.mp4"
SHORT = "--short" in sys.argv
if "--out" in sys.argv:
    OUT = sys.argv[sys.argv.index("--out") + 1]

frames = []
t0 = time.time()


def main():
    shutil.rmtree(FRAMES, ignore_errors=True)
    os.makedirs(FRAMES, exist_ok=True)
    srv = subprocess.Popen(["python3", "-m", "http.server", "-d", "docs", "8099"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.2)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(args=["--hide-scrollbars", "--force-device-scale-factor=1"])
            pg = b.new_page(viewport={"width": 1600, "height": 900})
            cdp = pg.context.new_cdp_session(pg)

            def on_frame(params):
                i = len(frames)
                path = f"{FRAMES}/f{i:05d}.jpg"
                with open(path, "wb") as fh:
                    fh.write(base64.b64decode(params["data"]))
                frames.append((time.time() - t0, path))
                try:
                    cdp.send("Page.screencastFrameAck", {"sessionId": params["sessionId"]})
                except Exception:
                    pass

            cdp.on("Page.screencastFrame", on_frame)
            cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 88,
                                              "maxWidth": 1600, "maxHeight": 900, "everyNthFrame": 1})
            pg.goto("http://localhost:8099/", wait_until="networkidle")
            pg.wait_for_selector("#pool .champ")
            time.sleep(1.0)
            script(pg)
            time.sleep(0.6)
            cdp.send("Page.stopScreencast")
            b.close()
    finally:
        srv.terminate()
    mux()


def slow(pg, ms=250):
    pg.wait_for_timeout(ms)


def script(pg):
    # Game 1 bans and picks, driven the way a coach would
    picks = ["Rumble", "Skarner", "Poppy", "Kalista", "Galio", "Ashe",
             "Xayah", "Rakan", "Varus", "Elise", "Yone", "Nidalee",
             "Zeri", "Corki", "Braum", "Vi", "Jinx", "Azir", "Rell", "Sejuani"]
    if SHORT:
        picks = picks[:4]
    for name in picks:
        pg.click(f'#pool [data-champ="{name}"]')
        slow(pg, 420)
    pg.evaluate("window.scrollTo({top:0})")
    slow(pg, 1200)
    if SHORT:
        return
    pg.click('[data-win="us"]')
    slow(pg, 2200)
    pg.click('#tabs button[data-view="scout"]')
    slow(pg, 2600)
    pg.evaluate("window.scrollTo({top:520})")
    slow(pg, 2600)
    pg.evaluate("window.scrollTo({top:1050})")
    slow(pg, 2600)
    pg.click('#tabs button[data-view="self"]')
    slow(pg, 2400)
    pg.click('#tabs button[data-view="method"]')
    slow(pg, 2400)
    pg.evaluate("window.scrollTo({top:0})")
    slow(pg, 800)


def mux():
    if not frames:
        print("no frames captured"); return
    total = frames[-1][0]
    print(f"{len(frames)} frames over {total:.1f}s")
    listfile = "/tmp/dl-frames/list.txt"
    with open(listfile, "w") as fh:
        for i, (ts, path) in enumerate(frames):
            nxt = frames[i + 1][0] if i + 1 < len(frames) else total + 0.35
            dur = max(0.04, nxt - ts)
            fh.write(f"file '{path}'\nduration {dur:.3f}\n")
        fh.write(f"file '{frames[-1][1]}'\n")
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
           "-f", "concat", "-safe", "0", "-i", listfile,
           "-vf", "fps=30,scale=1600:900:flags=lanczos",
           "-c:v", "libx264", "-preset", "medium", "-crf", "20",
           "-pix_fmt", "yuv420p", "-movflags", "+faststart", OUT]
    subprocess.run(cmd, check=True)
    print("wrote", OUT, os.path.getsize(OUT) // 1024, "KB")


if __name__ == "__main__":
    main()
