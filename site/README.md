# PrivMeet website

The project page, published with GitHub Pages by `.github/workflows/pages.yml` on every push
to `main` that touches `site/**` (or the screenshots, logo or font it uses), and by hand from
the Actions tab.

Plain HTML, CSS and JS: no framework and no dependency at runtime. Two files are generated from the
app's own code with `npm run build:site` in `frontend/` (see below); everything else is written by hand.

| File | What it is |
|---|---|
| `index.html` | Every section: hero, features, privacy, screenshots, pipeline, hardware, download, FAQ, credits |
| `releases.html`, `js/releases.js` | The release notes, read from the GitHub API, with `assets/releases.json` as the fallback |
| `install.sh` | The one-line Linux installer served at `/install.sh` |
| `404.html` | The page GitHub Pages shows for an address that does not exist; absolute paths, so it works at any depth. `js/lost.js` animates its lost PrivMeet bubble; `js/game.js` is Data Defender, the game that opens only from its Play button |
| `robots.txt`, `sitemap.xml` | Let search engines find the home page, the release notes and the presentation |
| `css/site.css` | The site's look: layout, the pixel buttons, the light-theme rules, the portal and mote effects |
| `css/themes.css` | **Generated** from `frontend/src/ui/theme.css`: the colour scales of all thirteen themes |
| `js/pixelart.js` | **Generated** from `frontend/src/ui/siteScene.js`: the app's landscape renderer (`window.PixelArt`) |
| `js/scene.js` | Draws the hero landscape with `pixelart.js`, the rising motes, and the Nether/Overworld portal travel |
| `js/logo.js` | The animated pixel speech-bubble mark (same cells as `frontend/src/ui/Logo.jsx`) |
| `js/site.js` | Menu, fade-in on scroll, theme and font switch, lightbox, pipeline demo, copy button, the feature cards' hover light |
| `js/overlays.js` | Every moving part of the landscapes, as in the app: motes, lights, sparks, water and lava, lanterns, beams, fires, kites, planes, stars. Pauses off screen, with the tab hidden and after 60 s idle |
| `js/loader.js` | The loading screen: the bubble builds pixel by pixel, then the screen opens in a circle. Once per visit, never for reduced motion, at most 2.5 s |
| `presentation.html`, `js/present.js` | The presentation page: two decks, transitions, full screen, and the presenter keys (number + Enter, B/W, L, R, ?) |

Regenerate the two generated files whenever the app's themes or landscapes change:

```bash
cd frontend && npm run build:site
```

## The presentation page

`presentation.html` shows the project presentation as a slideshow from `slides/slide-01.jpg` to
`slide-15.jpg`, driven by `js/present.js`: arrow keys, Space, Home/End, a click on either half of the
slide or a swipe move between slides, the slide number stays in the address (`presentation.html#3`),
and **Present** shows it full screen with Esc to leave.

The slide images are rendered from `report/PrivMeet_Final_Presentation.pptx`. After changing the deck,
render them again and commit `site/slides/`:

```bash
scripts/render-slides.sh                         # needs LibreOffice and Poppler
SLIDES_DOCKER_IMAGE=<image> scripts/render-slides.sh   # or through a Docker image that has both
```

If the deck gains or loses slides, change `OFFICIAL_COUNT` at the top of `js/present.js`.

The page has a second deck, **PrivMeet style**, chosen with the switch above the slideshow
(`presentation.html?style=site`). Its 15 slides are HTML in `<template id="site-deck">` in
`presentation.html`, each a 1920x1080 `section.sd` that `present.js` scales to fit, styled by the
`.sd` rules at the end of `css/site.css` from the theme's colours. A row of the thirteen theme
buttons restyles them; the title and closing slides draw that theme's landscape with
`js/pixelart.js`, and slide 11 shows the theme's screenshots where they exist. Edit the text of
these slides in the template; nothing needs rendering.

The deploy stamps every `css/` and `js/` link with the commit (`site.css?v=5a4133c1`), because the
host lets browsers cache those files for four hours. The `.pptx` files are
copied into `assets/` by the workflow for the page's download button, which serves the deck that is
selected: `report/PrivMeet_Final_Presentation.pptx`, or for the PrivMeet style the file of the current
theme from `report/site-style/` (copied to `assets/site-style/`; the paths are listed in `present.js`).
They are rebuilt with `scripts/site-deck/`, see its README.

`assets/` is not in the repo. The workflow fills it from the files the app already has, so they
never drift: `docs/screenshots/*.png`, `docs/ui/logo.svg` and
`frontend/src/ui/fonts/monocraft.woff2` with its licence, and
`report/PrivMeet_Final_Presentation.pptx`.

## Preview locally

From the repo root, assemble the same folder the workflow deploys and serve it:

```bash
rm -rf _site && mkdir -p _site/assets/screenshots && cp -r site/. _site/
cp docs/screenshots/*.png _site/assets/screenshots/
cp docs/ui/logo.svg _site/assets/logo.svg
cp frontend/src/ui/fonts/monocraft.woff2 frontend/src/ui/fonts/MONOCRAFT-OFL.txt _site/assets/
cp report/PrivMeet_Final_Presentation.pptx _site/assets/
python -m http.server 8765 --bind 127.0.0.1 --directory _site
```

Then open http://127.0.0.1:8765. Delete `_site/` afterwards; it is not committed.

## Facts on the page

Every claim comes from the repo docs: `README.md`, `docs/USER_GUIDE.md`, `docs/FAQ.md`,
`docs/ARCHITECTURE.md`, `docs/BENCHMARKS.md` and `docs/CHANGELOG.md`. When a release changes the
version, update the download links and the version line in `index.html` (they name `v0.1.8` today).
