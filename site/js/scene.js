// The hero's pixel landscape, in the style of the app's PixelScape (frontend/src/ui/PixelScape.jsx):
// fractal ridges over a lake that mirrors them, the moon's path on the water breaking into an
// audio waveform, stars, fireflies and speech-bubble lanterns (the PrivMeet mark) in the sky.
// By day (the Slate theme) a sun, clouds and flowers.
//
// Drawn on a small canvas, one art pixel per PX CSS pixels, scaled up crisply. The still parts
// are drawn once per size or theme; the frame loop runs at 10 fps and only redraws the stars,
// the waveform, the lanterns and the fireflies. It stops while the hero is off screen or the tab
// is hidden, and never starts for prefers-reduced-motion.
(function () {
  var canvas = document.getElementById("scene");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var still = document.createElement("canvas");
  var sctx = still.getContext("2d");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (v) { return (v + 0.5) / 16; });
  var dither = function (x, y) { return BAYER[((y & 3) << 2) | (x & 3)]; };

  var W = 0, H = 0, PX = 4, pal = null, day = false, horizon = 0, moon = null;
  var stars = [], lanterns = [], flies = [], ridgeTop = [];
  var visible = true, timer = null, frame = 0, shooting = null;

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(x, y, s) {
    var h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function hex(v) {
    v = (v || "#000").trim().replace("#", "");
    if (v.length === 3) v = v.replace(/./g, "$&$&");
    var n = parseInt(v, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function css(c, a) { return "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + (a == null ? 1 : a) + ")"; }

  function palette() {
    var s = getComputedStyle(document.documentElement);
    var g = function (n) { return hex(s.getPropertyValue(n)); };
    var p = {}, z = {};
    [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].forEach(function (k) { p[k] = g("--p" + k); z[k] = g("--z" + k); });
    return { p: p, z: z };
  }

  /** 1D midpoint-displacement ridge, n values in 0..1. */
  function fractal(rand, n, rough) {
    var size = 1;
    while (size < n) size *= 2;
    var v = new Float32Array(size + 1);
    v[0] = rand(); v[size] = rand();
    for (var step = size, amp = 0.9; step > 1; step /= 2, amp *= rough) {
      for (var i = step / 2; i < size; i += step) v[i] = (v[i - step / 2] + v[i + step / 2]) / 2 + (rand() - 0.5) * amp;
    }
    var lo = Infinity, hi = -Infinity;
    for (i = 0; i < n; i++) { lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); }
    var out = [];
    for (i = 0; i < n; i++) out.push((v[i] - lo) / (hi - lo || 1));
    return out;
  }

  function put(c, x, y, col) { c.fillStyle = col; c.fillRect(x, y, 1, 1); }

  function drawStill() {
    var P = pal.p, Z = pal.z;
    var rand = rng(11);
    var img = sctx.createImageData(W, H);
    var d = img.data;
    var set = function (x, y, c) {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      var i = (y * W + x) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    };

    // Sky: banded gradient, dithered between bands like the app's scenes.
    var skyTop = day ? mix(P[200], [255, 255, 255], 0.35) : Z[950];
    var skyMid = day ? mix(P[100], [255, 255, 255], 0.5) : mix(Z[950], P[950], 0.75);
    var skyLow = day ? mix([255, 214, 170], P[50], 0.55) : mix(P[900], P[700], 0.35);
    var bands = 9;
    for (var y = 0; y < horizon; y++) {
      var t = y / horizon;
      var f = t * bands, b = Math.floor(f), frac = f - b;
      var band = function (k) {
        var u = Math.min(1, k / bands);
        return u < 0.55 ? mix(skyTop, skyMid, u / 0.55) : mix(skyMid, skyLow, (u - 0.55) / 0.45);
      };
      for (var x = 0; x < W; x++) set(x, y, frac > dither(x, y) ? band(b + 1) : band(b));
    }

    // Aurora by night: a faint ribbon of the accent.
    if (!day) {
      for (x = 0; x < W; x++) {
        var ay = Math.round(horizon * 0.28 + Math.sin(x / 23) * 6 + Math.sin(x / 9) * 2);
        for (var k = 0; k < 10; k++) {
          var yy = ay + k;
          var s = (1 - k / 10) * 0.22 * (0.6 + 0.4 * Math.sin(x / 31));
          if (s > dither(x, yy) * 0.5) {
            var i0 = (yy * W + x) * 4;
            var base = [d[i0], d[i0 + 1], d[i0 + 2]];
            set(x, yy, mix(base, P[400], s));
          }
        }
      }
    }

    // Moon (night) or sun (day), with a halo.
    var mr = Math.max(6, Math.round(Math.min(W, H) * 0.07));
    moon = { x: Math.round(W * 0.74), y: Math.round(horizon * 0.36), r: mr };
    for (y = -mr * 3; y <= mr * 3; y++) {
      for (x = -mr * 3; x <= mr * 3; x++) {
        var dist = Math.sqrt(x * x + y * y);
        var px = moon.x + x, py = moon.y + y;
        if (py >= horizon || px < 0 || px >= W || py < 0) continue;
        var j = (py * W + px) * 4, cur = [d[j], d[j + 1], d[j + 2]];
        if (dist <= mr) {
          var body = day ? [255, 236, 190] : mix(P[50], [255, 255, 255], 0.4);
          if (day && Math.floor((y + mr) / 3) % 3 === 2 && y > 0) body = mix(body, [255, 190, 140], 0.6);
          if (!day && (hash(Math.floor((x + 40) / 2), Math.floor((y + 40) / 2), 3) > 0.86 || (x - mr * 0.3) ** 2 + (y + mr * 0.2) ** 2 < (mr * 0.28) ** 2)) body = mix(body, P[200], 0.5);
          set(px, py, body);
        } else if (dist < mr * 3) {
          var glow = (1 - (dist - mr) / (mr * 2)) * (day ? 0.35 : 0.22);
          if (glow > dither(px, py) * 0.4) set(px, py, mix(cur, day ? [255, 240, 210] : P[300], glow));
        }
      }
    }

    // Clouds by day: stacked rounded pixel blobs.
    if (day) {
      for (var cI = 0; cI < 5; cI++) {
        var cx = Math.round(rand() * W), cy = Math.round(horizon * (0.15 + rand() * 0.45)), cw = 14 + Math.round(rand() * 22);
        for (var q = 0; q < 4; q++) {
          var bx = cx + Math.round((q - 1.5) * cw * 0.3), by = cy - (q === 1 || q === 2 ? 3 : 0), br = Math.round(cw * (q === 1 || q === 2 ? 0.28 : 0.2));
          for (y = -br; y <= br; y++) for (x = -br * 1.6; x <= br * 1.6; x++) {
            if ((x / 1.6) * (x / 1.6) + y * y <= br * br && by + y < horizon && by + y <= cy + 2) set(Math.round(bx + x), by + y, y > br * 0.3 ? mix([255, 255, 255], P[100], 0.6) : [255, 255, 255]);
          }
        }
      }
    }

    // Mountains: three layers, far to near, shaded from their own slope.
    ridgeTop = [];
    var layers = [
      { rough: 0.5, hi: 0.66, lo: 0.2, tint: 0.55, snow: true },
      { rough: 0.48, hi: 0.44, lo: 0.1, tint: 0.32, snow: true },
      { rough: 0.55, hi: 0.22, lo: 0.04, tint: 0.1, snow: false },
    ];
    var rockDark = day ? mix(Z[600], P[800], 0.3) : mix(Z[900], P[950], 0.5);
    var rockMid = day ? mix(Z[500], P[600], 0.25) : mix(Z[800], P[900], 0.45);
    var rockLit = day ? mix(Z[300], P[300], 0.3) : mix(Z[700], P[700], 0.45);
    var heights = [];
    layers.forEach(function (L, li) {
      // Peaks at random places with steep, uneven flanks, plus fractal detail along the ridge,
      // so the skyline is jagged and never a row of equal teeth (as PixelScape's peaks()).
      var detail = fractal(rand, W, L.rough);
      var tops = [], count = 3 + Math.round(W / 70) + li;
      for (var pk = 0; pk < count; pk++) {
        tops.push({ c: (rand() * 1.2 - 0.1) * W, top: horizon * (L.lo + (L.hi - L.lo) * Math.pow(rand(), 1.3)), sl: 0.55 + rand() * 0.6, sr: 0.55 + rand() * 0.6 });
      }
      var h = [];
      for (var xi = 0; xi < W; xi++) {
        var best = horizon * L.lo * 0.6;
        tops.forEach(function (T) {
          var dx = xi - T.c;
          best = Math.max(best, T.top - Math.abs(dx) * (dx < 0 ? T.sl : T.sr));
        });
        h.push(Math.max(1, Math.round(best + (detail[xi] - 0.5) * horizon * 0.06)));
      }
      heights.push(h);
      var haze = day ? mix(skyLow, skyMid, 0.4) : mix(skyLow, skyMid, 0.5);
      var snowAt = horizon * (L.lo + (L.hi - L.lo) * 0.55);
      for (xi = 0; xi < W; xi++) {
        var top = horizon - h[xi];
        // slope over a few columns, so a flank is lit or shaded as a whole, not column by column
        var slope = h[Math.min(W - 1, xi + 2)] - h[Math.max(0, xi - 2)];
        slope = slope > 1 ? -1 : slope < -1 ? 1 : 0;
        var cap = h[xi] - snowAt + Math.round(hash(xi, li, 9) * 2); // snow rows below this column's top
        for (var yi = Math.max(0, top); yi < horizon; yi++) {
          var c = slope > 0 ? rockLit : slope < 0 ? rockDark : rockMid;
          var below = yi - top;
          // deeper rows fall into shadow, dithered so there is no hard band
          if (below / Math.max(8, h[xi]) > 0.25 + dither(xi, yi) * 0.5) c = mix(c, rockDark, 0.45);
          if (hash(xi, yi, li) > 0.94) c = mix(c, rockLit, 0.35);
          if (L.snow && below < cap) c = mix(day ? [255, 255, 255] : mix(P[100], [255, 255, 255], 0.3), c, slope < 0 ? 0.5 : 0.08);
          c = mix(c, haze, L.tint);
          // mist pools at the foot of every ridge
          var mist = Math.max(0, (yi - (horizon - 8)) / 8) * 0.5;
          if (mist > dither(xi, yi)) c = mix(c, haze, 0.5);
          set(xi, yi, c);
        }
      }
    });
    ridgeTop = heights.reduce(function (a, h) { return a.map(function (v, i) { return Math.max(v, h[i]); }); });

    // Lake: the scene mirrored below the horizon, darker, broken by ripple rows.
    var water = day ? mix(P[300], Z[300], 0.4) : mix(Z[950], P[950], 0.6);
    for (y = horizon; y < H; y++) {
      var m = horizon - 1 - Math.round((y - horizon) * 1.6);
      for (x = 0; x < W; x++) {
        var c2;
        if (m >= 0) {
          var sx = Math.min(W - 1, Math.max(0, x + (hash(Math.floor(x / 3), y, 4) > 0.8 ? 1 : 0)));
          var k2 = (m * W + sx) * 4;
          c2 = mix([d[k2], d[k2 + 1], d[k2 + 2]], water, 0.45 + 0.4 * ((y - horizon) / (H - horizon)));
        } else c2 = water;
        if ((y - horizon) % 3 === 1 && hash(Math.floor(x / 5), y, 6) > 0.55) c2 = mix(c2, water, 0.6);
        set(x, y, c2);
      }
    }

    // Shore: a dark bank in the front with grass, a dock and a lantern post.
    var shoreY = H - Math.max(6, Math.round(H * 0.08));
    var ground = day ? mix(Z[600], [60, 120, 70], 0.45) : mix(Z[950], P[950], 0.3);
    var grass = day ? [70, 150, 80] : mix(Z[900], P[800], 0.35);
    var bank = fractal(rng(5), W, 0.5);
    for (x = 0; x < W; x++) {
      var top2 = shoreY + Math.round(bank[x] * 4) - (x < W * 0.35 ? Math.round((1 - x / (W * 0.35)) * 6) : 0);
      for (y = top2; y < H; y++) set(x, y, y === top2 ? grass : ground);
      if (hash(x, 1, 7) > 0.7) set(x, top2 - 1, grass);
      if (hash(x, 2, 7) > 0.9) { set(x, top2 - 2, grass); if (day && hash(x, 3, 7) > 0.5) set(x, top2 - 3, hash(x, 4, 7) > 0.5 ? [245, 120, 150] : [250, 210, 90]); }
    }
    // dock
    var dockX = Math.round(W * 0.84), dockY = shoreY - 1;
    var wood = day ? [140, 96, 60] : mix(Z[800], [90, 60, 40], 0.4);
    for (x = dockX - 18; x < dockX + 4; x++) set(x, dockY, wood);
    for (x = dockX - 18; x < dockX + 4; x += 5) for (y = dockY + 1; y < dockY + 4; y++) set(x, y, mix(wood, [0, 0, 0], 0.3));
    for (y = dockY - 9; y < dockY; y++) set(dockX - 16, y, mix(wood, [0, 0, 0], 0.2));

    sctx.putImageData(img, 0, 0);
    shoreTop = shoreY;
    lampAt = { x: dockX - 16, y: dockY - 10 };
  }
  var shoreTop = 0, lampAt = null;

  function seedMotion() {
    var rand = rng(29);
    stars = [];
    if (!day) {
      var n = Math.round((W * horizon) / 160);
      for (var i = 0; i < n; i++) {
        var x = Math.round(rand() * W), y = Math.round(rand() * horizon * 0.78);
        if (Math.hypot(x - moon.x, y - moon.y) < moon.r * 2.4 || y >= horizon - ridgeTop[x] - 1) continue;
        stars.push({ x: x, y: y, ph: rand() * 6.28, sp: 0.4 + rand() * 1.4, big: rand() > 0.9 });
      }
    }
    lanterns = [];
    var count = W > 220 ? 4 : 2;
    for (i = 0; i < count; i++) {
      lanterns.push({ x: W * (0.48 + rand() * 0.46), y: horizon * (0.18 + rand() * 0.5), ph: rand() * 6.28, sp: 0.04 + rand() * 0.04, drift: 0.03 + rand() * 0.04 });
    }
    flies = [];
    for (i = 0; i < 9; i++) flies.push({ x: rand() * W, y: shoreTop - 2 - rand() * 14, ph: rand() * 6.28 });
  }

  // A 7x6 speech bubble, the mark at lantern size.
  var BUBBLE = ["0111110", "1222221", "1233321", "1222221", "0112110", "0011000"];
  function drawLantern(L, t) {
    var P = pal.p;
    var bx = Math.round(L.x + Math.sin(t * L.drift + L.ph) * 6), by = Math.round(L.y + Math.sin(t * L.sp + L.ph) * 2.5);
    var cols = { 1: day ? P[700] : P[400], 2: day ? [255, 255, 255] : mix(P[100], [255, 255, 255], 0.5), 3: day ? P[500] : P[600] };
    ctx.fillStyle = css(day ? P[300] : P[500], 0.22);
    ctx.fillRect(bx - 2, by - 2, 11, 10);
    for (var r = 0; r < BUBBLE.length; r++) for (var c = 0; c < 7; c++) {
      var v = BUBBLE[r][c];
      if (v !== "0") put(ctx, bx + c, by + r, css(cols[v]));
    }
    // blink: the panes close for a frame now and then
    if (Math.sin(t * 0.7 + L.ph * 3) > 0.985) { put(ctx, bx + 2, by + 2, css(cols[2])); put(ctx, bx + 4, by + 2, css(cols[2])); put(ctx, bx + 3, by + 2, css(cols[2])); }
  }

  function draw() {
    var t = frame / 10;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(still, 0, 0);
    var P = pal.p;

    // twinkling stars
    stars.forEach(function (s) {
      var a = 0.45 + 0.55 * Math.max(0, Math.sin(t * s.sp + s.ph));
      put(ctx, s.x, s.y, css(mix(P[100], [255, 255, 255], 0.6), a));
      if (s.big && a > 0.85) {
        ctx.fillStyle = css(P[200], 0.5);
        ctx.fillRect(s.x - 1, s.y, 1, 1); ctx.fillRect(s.x + 1, s.y, 1, 1);
        ctx.fillRect(s.x, s.y - 1, 1, 1); ctx.fillRect(s.x, s.y + 1, 1, 1);
      }
    });

    // a shooting star every so often
    if (!day && !shooting && Math.random() < 0.006) shooting = { x: W * (0.1 + Math.random() * 0.5), y: horizon * (0.05 + Math.random() * 0.2), life: 0 };
    if (shooting) {
      for (var k = 0; k < 7; k++) put(ctx, Math.round(shooting.x - k * 2), Math.round(shooting.y - k), css([255, 255, 255], (1 - k / 7) * (1 - shooting.life / 14)));
      shooting.x += 4; shooting.y += 2; shooting.life++;
      if (shooting.life > 14) shooting = null;
    }

    // the moon's path on the water: an audio waveform that plays
    var wx = moon.x, bars = Math.max(5, Math.round(moon.r * 1.6));
    for (var i = -bars; i <= bars; i += 2) {
      var env = 1 - Math.abs(i) / (bars + 1);
      var amp = env * (0.35 + 0.65 * Math.abs(Math.sin(t * 1.7 + i * 0.9) * Math.sin(t * 0.6 + i * 0.37)));
      var len = Math.max(1, Math.round(amp * (H - horizon) * 0.42));
      var y0 = horizon + 2 + Math.round((H - horizon) * 0.22);
      ctx.fillStyle = css(day ? [255, 244, 220] : mix(P[200], [255, 255, 255], 0.3), 0.35 + env * 0.5);
      ctx.fillRect(wx + i, y0 - Math.round(len / 2), 1, len);
    }

    // lanterns drift and bob
    lanterns.forEach(function (L) { drawLantern(L, t); });

    // the lamp on the dock, and fireflies by night
    if (lampAt) {
      var on = 0.7 + 0.3 * Math.sin(t * 2.3);
      ctx.fillStyle = css(day ? P[600] : [255, 210, 120], on);
      ctx.fillRect(lampAt.x - 1, lampAt.y - 1, 3, 2);
      if (!day) { ctx.fillStyle = css([255, 210, 120], 0.12 * on); ctx.fillRect(lampAt.x - 4, lampAt.y - 4, 9, 8); }
    }
    if (!day) flies.forEach(function (f) {
      var a = Math.max(0, Math.sin(t * 0.9 + f.ph));
      if (a > 0.1) put(ctx, Math.round(f.x + Math.sin(t * 0.3 + f.ph) * 4), Math.round(f.y + Math.cos(t * 0.4 + f.ph) * 2), css([220, 255, 140], a));
    });
  }

  function size() {
    var r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    PX = r.width < 600 ? 3 : 4;
    W = Math.ceil(r.width / PX);
    H = Math.ceil(r.height / PX);
    canvas.width = still.width = W;
    canvas.height = still.height = H;
    horizon = Math.round(H * (r.width < 600 ? 0.6 : 0.66));
    pal = palette();
    day = document.documentElement.dataset.theme === "slate";
    drawStill();
    seedMotion();
    draw();
  }

  function loop() {
    stop();
    if (reduce.matches || !visible || document.hidden) return;
    timer = setInterval(function () { frame++; draw(); }, 100);
  }
  function stop() { if (timer) clearInterval(timer); timer = null; }

  var resizeT;
  window.addEventListener("resize", function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(size, 150);
  });
  document.addEventListener("visibilitychange", loop);
  if (reduce.addEventListener) reduce.addEventListener("change", loop);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; loop(); }).observe(canvas);
  }
  // site.js calls this after a theme switch
  window.PM_SCENE_REDRAW = function () { size(); };

  size();
  loop();
})();
