# The PrivMeet-style deck as .pptx files

`report/site-style/PrivMeet_Site_Style_<Theme>.pptx` is the **PrivMeet style** deck of
`site/presentation.html` as an editable PowerPoint file, once for each of the site's thirteen themes:
real text, tables and a native chart, in the theme's colours, on the theme's own landscape drawn by the
site's code. The presentation page's **Download .pptx** button serves the file of the theme picked
while the PrivMeet style is selected.

Rebuild them after changing the slides in `<template id="site-deck">` or a theme; the slide text
lives in `build_deck.js`, so change it in both places.

1. Assemble the site with its assets as the Pages workflow does (`site/` plus `assets/logo.svg`,
   `assets/screenshots/`, `assets/monocraft.woff2`) into a folder, and serve it:
   `python -m http.server 8765` in that folder. (From `file://` the browser blocks the font and
   `site.js` stops early.)
2. Render the art and read each theme's colours with Playwright:
   `python scripts/site-deck/capture.py http://127.0.0.1:8765 art` (set `CHROME` to an installed
   Chrome or Edge instead of running `playwright install chromium`). Name themes after `art` to do
   only those.
3. Build the decks: `cd scripts/site-deck && npm install && node build_deck.js ../../art ../../docs/screenshots ../../report/site-style`
   (again, theme ids at the end build only those).

Headings use Consolas in place of the site's Monocraft pixel font, which PowerPoint does not have;
body text is Calibri. Slide 11 shows the theme's screenshots where they were captured (Indigo,
Teal, Amber, Slate) and Indigo's or Slate's otherwise, as the web deck does.
