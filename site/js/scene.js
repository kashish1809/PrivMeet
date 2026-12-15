// The hero's pixel landscape: the app's own renderer (js/pixelart.js, built from
// frontend/src/ui/PixelScape.jsx by `npm run build:site`), so every theme shows the same world
// it has in the app: the starlit lake, the fjord, the desert, the neon grid and the rest.
// It redraws when the hero changes size or the theme changes (site.js calls PM_SCENE_REDRAW),
// never per frame.
(function () {
  var canvas = document.getElementById("scene");
  if (!canvas || !window.PixelArt || !canvas.getContext) return;
  var pending = 0;
  function draw() {
    pending = 0;
    try {
      window.PixelArt.drawScene(canvas, { scene: "lake", seed: 11, orbX: 0.72 });
    } catch (e) {
      // the landscape is decoration: a failure leaves the plain background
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
