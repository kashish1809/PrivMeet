# PrivMeet website

The project page, published with GitHub Pages by `.github/workflows/pages.yml` on every push
to `main` that touches `site/**` (or the screenshots, logo or font it uses), and by hand from
the Actions tab.

Plain HTML, CSS and JS: no framework, no build step, no dependency.

| File | What it is |
|---|---|
| `index.html` | Every section: hero, features, privacy, screenshots, pipeline, hardware, download, FAQ, credits |
| `css/site.css` | The app's look: the Indigo, Teal, Amber and Slate scales from `frontend/src/ui/theme.css`, the pixel buttons, the logo animation |
| `js/logo.js` | The animated pixel speech-bubble mark (same cells as `frontend/src/ui/Logo.jsx`) |
| `js/scene.js` | The hero's pixel landscape on a canvas, in the style of `PixelScape.jsx` |
| `js/site.js` | Menu, fade-in on scroll, theme and font switch, lightbox, pipeline demo, copy button |

`assets/` is not in the repo. The workflow fills it from the files the app already has, so they
never drift: `docs/screenshots/*.png`, `docs/ui/logo.svg` and
`frontend/src/ui/fonts/monocraft.woff2` with its licence.

## Preview locally

From the repo root, assemble the same folder the workflow deploys and serve it:

```bash
rm -rf _site && mkdir -p _site/assets/screenshots && cp -r site/. _site/
cp docs/screenshots/*.png _site/assets/screenshots/
cp docs/ui/logo.svg _site/assets/logo.svg
cp frontend/src/ui/fonts/monocraft.woff2 frontend/src/ui/fonts/MONOCRAFT-OFL.txt _site/assets/
python -m http.server 8765 --bind 127.0.0.1 --directory _site
```

Then open http://127.0.0.1:8765. Delete `_site/` afterwards; it is not committed.

## Facts on the page

Every claim comes from the repo docs: `README.md`, `docs/USER_GUIDE.md`, `docs/FAQ.md`,
`docs/ARCHITECTURE.md`, `docs/BENCHMARKS.md` and `CHANGELOG.md`. When a release changes the
version, update the download links (`v0.1.0-rc4` in `index.html`) and, once 0.1.0 is out, the
`PRIVMEET_VERSION` pin in the Docker quick start.
