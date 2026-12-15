// The hero's pixel landscape: the app's own renderer (js/pixelart.js, built from
// frontend/src/ui/PixelScape.jsx by `npm run build:site`), so every theme shows the same world
// it has in the app: the starlit lake, the fjord, the desert, the neon grid and the rest.
// It redraws when the hero changes size or the theme changes (site.js calls PM_SCENE_REDRAW),
// never per frame. Over it: everything that moves in the app's version (js/overlays.js: motes,
// lanterns, lights, sparks, water, beams, fires, kites, planes, stars), and in the Nether and the Overworld the portal, which travels to the other
// world through the app's violet pixel swirl.
(function () {
  var canvas = document.getElementById("scene");
  if (!canvas || !window.PixelArt || !canvas.getContext) return;
  var layer = document.createElement("div");
  layer.className = "scene-layer";
  layer.setAttribute("aria-hidden", "true");
  canvas.after(layer);
  if (window.PM_OVERLAYS_WATCH) window.PM_OVERLAYS_WATCH(layer); // paused while scrolled away
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var pending = 0;

  function at(el, p, s) {
    el.style.left = (p.x / s.w) * 100 + "%";
    el.style.top = (p.y / s.h) * 100 + "%";
  }

  /** Step through the portal: the swirl spreads from it over the page, the theme switches
   *  under it at its fullest, then it clears. Reduced motion: switch at once. */
  function travel(to, rect) {
    var go = function () { if (window.PM_SET_THEME) window.PM_SET_THEME(to); };
    if (reduce.matches) return go();
    var warp = document.createElement("div");
    warp.className = "pm-warp";
    warp.setAttribute("aria-hidden", "true");
    var spiral = document.createElement("span");
    spiral.className = "pm-warp-spiral";
    spiral.style.backgroundImage = "url(" + window.PixelArt.spiralArt() + ")";
    warp.appendChild(spiral);
    warp.style.setProperty("--cx", rect.left + rect.width / 2 + "px");
    warp.style.setProperty("--cy", rect.top + rect.height / 2 + "px");
    document.body.appendChild(warp);
    setTimeout(go, 700);
    setTimeout(function () { warp.remove(); }, 1600);
  }

  function draw() {
    pending = 0;
    var s;
    try {
      s = window.PixelArt.drawScene(canvas, { scene: "lake", seed: 11, orbX: 0.72 });
    } catch (e) {
      return; // the landscape is decoration: a failure leaves the plain background
    }
    if (window.PM_OVERLAYS) window.PM_OVERLAYS(layer, s); // every moving part the app draws (js/overlays.js)
    else layer.textContent = "";
    if (s.portal) {
      var p = s.portal;
      var name = p.to === "overworld" ? "Overworld" : "Nether";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "portal";
      btn.title = "Step through to the " + name;
      btn.setAttribute("aria-label", "Step through the portal to the " + name + " theme");
      at(btn, p, s);
      btn.style.width = (p.w / s.w) * 100 + "%";
      btn.style.height = (p.h / s.h) * 100 + "%";
      btn.addEventListener("click", function () { travel(p.to, btn.getBoundingClientRect()); });
      layer.appendChild(btn);
    }
  }
  function soon() {
    if (!pending) pending = requestAnimationFrame(draw);
  }
  window.PM_SCENE_REDRAW = soon;
  if (window.ResizeObserver) new ResizeObserver(soon).observe(canvas.parentElement);
  else window.addEventListener("resize", soon);
  soon();
})();
