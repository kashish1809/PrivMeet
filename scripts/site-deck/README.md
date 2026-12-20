# The PrivMeet-style deck as a .pptx

`report/PrivMeet_Site_Style_Presentation.pptx` is the **PrivMeet style** deck of
`site/presentation.html` (Indigo theme) as an editable PowerPoint file: real text, tables and a
native chart, on backgrounds drawn by the site's own code. The presentation page's
**Download .pptx** button serves it while the PrivMeet style is selected.

Rebuild it after changing the slides in `<template id="site-deck">`; the text lives in
`build_deck.js`, so change it in both places.

1. Assemble the site with its assets as the Pages workflow does (`site/` plus `assets/logo.svg`,
   `assets/screenshots/`, `assets/monocraft.woff2`) into a folder, say `_site/`.
2. Render the art (landscapes, slide background, logo, icons) with Playwright:
   `python scripts/site-deck/capture.py _site art` (set `CHROME` to an installed Chrome or Edge
   instead of running `playwright install chromium`).
3. Build the deck: `cd scripts/site-deck && npm install && node build_deck.js ../../art ../../docs/screenshots ../../report/PrivMeet_Site_Style_Presentation.pptx`

Headings use Consolas in place of the site's Monocraft pixel font, which PowerPoint does not have;
body text is Calibri.
