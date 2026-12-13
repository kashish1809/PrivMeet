// The release notes page: reads PrivMeet's releases from GitHub and shows their notes.
// Live from the GitHub API, so a new release appears as soon as it is published; when the API
// cannot be reached (offline, or its limit of 60 requests an hour), it falls back to
// assets/releases.json, the copy the Pages workflow saves on every deploy and every release.
(function () {
  "use strict";
  var REPO = "kashish1809/PrivMeet";
  var API = "https://api.github.com/repos/" + REPO + "/releases?per_page=30";
  var SNAPSHOT = "assets/releases.json";
  var CACHE_KEY = "pm-site-releases";
  var CACHE_MS = 5 * 60 * 1000;

  var list = document.getElementById("releases");
  var status = document.getElementById("notes-status");
  var preBtn = document.getElementById("show-pre");
  if (!list) return;

  var releases = [];
  var showPre = false;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // Only links to the web, never javascript: or data: URLs from a release body.
  function safeUrl(u) {
    return /^https?:\/\//i.test(u) ? u : null;
  }

  // Inline Markdown: **bold**, `code`, [text](url) and bare URLs. Everything else is text.
  function inline(parent, text) {
    var re = /(\*\*([^*]+)\*\*)|(`([^`]+)`)|(\[([^\]]+)\]\(([^)\s]+)\))|(https?:\/\/[^\s)<]+[^\s)<.,;:])/g;
    var last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[1]) inline(parent.appendChild(el("strong")), m[2]);
      else if (m[3]) parent.appendChild(el("code", null, m[4]));
      else {
        var href = safeUrl(m[5] ? m[7] : m[8]);
        var label = m[5] ? m[6] : m[8];
        if (href) {
          var a = el("a", null, label);
          a.href = href;
          a.rel = "noopener";
          parent.appendChild(a);
        } else parent.appendChild(document.createTextNode(label));
      }
      last = re.lastIndex;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  // Block Markdown as the changelog writes it: headings, bullet lists (with wrapped lines),
  // paragraphs. A line that is none of these joins the block above it.
  function render(body) {
    var out = el("div", "notes-body");
    var lines = String(body || "").replace(/\r\n?/g, "\n").split("\n");
    var ul = null, li = null, p = null;
    function close() { ul = li = p = null; }
    lines.forEach(function (line) {
      var h = /^(#{1,6})\s+(.*)$/.exec(line);
      var b = /^\s*[-*]\s+(.*)$/.exec(line);
      if (!line.trim()) { close(); return; }
      if (h) {
        close();
        inline(out.appendChild(el(h[1].length <= 2 ? "h3" : "h4")), h[2]);
        return;
      }
      if (b) {
        if (!ul) { p = null; ul = out.appendChild(el("ul")); }
        li = ul.appendChild(el("li"));
        inline(li, b[1]);
        return;
      }
      if (li && /^\s+/.test(line)) { li.appendChild(document.createTextNode(" ")); inline(li, line.trim()); return; }
      if (!p) { ul = li = null; p = out.appendChild(el("p")); }
      else p.appendChild(document.createTextNode(" "));
      inline(p, line.trim());
    });
    return out;
  }

  function size(bytes) {
    if (!bytes) return "";
    var mb = bytes / (1024 * 1024);
    return mb >= 1 ? mb.toFixed(mb >= 10 ? 0 : 1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";
  }

  // What each file is, in the words of the download section.
  // The order is the download section's: Windows, then Linux, then Arch.
  var KINDS = [
    [/setup\.exe$/i, "Windows installer"],
    [/\.msi$/i, "Windows MSI"],
    [/\.deb$/i, "Debian / Ubuntu"],
    [/\.AppImage$/i, "Linux AppImage"],
    [/\.pkg\.tar\.zst$/i, "Arch Linux"]
  ];
  function rank(name) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0].test(name)) return i;
    return -1;
  }
  function kind(name) {
    var i = rank(name);
    return i < 0 ? "" : KINDS[i][1];
  }

  function card(r, newestStable) {
    var art = el("article", "card release");
    art.id = r.tag_name;
    var top = art.appendChild(el("header", "release-head"));
    var h = top.appendChild(el("h2"));
    var a = h.appendChild(el("a", null, r.name || r.tag_name));
    a.href = "#" + encodeURIComponent(r.tag_name);
    var meta = top.appendChild(el("p", "release-meta"));
    meta.appendChild(el("span", "tag", r.tag_name));
    if (r.published_at) {
      var t = el("time", null, new Date(r.published_at).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }));
      t.dateTime = r.published_at;
      meta.appendChild(t);
    }
    if (r.prerelease) meta.appendChild(el("span", "pill pre", "Test build"));
    else if (r === newestStable) meta.appendChild(el("span", "pill latest", "Latest"));

    art.appendChild(render(r.body));

    var files = (r.assets || []).filter(function (f) { return kind(f.name) && safeUrl(f.browser_download_url); })
      .sort(function (x, y) { return rank(x.name) - rank(y.name); });
    if (files.length) {
      var box = art.appendChild(el("div", "release-files"));
      box.appendChild(el("h4", null, "Downloads"));
      files.forEach(function (f) {
        var b = box.appendChild(el("a", "btn btn-sm"));
        b.href = f.browser_download_url;
        b.appendChild(el("span", null, kind(f.name)));
        b.appendChild(el("small", null, f.name + (f.size ? " · " + size(f.size) : "")));
      });
    }
    var gh = art.appendChild(el("a", "release-gh", "View on GitHub"));
    gh.href = safeUrl(r.html_url) || "https://github.com/" + REPO + "/releases";
    gh.rel = "noopener";
    return art;
  }

  function draw() {
    list.textContent = "";
    var shown = releases.filter(function (r) { return !r.draft && (showPre || !r.prerelease); });
    var stable = releases.filter(function (r) { return !r.draft && !r.prerelease; })[0];
    // Before the first stable release there is nothing else to show, so show the test builds.
    if (!shown.length && !showPre && releases.length) { setPre(true); return; }
    shown.forEach(function (r) { list.appendChild(card(r, stable)); });
    status.textContent = shown.length ? "" : "No releases yet.";
    status.hidden = !shown.length ? false : true;
    // A link to one release (#v0.1.0) scrolls to it once it is drawn.
    if (location.hash.length > 1) {
      var target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) target.scrollIntoView();
    }
  }

  function setPre(on) {
    showPre = on;
    if (preBtn) {
      preBtn.setAttribute("aria-pressed", String(on));
      preBtn.textContent = on ? "Hide test builds" : "Show test builds";
    }
    draw();
  }
  if (preBtn) preBtn.addEventListener("click", function () { setPre(!showPre); });

  function getJson(url) {
    return fetch(url, { headers: { Accept: "application/vnd.github+json" } }).then(function (res) {
      if (!res.ok) throw new Error(res.status);
      return res.json();
    }).then(function (data) {
      if (!Array.isArray(data)) throw new Error("not a list");
      return data;
    });
  }

  function cached() {
    try {
      var c = JSON.parse(sessionStorage.getItem(CACHE_KEY));
      if (c && Date.now() - c.at < CACHE_MS && Array.isArray(c.data)) return c.data;
    } catch (e) {}
    return null;
  }

  function show(data, fromSnapshot) {
    releases = data;
    draw();
    if (fromSnapshot && releases.length) {
      status.hidden = false;
      status.textContent = "GitHub could not be reached, so this is the copy saved when the site was last published.";
    }
  }

  var hit = cached();
  if (hit) { show(hit); return; }
  getJson(API).then(function (data) {
    try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data: data })); } catch (e) {}
    show(data);
  }).catch(function () {
    return getJson(SNAPSHOT).then(function (data) { show(data, true); });
  }).catch(function () {
    status.hidden = false;
    status.textContent = "The release notes could not be loaded. They are also on GitHub.";
  });
})();
