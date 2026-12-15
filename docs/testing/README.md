# Test records

One document per test pass, newest last. Each says when and on what it ran, what was checked, and what
was found.

| Document | Test | Owner |
|---|---|---|
| [ui.md](ui.md) | UI test pass (UT1.6): 13 routes in 4 themes at 3 widths, accessibility and keyboard checks | Vinayak |
| [frontend.md](frontend.md) | Frontend test pass (T2.6): every flag-gated control of the meeting pages in Chrome | Kashish |
| [desktop.md](desktop.md) | Desktop app test (AT2.6): the Windows release build, Docker-missing start, settings, diagnostics | Kashish |
| [e2e.md](e2e.md) | End-to-end and resource test (T3.6): one meeting in four formats on the low tier, with memory and time | Karthik |
| [release.md](release.md) | Release dry run (WT3.6): test tags through CI, the installers and the images | Karthik |
| [stress.md](stress.md) | Stress and load test before 0.1.6: eleven scenarios, the faults found and fixed | Vinayak |

The automated tests run in CI on every pull request: `cargo test` in `native/server` (unit and API
tests), the frontend build, and the desktop crate check.
