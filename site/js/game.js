// Data Defender: the 404 page's game, opened only when the visitor presses "Play". The PrivMeet
// bubble sits in the middle with three meeting notes floating around it; upload clouds and tracker
// eyes close in from every side to carry the notes off. Click or tap them to pop them (Space pops
// the closest). Each one that gets through steals a note; lose all three and the game is over.
// Nothing runs until Play is pressed, it stops on Close, pauses when the tab is hidden, and the
// best score is kept in localStorage.
(function () {
  "use strict";
  var openBtn = document.getElementById("dd-open");
  var panel = document.getElementById("dd-panel");
  var canvas = document.getElementById("dd-canvas");
  if (!openBtn || !panel || !canvas || !canvas.getContext) return;
  var g = canvas.getContext("2d");
  var W = 168, H = 108, CX = W / 2, CY = H / 2;   // the world in art pixels (small, so each pixel is big)
  var scale = 3, reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  var css = getComputedStyle(document.documentElement);
  var col = function (v, f) { return (css.getPropertyValue(v) || "").trim() || f; };
  var C = {
    O: col("--p800", "#2e2899"), B: col("--p300", "#afa1fc"), F: "#ffffff", E: col("--p900", "#262273"),
    K: col("--z400", "#9aa0c6"), c: "#e8ecff", A: col("--p500", "#5b52e8"), w: "#ffffff", r: "#ef4444",
    N: "#fef3c7", L: col("--p600", "#4942e3"), G: "#fbbf24",
    text: col("--z100", "#ecedf8"), muted: col("--z400", "#9aa0c6"), ring: col("--p700", "#3a33c4"),
  };
  // sprites: one character per art pixel; "." is empty
  var S = {
    bubble: ["...OOOOOOOO...", ".OOBBBBBBBBOO.", "OBBFFFFFFFFBBO", "OBFFFFFFFFFFBO", "OBFFFFFFFFFFBO", "OBFFFFFFFFFFBO",
             "OBFFFFFFFFFFBO", "OBFFFFFFFFFFBO", "OBBFFFFFFFFBBO", ".OOBBFOOOOOOO.", "...OBFO.......", "...OOO........"],
    cloud: ["....KKKK....", "..KKccccKK..", ".KccccAcccK.", "KcccccAAcccK", "KccccAAAAccK", "KccccccAcccK", ".KKKKKKKKKK."],
    big:   ["......KKKK......", "...KKKccccKKK...", "..KcccccccccccK.", ".KccccccAccccccK", "KcccccccAAcccccK", "KccccccAAAAccccK",
            "KccccccccAcccccK", "KccccccccAcccccK", ".KKKKKKKKKKKKKK."],
    eye:   ["..KKKK..", ".KwwwwK.", "KwwrrwwK", "KwwrrwwK", ".KwwwwK.", "..KKKK.."],
    note:  ["NNNN.", "NLLNN", "NNNNN", "NLLLN", "NNNNN", "NLLLN", "NNNNN"],
  };
  var dim = function (n) { return { w: S[n][0].length, h: S[n].length }; };
  function sprite(n, x, y, alpha) {
    var rows = S[n]; g.globalAlpha = alpha == null ? 1 : alpha;
    for (var j = 0; j < rows.length; j++) for (var i = 0; i < rows[j].length; i++) {
      var k = rows[j][i]; if (k === ".") continue; g.fillStyle = C[k]; g.fillRect(Math.round(x) + i, Math.round(y) + j, 1, 1);
    }
    g.globalAlpha = 1;
  }

  // ---- state
  var state = "closed", raf = 0, last = 0, t = 0;
  var foes, sparks, floats, notes, score, best, wave, spawnIn, shake, pointer = { x: CX + 20, y: CY - 10 };
  try { best = +localStorage.getItem("pm-defender-best") || 0; } catch (e) { best = 0; }
  function reset() {
    foes = []; sparks = []; floats = []; score = 0; wave = 0; spawnIn = 40; shake = 0;
    notes = [0, 1, 2].map(function (i) { return { a: i * 2.094, taken: false, fly: null }; });
  }

  function spawn() {
    wave += 1;
    var ang = Math.random() * Math.PI * 2, R = Math.hypot(CX, CY) + 12;
    var r = Math.random(), kind = wave > 14 && r < 0.18 ? "big" : wave > 6 && r < 0.45 ? "eye" : "cloud";
    var sp = (kind === "eye" ? 0.62 : kind === "big" ? 0.3 : 0.42) * (1 + Math.min(1.2, wave / 40));
    foes.push({ kind: kind, x: CX + Math.cos(ang) * R, y: CY + Math.sin(ang) * R, sp: sp, hp: kind === "big" ? 2 : 1,
      wob: Math.random() * 6, hit: 0 });
    spawnIn = Math.max(14, 62 - wave * 1.6) * (0.7 + Math.random() * 0.6);
  }
  function burst(x, y, n, colors) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 1.6;
      sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 22 + Math.random() * 14, c: colors[i % colors.length] });
    }
  }
  function pop(f) {
    f.hp -= 1; f.hit = 6;
    var d = dim(f.kind);
    burst(f.x, f.y, f.hp > 0 ? 6 : 14, f.kind === "eye" ? [C.w, C.r, C.K] : [C.c, C.A, C.K]);
    if (f.hp > 0) return;
    var pts = f.kind === "eye" ? 20 : f.kind === "big" ? 30 : 10;
    score += pts; floats.push({ x: f.x, y: f.y - d.h / 2, txt: "+" + pts, life: 30 });
    foes.splice(foes.indexOf(f), 1);
  }
  function popAt(x, y) {
    for (var i = foes.length - 1; i >= 0; i--) {
      var f = foes[i], d = dim(f.kind);
      if (Math.abs(x - f.x) <= d.w / 2 + 4 && Math.abs(y - f.y) <= d.h / 2 + 4) { pop(f); return true; }
    }
    return false;
  }
  function popClosest() {
    var best1 = null, bd = 1e9;
    foes.forEach(function (f) { var d = Math.hypot(f.x - CX, f.y - CY); if (d < bd) { bd = d; best1 = f; } });
    if (best1) pop(best1);
  }

  function step(dt) {
    t += dt;
    if ((spawnIn -= dt) <= 0) spawn();
    notes.forEach(function (n, i) {
      if (!n.taken) n.a += 0.012 * dt;
      if (n.fly) { n.fly.x += n.fly.vx * dt; n.fly.y += n.fly.vy * dt; }
    });
    for (var i = foes.length - 1; i >= 0; i--) {
      var f = foes[i], dx = CX - f.x, dy = CY - f.y, d = Math.hypot(dx, dy) || 1;
      var side = f.kind === "eye" ? Math.sin((t + f.wob * 10) / 8) * 0.5 : 0; // eyes weave as they come
      f.x += (dx / d * f.sp - dy / d * side) * dt; f.y += (dy / d * f.sp + dx / d * side) * dt;
      if (f.hit > 0) f.hit -= dt;
      if (d < 13) { // it got through: it takes a note and leaves
        foes.splice(i, 1); shake = 10;
        var n = notes.filter(function (q) { return !q.taken; })[0];
        if (n) { n.taken = true; var a = Math.atan2(-dy, -dx); n.fly = { x: CX + Math.cos(n.a) * 22, y: CY + Math.sin(n.a) * 16, vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 1.6 }; }
        burst(CX, CY, 10, [C.N, C.L]);
        if (notes.every(function (q) { return q.taken; })) return over();
      }
    }
    sparks.forEach(function (s) { s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.94; s.vy = s.vy * 0.94 + 0.03 * dt; s.life -= dt; });
    sparks = sparks.filter(function (s) { return s.life > 0; });
    floats.forEach(function (f) { f.y -= 0.35 * dt; f.life -= dt; });
    floats = floats.filter(function (f) { return f.life > 0; });
    if (shake > 0) shake -= dt;
  }

  function render() {
    g.save(); g.clearRect(0, 0, W, H);
    if (shake > 0 && !reduce) g.translate(Math.round((Math.random() - 0.5) * 3), Math.round((Math.random() - 0.5) * 3));
    // the safe zone: a dotted ring around your computer
    g.fillStyle = C.ring;
    for (var a = 0; a < Math.PI * 2; a += 0.21) g.fillRect(Math.round(CX + Math.cos(a + t / 90) * 28), Math.round(CY + Math.sin(a + t / 90) * 20), 1, 1);
    // the notes orbiting the bubble (or flying away, stolen)
    notes.forEach(function (n) {
      if (n.fly) sprite("note", n.fly.x - 2, n.fly.y - 3, 0.7);
      else sprite("note", CX + Math.cos(n.a) * 22 - 2, CY + Math.sin(n.a) * 16 - 3 + Math.round(Math.sin(t / 10 + n.a)));
    });
    // the bubble, its eyes on the pointer
    var bob = Math.round(Math.sin(t / 14));
    sprite("bubble", CX - 7, CY - 6 + bob);
    var lx = Math.max(-1, Math.min(1, Math.round((pointer.x - CX) / 30))), ly = Math.max(-1, Math.min(1, Math.round((pointer.y - CY) / 30)));
    g.fillStyle = C.E;
    if (state === "over") { // X eyes
      [[3, 3], [9, 3]].forEach(function (e) { var x = CX - 7 + e[0], y = CY - 6 + bob + e[1];
        g.fillRect(x, y, 1, 1); g.fillRect(x + 2, y, 1, 1); g.fillRect(x + 1, y + 1, 1, 1); g.fillRect(x, y + 2, 1, 1); g.fillRect(x + 2, y + 2, 1, 1); });
    } else {
      g.fillRect(CX - 7 + 3 + 1 + lx, CY - 6 + bob + 4 + ly, 2, 2); g.fillRect(CX - 7 + 9 + lx, CY - 6 + bob + 4 + ly, 2, 2);
    }
    foes.forEach(function (f) { var d = dim(f.kind); sprite(f.kind, f.x - d.w / 2, f.y - d.h / 2, f.hit > 0 ? 0.55 : 1); });
    sparks.forEach(function (s) { g.globalAlpha = Math.min(1, s.life / 12); g.fillStyle = s.c; g.fillRect(Math.round(s.x), Math.round(s.y), 1, 1); });
    g.globalAlpha = 1;
    // floating "+10" scores, drawn as pixels on the canvas
    floats.forEach(function (f) { g.globalAlpha = Math.min(1, f.life / 15); g.fillStyle = C.G; digits(f.txt, f.x, f.y); });
    g.globalAlpha = 1; g.restore();
    hud();
  }
  // a 3x5 pixel font for the floating scores ("+", digits)
  var GLYPH = { "+": "000010111010000", "0": "111101101101111", "1": "010110010010111", "2": "111001111100111", "3": "111001111001111",
    "4": "101101111001001", "5": "111100111001111", "6": "111100111101111", "7": "111001001001001", "8": "111101111101111", "9": "111101111001111" };
  function digits(txt, x, y) {
    x = Math.round(x - txt.length * 2); y = Math.round(y);
    for (var k = 0; k < txt.length; k++) { var m = GLYPH[txt[k]]; if (!m) continue;
      for (var q = 0; q < 15; q++) if (m[q] === "1") g.fillRect(x + k * 4 + (q % 3), y + Math.floor(q / 3), 1, 1); }
  }
  // the score line and messages are page text over the canvas, in the site's pixel font
  var hudScore = document.getElementById("dd-score"), hudBest = document.getElementById("dd-best"),
      hudNotes = document.getElementById("dd-notes"), msg = document.getElementById("dd-msg"), shown = "";
  function pad(n) { return ("0000" + n).slice(-4); }
  function hud() {
    var left = notes.filter(function (n) { return !n.taken; }).length;
    var m = state === "ready" ? "Pop the clouds before they reach you|click, tap or Space to start"
      : state === "over" ? "They took your notes!|Score " + score + " · tap or Space to retry"
      : state === "paused" ? "Paused|tap or Space to go on" : "";
    var key = score + "/" + best + "/" + left + "/" + m;
    if (key === shown) return; shown = key;
    hudScore.textContent = pad(score); hudBest.textContent = "BEST " + pad(best); hudNotes.textContent = "NOTES " + left + "/3";
    msg.textContent = ""; msg.hidden = !m;
    if (m) { var p = m.split("|"), a = document.createElement("strong"), b2 = document.createElement("span");
      a.textContent = p[0]; b2.textContent = p[1]; msg.appendChild(a); msg.appendChild(b2); }
  }

  function loop(now) {
    var dt = Math.min(3, (now - last) / 16.67); last = now;
    step(dt); render();
    if (state === "play") raf = requestAnimationFrame(loop);
  }
  function play() { if (state !== "paused") reset(); state = "play"; last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
  function over() {
    state = "over"; cancelAnimationFrame(raf);
    if (score > best) { best = score; try { localStorage.setItem("pm-defender-best", String(best)); } catch (e) {} }
    canvas.setAttribute("aria-label", "Data Defender. They took your notes. Score " + score + ". Press Space to play again.");
    render();
  }

  // ---- sizing: crisp whole pixels that fit the panel
  function fit() {
    var w = Math.min(panel.clientWidth - 2, W * 5);
    scale = w / W; var dpr = window.devicePixelRatio || 1;
    canvas.style.width = w + "px"; canvas.style.height = H * scale + "px";
    canvas.width = Math.round(W * scale * dpr); canvas.height = Math.round(H * scale * dpr);
    g.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0); g.imageSmoothingEnabled = false;
    if (state !== "play" && state !== "closed") render();
  }
  function toArt(e) { var r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }

  // ---- open / close: nothing exists or runs until the visitor asks to play
  function open() {
    panel.hidden = false; openBtn.setAttribute("aria-expanded", "true"); openBtn.hidden = true;
    reset(); state = "ready"; fit(); canvas.focus({ preventScroll: true });
    panel.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  }
  function close() {
    cancelAnimationFrame(raf); state = "closed"; panel.hidden = true;
    openBtn.hidden = false; openBtn.setAttribute("aria-expanded", "false"); openBtn.focus();
  }
  openBtn.addEventListener("click", open);
  document.getElementById("dd-close").addEventListener("click", close);
  canvas.addEventListener("pointermove", function (e) { pointer = toArt(e); if (state !== "play" && state !== "closed") render(); });
  canvas.addEventListener("pointerdown", function (e) {
    e.preventDefault(); pointer = toArt(e);
    if (state === "play") { popAt(pointer.x, pointer.y); } else play();
  });
  canvas.addEventListener("keydown", function (e) {
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (state === "play") popClosest(); else play(); }
    else if (e.key === "Escape") close();
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && state === "play") { state = "paused"; cancelAnimationFrame(raf); render(); }
  });
  if (window.ResizeObserver) new ResizeObserver(function () { if (state !== "closed") fit(); }).observe(panel);
})();
