# Release dry run (WT3.6)

Date: 2026-12-09. Branch `d6/karthik/WT3.6-release-dry-run`, on `main` at `c1a7a08`.

`v0.1.0-rc1` was pushed on 2026-12-09 from this branch. The results are at the end; only the
Linux install is still to do.

## Fixed on this branch

| File | Problem | Fix |
|---|---|---|
| `build-installers.yml` | The release job compared the tag with `v<version>` exactly, so the dry-run tag `v0.1.0-rc1` would fail after both installer jobs passed | the `-rc1` suffix is ignored in the check; a tag with `-` is published as a **pre-release** |
| `build-installers.yml` | Ubuntu runners have no `libayatana-appindicator3`, so the AppImage would start without the tray (R2.17) on systems that lack it | the Linux job installs `libayatana-appindicator3-dev` |
| `ci.yml` | The task's "pytest step" is from the Django days; `cargo test --release` already runs the T1.6 and T2.6 tests, but the API test that uploads a real WAV skips itself without `ffprobe` | the server job installs `ffmpeg` |
| `docker.yml` | header said GPU=1 adds "CUDA libraries CTranslate2 needs" | says it builds whisper.cpp with CUDA |
| `docs/RELEASING.md` | did not say how an `-rc` tag is checked and shown | it does |

Also, on `fix/karthik/pkgbuild-appindicator`: the PKGBUILD depends on
`libayatana-appindicator` (same tray gap on Arch).

## Checked here

| Check | Result |
|---|---|
| All three workflows parse as YAML | pass (PyYAML) |
| Tag check, as a shell test | `v0.1.0` ok, `v0.1.0-rc1` ok, `v0.1.0-rc.2` ok, `v0.2.0` refused (version 0.1.0) |
| Version in the four files | `0.1.0` in `desktop/package.json`, `tauri.conf.json`, `desktop/src-tauri/Cargo.toml`, `frontend/package.json` |
| Windows desktop build | `npx tauri build --no-bundle` builds `privmeet.exe` in 3 min on Windows 11 (AT2.6); the NSIS and MSI bundling itself was not run |
| `cargo test --release` (server) | 44 tests on `main`, 53 with T1.6 and T2.6 merged; all pass |
| `npm run build` (frontend) | pass |

## Still to do by a person

1. Merge this branch (and T1.6, T2.6, the PKGBUILD fix) so the dry run tests them.
2. Push a test tag, or run `Build installers` with `workflow_dispatch`:
   ```
   git tag -a v0.1.0-rc1 -m "PrivMeet 0.1.0-rc1 dry run"
   git push origin v0.1.0-rc1
   ```
3. Check that `CI`, `Build installers` and `Docker image` all go green, and write the run links
   here.
4. Download the artifacts: the `.deb`, `.AppImage`, `.msi` and NSIS `.exe` are on a GitHub
   pre-release; `ghcr.io/kashish1809/privmeet:0.1.0-rc1` and `0.1.0-rc1-gpu` exist and `latest`
   did **not** move.
5. Install the `.deb` or the AppImage on Linux, and build the Arch package from the `.deb`
   (`makepkg -si` after `updpkgsums`). Smoke test: the launcher starts, pulls the image,
   opens the app; the tray icon shows.
6. Delete the test release and tag afterwards if they should not stay
   (`git push origin :refs/tags/v0.1.0-rc1`).

| Run | Link | Result |
|---|---|---|
| CI | https://github.com/kashish1809/PrivMeet/actions/runs/48258214063 | pass (frontend, server) |
| Build installers | https://github.com/kashish1809/PrivMeet/actions/runs/48258214067 | pass; pre-release https://github.com/kashish1809/PrivMeet/releases/tag/v0.1.0-rc1 with `PrivMeet_0.1.0_amd64.deb` (2.7 MB), `.AppImage` (82 MB), `x64_en-US.msi` (3.1 MB), `x64-setup.exe` (1.8 MB) |
| Docker image | https://github.com/kashish1809/PrivMeet/actions/runs/48258214078 | pass; pushed `ghcr.io/kashish1809/privmeet:0.1.0-rc1` and `0.1.0-rc1-gpu`, `latest` not moved |
| Linux install | | not run yet (no Linux machine here) |
