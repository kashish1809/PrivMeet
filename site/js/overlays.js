// The moving parts of the app's pixel landscapes, as the app draws them over the canvas
// (frontend/src/ui/PixelScape.jsx): rising motes, blinking and twinkling lights, sparks, running
// water and lava, floating speech-bubble lanterns, a lighthouse beam, campfires, a kite on its
// string, a paper plane, and twinkling stars on dark themes. Positions and sizes are fractions of
// the scene (s.w x s.h art pixels), so they fit the hero and a scaled 1920x1080 slide alike.
// Every animation is CSS (transform/opacity) and off when the system asks for reduced motion.
(function () {
  "use strict";
  var SVG = "http://www.w3.org/2000/svg";
  function pos(el, p, s) {
    el.style.left = (p.x / s.w) * 100 + "%";
    el.style.top = (p.y / s.h) * 100 + "%";
    return el;
  }
  function size(el, w, h, s) {
    el.style.width = (w / s.w) * 100 + "%";
    el.style.height = (h / s.h) * 100 + "%";
    return el;
  }
  function span(cls) { var e = document.createElement("span"); e.className = cls; return e; }
  function pixels(vw, vh, rects) {
    var svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 " + vw + " " + vh);
    svg.setAttribute("shape-rendering", "crispEdges");
    svg.setAttribute("aria-hidden", "true");
    rects.forEach(function (r) {
      var e = document.createElementNS(SVG, "rect");
      e.setAttribute("x", r[0]); e.setAttribute("y", r[1]); e.setAttribute("width", r[2]); e.setAttribute("height", r[3]);
      e.setAttribute("class", r[4]);
      svg.appendChild(e);
    });
    return svg;
  }
  /** One repeating tile of falling water or lava, 8 x 40 art pixels: every column has its own
   *  streaks of different lengths and brightness at seeded heights, and the tile wraps top to
   *  bottom so it can scroll forever. Cached as a data URL. */
  var tiles = {};
  function flowTile(water) {
    var key = water ? "w" : "l";
    if (tiles[key]) return tiles[key];
    var W = 8, H = 40, c = document.createElement("canvas");
    c.width = W; c.height = H;
    var g = c.getContext("2d"), r = rng(water ? 1234 : 4321);
    var tones = water
      ? ["rgba(232,246,255,0.85)", "rgba(190,226,255,0.6)", "rgba(140,196,250,0.38)"]
      : ["rgba(255,248,196,0.95)", "rgba(255,205,96,0.75)", "rgba(255,140,40,0.5)"];
    for (var x = 0; x < W; x++) {
      var n = 2 + Math.floor(r() * 3);
      for (var k = 0; k < n; k++) {
        var y0 = Math.floor(r() * H), len = (water ? 3 : 4) + Math.floor(r() * (water ? 6 : 8));
        var t = tones[Math.floor(r() * tones.length)];
        for (var j = 0; j < len; j++) {
          // the head of a streak is brightest, its tail fades
          g.fillStyle = j === 0 ? tones[0] : t;
          g.globalAlpha = Math.max(0.25, 1 - j / (len + 1));
          g.fillRect(x, (y0 + j) % H, 1, 1);
        }
      }
    }
    return (tiles[key] = { url: c.toDataURL(), w: W, h: H });
  }

  // a tiny seeded random, so the stars sit in the same places on every redraw
  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

  /** Fill `layer` with the overlays of scene `s` (the object drawScene returns). */
  window.PM_OVERLAYS = function (layer, s) {
    layer.textContent = "";
    var add = function (e) { layer.appendChild(e); return e; };
    (s.motes || []).forEach(function (m) {
      var e = add(pos(span("mote mote-" + (m.tone || "ember")), m, s));
      e.style.animationDelay = (m.delay || 0) + "s";
    });
    (s.blinks || []).forEach(function (b) {
      add(size(pos(span("ov-light ov-light-" + (b.color || "amber")), b, s), 1, 1, s));
    });
    (s.sparks || []).forEach(function (p) {
      var e = add(size(pos(span("ov-spark" + (p.tone === "cyan" ? " ov-spark-cyan" : "")), p, s), 1, 1, s));
      e.style.animationDelay = (p.delay || 0) + "s";
    });
    // running water and lava: a seeded pixel texture of uneven streaks that scrolls down in
    // art-pixel steps, with foam and mist where water lands and a slow glow on lava
    var unit = (layer.offsetWidth || s.w * 4) / s.w; // CSS px per art pixel (layout size, so a scaled slide is right too)
    (s.flows || []).forEach(function (f) {
      var water = f.tone === "water", tile = flowTile(water);
      var e = add(size(pos(span("ov-flow " + (water ? "ov-flow-water" : "ov-flow-lava")), f, s), f.w, f.h, s));
      e.style.backgroundImage = "url(" + tile.url + ")";
      e.style.backgroundSize = (tile.w * unit) + "px " + (tile.h * unit) + "px";
      e.style.setProperty("--th", (tile.h * unit) + "px");
      e.style.setProperty("--steps", String(tile.h));
      var foot = add(size(pos(span(water ? "ov-mist" : "ov-glow"), { x: f.x - 2, y: f.y + f.h - (water ? 3 : f.h) }, s), f.w + 4, water ? 5 : f.h, s));
      foot.style.animationDelay = (-(f.x % 7) / 3).toFixed(2) + "s";
      // the splash: pixel droplets jump up and out in small arcs where the fall lands and drop back
      var sr = rng(97 + Math.round(f.x * 13 + f.y));
      for (var d = 0; d < 8; d++) {
        var side = d % 2 ? 1 : -1;
        var drop = add(size(pos(span("ov-drop " + (water ? "ov-drop-water" : "ov-drop-lava")),
          { x: f.x + f.w / 2 - 0.5 + side * sr() * (f.w / 2), y: f.y + f.h - 1 }, s), 1, 1, s));
        drop.style.setProperty("--sx", (side * (1 + sr() * (water ? 5 : 3)) * unit).toFixed(1) + "px");
        drop.style.setProperty("--sy", (-(1.5 + sr() * (water ? 5 : 3)) * unit).toFixed(1) + "px");
        drop.style.animationDelay = (-sr() * (water ? 0.8 : 1.4)).toFixed(2) + "s";
      }
    });
    (s.lanterns || []).forEach(function (l) {
      var e = add(size(pos(pixels(5, 5, [[0, 0, 5, 3, "lt-body"], [1, 3, 1, 1, "lt-body"], [1, 1, 1, 1, "lt-eye"], [3, 1, 1, 1, "lt-eye"]]), l, s), 5, 5, s));
      e.setAttribute("class", "ov-lantern");
      e.style.animationDelay = (l.delay || 0) + "s";
    });
    (s.beams || []).forEach(function (b) {
      add(size(pos(span("ov-beam"), b, s), 56, 6, s));
    });
    (s.fires || []).forEach(function (f) {
      add(size(pos(span("ov-fire"), f, s), 2, 3, s));
    });
    (s.kites || []).forEach(function (k) {
      var line = document.createElementNS(SVG, "svg");
      line.setAttribute("viewBox", "0 0 " + s.w + " " + s.h);
      line.setAttribute("preserveAspectRatio", "none");
      line.setAttribute("class", "ov-string");
      var path = document.createElementNS(SVG, "path");
      path.setAttribute("d", "M" + (k.x + 2.5) + " " + (k.y + 5) + " Q " + (k.x + k.anchorX) / 2 + " " + (k.y + 30) + " " + k.anchorX + " " + k.anchorY);
      line.appendChild(path);
      add(line);
      var kite = add(size(pos(pixels(5, 6, [[0, 0, 5, 3, "kt-body"], [1, 3, 1, 1, "kt-body"], [1, 1, 1, 1, "kt-eye"], [3, 1, 1, 1, "kt-eye"], [2, 4, 1, 1, "kt-tail1"], [3, 5, 1, 1, "kt-tail2"]]), k, s), 5, 6, s));
      kite.setAttribute("class", "ov-lantern ov-kite");
    });
    (s.planes || []).forEach(function (p) {
      // a full-width track slides across with a transform (no layout per frame); the plane rides on it
      var track = add(span("ov-plane-track"));
      track.style.top = (p.y / s.h) * 100 + "%";
      track.style.height = (4 / s.h) * 100 + "%";
      var plane = track.appendChild(span("ov-plane"));
      plane.style.width = (7 / s.w) * 100 + "%";
      var art = plane.appendChild(pixels(7, 4, [[0, 0, 1, 1, "pl-w"], [0, 1, 2, 1, "pl-w"], [0, 2, 4, 1, "pl-w"], [0, 3, 7, 1, "pl-w"], [1, 1, 1, 1, "pl-c"], [2, 2, 2, 1, "pl-c"]]));
      art.style.width = "100%"; art.style.height = "100%";
    });
    // stars twinkling in the upper sky, on dark themes only
    var theme = document.documentElement.dataset.theme;
    if (document.documentElement.dataset.mode !== "light" && theme !== "nether" && theme !== "ancient") { // caves have no sky
      var r = rng(7 + Math.round(s.w));
      for (var i = 0; i < 14; i++) {
        var e = add(span("ov-star"));
        pos(e, { x: r() * s.w, y: r() * s.h * 0.34 }, s); size(e, 1, 1, s);
        e.style.animationDelay = (r() * 3).toFixed(2) + "s";
      }
    }
  };

  // ---- keep it cheap: pause every overlay while it is off screen, while the tab is hidden, and
  // after 60 s without input (as the app does); any input resumes it.
  var root = document.documentElement, idleTimer;
  function idle(on) { root.classList.toggle("pm-still", on); }
  function poke() { idle(false); clearTimeout(idleTimer); idleTimer = setTimeout(function () { idle(true); }, 60000); }
  ["pointermove", "keydown", "scroll", "touchstart", "wheel"].forEach(function (ev) { window.addEventListener(ev, poke, { passive: true }); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) idle(true); else poke(); });
  poke();
  var seen = window.IntersectionObserver ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { e.target.classList.toggle("ov-off", !e.isIntersecting); });
  }) : null;
  /** Watch a layer so it pauses while scrolled out of view. */
  window.PM_OVERLAYS_WATCH = function (layer) { if (seen) seen.observe(layer); };
})();
