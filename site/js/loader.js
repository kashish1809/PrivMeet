// The loading screen: the PrivMeet bubble builds itself pixel by pixel (js/logo.js draws it),
// its pixels flying in from all sides, a voice meter bounces under it and the tagline types out
// over twinkling stars; then the bubble hops toward you and the screen opens in a circle from it.
// Shown once per visit, never for reduced motion, never longer than 3.2 s (a click skips it);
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
  var t0 = Date.now(), MIN = 2300, MAX = 3200, closed = false;
  function close() {
    if (closed) return; closed = true;
    el.classList.add("done");
    setTimeout(function () { el.remove(); }, 900);
  }
  function ready() { setTimeout(close, Math.max(0, MIN - (Date.now() - t0))); }
  if (document.readyState === "complete") ready(); else window.addEventListener("load", ready);
  setTimeout(close, MAX);
  el.addEventListener("click", close); // impatient? one click opens it
})();
