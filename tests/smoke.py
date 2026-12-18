import subprocess, time, sys
from playwright.sync_api import sync_playwright

SRV = subprocess.Popen(["python3","-m","http.server","-d","docs","8099"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width":1600,"height":1000})
        errs=[]
        pg.on("console", lambda m: errs.append(m.type+": "+m.text) if m.type in ("error","warning") else None)
        pg.on("pageerror", lambda e: errs.append("pageerror: "+str(e)))
        pg.goto("http://localhost:8099/", wait_until="networkidle")
        pg.wait_for_selector("#pool .champ")
        print("teams:", pg.eval_on_selector("#sel-us", "el=>el.options[el.selectedIndex].text"),
              "vs", pg.eval_on_selector("#sel-opp", "el=>el.options[el.selectedIndex].text"))
        picks = ["Rumble","Skarner","Poppy","Kalista","Galio","Ashe","Xayah","Rakan","Varus","Elise",
                 "Yone","Nidalee","Zeri","Corki","Braum","Vi","Jinx","Azir","Rell","Sejuani"]
        for i,name in enumerate(picks,1):
            pg.click(f'#pool [data-champ="{name}"]')
            got = pg.eval_on_selector_all(".side.blue .ban.filled img, .side.red .ban.filled img, .pick.filled img", "els=>els.length")
            if got != i:
                print("MISMATCH at", i, name, "rendered", got); break
        print("filled slots:", pg.eval_on_selector_all(".pick.filled, .ban.filled", "els=>els.length"))
        pg.screenshot(path="/downloads/shot-g1.png", full_page=False)
        # finish game, next game
        pg.click('[data-win="us"]')
        pg.wait_for_timeout(300)
        locks = pg.eval_on_selector_all(".champ.locked", "els=>els.length")
        print("game 2 locked champions:", locks)
        pg.screenshot(path="/downloads/shot-g2.png")
        # scouting
        pg.click('#tabs button[data-view="scout"]')
        pg.wait_for_timeout(400)
        pg.screenshot(path="/downloads/shot-scout.png")
        pg.click('#tabs button[data-view="self"]')
        pg.wait_for_timeout(400)
        pg.screenshot(path="/downloads/shot-self.png")
        pg.click('#tabs button[data-view="method"]')
        pg.wait_for_timeout(300)
        pg.screenshot(path="/downloads/shot-method.png")
        print("console issues:", errs[:8])
        b.close()
finally:
    SRV.terminate()
