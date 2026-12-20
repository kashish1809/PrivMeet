"""python capture.py <assembled _site dir> <art dir>

Render the PrivMeet-style slide art (landscape backgrounds, slide background, icons, logo,
screenshots framing) to PNGs with the site's own CSS and pixelart.js, for build_deck.js."""
import os, pathlib, sys
from playwright.sync_api import sync_playwright

site = pathlib.Path(sys.argv[1]).resolve()
out = pathlib.Path(sys.argv[2]).resolve(); out.mkdir(parents=True, exist_ok=True)
ICONS = ["box", "chat", "check", "download", "layout", "mic", "monitor", "search", "shield", "spark", "text", "users"]

JS_SLIDE = """([n, hideAll]) => {
  document.querySelectorAll('.pm-loader').forEach(e => e.remove());
  const tpl = document.getElementById('site-deck');
  const s = tpl.content.querySelectorAll('.sd')[n - 1].cloneNode(true);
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

with sync_playwright() as p:
    # CHROME=<path to chrome or edge> uses an installed browser instead of `playwright install chromium`
    b = p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
    pg = b.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
    url = (site / "presentation.html").as_uri() + "?style=site"
    for name, n in [("bg-title", 1), ("bg-end", 15), ("bg-content", 2)]:
        pg.goto(url); pg.wait_for_timeout(1200)
        pg.evaluate(JS_SLIDE, [n, True]); pg.wait_for_timeout(600)
        pg.locator("#cap").screenshot(path=str(out / f"{name}.png"))
    # the logo tile as drawn on the title slide, at 4x
    pg2 = b.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=4)
    pg2.goto(url); pg2.wait_for_timeout(1200)
    pg2.evaluate(JS_SLIDE, [1, False]); pg2.wait_for_timeout(800)
    pg2.locator("#cap .sd-brand [data-logo]").screenshot(path=str(out / "logo.png"), omit_background=True)
    # icons: white strokes on transparent, 256 px
    for ic in ICONS:
        pg2.set_content("")
        html = pg.evaluate("id => document.getElementById(id).outerHTML", "i-" + ic)
        html = html.replace("<symbol", "<svg xmlns='http://www.w3.org/2000/svg'").replace("</symbol>", "</svg>")
        pg2.set_content(f"<body style='margin:0;background:transparent'><div id=i style='width:64px;height:64px;color:#fff'>{html}</div>"
                        "<style>#i svg{width:64px;height:64px}</style></body>")
        pg2.locator("#i").screenshot(path=str(out / f"ico-{ic}.png"), omit_background=True)
    b.close()
print("done", sorted(f.name for f in out.iterdir()))
