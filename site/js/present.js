// The presentation page: shows site/slides/slide-NN.jpg one at a time, with keyboard, click and swipe
// navigation, thumbnails, the slide number in the address (#3), and a full-screen slideshow mode.
(function () {
  "use strict";
  var COUNT = 15;
  var deck = document.getElementById("deck");
  var stage = document.getElementById("deck-stage");
  var img = document.getElementById("deck-img");
  var count = document.getElementById("deck-count");
  var bar = document.getElementById("deck-bar");
  var thumbs = document.getElementById("deck-thumbs");
  var presentBtn = document.getElementById("deck-present");
  if (!deck || !img) return;

  var src = function (n) { return "slides/slide-" + (n < 10 ? "0" : "") + n + ".jpg"; };
  var fsEl = function () { return document.fullscreenElement || document.webkitFullscreenElement; };
  var cache = {};
  function preload(n) {
    if (n < 1 || n > COUNT || cache[n]) return;
    cache[n] = new Image(); cache[n].src = src(n);
  }

  // Transitions, in presentation mode only: the new slide slides in from the side it comes from and
  // fades in over the old one, then replaces it. A key pressed mid-way finishes the transition at once.
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var incoming = null;
  function settle() {
    if (!incoming) return;
    img.src = incoming.getAttribute("src");
    incoming.remove(); incoming = null;
  }
  function transitionTo(n, forward) {
    settle();
    var layer = document.createElement("img");
    layer.className = "deck-in " + (forward ? "deck-in-next" : "deck-in-prev");
    layer.alt = ""; layer.setAttribute("aria-hidden", "true");
    layer.width = 1920; layer.height = 1080;
    incoming = layer;
    layer.addEventListener("animationend", function () { if (incoming === layer) settle(); });
    layer.addEventListener("error", function () { if (incoming === layer) settle(); });
    layer.addEventListener("load", function () { if (incoming === layer) layer.classList.add("go"); });
    layer.src = src(n);
    stage.insertBefore(layer, img.nextSibling);
  }
  var presentingNow = function () { return fsEl() === stage || stage.classList.contains("is-fake-full"); };

  var current = 1;
  function show(n, fromHash) {
    n = Math.max(1, Math.min(COUNT, n));
    var changed = n !== current, forward = n > current;
    current = n;
    if (changed && presentingNow() && !reduceMotion) transitionTo(n, forward);
    else { settle(); img.src = src(n); }
    img.alt = "Slide " + n + " of " + COUNT;
    count.textContent = n + " / " + COUNT;
    bar.style.width = (n / COUNT * 100) + "%";
    Array.prototype.forEach.call(thumbs.children, function (li, i) {
      li.firstChild.setAttribute("aria-current", i + 1 === n ? "true" : "false");
    });
    if (!fromHash) history.replaceState(null, "", "#" + n);
    preload(n + 1); preload(n - 1);
  }
  var next = function () { show(current + 1); };
  var prev = function () { show(current - 1); };

  // thumbnails
  for (var i = 1; i <= COUNT; i++) {
    var li = document.createElement("li");
    var b = document.createElement("button");
    b.type = "button"; b.className = "deck-thumb"; b.dataset.n = i;
    b.setAttribute("aria-label", "Go to slide " + i);
    var t = document.createElement("img");
    t.src = src(i); t.alt = ""; t.loading = "lazy"; t.width = 320; t.height = 180;
    var cap = document.createElement("span"); cap.textContent = i;
    b.appendChild(t); b.appendChild(cap); li.appendChild(b); thumbs.appendChild(li);
  }
  thumbs.addEventListener("click", function (e) {
    var btn = e.target.closest(".deck-thumb");
    if (!btn) return;
    show(+btn.dataset.n);
    deck.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  document.getElementById("deck-next").addEventListener("click", next);
  document.getElementById("deck-prev").addEventListener("click", prev);
  document.getElementById("deck-hit-next").addEventListener("click", next);
  document.getElementById("deck-hit-prev").addEventListener("click", prev);

  // full screen
  function present() {
    var req = stage.requestFullscreen || stage.webkitRequestFullscreen;
    if (req) req.call(stage); else stage.classList.add("is-fake-full");
  }
  function leave() {
    if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    stage.classList.remove("is-fake-full");
  }
  presentBtn.addEventListener("click", present);
  var hideTimer;
  function onFsChange() {
    var on = fsEl() === stage;
    document.documentElement.classList.toggle("deck-presenting", on);
    if (!on) { deck.focus({ preventScroll: true }); }
  }
  document.addEventListener("fullscreenchange", onFsChange);
  document.addEventListener("webkitfullscreenchange", onFsChange);
  // in full screen the pointer hides after 2 s without movement
  stage.addEventListener("mousemove", function () {
    stage.classList.remove("idle"); clearTimeout(hideTimer);
    hideTimer = setTimeout(function () { stage.classList.add("idle"); }, 2000);
  });

  // keyboard: on the deck, or anywhere while presenting
  document.addEventListener("keydown", function (e) {
    var presenting = fsEl() === stage || stage.classList.contains("is-fake-full");
    if (!presenting && !deck.contains(document.activeElement)) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var k = e.key;
    if (k === "ArrowRight" || k === "PageDown" || k === " " || k === "Enter" || k === "n") { next(); }
    else if (k === "ArrowLeft" || k === "PageUp" || k === "Backspace" || k === "p") { prev(); }
    else if (k === "Home") { show(1); }
    else if (k === "End") { show(COUNT); }
    else if (k === "f" || k === "F5") { presenting ? leave() : present(); }
    else if (k === "Escape" && presenting) { leave(); }
    else return;
    e.preventDefault();
  });

  // swipe on touch screens
  var x0 = null;
  stage.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener("touchend", function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) (dx < 0 ? next : prev)();
  });

  window.addEventListener("hashchange", function () { show(parseInt(location.hash.slice(1), 10) || 1, true); });
  show(parseInt(location.hash.slice(1), 10) || 1, true);
})();
