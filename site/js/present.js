// The presentation page. Two decks show the same talk: "official" (the college template, rendered to
// site/slides/slide-NN.jpg) and "site" (the PrivMeet-style slides in the page's <template id="site-deck">,
// 1920x1080 sections scaled to fit and drawn in the current theme). Keyboard, click and swipe
// navigation, thumbnails, the slide number in the address (#3, ?style=site), and a full-screen
// slideshow with transitions.
(function () {
  "use strict";
  var OFFICIAL_COUNT = 15;
  var deck = document.getElementById("deck");
  var stage = document.getElementById("deck-stage");
  var frame = document.getElementById("deck-frame");
  var count = document.getElementById("deck-count");
  var bar = document.getElementById("deck-bar");
  var thumbs = document.getElementById("deck-thumbs");
  var presentBtn = document.getElementById("deck-present");
  var styleBtns = document.querySelectorAll("[data-deck-style]");
  var hud = document.getElementById("deck-hud");
  var hudCount = document.getElementById("hud-count");
  var hudTimer = document.getElementById("hud-timer");
  var tpl = document.getElementById("site-deck");
  if (!deck || !frame) return;

  var siteSlides = tpl ? Array.prototype.slice.call(tpl.content.querySelectorAll(".sd")) : [];
  var fsEl = function () { return document.fullscreenElement || document.webkitFullscreenElement; };
  var presentingNow = function () { return fsEl() === stage || stage.classList.contains("is-fake-full"); };
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- which deck
  var style = (function () {
    var q = new URLSearchParams(location.search).get("style");
    if (q === "site" || q === "official") return q;
    try { return localStorage.getItem("pm-deck-style") === "site" ? "site" : "official"; } catch (e) { return "official"; }
  })();
  if (!siteSlides.length) style = "official";
  var total = function () { return style === "site" ? siteSlides.length : OFFICIAL_COUNT; };
  var src = function (n) { return "slides/slide-" + (n < 10 ? "0" : "") + n + ".jpg"; };

  /** The content of slide n in the current deck: an image, or a fresh copy of a site slide. */
  function content(n) {
    if (style === "site") return siteSlides[n - 1].cloneNode(true);
    var im = new Image(1920, 1080);
    im.src = src(n); im.alt = "Slide " + n + " of " + total(); im.decoding = "async";
    return im;
  }
  /** Site slides with a landscape draw it once they are in the page (the canvas needs a size). */
  var SHOTS = ["indigo", "teal", "amber", "slate"], LIGHT = ["slate", "dawn", "glacier", "meadow", "overworld"];
  var THEMED = { "meeting-summary": SHOTS, "home": SHOTS }; // every other screenshot exists in Indigo only
  function paint(root, still) {
    // screenshots in the current theme where they exist, else Indigo (dark themes) or Slate (light ones)
    // (only some screens were captured in every theme: see docs/screenshots)
    var t = document.documentElement.dataset.theme || "indigo";
    if (SHOTS.indexOf(t) < 0) t = LIGHT.indexOf(t) >= 0 ? "slate" : "indigo";
    Array.prototype.forEach.call(root.querySelectorAll("img[data-slide-shot]"), function (im) {
      var shot = im.dataset.slideShot, have = THEMED[shot] || ["indigo"];
      im.src = "assets/screenshots/" + shot + "-" + (have.indexOf(t) >= 0 ? t : "indigo") + ".png";
    });
    if (!window.PixelArt) return;
    Array.prototype.forEach.call(root.querySelectorAll("canvas.sd-scene"), function (c) {
      var sc;
      try { sc = window.PixelArt.drawScene(c, { scene: "lake", seed: 11, orbX: 0.76 }); } catch (e) { return; /* decoration only */ }
      if (still || !window.PM_OVERLAYS) return; // thumbnails stay still: cheaper, and they are tiny
      var ov = c.nextElementSibling && c.nextElementSibling.classList.contains("sd-ov") ? c.nextElementSibling : null;
      if (!ov) { ov = document.createElement("div"); ov.className = "sd-ov scene-layer"; ov.setAttribute("aria-hidden", "true"); c.after(ov); }
      window.PM_OVERLAYS(ov, sc);
    });
  }
  function fill(target, n) {
    target.textContent = "";
    var el = content(n);
    target.appendChild(el);
    if (style === "site") paint(el);
    return el;
  }

  // ---- scaling: a site slide is 1920 wide; --k scales it to the frame
  function rescale() {
    var w = frame.getBoundingClientRect().width || 1920;
    stage.style.setProperty("--k", (w / 1920).toFixed(5));
  }
  if (window.ResizeObserver) new ResizeObserver(rescale).observe(frame); else window.addEventListener("resize", rescale);

  // ---- transitions (presentation mode only)
  var incoming = null;
  function settle() {
    if (!incoming) return;
    frame.replaceChildren.apply(frame, Array.prototype.slice.call(incoming.childNodes));
    incoming.remove(); incoming = null;
  }
  function transitionTo(n, forward) {
    settle();
    var layer = document.createElement("div");
    layer.className = "deck-frame deck-in " + (forward ? "deck-in-next" : "deck-in-prev");
    layer.setAttribute("aria-hidden", "true");
    incoming = layer;
    stage.insertBefore(layer, frame.nextSibling);
    var el = fill(layer, n);
    var go = function () { if (incoming === layer) layer.classList.add("go"); };
    layer.addEventListener("animationend", function () { if (incoming === layer) settle(); });
    if (el.tagName === "IMG" && !el.complete) {
      el.addEventListener("load", go); el.addEventListener("error", function () { if (incoming === layer) settle(); });
    } else requestAnimationFrame(go);
  }

  // ---- showing a slide
  var cache = {};
  function preload(n) {
    if (style !== "official" || n < 1 || n > total() || cache[n]) return;
    cache[n] = new Image(); cache[n].src = src(n);
  }
  var current = 0;
  function show(n, opts) {
    opts = opts || {};
    n = Math.max(1, Math.min(total(), n));
    var changed = n !== current, forward = n > current;
    current = n;
    if (changed && !opts.instant && presentingNow() && !reduceMotion) transitionTo(n, forward);
    else { settle(); fill(frame, n); }
    count.textContent = n + " / " + total();
    if (hudCount) hudCount.textContent = n + " / " + total();
    bar.style.width = (n / total() * 100) + "%";
    Array.prototype.forEach.call(thumbs.children, function (li, i) {
      li.firstChild.setAttribute("aria-current", i + 1 === n ? "true" : "false");
    });
    if (!opts.fromHash) writeUrl();
    preload(n + 1); preload(n - 1);
  }
  function writeUrl() {
    history.replaceState(null, "", (style === "site" ? "?style=site" : location.pathname) + "#" + current);
  }
  var next = function () { show(current + 1); };
  var prev = function () { show(current - 1); };

  // ---- thumbnails
  function buildThumbs() {
    thumbs.textContent = "";
    for (var i = 1; i <= total(); i++) {
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button"; b.className = "deck-thumb"; b.dataset.n = i;
      b.setAttribute("aria-label", "Go to slide " + i);
      if (style === "site") {
        var box = document.createElement("div");
        box.className = "deck-thumb-site";
        b.appendChild(box);
        box.appendChild(siteSlides[i - 1].cloneNode(true));
      } else {
        var t = document.createElement("img");
        t.src = src(i); t.alt = ""; t.loading = "lazy"; t.width = 320; t.height = 180;
        b.appendChild(t);
      }
      var cap = document.createElement("span"); cap.textContent = i;
      b.appendChild(cap); li.appendChild(b); thumbs.appendChild(li);
    }
    if (style === "site") { rescaleThumbs(); Array.prototype.forEach.call(thumbs.querySelectorAll(".deck-thumb-site"), function (t) { paint(t, true); }); }
  }
  function rescaleThumbs() {
    var t = thumbs.querySelector(".deck-thumb-site");
    if (t) thumbs.style.setProperty("--tk", (t.getBoundingClientRect().width / 1920).toFixed(5));
  }
  if (window.ResizeObserver) new ResizeObserver(rescaleThumbs).observe(thumbs);
  thumbs.addEventListener("click", function (e) {
    var btn = e.target.closest(".deck-thumb");
    if (!btn) return;
    show(+btn.dataset.n, { instant: true });
    deck.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  // ---- the Download .pptx button: the college-template deck, or the PrivMeet-style deck in the
  // current theme (report/site-style/, copied to assets/site-style/ by the Pages workflow; every path
  // is written out in full so the workflow's asset check sees each one)
  var SITE_PPTX = {
    indigo: ["Indigo", "assets/site-style/PrivMeet_Site_Style_Indigo.pptx"],
    teal: ["Teal", "assets/site-style/PrivMeet_Site_Style_Teal.pptx"],
    amber: ["Amber", "assets/site-style/PrivMeet_Site_Style_Amber.pptx"],
    slate: ["Slate", "assets/site-style/PrivMeet_Site_Style_Slate.pptx"],
    rose: ["Sakura", "assets/site-style/PrivMeet_Site_Style_Sakura.pptx"],
    forest: ["Pine", "assets/site-style/PrivMeet_Site_Style_Pine.pptx"],
    dawn: ["Dawn", "assets/site-style/PrivMeet_Site_Style_Dawn.pptx"],
    glacier: ["Glacier", "assets/site-style/PrivMeet_Site_Style_Glacier.pptx"],
    neon: ["Neon Drive", "assets/site-style/PrivMeet_Site_Style_Neon_Drive.pptx"],
    meadow: ["Meadow", "assets/site-style/PrivMeet_Site_Style_Meadow.pptx"],
    nether: ["Nether Gate", "assets/site-style/PrivMeet_Site_Style_Nether_Gate.pptx"],
    overworld: ["Overworld", "assets/site-style/PrivMeet_Site_Style_Overworld.pptx"],
    ancient: ["Ancient City", "assets/site-style/PrivMeet_Site_Style_Ancient_City.pptx"]
  };
  function setDownload() {
    var dl = document.getElementById("deck-download");
    if (!dl) return;
    var t = SITE_PPTX[document.documentElement.dataset.theme] || SITE_PPTX.indigo;
    dl.href = style === "site" ? t[1] : dl.dataset.official;
    dl.title = style === "site" ? "The PrivMeet-style deck as a PowerPoint file, in the " + t[0] + " theme"
      : "The college-template deck as a PowerPoint file";
  }

  // ---- deck style switch
  function setStyle(s, keepSlide) {
    style = s === "site" && siteSlides.length ? "site" : "official";
    try { localStorage.setItem("pm-deck-style", style); } catch (e) {}
    Array.prototype.forEach.call(styleBtns, function (b) { b.setAttribute("aria-pressed", String(b.dataset.deckStyle === style)); });
    deck.dataset.style = style;
    var themeRow = document.getElementById("deck-theme-row");
    if (themeRow) themeRow.hidden = style !== "site"; // the official slides are pictures: a theme does not change them
    setDownload();
    buildThumbs();
    var n = keepSlide ? current : 1;
    current = 0;
    show(Math.min(n, total()), { instant: true });
    rescale();
  }
  Array.prototype.forEach.call(styleBtns, function (b) {
    b.addEventListener("click", function () { setStyle(b.dataset.deckStyle, true); });
  });

  document.getElementById("deck-next").addEventListener("click", next);
  document.getElementById("deck-prev").addEventListener("click", prev);
  document.getElementById("deck-hit-next").addEventListener("click", next);
  document.getElementById("deck-hit-prev").addEventListener("click", prev);

  // ---- full screen
  function present() {
    var req = stage.requestFullscreen || stage.webkitRequestFullscreen;
    if (req) req.call(stage); else stage.classList.add("is-fake-full");
    started = 0; runTimer(true); wake();
    rescale();
  }
  function leave() {
    if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    stage.classList.remove("is-fake-full");
    runTimer(false); stage.classList.remove("hud-on", "idle", "blanked", "laser-on"); toggleHelp(false); if (blank) blank.dataset.kind = "";
    rescale();
  }
  presentBtn.addEventListener("click", present);
  function onFsChange() {
    settle();
    document.documentElement.classList.toggle("deck-presenting", fsEl() === stage);
    if (fsEl() !== stage && !stage.classList.contains("is-fake-full")) { deck.focus({ preventScroll: true }); runTimer(false); stage.classList.remove("hud-on", "idle", "blanked", "laser-on"); toggleHelp(false); if (blank) blank.dataset.kind = ""; }
    requestAnimationFrame(rescale);
  }
  document.addEventListener("fullscreenchange", onFsChange);
  document.addEventListener("webkitfullscreenchange", onFsChange);
  // the control bar: shown while the pointer moves (or a control has focus), hidden with the pointer
  // after 2.5 s of stillness
  var hideTimer;
  function wake() {
    stage.classList.remove("idle"); stage.classList.add("hud-on"); clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      if (hud && hud.contains(document.activeElement)) return;
      stage.classList.add("idle"); stage.classList.remove("hud-on");
    }, 2500);
  }
  stage.addEventListener("mousemove", wake);
  if (hud) {
    document.getElementById("hud-prev").addEventListener("click", function (e) { e.stopPropagation(); if (e.detail) e.currentTarget.blur(); prev(); wake(); });
    document.getElementById("hud-next").addEventListener("click", function (e) { e.stopPropagation(); if (e.detail) e.currentTarget.blur(); next(); wake(); });
    document.getElementById("hud-exit").addEventListener("click", function (e) { e.stopPropagation(); leave(); });
  }
  // blank screen (B black, W white), the laser pointer (L), jump by number, the keys help (?)
  var blank = document.getElementById("deck-blank");
  var laser = document.getElementById("deck-laser");
  var jumpBox = document.getElementById("deck-jump");
  var help = document.getElementById("deck-help");
  var laserBtn = document.getElementById("hud-laser");
  function setBlank(kind) {
    if (!blank) return;
    var on = blank.dataset.kind !== kind;
    blank.dataset.kind = on ? kind : "";
    stage.classList.toggle("blanked", on);
  }
  function setLaser(on) {
    stage.classList.toggle("laser-on", on);
    if (laserBtn) laserBtn.setAttribute("aria-pressed", String(on));
  }
  stage.addEventListener("pointermove", function (e) {
    if (!stage.classList.contains("laser-on") || !laser) return;
    var r = stage.getBoundingClientRect();
    laser.style.transform = "translate(" + (e.clientX - r.left) + "px," + (e.clientY - r.top) + "px)";
  });
  var typed = "", typedTimer = 0;
  function typeDigit(d) {
    typed = (typed + d).slice(-3);
    if (jumpBox) { jumpBox.textContent = "Go to " + typed; jumpBox.classList.add("on"); }
    clearTimeout(typedTimer);
    typedTimer = setTimeout(function () { typed = ""; if (jumpBox) jumpBox.classList.remove("on"); }, 2500);
  }
  function jump() {
    if (!typed) return false;
    var n = parseInt(typed, 10); typed = "";
    if (jumpBox) jumpBox.classList.remove("on");
    if (n >= 1) show(Math.min(n, total()));
    return true;
  }
  function toggleHelp(on) {
    if (!help) return;
    help.hidden = on === undefined ? !help.hidden : !on;
  }
  if (laserBtn) laserBtn.addEventListener("click", function (e) { e.stopPropagation(); if (e.detail) e.currentTarget.blur(); setLaser(!stage.classList.contains("laser-on")); });
  var helpBtn = document.getElementById("hud-help");
  if (helpBtn) helpBtn.addEventListener("click", function (e) { e.stopPropagation(); if (e.detail) e.currentTarget.blur(); toggleHelp(); });

  // the timer: time since Present was pressed, R resets it
  var started = 0, tick = 0;
  function fmt(ms) { var t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s2 = t % 60;
    return (h ? h + ":" : "") + (m < 10 ? "0" : "") + m + ":" + (s2 < 10 ? "0" : "") + s2; }
  function runTimer(on) {
    clearInterval(tick);
    if (!on || !hudTimer) return;
    if (!started) started = Date.now();
    hudTimer.textContent = fmt(Date.now() - started);
    tick = setInterval(function () { hudTimer.textContent = fmt(Date.now() - started); }, 1000);
  }

  // ---- keyboard: on the deck, or anywhere while presenting
  document.addEventListener("keydown", function (e) {
    var presenting = presentingNow();
    if (!presenting && !deck.contains(document.activeElement)) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var k = e.key;
    if (presenting && /^[0-9]$/.test(k)) { typeDigit(k); e.preventDefault(); return; }
    if (presenting && (k === "Enter" || k === "g" || k === "G") && jump()) { e.preventDefault(); return; }
    if (presenting && help && !help.hidden && (k === "Escape" || k === "?")) { toggleHelp(false); e.preventDefault(); return; }
    if (presenting && (k === "b" || k === "B" || k === ".")) { setBlank("black"); e.preventDefault(); return; }
    if (presenting && (k === "w" || k === "W" || k === ",")) { setBlank("white"); e.preventDefault(); return; }
    if (presenting && (k === "l" || k === "L")) { setLaser(!stage.classList.contains("laser-on")); e.preventDefault(); return; }
    if (presenting && k === "?") { toggleHelp(true); e.preventDefault(); return; }
    if (presenting && stage.classList.contains("blanked") && k !== "Escape") { setBlank(blank.dataset.kind); }
    if (k === "ArrowRight" || k === "PageDown" || k === " " || k === "Enter" || k === "n") next();
    else if (k === "ArrowLeft" || k === "PageUp" || k === "Backspace" || k === "p") prev();
    else if (k === "Home") show(1);
    else if (k === "End") show(total());
    else if (k === "f" || k === "F5") { if (presenting) leave(); else present(); }
    else if (k === "Escape" && presenting) leave();
    else if ((k === "r" || k === "R") && presenting) { started = Date.now(); runTimer(true); wake(); }
    else return;
    e.preventDefault();
  });

  // ---- swipe on touch screens
  var x0 = null;
  stage.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener("touchend", function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) (dx < 0 ? next : prev)();
  });

  // the theme can change (site.js); site slides follow it, landscapes redraw
  new MutationObserver(function () { if (style === "site") { paint(frame); buildThumbs(); setDownload(); } })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-font"] });

  window.addEventListener("hashchange", function () { show(parseInt(location.hash.slice(1), 10) || 1, { fromHash: true, instant: true }); });
  var start = parseInt(location.hash.slice(1), 10); // read before setStyle rewrites the address
  setStyle(style, false);
  if (start > 1) { current = 0; show(start, { fromHash: true, instant: true }); writeUrl(); } // the address names the slide shown
})();
