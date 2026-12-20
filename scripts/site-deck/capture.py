"""python capture.py <site URL> <art dir> [theme ...]

<site URL> serves the site assembled as the Pages workflow does (site/ plus its assets/), e.g.
`python -m http.server 8765` in that folder and http://127.0.0.1:8765/: from file:// the browser
blocks the pixel font and history calls, and site.js stops early.

Render the PrivMeet-style slide art for build_deck.js with the site's own CSS and pixelart.js,
once per theme (all thirteen when none is named): <art dir>/<theme>/ gets the title and closing
landscapes, the content-slide background, the logo tile and palette.json (the theme's colours as
the slides use them). The white slide icons are the same in every theme and go in <art dir>/icons/.
"""
import json, os, pathlib, sys
from playwright.sync_api import sync_playwright

site = sys.argv[1].rstrip("/")
out = pathlib.Path(sys.argv[2]).resolve()
THEMES = ["indigo", "teal", "amber", "slate", "rose", "forest", "dawn", "glacier",
          "neon", "meadow", "nether", "overworld", "ancient"]
themes = sys.argv[3:] or THEMES
ICONS = ["box", "chat", "check", "download", "layout", "mic", "monitor", "search", "shield", "spark", "text", "users"]
VARS = ["bg", "card", "border", "text", "muted", "ok", "warn", "grad-from", "grad-to",
        "p200", "p300", "p400", "p500", "p600", "p700", "p800", "z300", "z600"]

# Put slide n of the PrivMeet-style deck on top of the page at 1920 x 1080, drawn as present.js
# draws it (the same landscape call); with hideAll, keep only its background.
JS_SLIDE = """([n, hideAll]) => {
  document.querySelectorAll('.pm-loader, #cap').forEach(e => e.remove());
  const s = document.getElementById('site-deck').content.querySelectorAll('.sd')[n - 1].cloneNode(true);
  const host = document.createElement('div');
  host.id = 'cap'; host.style.cssText = 'position:fixed;left:0;top:0;width:1920px;height:1080px;z-index:99999;overflow:hidden';
  host.appendChild(s); document.body.appendChild(host);
  const c = s.querySelector('canvas.sd-scene');
  if (c && window.PixelArt) window.PixelArt.drawScene(c, { scene: 'lake', seed: 11, orbX: 0.76 });
  if (hideAll) {
    const body = s.querySelector('.sd-body');
    (body ? Array.from(body.children) : Array.from(s.children).filter(e => !e.matches('canvas')))
      .forEach(e => e.style.visibility = 'hidden');
  }
}"""
# the site's own theme switch (site.js), as the theme buttons call it
JS_THEME = """id => { window.PM_SET_THEME(id); return document.documentElement.dataset.theme === id; }"""
JS_PALETTE = """vars => { const cs = getComputedStyle(document.documentElement), o = {};
  const probe = document.createElement('i'); document.body.appendChild(probe);
  for (const v of vars) {  // resolve each variable to rgb() through a real element
    probe.style.color = 'var(--' + v + ')';
    const c = getComputedStyle(probe).color;  // rgb(0-255 ...) or, from a color-mix(), color(srgb 0-1 ...)
    const k = c.startsWith('color(') ? 255 : 1;
    const m = c.replace(/^color\\(srgb/, '').match(/[\\d.]+/g).slice(0, 3).map(x => Number(x) * k);
    o[v] = m.map(x => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  probe.remove(); o.mode = document.documentElement.dataset.mode || 'dark'; return o; }"""

with sync_playwright() as p:
    # CHROME=<path to chrome or edge> uses an installed browser instead of `playwright install chromium`
    b = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
    url = site + "/presentation.html?style=site"
    pg = b.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
    hi = b.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=4)
    pg.emulate_media(reduced_motion="reduce"); hi.emulate_media(reduced_motion="reduce")
    for t in themes:
        d = out / t; d.mkdir(parents=True, exist_ok=True)
        for page in (pg, hi):
            page.goto(url); page.wait_for_timeout(900)
            assert page.evaluate(JS_THEME, t), t
            page.wait_for_timeout(900)
        for name, n in [("bg-title", 1), ("bg-end", 15), ("bg-content", 2)]:
            pg.evaluate(JS_SLIDE, [n, True]); pg.wait_for_timeout(500)
            pg.locator("#cap").screenshot(path=str(d / f"{name}.jpg"), type="jpeg", quality=90)
        hi.evaluate(JS_SLIDE, [1, False]); hi.wait_for_timeout(800)
        hi.locator("#cap .sd-brand [data-logo]").screenshot(path=str(d / "logo.png"), omit_background=True)
        pal = pg.evaluate(JS_PALETTE, VARS)
        (d / "palette.json").write_text(json.dumps(pal, indent=1))
        print(t, pal["mode"])
    # icons: white strokes on transparent, 256 px; the same in every theme
    icons = out / "icons"; icons.mkdir(parents=True, exist_ok=True)
    pg.goto(url); pg.wait_for_timeout(600)
    for ic in ICONS:
        html = pg.evaluate("id => document.getElementById(id).outerHTML", "i-" + ic)
        html = html.replace("<symbol", "<svg xmlns='http://www.w3.org/2000/svg'").replace("</symbol>", "</svg>")
        hi.set_content(f"<body style='margin:0;background:transparent'><div id=i style='width:64px;height:64px;color:#fff'>{html}</div>"
                       "<style>#i svg{width:64px;height:64px}</style></body>")
        hi.locator("#i").screenshot(path=str(icons / f"ico-{ic}.png"), omit_background=True)
    b.close()
print("done:", ", ".join(themes))
