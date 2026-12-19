"""Real-browser frames of the page (Chromium + SwiftShader WebGL). Usage: python3 shoot.py [out_dir]
Needs: pip install playwright; a Chromium (playwright install chromium); vendor/ with three@0.128.0 leaflet@1.9.4 leaflet-rotate@0.2.8
(cd render && mkdir vendor && cd vendor && npm i three@0.128.0 leaflet@1.9.4 leaflet-rotate@0.2.8).
Tiles are synthetic (the sandbox blocks Esri/OSM), so ground look is NOT representative."""
import sys, os
from pw import *
out = sys.argv[1] if len(sys.argv) > 1 else 'shots'; os.makedirs(out, exist_ok=True)
MAP = {'x': 398, 'y': 56, 'width': 1002, 'height': 554}
with sync_playwright() as p:
    br, pg, errs = open_page(p, dsf=1)
    pg.click('#sd-go'); pg.wait_for_timeout(800); pg.evaluate("SkydiveEgg.pause(true)")
    for t in (20, 28, 54):                                   # 2D: exit, mid-exit, formation
        pg.evaluate(f"SkydiveEgg.seek({t})"); pg.wait_for_timeout(6000); pg.screenshot(path=f'{out}/2d_t{t}.png', clip=MAP)
    pg.click('#vtog'); pg.wait_for_timeout(3000)
    for t in (20, 54):                                       # 3D free (auto-frame)
        pg.evaluate(f"SkydiveEgg.seek({t})"); pg.wait_for_timeout(9000); pg.screenshot(path=f'{out}/3d_t{t}.png', clip=MAP)
    pg.click('[data-cam=jumper]'); settle(pg, 9000); pg.screenshot(path=f'{out}/3d_jumper_t54.png', clip=MAP)
    print([e[:160] for e in errs if 'ReadPixels' not in e])
    os._exit(0)
