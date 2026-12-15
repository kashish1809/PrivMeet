// The loading screen: the PrivMeet bubble builds itself pixel by pixel (js/logo.js draws it),
// typing dots bounce under it, then the screen opens in a circle from the bubble. Shown once per
// visit, never for reduced motion, never longer than 2.5 s; removed from the page when done.
(function () {
  var el = document.getElementById("pm-loader");
  if (!el) return;
  var root = document.documentElement;
  if (root.classList.contains("pm-seen")) { el.remove(); return; }
  try { sessionStorage.setItem("pm-seen", "1"); } catch (e) {}
  var t0 = Date.now(), MIN = 1300, MAX = 2500, closed = false;
  function close() {
    if (closed) return; closed = true;
    el.classList.add("done");
    setTimeout(function () { el.remove(); }, 750);
  }
  function ready() { setTimeout(close, Math.max(0, MIN - (Date.now() - t0))); }
  if (document.readyState === "complete") ready(); else window.addEventListener("load", ready);
  setTimeout(close, MAX);
  el.addEventListener("click", close); // impatient? one click opens it
})();
