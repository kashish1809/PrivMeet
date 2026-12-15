// The PrivMeet mark for the website: the same pixel speech bubble as frontend/src/ui/Logo.jsx,
// with its panes glancing and blinking and a sparkle on the corner (CSS in css/site.css).
// It replaces each [data-logo] placeholder; the <img> of docs/ui/logo.svg stays without JS.
(function () {
  var CELLS = [
    ["l-rim", "M11 3h10v1h-10zM9 4h2v1h-2zM21 4h2v1h-2zM8 5h1v1h-1zM23 5h1v1h-1zM7 6h1v1h-1zM24 6h1v1h-1zM6 7h1v1h-1zM25 7h1v1h-1zM5 8h1v1h-1zM26 8h1v1h-1zM5 9h1v1h-1zM26 9h1v1h-1zM4 10h1v1h-1zM27 10h1v1h-1zM4 11h1v1h-1zM27 11h1v1h-1zM4 12h1v1h-1zM27 12h1v1h-1zM4 13h1v1h-1zM27 13h1v1h-1zM4 14h1v1h-1zM27 14h1v1h-1zM4 15h1v1h-1zM27 15h1v1h-1zM4 16h1v1h-1zM27 16h1v1h-1zM4 17h1v1h-1zM27 17h1v1h-1zM4 18h1v1h-1zM27 18h1v1h-1zM5 19h1v1h-1zM26 19h1v1h-1zM5 20h1v1h-1zM26 20h1v1h-1zM6 21h1v1h-1zM25 21h1v1h-1zM7 22h1v1h-1zM24 22h1v1h-1zM8 23h1v1h-1zM23 23h1v1h-1zM8 24h1v1h-1zM21 24h2v1h-2zM8 25h1v1h-1zM18 25h3v1h-3zM8 26h1v1h-1zM13 26h5v1h-5zM8 27h5v1h-5z"],
    ["l-300", "M11 4h10v1h-10zM9 5h3v1h-3zM21 5h2v1h-2zM8 6h2v1h-2zM7 7h2v1h-2zM6 8h2v1h-2zM6 9h1v1h-1zM5 10h2v1h-2zM5 11h1v1h-1zM5 12h1v1h-1zM5 13h1v1h-1zM5 14h1v1h-1zM5 15h1v1h-1zM5 16h1v1h-1zM5 17h1v1h-1zM5 18h1v1h-1zM6 19h1v1h-1zM6 20h1v1h-1z"],
    ["l-400", "M12 5h8v1h-8zM10 6h11v1h-11zM23 6h1v1h-1zM9 7h16v1h-16z"],
    ["l-500", "M8 8h17v1h-17zM7 9h1v1h-1zM24 9h1v1h-1zM7 10h1v1h-1zM24 10h2v1h-2zM6 11h2v1h-2zM24 11h2v1h-2zM6 12h2v1h-2zM24 12h2v1h-2zM6 13h2v1h-2zM24 13h2v1h-2z"],
    ["l-600", "M6 14h2v1h-2zM24 14h2v1h-2zM6 15h2v1h-2zM24 15h2v1h-2zM6 16h2v1h-2zM24 16h2v1h-2zM6 17h2v1h-2zM24 17h2v1h-2zM6 18h2v1h-2zM24 18h1v1h-1zM7 19h1v1h-1zM24 19h1v1h-1z"],
    ["l-700", "M7 20h1v1h-1zM22 20h2v1h-2zM7 21h1v1h-1zM17 21h6v1h-6zM8 22h1v1h-1zM16 22h6v1h-6zM15 23h5v1h-5zM14 24h3v1h-3z"],
    ["l-800", "M25 8h1v1h-1zM25 9h1v1h-1zM26 10h1v1h-1zM26 11h1v1h-1zM26 12h1v1h-1zM26 13h1v1h-1zM26 14h1v1h-1zM26 15h1v1h-1zM26 16h1v1h-1zM26 17h1v1h-1zM25 18h2v1h-2zM25 19h1v1h-1zM24 20h2v1h-2zM23 21h2v1h-2zM22 22h2v1h-2zM20 23h3v1h-3zM17 24h4v1h-4zM13 25h5v1h-5zM12 26h1v1h-1z"],
    ["l-w", "M8 9h15v1h-15zM8 10h15v1h-15zM8 11h15v1h-15zM8 12h2v1h-2zM15 12h2v1h-2zM22 12h1v1h-1zM8 13h15v1h-15zM8 14h3v1h-3zM15 14h2v1h-2zM21 14h2v1h-2zM8 15h3v1h-3zM15 15h2v1h-2zM21 15h2v1h-2zM8 16h3v1h-3zM15 16h2v1h-2zM21 16h2v1h-2zM8 17h3v1h-3zM15 17h2v1h-2zM21 17h2v1h-2zM8 18h15v1h-15zM8 19h14v1h-14zM8 20h9v1h-9zM9 21h7v1h-7zM9 22h6v1h-6zM9 23h5v1h-5zM9 24h4v1h-4zM9 25h3v1h-3z"],
    ["l-200", "M23 9h1v1h-1zM23 10h1v1h-1zM23 11h1v1h-1zM23 12h1v1h-1zM23 13h1v1h-1zM23 14h1v1h-1zM23 15h1v1h-1zM23 16h1v1h-1zM23 17h1v1h-1zM23 18h1v1h-1zM22 19h2v1h-2zM17 20h5v1h-5zM8 21h1v1h-1zM16 21h1v1h-1zM15 22h1v1h-1zM14 23h1v1h-1zM13 24h1v1h-1zM12 25h1v1h-1zM9 26h3v1h-3z"],
    ["l-rim", "M10 12h5v1h-5zM17 12h5v1h-5z"],
    ["l-400", "M12 14h3v1h-3zM18 14h3v1h-3z", "eyes"],
    ["l-600", "M11 15h4v1h-4zM17 15h4v1h-4z", "eyes"],
    ["l-800", "M11 16h4v1h-4zM17 16h4v1h-4zM11 17h4v1h-4zM17 17h4v1h-4z", "eyes"],
    ["l-100", "M11 14h1v1h-1zM17 14h1v1h-1z", "eyes"],
    ["l-w", "M20 5h1v1h-1zM21 6h2v1h-2z", "glint"],
  ];

  function path(c, extra) {
    return '<path class="' + c[0] + (extra ? " " + extra : "") + '" d="' + c[1] + '"/>';
  }

  function mark(tile, size) {
    var body = "", eyes = "", glint = "";
    CELLS.forEach(function (c) {
      if (c[2] === "eyes") eyes += path(c);
      else if (c[2] === "glint") glint += path(c, "pm-twinkle");
      else body += path(c);
    });
    return (
      '<svg viewBox="' + (tile ? "0 0 32 32" : "3 0.5 25 28") + '" width="' + size + '" height="' + size +
      '" shape-rendering="crispEdges" aria-hidden="true" class="' + (tile ? "" : "hero-logo") + '">' +
      (tile ? '<rect class="l-tile" width="32" height="32" rx="7"/><rect class="l-tile2" y="16" width="32" height="16" rx="7"/>' : "") +
      body + '<g class="pm-eyes">' + eyes + "</g>" + glint +
      '<path class="pm-sparkle l-w" d="M25 1h1v1h-1zM25 3h1v1h-1zM24 2h1v1h-1zM26 2h1v1h-1zM25 2h1v1h-1z"/>' +
      "</svg>"
    );
  }

  /** The loading screen's mark: every pixel its own rect, popping in row by row (delay from y),
   *  with the same eyes and sparkle as the others. */
  function builtMark(size) {
    var px = "", eyes = "";
    CELLS.forEach(function (c) {
      var re = /M(\d+) (\d+)h(\d+)/g, m;
      while ((m = re.exec(c[1]))) {
        var x = +m[1], y = +m[2], w = +m[3];
        for (var i = 0; i < w; i++) {
          // each pixel flies in from a scattered spot (a seeded spread), spinning, the upper rows first
          var k = (x + i) * 31 + y * 17, ang = (k % 360) * Math.PI / 180, dist = 18 + (k % 23);
          var d = (y * 18 + ((x + i) * 7) % 120) + "ms";
          var r = '<rect class="' + c[0] + ' ld-px" x="' + (x + i) + '" y="' + y + '" width="1" height="1" style="animation-delay:' + d +
            ";--dx:" + (Math.cos(ang) * dist).toFixed(1) + "px;--dy:" + (Math.sin(ang) * dist).toFixed(1) + "px;--r:" + ((k % 2 ? 1 : -1) * (90 + k % 180)) + 'deg"/>';
          if (c[2] === "eyes") eyes += r; else px += r;
        }
      }
    });
    return '<svg viewBox="3 0.5 25 28" width="' + size + '" height="' + size + '" shape-rendering="crispEdges" aria-hidden="true">' +
      px + '<g class="pm-eyes">' + eyes + "</g>" +
      '<path class="pm-sparkle l-w" d="M25 1h1v1h-1zM25 3h1v1h-1zM24 2h1v1h-1zM26 2h1v1h-1zM25 2h1v1h-1z"/></svg>';
  }

  document.querySelectorAll("[data-logo]").forEach(function (el) {
    if (el.getAttribute("data-logo") === "loader") { el.innerHTML = builtMark(132); return; }
    var hero = el.getAttribute("data-logo") === "hero";
    el.innerHTML = mark(!hero, hero ? 96 : 34);
    el.style.display = "inline-flex";
  });

  // The hero canvas draws the mark as floating lanterns, from the same cells.
  window.PM_LOGO_CELLS = CELLS;
})();
