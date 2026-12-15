// The loading screen: the PrivMeet bubble builds itself pixel by pixel (js/logo.js draws it),
// its pixels flying in from all sides, a voice meter bounces under it and the tagline types out
// over twinkling stars; then the bubble hops toward you and the screen opens in a circle from it.
// It plays to the end (about 3.8 s), shown once per visit, never for reduced motion; a click skips it;
// removed from the page when done.
(function () {
  var el = document.getElementById("pm-loader");
  if (!el) return;
  var root = document.documentElement;
  if (root.classList.contains("pm-seen")) { el.remove(); return; }
  try { sessionStorage.setItem("pm-seen", "1"); } catch (e) {}
  // twinkling pixel stars behind the bubble
  for (var i = 0, seed = 7; i < 46; i++) {
    seed = (seed * 16807) % 2147483647; var x = seed % 1000 / 10;
    seed = (seed * 16807) % 2147483647; var y = seed % 1000 / 10;
    var st = document.createElement("i");
    st.className = "pm-loader-star";
    st.style.left = x + "%"; st.style.top = y + "%";
    st.style.animationDelay = (seed % 2400) + "ms";
    if (seed % 5 === 0) st.style.width = st.style.height = "4px";
    el.appendChild(st);
  }
  // It stays until its own sequence has played: the tagline finishes typing (about 3.15 s), then a
  // short hold, and only then opens, once the page has loaded too. A click still skips it, and a
  // page that never finishes loading is let through at 6 s.
  var SEQUENCE = 3150, HOLD = 650, MAX = 6000, closed = false, loaded = false, played = false;
  function close() {
    if (closed) return; closed = true;
    el.classList.add("done");
    setTimeout(function () { el.remove(); }, 900);
  }
  function maybe() { if (loaded && played) setTimeout(close, HOLD); }
  var tag = el.querySelector(".pm-loader-tag");
  var finish = function () { if (!played) { played = true; maybe(); } };
  if (tag) tag.addEventListener("animationend", function (e) { if (e.animationName === "ld-type") finish(); });
  setTimeout(finish, SEQUENCE + 200); // in case animationend never fires
  function onLoad() { loaded = true; maybe(); }
  if (document.readyState === "complete") onLoad(); else window.addEventListener("load", onLoad);
  setTimeout(close, MAX);
  el.addEventListener("click", close); // impatient? one click opens it
})();
