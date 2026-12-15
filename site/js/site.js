// The website's behaviour: the phone menu, fade-in on scroll, the theme switch (it re-colours
// the page and swaps the screenshots), the screenshot lightbox, the pipeline demo, the
// count-up numbers, the privacy card demo and the copy button.
// Clean addresses: /releases and /presentation are served from releases.html and
// presentation.html; an old link ending in .html is tidied in the address bar (no reload).
(function () {
  var p = location.pathname;
  if (/\.html$/.test(p) && !/404\.html$/.test(p) && history.replaceState) {
    var clean = p.replace(/index\.html$/, "").replace(/\.html$/, "");
    history.replaceState(null, "", clean + location.search + location.hash);
  }
})();

(function () {
  var root = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var store = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };

  // ---- Phone menu ----
  var menuBtn = document.querySelector(".menu-btn");
  var nav = document.getElementById("nav");
  if (menuBtn && nav) {
    menuBtn.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A") { nav.classList.remove("open"); menuBtn.setAttribute("aria-expanded", "false"); }
    });
  }

  // ---- Fade and slide in on scroll ----
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !reduce.matches) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("in"); });
  }

  // ---- Theme switch ----
  // The app's themes; light ones get the site's light styles and the app's day landscapes.
  var LIGHT = ["slate", "dawn", "glacier", "meadow", "overworld"];
  // Screenshots exist for the four mockup themes; the others show Indigo's or Slate's.
  var SHOTS = ["indigo", "teal", "amber", "slate"];
  var swatches = document.querySelectorAll("[data-theme-pick]");
  function setTheme(id, swap) {
    var light = LIGHT.indexOf(id) >= 0;
    root.dataset.theme = id;
    root.dataset.mode = light ? "light" : "dark";
    root.classList.toggle("dark", !light); // the app's renderer reads it: night or day
    store("pm-site-theme", id);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", getComputedStyle(root).getPropertyValue(light ? "--z50" : "--z950").trim());
    swatches.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.themePick === id)); });
    if (swap) swapShots(id);
    if (window.PM_SCENE_REDRAW) window.PM_SCENE_REDRAW();
  }
  var NAMES = { indigo: "Indigo", teal: "Teal", amber: "Amber", slate: "Slate light" };
  function swapShots(id) {
    if (SHOTS.indexOf(id) < 0) id = LIGHT.indexOf(id) >= 0 ? "slate" : "indigo";
    document.querySelectorAll("[data-shot]").forEach(function (b) {
      var img = b.querySelector("img");
      var src = "assets/screenshots/" + b.dataset.shot + "-" + id + ".png";
      if (img.getAttribute("src") === src) return;
      var next = new Image();
      next.onload = function () {
        img.classList.add("fading");
        setTimeout(function () {
          img.src = src;
          img.alt = img.alt.replace(/in the [A-Za-z ]+ theme/, "in the " + NAMES[id] + " theme");
          img.classList.remove("fading");
        }, reduce.matches ? 0 : 250);
      };
      next.src = src;
    });
  }
  // A new theme spreads out in a circle from the button that was clicked (the View Transitions API
  // snapshots the page once, so nothing runs while idle); without it, or for reduced motion, it
  // switches at once.
  swatches.forEach(function (b) {
    b.addEventListener("click", function () {
      var id = b.dataset.themePick;
      if (id === root.dataset.theme) return;
      if (!document.startViewTransition || reduce.matches) return setTheme(id, true);
      var r = b.getBoundingClientRect();
      root.style.setProperty("--vx", (r.left + r.width / 2) + "px");
      root.style.setProperty("--vy", (r.top + r.height / 2) + "px");
      document.startViewTransition(function () { setTheme(id, true); });
    });
  });
  // The hero's portal (js/scene.js) travels between the Nether and the Overworld.
  window.PM_SET_THEME = function (id) { setTheme(id, true); };
  setTheme(root.dataset.theme || "indigo", true);

  // ---- Font switch (the app's Settings -> Appearance -> Font) ----
  var fontBtn = document.getElementById("font-toggle");
  function syncFont() {
    var normal = root.dataset.font === "normal";
    fontBtn.textContent = "Font: " + (normal ? "normal" : "pixel");
    fontBtn.setAttribute("aria-pressed", String(normal));
  }
  if (fontBtn) {
    syncFont();
    fontBtn.addEventListener("click", function () {
      if (root.dataset.font === "normal") delete root.dataset.font; else root.dataset.font = "normal";
      store("pm-site-font", root.dataset.font || "pixel");
      syncFont();
    });
  }

  // ---- Lightbox ----
  var box = document.getElementById("lightbox");
  document.querySelectorAll(".shot").forEach(function (b) {
    b.addEventListener("click", function () {
      var img = b.querySelector("img");
      if (!box || typeof box.showModal !== "function") { window.open(img.src, "_blank", "noopener"); return; }
      box.querySelector("img").src = img.src;
      box.querySelector("img").alt = img.alt;
      box.querySelector("p").textContent = img.alt;
      box.showModal();
    });
  });
  if (box) box.addEventListener("click", function (e) { if (e.target === box) box.close(); });

  // ---- Pipeline demo: the steps fill one after another, like the processing view ----
  var pipe = document.getElementById("pipe");
  if (pipe) {
    var stages = pipe.querySelectorAll(".stage");
    var pill = document.getElementById("pipe-pill");
    var LABEL = ["Queued", "Converting", "Transcribing", "Finding speakers", "Summarizing"];
    var step = 0, pct = 0, running = false, tick = null;
    var paint = function () {
      stages.forEach(function (s, i) {
        s.classList.toggle("done", i < step);
        s.classList.toggle("active", i === step);
        s.querySelector(".bar i").style.width = (i < step ? 100 : i === step ? pct : 0) + "%";
      });
      if (step >= stages.length) { pill.textContent = "Summary Ready"; pill.className = "pill"; }
      else { pill.textContent = LABEL[step] + " " + Math.round(pct) + "%"; pill.className = "pill blue"; }
    };
    var run = function () {
      if (running) return;
      running = true;
      tick = setInterval(function () {
        if (step >= stages.length) {
          pct++;
          if (pct > 30) { step = 0; pct = 0; }
        } else {
          pct += step === 2 ? 3 : 6;
          if (pct >= 100) { step++; pct = 0; }
        }
        paint();
      }, 90);
    };
    var halt = function () { running = false; clearInterval(tick); };
    if (reduce.matches || !("IntersectionObserver" in window)) { step = stages.length; paint(); }
    else {
      paint();
      new IntersectionObserver(function (e) { if (e[0].isIntersecting && !document.hidden) run(); else halt(); }, { threshold: 0.3 }).observe(pipe);
      document.addEventListener("visibilitychange", function () { if (document.hidden) halt(); });
    }
  }

  // ---- Count-up numbers ----
  document.querySelectorAll("[data-count]").forEach(function (el) {
    var target = parseFloat(el.dataset.count), dec = +el.dataset.dec || 0, unit = el.textContent.replace(/[\d.]+/, "");
    if (reduce.matches || !("IntersectionObserver" in window)) return;
    var ob = new IntersectionObserver(function (e) {
      if (!e[0].isIntersecting) return;
      ob.disconnect();
      var t0 = performance.now();
      (function f(now) {
        var k = Math.min(1, (now - t0) / 1100), v = target * (1 - Math.pow(1 - k, 3));
        el.textContent = v.toFixed(dec) + unit;
        if (k < 1) requestAnimationFrame(f);
      })(t0);
    }, { threshold: 0.6 });
    ob.observe(el);
  });

  // ---- Privacy card: the sidebar card turning amber with a cloud provider ----
  var cloud = document.getElementById("cloud-toggle");
  if (cloud) cloud.addEventListener("click", function () {
    var on = cloud.getAttribute("aria-pressed") !== "true";
    cloud.setAttribute("aria-pressed", String(on));
    cloud.textContent = on ? "Back to local AI" : "Try: turn on a cloud provider";
    document.getElementById("status-dot").classList.toggle("amber", on);
    document.getElementById("status-title").textContent = on ? "Cloud AI: OpenAI" : "Self-hosted";
    document.getElementById("status-line").textContent = on ? "Transcript text goes to OpenAI." : "Your data. Your server.";
  });

  // ---- Copy a terminal block: its "$ " lines, without the prompt ----
  Array.prototype.forEach.call(document.querySelectorAll("[data-copy]"), function (copy) {
   copy.addEventListener("click", function () {
    var text = document.getElementById(copy.getAttribute("data-copy")).textContent
      .split("\n").filter(function (l) { return l.indexOf("$ ") === 0; })
      .map(function (l) { return l.slice(2); }).join("\n");
    var done = function () { copy.textContent = "Copied"; setTimeout(function () { copy.textContent = "Copy"; }, 2000); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, function () {});
    else {
      var ta = document.createElement("textarea");
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) {}
      ta.remove();
    }
   });
  });

  // ---- Hero: the last line types itself once ----
  var typed = document.getElementById("typed");
  if (typed && !reduce.matches) {
    var full = typed.textContent;
    // Screen readers get the whole sentence at once; the typing is for the eye only.
    var spoken = document.createElement("span");
    spoken.className = "sr-only";
    spoken.textContent = full;
    typed.parentNode.insertBefore(spoken, typed);
    typed.setAttribute("aria-hidden", "true");
    typed.textContent = "";
    var n = 0;
    setTimeout(function step() {
      typed.textContent = full.slice(0, ++n);
      if (n < full.length) setTimeout(step, 38);
    }, 700);
  }
})();

// ---- Feature cards: the hover light follows the pointer (CSS .feature::before reads --mx / --my)
(function () {
  document.querySelectorAll(".feature").forEach(function (card) {
    card.addEventListener("pointermove", function (e) {
      var r = card.getBoundingClientRect();
      card.style.setProperty("--mx", (e.clientX - r.left) + "px");
      card.style.setProperty("--my", (e.clientY - r.top) + "px");
    });
  });
})();
