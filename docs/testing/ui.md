# UI test pass (UT1.6)

Date: 2026-12-09. Branch `d6/vinayak/UT1.6-ui-tests`, on `main` at `c1a7a08`.

## Setup

- `privmeet-server` (release build of `main`) on `127.0.0.1:8765` with a fresh `DATA_DIR`,
  `privmeet-server seed-demo`, the React build served by the server, every feature flag on.
- Pages driven by headless Chrome over the DevTools protocol: the theme is written to
  `localStorage.theme`, the page reloaded, and `<html data-theme>` checked before any test.
- Routes: Home, Meetings, Meetings `?q=error`, New Meeting, Record / Live, the Project Sync page,
  the same with `?t=60`, a failed meeting, Templates, Models, Settings, `#/history` and an
  unknown route.
- Themes: Indigo, Teal, Amber, Slate. Widths: 1280 x 800, 900 x 800, 390 x 844 (phone,
  touch emulation). 13 routes x 4 themes x 3 widths = **156 page loads**.

## What was checked on every load

| Check | How | Result |
|---|---|---|
| Page errors | uncaught exceptions and `console.error` | **0** |
| Unnamed controls | Chrome's accessibility tree: every button, link, switch, checkbox, textbox, combobox, tab, menu item, slider or radio has a name | **0** after the fixes below |
| Horizontal scroll | `scrollWidth` against the viewport | **0** pages scroll sideways, also at 390 px |
| Keyboard | 30 presses of Tab; every focused element must be visible and draw a focus ring (outline or box-shadow) | **0** misses |
| Page heading | an `h1` or `h2` in `main` | every page but the unknown route (its "Page not found" is an `h3` in `EmptyState`) |
| `#/history`, `#/tools/*` | old routes | land on Home (with the R1.4 cleanup branch) |

**axe:** the axe extension and `axe-core` were not used: adding `axe-core` would be a new
dependency, and the extension needs a desktop browser session. The accessibility-tree, focus and
contrast checks above cover axe's serious rules for names, labels and focus; colour contrast
was measured separately (below). Running axe once by hand before the release is still advised.

## Fixed in this branch

| Issue | Where | Fix |
|---|---|---|
| The active sidebar item was a faint tint, not the mockup's filled accent pill with white text | `layout/Sidebar.jsx` | filled with `--pm-grad-to` (#4942E3 Indigo, #085E56 Teal, #6C441F Amber); white text measured **6.0:1 to 8.5:1** on all ten preset themes |
| The sidebar card's "Your data. Your server." was cut to "Your data. Your …" by the pixel font | `layout/Sidebar.jsx` | the line wraps |
| Record / Live had no page heading (its title is an editable field) | `pages/RecordLive.jsx` | an `sr-only` `h1` "Record / Live" |

## Against `docs/ui/mockup.webp`

| Screen | Matches | Gaps (documented, not fixed here) |
|---|---|---|
| Sidebar | five items, no headings, filled active pill, "Self-hosted / Your data. Your server." card | the logo is the approved pixel bubble, not the gradient "P" (R1.3 deviation) |
| Top bar | search "Search meetings, notes...", "Local AI" pill with green dot, gear, round avatar | the avatar shows a user icon until a display name is set (by design, R1.5) |
| Home | hero with "Welcome back", sub-line and New Meeting; Quick Actions; Recent Meetings rows with icon tile, `date · min · participants`, pill and kebab | the hero art is the theme's pixel landscape rather than the wave (approved theme work) |
| Meeting page | breadcrumb, Share and Download, logo tile, title, meta line, the four tabs in order, AI Summary + Key Points card, Action Items card with "+ Add Action Item", Participants in two columns | **Participants card** (Kashish, `ParticipantsCard.jsx`): at 1280 px with the pixel font, names and the talk-time line were cut ("Vinay…", "37% · …"). **Fixed** on `fix/kashish/participants-card`: one column when two do not fit, names wrap. |
| Themes | Indigo, Teal, Amber, Slate re-colour every screen | none |
| Buttons | | pixel-textured buttons instead of flat gradient ones (approved R1.2 deviation); with the normal font they are flat |

## Not run here

- **Recording a Meet or YouTube tab with Share on.** Headless Chrome has no screen to share and
  no microphone. Record / Live itself opens in every theme and width with no error; the capture
  path needs a person at a desktop browser (or the desktop app, AT2.6).
- Firefox (not installed on this machine).

## Screenshots

The 20 screenshots of every screen (Indigo, plus Home and the meeting page in Teal, Amber and
Slate) are in `docs/screenshots/` on `docs/harsha/D4.3-screenshots`, taken in the same run.
